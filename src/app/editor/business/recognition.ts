/**
 * recognition.ts —— 图片识别**整条链路**（准备 → 提交 → 按图分发 → 定稿）。
 *
 * 为什么收到一个文件（对应源项目 project.tsx 里的 handleAgentRunRecognitionBatch）：
 *   这条链路有 6 个必须同时成立的约束（见下），散在组件里就会有一处漏改：
 *     ① **一张图 = 一张核对表**（各自独立，互不影响）；
 *     ② N 张图必须合成**一个**任务提交 —— 用户级最多 3 个并发任务，拆成 N 个必撞 429；
 *     ③ 回填**只认项身份**：itemId 形如 `p|attachments/xxx.png`，与节点侧存的附件路径精确相等；
 *        认不出的项**不贴**（宁可不处理，也不贴错图）；
 *     ④ 只解析**这一张图**的 item（`rowsFromRecognition([item])`），不能把全部 items 一起解析；
 *     ⑤ 终态判据用 `rawText`（后端不解析 rows，恒为 []）；
 *     ⑥ 整批结束仍未拿到结果的表 → 明确标失败，不能一直转圈。
 *
 * 行身份：由**后端**在识别完成时发放（`items[].rowUids`，一次性 uuid），前端只读不造。
 *
 * 本文件不依赖 React：画布读写通过 `CanvasOps` 注入，便于断言与复用。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { businessOf, withBusiness } from "./types";
import { createCardOfRegisteredType } from "../creation";
import { businessLink } from "./relations";
import { placeRightOf, rectsOf, reviewTitleFor } from "./placement";
import { rowsFromRecognition, type ReviewRow } from "./reviewRows";
import { writeRecognitionRowsIntoReviewNode } from "./sync";
import { getBackend } from "../../platform/backend";

/** 画布读写接口（把 React 状态隔离在外面，本模块只算逻辑） */
export type CanvasOps = {
    getNodes: () => NodeModel[];
    getConnections: () => ConnectionModel[];
    patchNodes: (fn: (prev: NodeModel[]) => NodeModel[]) => void;
    patchConnections: (fn: (prev: ConnectionModel[]) => ConnectionModel[]) => void;
};

/** 一张待识别的图（由上传环节产出） */
export type RecognitionImageInput = {
    /** 图片节点 id */
    nodeId: string;
    /** 后端附件相对路径，如 `attachments/xxx.png`（同时是 itemId 的匹配键） */
    ref: string;
    /** 材料类别（7 类闭集之一；认不出传空串，后端就不注入专属规则） */
    category: string;
};

export type RecognitionSummary = {
    /** 成功拿到结果的图数 */
    ok: number;
    /** 失败的图数 */
    failed: number;
    /** 写入的总行数 */
    rows: number;
    /** 给用户看的一句话 */
    message: string;
};

/** 每张图的处理状态（写在节点 params.business.job 上，驱动卡片上的转圈/完成/失败） */
type ReviewJob = {
    id?: string;
    status: "pending" | "running" | "done" | "failed";
    done: number;
    total: number;
    failed: number;
    error?: string;
};

/** 更新某张核对表节点的 job 状态（status 单一真相，不另造字段） */
function patchJob(ops: CanvasOps, reviewId: string, job: ReviewJob): void {
    ops.patchNodes((prev) =>
        prev.map((n) => (n.id === reviewId ? withBusiness(n, { role: "review", job } as never) : n)),
    );
}

/**
 * 确保某张图片节点右侧存在「核对表」，返回它。
 *
 * 判定口径（与源项目 ensureReviewNodeFor 逐字一致）：
 *   · 已经有一条 `图片 → 核对表` 的连线 → **复用**（绝不建第二张）；
 *   · 没有 → 按统一落点规则（右侧 +96，冲突下移）建一张，并立刻连线。
 */
export function ensureReviewNodeFor(imageNode: NodeModel, ops: CanvasOps): NodeModel | null {
    const nodes = ops.getNodes();
    const linked = ops.getConnections().find((c) => c.from === imageNode.id);
    const existing = linked ? nodes.find((n) => n.id === linked.to && n.nodeType === BUSINESS_NODE_TYPES.review) : null;
    if (existing) return existing;

    const size = { w: 1000, h: 560 };
    const at = placeRightOf(
        { x: imageNode.x, y: imageNode.y, w: imageNode.w ?? 340, h: imageNode.h ?? 240 },
        rectsOf(nodes),
        size,
    );
    const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.review, at.x, at.y, { x: at.x, y: at.y });
    if (!base) return null;
    const reviewNode: NodeModel = {
        ...withBusiness(base, { role: "review" } as never),
        title: reviewTitleFor(imageNode.title),
    };
    ops.patchNodes((prev) => [...prev, reviewNode]);
    // 连线：图片 → 核对表（与源项目 ensureReviewNodeFor 一致：建表当步就连上）
    ops.patchConnections((prev) => {
        if (prev.some((c) => c.from === imageNode.id && c.to === reviewNode.id)) return prev;
        return [...prev, businessLink(imageNode.id, reviewNode.id)];
    });
    return reviewNode;
}

