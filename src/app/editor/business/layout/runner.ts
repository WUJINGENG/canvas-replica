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
import type { NestingRequest } from "./types";

/** nodeId → 正在跑的流 */
const runs = new Map<string, NestingRun>();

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
    const run = startNesting(request, ridByIndex, {
        ...callbacks,
        onResult: (outcome) => {
            /* 先清登记再回调：回调里可能会立刻再点「重排」*/
            runs.delete(nodeId);
            callbacks.onResult(outcome);
        },
        onError: (message) => {
            runs.delete(nodeId);
            callbacks.onError(message);
        },
    });
    runs.set(nodeId, run);
    return { ok: true };
}

/** 停止某个节点的排样（用户点「停止」）*/
export function stopRun(nodeId: string): void {
    const run = runs.get(nodeId);
    if (!run) return;
    run.abort();
    runs.delete(nodeId);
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
    for (const [, run] of runs) run.abort();
    runs.clear();
}

/** 当前在跑的节点数（用于全局提示，如 NestFab 排队）*/
export function runningCount(): number {
    let n = 0;
    for (const [, run] of runs) if (!run.isDone()) n += 1;
    return n;
}
