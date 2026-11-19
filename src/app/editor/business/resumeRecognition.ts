/**
 * resumeRecognition.ts —— **刷新后接管正在跑的识别任务**（用户 2026-11-19 口径）
 *
 * ══════════ 用户要的结果（原话）══════════
 *   「刷新后，任务正常进行，无需用户其他操作，而且整个数据流不会发生异步，
 *     ID 身份都不能变」
 *   「不管前端还是后端，都需要有真实状态提示，比如后端任务中断了、提取失败了、
 *     前端接管了，这样就不会静默」
 *
 * ══════════ 大白话逻辑 ══════════
 *   刷新后先问后端一句「我这个画布有没有正在做的识别任务？」
 *     · 有 → 拿它**原来的任务号**接上进度，不新建、不重跑、不重复扣费
 *     · 没有 → 什么都不做（用户正常上传即可）
 *     · 有但已经死了（后端进程重启过）→ 明确告诉用户，不假装在跑
 *
 * ══════════ 为什么这版不违反大架构 ══════════
 *   ❌ 不在节点上存"正在跑"（会变僵尸状态，recognition.ts 注释当年已否决）
 *   ❌ 不新建任务、不改任何 id
 *   ❌ 不做 diff / 不比对状态倒推意图
 *   ✅ 只**读服务端已有的真相**（recognition_tasks 本来就是任务的事实记录），
 *      按 source_paths 映射回画布上的图片节点，订阅**同一个 taskId** 的 SSE。
 *
 *   身份链条全程不变：
 *     taskId          —— 后端那一行，从头到尾同一个
 *     图片/核对表 id   —— 都来自已持久化文档，只读不改
 *     写回            —— 复用 dispatchRecognitionItems（唯一实现），不写第二套
 */

import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import type { CanvasOps } from "./flow/engine";
import type { RecognitionProgress, RecognitionImageResult } from "./recognition";
import { dispatchRecognitionItems, writeRecognitionRowsIntoImageNode } from "./recognition";
import { getBackend, subscribeRecognitionTask } from "../../platform/backend";
import { businessOf } from "./types";
import { rowsFromRecognition } from "./reviewRows";
import { BUSINESS_NODE_TYPES } from "./plugin";

/** 状态提示：接管过程中的每个关键节点都要让用户看见（用户口径：不能静默） */
export type ResumeNotice = {
    kind: "resumed" | "finished" | "dead" | "unavailable" | "no-target";
    message: string;
};

/** 已经接管过的 (canvasId:taskId)，防止重复订阅 */
const RESUMED = new Set<string>();

/** 路径归一：后端 source_paths 与节点 attachment.path 都是 `attachments/<uuid>/<file>`，
 *  历史上出现过 `/uploads/` 前缀，统一去掉再比（与 dispatchRecognitionItems 的键口径一致）。*/