/** 分发结果 */
export type DispatchResult = {
    /** 每张表：ok（拿到结果并写入） / failed（该项报错、模型没给内容） */
    settled: Map<string, "ok" | "failed">;
    /** 每张表写入的行数 */
    written: Record<string, number>;
};

/**
 * 把识别结果项**按身份分发**回各自的核对表（纯函数，可独立断言）。
 *
 * 三条铁律（对应源项目 handleAgentRunRecognitionBatch 的 applyItems）：
 *   ① 只认 `itemId = p|<附件路径>`：dataURL / 无身份的项**一律不贴**（宁可不处理，也不贴错图）；
 *   ② 只解析**这一张图**的 item（`rowsFromRecognition([item])`），绝不把整批一起解析；
 *   ③ 终态判据用 `rawText`（后端不解析 rows，恒为 []）—— 用 rows 判会全判失败。
 */
export function dispatchRecognitionItems(args: {
    items: unknown[];
    taskId: string;
    /** 附件路径（去 /uploads/ 前缀）→ 核对表节点 id */
    reviewByPath: Map<string, string>;
    ops: CanvasOps;
    /** 本批总项数（只用于 job 进度展示） */
    total: number;
}): DispatchResult {
    const { items, taskId, reviewByPath, ops, total } = args;
    const settled = new Map<string, "ok" | "failed">();
    const written: Record<string, number> = {};

    for (const raw of items) {
        const item = raw as { itemId?: unknown; rawText?: unknown; error?: unknown };
        const itemId = String(item?.itemId ?? "");
        // ① 只认附件路径身份
        if (!itemId.startsWith("p|")) continue;
        const path = itemId.slice(2);
        const reviewId = reviewByPath.get(path);
        if (!reviewId) continue;

        if (item.error) {
            const detail = typeof item.error === "string" ? item.error : JSON.stringify(item.error).slice(0, 200);
            settled.set(reviewId, "failed");
            patchJob(ops, reviewId, { id: taskId, status: "failed", done: 1, total, failed: 1, error: detail });
            continue;
        }
        // ③ 终态判据用 rawText
        if (typeof item.rawText !== "string" || !item.rawText.trim()) {
            settled.set(reviewId, "failed");
            patchJob(ops, reviewId, { id: taskId, status: "failed", done: 1, total, failed: 1, error: "模型没有返回内容" });
            continue;
        }
        // ② 只解析这一张图
        const rows: ReviewRow[] = rowsFromRecognition([item], taskId);
        ops.patchNodes((prev) =>
            prev.map((n) =>
                n.id === reviewId
                    ? writeRecognitionRowsIntoReviewNode(n, rows, { fromCardId: reviewId, fromSha: path, at: Date.now() })
                    : n,
            ),
        );
        settled.set(reviewId, "ok");
        written[reviewId] = rows.length;
        patchJob(ops, reviewId, { id: taskId, status: "done", done: 1, total, failed: 0 });
    }
    return { settled, written };
}
/** 轮询间隔与上限：单张最长 240s（后端 attempt timeout），整批可能更久 → 给到 10 分钟 */
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_TIMES = 300;

/**
 * 跑一次批量识别。**一个任务 → 按 itemId 分发回各自的核对表**。
 *
 * @returns 成功/失败张数与写入行数（给面板展示用）
 */
