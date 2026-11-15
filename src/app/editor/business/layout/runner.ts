/**
 * 排版运行层 · 流持有者（**脱离 React 生命周期**）
 *
 * ══════════ 为什么需要这一层（修的是一个架构硬伤）══════════
 *   排样流可能跑 30~60 秒。如果把 fetch/reader 放在面板内的画布组件里：
 *     用户收起面板 → 组件卸载 → useEffect cleanup → 流被 abort → 排样白跑。
 *   源项目 studio 是整页常驻应用，不需要面对这个问题；我们是"画布上的一个卡片"，
 *   面板会反复收起/展开、节点会被 LOD 隐藏 → 必须有地方独立持有流。
 *
 *   放这里（模块级 Map）的好处：
 *     · 任意组件挂载/卸载都不影响
 *     · 按 nodeId 天然多实例（画布上可以有多张排版卡同时排）
 *     · 用户点「停止」/ 节点被删 时由调用方显式 abort
 *
 *   为什么不放 EditorStage 的 useState：流句柄不是"渲染数据"，放 state 会引发无谓重渲染，
 *   且 state 更新是异步的（拿不到"当前是否在跑"的即时判断）。用 ref/模块级 Map 才正确。
 *   展示用的状态（NestingUiState）仍然由 EditorStage 持有并传给卡片 —— 两者职责分开。
 */
import { startNesting, type NestingCallbacks, type NestingRun } from "./client";
import { requestBase } from "../../../platform/backend";
import type { NestingRequest } from "./types";

/** nodeId → 正在跑的流 */
const runs = new Map<string, NestingRun>();
/** nodeId → 已收到的**最优 outcome**（candidate 可行解；供「当前最优解」/停止时落库）*/
const bests = new Map<string, import("./types").NestingOutcome>();
/** nodeId → 后端 runId（停止时要靠它通知后端真正停下）*/
const runIds = new Map<string, string>();

/**
 * 通知后端停止（尽力而为）。
 *
 * 为什么不能只 abort 前端流：源项目 sparrowBridge.js 原文 ——
 *   「销毁 iframe 只能掐断前端流式请求，后端那次求解会继续算到底（可能几十秒），
 *     下一个求解会和它抢 CPU」。
 * 失败不抛错：前端已经停了，提示意义大于阻断。
 */
function notifyBackendStop(runId: string): void {
    if (!runId) return;
    void requestBase<{ success?: boolean }>("/api", "/nesting-stop", {
        method: "POST",
        body: JSON.stringify({ runId }),
    }).catch(() => {
        /* 停不下来也不影响前端状态，忽略 */
    });
}

export type StartRunResult = { ok: true } | { ok: false; error: string };

/**
 * 启动一次排样。
 * @returns 已有在跑的 → `{ok:false}`（in-flight 锁，防连点起多条流）
 */
export function startRun(
    nodeId: string,
    request: NestingRequest,
    ridByIndex: string[],
    callbacks: NestingCallbacks,
): StartRunResult {
    const existing = runs.get(nodeId);
    if (existing && !existing.isDone()) {
        return { ok: false, error: "这个排版节点正在排样中，请先停止" };
    }
    /* 新一轮开始 → 上一轮的最优解作废（避免"停止后存到上上次的结果"）*/
    bests.delete(nodeId);
    const run = startNesting(request, ridByIndex, {
        ...callbacks,
        onCandidate: (outcome) => {
            bests.set(nodeId, outcome);
            callbacks.onCandidate?.(outcome);
        },
        onRunId: (rid) => {
            runIds.set(nodeId, rid);
        },
        onResult: (outcome) => {
            /* 先清登记再回调：回调里可能会立刻再点「重排」*/
            runs.delete(nodeId);
            runIds.delete(nodeId);
            callbacks.onResult(outcome);
        },
        onError: (message) => {
            runs.delete(nodeId);
            runIds.delete(nodeId);
            callbacks.onError(message);
        },
    });
    runs.set(nodeId, run);
    return { ok: true };
}

/**
 * 停止某个节点的排样（用户点「停止」）。
 *
 * ★ 2026-11-15：调用方（EditorStage.stopNesting）**先把 bests 落库再调这里** ——
 *   中间帧的数据已补齐到与最终帧等价（见 place.buildPlateMetas 的 geom 参数），
 *   所以停止就是"采纳截至当前的最佳解"，不需要等最终帧、也不需要软停止那套额外状态。
 */
export function stopRun(nodeId: string): void {
    const run = runs.get(nodeId);
    if (!run) return;
    /* ① 先让后端停（否则它会继续算满时长，和下一次求解抢 CPU）*/
    notifyBackendStop(runIds.get(nodeId) ?? "");
    /* ② 再断前端流 */
    run.abort();
    runs.delete(nodeId);
    runIds.delete(nodeId);
}

/**
 * 该节点当前已知的**最优解**。
 * 用途：①「当前最优解」按钮 ②按「停止」时兜底保存（否则跑到一半的结果全丢）。
 * ⚠ 只在 candidate 事件里更新（可行解）；live 过程快照不进这里。
 */
export function bestOf(nodeId: string): import("./types").NestingOutcome | null {
    return bests.get(nodeId) ?? null;
}

/** 该节点现在是否在跑（同步判断，不受 React 渲染影响）*/
export function isRunning(nodeId: string): boolean {
    const run = runs.get(nodeId);
    return !!run && !run.isDone();
}

/**
 * 节点被删除/画布被清空时调用。
 * 为什么不合并进 stopRun：语义不同（一个是用户主动停，一个是清理），
 * 分开命名便于以后加日志/统计时区分。
 */
export function disposeNode(nodeId: string): void {
    stopRun(nodeId);
}

/** 切画布 / 关闭编辑器时调用：把所有在跑的流都停掉 */
export function disposeAll(): void {
    for (const [nodeId, run] of runs) {
        notifyBackendStop(runIds.get(nodeId) ?? "");
        run.abort();
    }
    runs.clear();
    runIds.clear();
}

/** 当前在跑的节点数（用于全局提示，如 NestFab 排队）*/
export function runningCount(): number {
    let n = 0;
    for (const [, run] of runs) if (!run.isDone()) n += 1;
    return n;
}