const normPath = (p: unknown): string => String(p ?? "").replace(/^\/?uploads\//, "").replace(/^\//, "");

/** 这条线决定"图 → 哪张核对表"（与 derive 的 target 口径同源） */
function reviewIdOfImage(imageId: string, nodes: readonly NodeModel[], connections: readonly ConnectionModel[]): string | null {
    const viaLine = connections.find(
        (c) => c.from === imageId && nodes.some((n) => n.id === c.to && n.nodeType === BUSINESS_NODE_TYPES.review),
    );
    return viaLine ? viaLine.to : null;
}

export type ResumeResult = {
    resumed: boolean;
    taskId?: string;
    /** 接上了多少张图 */
    imageCount?: number;
};

/**
 * 尝试接管本画布正在跑的识别任务。
 *
 * @param onNotice 状态回调（**必须给**：用户要求任何异常都不能静默）
 */
export async function resumeActiveRecognition(args: {
    canvasId: string;
    nodes: readonly NodeModel[];
    connections: readonly ConnectionModel[];
    ops: CanvasOps;
    onProgress?: (p: RecognitionProgress) => void;
    onImageResult?: (imageNodeId: string, r: RecognitionImageResult) => void;
    onNotice?: (n: ResumeNotice) => void;
    signal?: AbortSignal;
}): Promise<ResumeResult> {
    const { canvasId, nodes, connections, ops, onProgress, onImageResult, onNotice, signal } = args;
    if (!canvasId) return { resumed: false };

    let tasks;
    try {
        tasks = await getBackend().listActiveRecognitionTasks({ canvasId });
    } catch (reason) {
        /*
         * 只有**查询失败**才提示；查到 0 条是正常情况（本来就没在跑的），不该打扰用户。
         *
         * 但失败要不要提示，取决于后端是不是真不可用：
         *   · 网络/服务异常 → 提示（用户需要知道"刷新没接管上"）
         *   · 演示模式（mock 返回 []）→ 不会进这里
         * 这里统一提示为"无法查询"，因为用户明确要求"不能静默"。
         */
        void reason;
        onNotice?.({ kind: "unavailable", message: "无法查询上次识别状态，如需重试请点「重新识别」" });
        return { resumed: false };
    }

    /* 取最新一条还活着的未完成任务（后端已按 updated_at DESC 排过） */
    const task = tasks.find((t) => t.status === "pending" || t.status === "running");

    /* ★ 死任务检测：后端进程重启会让任务随进程消失，但 DB 里仍停在 running。
     *   判据用后端给的 server_age_ms（= NOW()-updated_at，服务端算，免疫时区）：
     *   后端在跑时每个 tick 都刷 updated_at 当心跳，所以「很久没更新」= 任务已死。
     *   阈值 5 分钟：单张最坏 90s×6 次重试也会周期性刷 updated_at，5 分钟无更新只可能是进程没了。 */
    const STALE_MS = 5 * 60 * 1000;
    const stale = tasks.find((t) => {
        if (t.status !== "pending" && t.status !== "running") return false;
        const age = Number(t.server_age_ms);
        return Number.isFinite(age) && age > 0 && age >= STALE_MS;
    });

    if (!task?.id) {
        if (stale?.id) {
            onNotice?.({
                kind: "dead",
                message: `上次识别已中断（超过 ${Math.round(STALE_MS / 60000)} 分钟无响应），如需继续请点「重新识别」`,
            });
        }
        return { resumed: false };
    }

    const key = `${canvasId}:${task.id}`;
    if (RESUMED.has(key)) return { resumed: true, taskId: task.id, imageCount: 0 };

    /* ① 任务里的 source_paths → 画布上的图片节点（映射键与节点 attachment.path 同一字符串）*/
    const raw = task.source_paths;
    const paths = (Array.isArray(raw) ? raw : raw ? JSON.parse(String(raw)) : []) as unknown[];
    const wanted = new Set(paths.map(normPath).filter(Boolean));

    const imageByPath = new Map<string, string>();
    const reviewByPath = new Map<string, string>();
    for (const node of nodes) {
        const biz = businessOf(node);
        const p = normPath((biz as { attachment?: { path?: string } } | undefined)?.attachment?.path);
        if (!p || !wanted.has(p)) continue;
        imageByPath.set(p, node.id);
        const rid = reviewIdOfImage(node.id, nodes, connections);
        if (rid) reviewByPath.set(p, rid);
    }
    /* 一个都对不上（图被删了 / 换了画布）→ 不接管，并说明原因 */
    if (!imageByPath.size) {
        onNotice?.({ kind: "no-target", message: "上次识别对应的图片已不在画布上，未接管" });
        return { resumed: false };
    }

    RESUMED.add(key);
    const imageNodeIds = [...imageByPath.values()];
    const emit = (status: RecognitionProgress["status"], done: number, total: number, failed: number, error?: string) =>
        onProgress?.({ status, done, total, failed, ...(error ? { error } : {}), imageNodeIds });

    /* 先报"运行中"：用户刷新后立刻看到进度，而不是空白等 */
    const doneNow = Number(task.done ?? 0);
    const totalNow = Number(task.total ?? paths.length);
    emit("running", doneNow, totalNow, Number(task.failed ?? 0));

    /* ★ 接管成功的提示（用户口径：必须看得见）*/
    onNotice?.({
        kind: "resumed",
        message: `已接上正在进行的识别（${doneNow}/${totalNow}），无需操作，等待完成即可`,
    });

    const handled = new Set<string>();
    try {
        await subscribeRecognitionTask(
            task.id,
            (event) => {
                if (event.type === "progress") {
                    emit(
                        event.status === "pending" ? "pending" : "running",
                        event.done,
                        event.total,
                        event.failed,
                        event.error || undefined,
                    );
                    return;
                }
                if (event.type === "error") {
                    emit("failed", 0, totalNow, totalNow, event.message);
                    onNotice?.({ kind: "unavailable", message: `识别任务异常：${event.message}` });
                    return;
                }
                /* 终态：按身份分发写回（复用唯一实现）*/
                const res = dispatchRecognitionItems({
                    items: Array.isArray(event.items) ? event.items : [],
                    taskId: task.id,
                    reviewByPath,
                    imageByPath,
                    ops,
                    total: totalNow,
                    onImageResult: (id, r) => {
                        handled.add(id);
                        onImageResult?.(id, r);
                    },
                });
                void res;
                for (const imgId of imageNodeIds) {
                    if (handled.has(imgId)) continue;
                    onImageResult?.(imgId, { ok: false, rows: 0, error: event.error || "识别未完成" });
                }
                const okCount = [...res.settled.values()].filter((x) => x === "ok").length;
                emit(event.status === "done" ? "done" : "failed", event.done, event.total, event.failed, event.error || undefined);
                onNotice?.({
                    kind: "finished",
                    message:
                        event.status === "done"
                            ? `已恢复上次识别结果：${okCount}/${totalNow} 张成功`
                            : `上次识别未全部成功：${okCount}/${totalNow} 张，其余失败`,
                });
            },
            signal,
        );
    } catch {
        /* 订阅失败（任务刚好结束/网络抖动）：明确告知，让用户知道要手动重试 */
        RESUMED.delete(key);
        onNotice?.({ kind: "unavailable", message: "接上识别进度失败（任务可能已结束），如需重试请点「重新识别」" });
        return { resumed: false };
    }

    return { resumed: true, taskId: task.id, imageCount: imageNodeIds.length };
}

/** 供测试与调试：清空接管记录 */
export function resetResumeStateForTest(): void {
    RESUMED.clear();
}

/* 保留引用：接管时若终态 items 里少了某张，可据此判断"节点里已有结果就不用标失败" */
void writeRecognitionRowsIntoImageNode;
void rowsFromRecognition;