export async function runBatchRecognition(args: {
    images: RecognitionImageInput[];
    ops: CanvasOps;
    canvasId: string;
    /** 型号：画布级（可空 —— 识别任务已用 canvasId 定位，型号只作文档标签） */
    modelNumber?: string;
    /** 逐图备注（用户补充要求，可选） */
    notes?: Record<string, string>;
}): Promise<RecognitionSummary> {
    const { images, ops, canvasId, modelNumber = "", notes = {} } = args;
    if (!images.length) return { ok: 0, failed: 0, rows: 0, message: "没有可识别的图片" };

    // ── 1) 每张图各自确保有核对表；建立"附件路径 → 核对表"映射 ──
    const pairs: { reviewId: string; source: { ref: string; kind: "path"; category?: string; note?: string } }[] = [];
    for (const img of images) {
        const imageNode = ops.getNodes().find((n) => n.id === img.nodeId);
        if (!imageNode) continue;
        const review = ensureReviewNodeFor(imageNode, ops);
        if (!review) continue;
        pairs.push({
            reviewId: review.id,
            source: {
                ref: img.ref,
                kind: "path",
                ...(img.category ? { category: img.category } : {}),
                ...(notes[img.ref] ? { note: notes[img.ref] } : {}),
            },
        });
        patchJob(ops, review.id, { status: "pending", done: 0, total: 1, failed: 0 });
    }
    if (!pairs.length) return { ok: 0, failed: 0, rows: 0, message: "没有可识别的图片（图片节点或核对表创建失败）" };

    /** 只认附件路径（dataURL 不参与匹配：宁可不贴，也不贴错） */
    const reviewByPath = new Map<string, string>();
    for (const p of pairs) reviewByPath.set(String(p.source.ref).replace(/^\/uploads\//, ""), p.reviewId);

    // ── 2) 一次提交（N 张图合成一个任务：拆开必撞"用户级 3 个任务"上限） ──
    let taskId = "";
    try {
        const task = await getBackend().startRecognition({
            modelNumber,
            images: pairs.map((p) => p.source),
            canvasId,
        });
        taskId = String(task.id || "");
        if (!taskId) throw new Error("后端没有返回识别任务 id");
        for (const p of pairs) {
            patchJob(ops, p.reviewId, { id: taskId, status: "running", done: 0, total: pairs.length, failed: 0 });
        }
    } catch (reason) {
        const detail = reason instanceof Error ? reason.message : String(reason);
        for (const p of pairs) patchJob(ops, p.reviewId, { status: "failed", done: 0, total: pairs.length, failed: 1, error: detail });
        return { ok: 0, failed: pairs.length, rows: 0, message: detail };
    }

    // ── 3) 按项身份分发 + 定稿 ──
    const settled = new Map<string, "ok" | "failed">();
    const written: Record<string, number> = {};
    let rowTotal = 0;

    /** 把一批结果项按身份分发（纯函数，见 dispatchRecognitionItems） */
    const applyItems = (items: unknown[]) => {
        const res = dispatchRecognitionItems({ items, taskId, reviewByPath, ops, total: pairs.length });
        for (const [rid, state] of res.settled) settled.set(rid, state);
        Object.assign(written, res.written);
        rowTotal = Object.values(written).reduce((a, b) => a + b, 0);
    };

    /** 整批进度：还没定稿的表保持运行中；整批结束后仍未定稿 → 明确失败 */
    const applyProgress = (status: string, done: number, total: number, failed: number, batchOver: boolean) => {
        for (const p of pairs) {
            const state = settled.get(p.reviewId);
            if (state) {
                patchJob(ops, p.reviewId, {
                    id: taskId,
                    status: state === "ok" ? "done" : "failed",
                    done,
                    total,
                    failed,
                    ...(state === "failed" ? { error: "识别失败" } : {}),
                });
                continue;
            }
            if (!batchOver) {
                patchJob(ops, p.reviewId, { id: taskId, status: status === "pending" ? "pending" : "running", done, total, failed });
                continue;
            }
            // 整批结束但本表没拿到结果 → 不是"还在跑"，是"没匹配到"，必须说清楚
            settled.set(p.reviewId, "failed");
            patchJob(ops, p.reviewId, { id: taskId, status: "failed", done, total, failed, error: "没匹配到结果（项身份不一致）" });
        }
    };

    for (let i = 0; i < POLL_MAX_TIMES; i += 1) {
        await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
        let task: { status?: string; items?: unknown[]; done?: number; total?: number; failed?: number; error?: string };
        try {
            task = await getBackend().getRecognitionTask(taskId);
        } catch {
            continue; // 一次查询失败不终止（后端还在跑）
        }
        const items = Array.isArray(task.items) ? task.items : [];
        if (items.length) applyItems(items);
        const status = String(task.status || "running");
        const over = ["done", "failed", "cancelled"].includes(status);
        applyProgress(status, Number(task.done ?? 0), Number(task.total ?? pairs.length), Number(task.failed ?? 0), over);
        if (over) {
            if (status !== "done") {
                const detail = task.error ? `：${task.error}` : "";
                return { ok: settled.size, failed: pairs.length - settled.size, rows: rowTotal, message: `识别${status === "failed" ? "失败" : "已取消"}${detail}` };
            }
            return {
                ok: pairs.filter((p) => settled.get(p.reviewId) === "ok").length,
                failed: pairs.filter((p) => settled.get(p.reviewId) !== "ok").length,
                rows: rowTotal,
                message: `识别完成：${pairs.length} 张图纸，共 ${rowTotal} 行。`,
            };
        }
    }
    return { ok: settled.size, failed: pairs.length - settled.size, rows: rowTotal, message: "识别任务仍在后台运行，稍后可在画布上查看结果。" };
}

/** 读某张核对表当前的 job 状态（面板展示用；没有就返回 null） */
export function reviewJobOf(node: NodeModel): ReviewJob | null {
    const job = (businessOf(node) as { job?: ReviewJob } | undefined)?.job;
    return job && typeof job === "object" ? job : null;
}