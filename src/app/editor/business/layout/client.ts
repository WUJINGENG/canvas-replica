/**
 * 排版 · 通信（= 源项目 solver.worker.ts 里「发请求 / 收事件」那一半）
 *
 * ══════════ 职责边界（重构后）══════════
 *   client.ts ：**只做传输** —— 发 POST、读 NDJSON、转回调、处理中止
 *   parse.ts  ：后端 JSON → placement（纯函数）
 *   place.ts  ：placement → 虚拟条带 + 板元数据 + 汇总（纯函数）
 *   runner.ts ：运行态持有（React 侧）
 *   ⚠ 不画、不持业务状态、不进 React 生命周期。
 *
 * ══════════ 为什么这么拆 ══════════
 *   源项目 solver.worker.ts 本来就是三段：doStart(通信) / buildVirtualStrip(摆位) / sheetsMeta(统计)。
 *   混在一个 617 行文件里时，坐标口径一改就不知道影响谁；拆开后每段都能被纯函数断言覆盖。
 */
import { streamNesting } from "../../../platform/backend";
import type { NestingOutcome, NestingPreview, NestingRequest, NestingUiState } from "./types";
import { normalizePreview, normalizeOutcome, resultLikeOfEvent, stripContextOf } from "./place";
import type { StripContext } from "./place";
import type { RawEventRecord } from "./parse";

/* 对外接口保持不变（原先从 client 导入的调用方无需改动）*/
export { normalizePreview, normalizeOutcome, stripContextOf };
export type { StripContext };

export type NestingCallbacks = {
    onPhase?: (phase: string) => void;
    /** 中间解（已按 intervalMs 节流；坐标已是虚拟条带 mm）*/
    onPreview?: (preview: NestingPreview) => void;
    onResult: (outcome: NestingOutcome) => void;
    /**
     * 可行解（candidate）快照 —— 供「当前最优解」按钮与「停止时保存」用。
     * 与 onPreview 的区别：preview 是**节流的画布帧**，这个是**完整 outcome**（可落库）。
     * 依据：sparrowNativeService.js:13-14 「candidate = 可行解 / live = 过程快照（可能重叠）」，
     *      所以只有 candidate 能当"最优解"存下来。
     */
    onCandidate?: (outcome: NestingOutcome) => void;
    onError: (message: string) => void;
    onRunId?: (runId: string) => void;
};

export type NestingRun = { abort: () => void; isDone: () => boolean };

/** 中间解回调最小间隔（后端每秒可推几十条）*/
const PREVIEW_INTERVAL_MS = 200;

export function startNesting(
    request: NestingRequest,
    ridByIndex: string[],
    callbacks: NestingCallbacks,
): NestingRun {
    const controller = new AbortController();
    const ctx = stripContextOf(request);
    let done = false;
    let reportedRunId = "";
    let lastPreviewAt = 0;
    let pendingPreview: NestingPreview | null = null;
    let flushTimer: number | 0 = 0;

    const flushPreview = () => {
        flushTimer = 0;
        if (!pendingPreview) return;
        const next = pendingPreview;
        pendingPreview = null;
        lastPreviewAt = Date.now();
        callbacks.onPreview?.(next);
    };
    const pushPreview = (preview: NestingPreview) => {
        pendingPreview = preview;
        const wait = lastPreviewAt + PREVIEW_INTERVAL_MS - Date.now();
        if (wait <= 0) flushPreview();
        else if (!flushTimer) flushTimer = window.setTimeout(flushPreview, wait);
    };

    void (async () => {
        try {
            await streamNesting(
                request,
                (recordRaw) => {
                    const record = recordRaw as RawEventRecord;
                    const kind = String(record.kind ?? "");

                    if (!reportedRunId) {
                        const rid = String(
                            record.runId ?? (record.result as { runId?: unknown } | undefined)?.runId ?? "",
                        );
                        if (rid) {
                            reportedRunId = rid;
                            callbacks.onRunId?.(rid);
                        }
                    }

                    if (kind === "error") {
                        callbacks.onError(String(record.message ?? "排样失败"));
                        return;
                    }
                    if (kind === "result") {
                        const outcome = normalizeOutcome(record.result ?? {}, ctx, ridByIndex);
                        if (outcome) callbacks.onResult(outcome);
                        else callbacks.onError("排样返回了空结果（零件可能全部没排进去）");
                        return;
                    }
                    if (kind !== "event") return;
                    if (record.type === "phase") {
                        if (record.phase) callbacks.onPhase?.(String(record.phase));
                        return;
                    }
                    /* live 与 candidate 都接受（用户口径：要看中间过程）*/
                    if (record.type === "live" || record.type === "candidate") {
                        const preview = normalizePreview(record, ctx, ridByIndex);
                        if (preview) pushPreview(preview);
                        /* ★ 只有 candidate（可行解）才记成"当前最优解" —— live 是过程快照，可能重叠，
                              不能当结果显示/落库（sparrowNativeService.js:13-14）。*/
                        if (record.type === "candidate") {
                            const outcome = normalizeOutcome(resultLikeOfEvent(record), ctx, ridByIndex);
                            if (outcome) callbacks.onCandidate?.(outcome);
                        }
                    }
                },
                controller.signal,
            );
        } catch (reason) {
            const aborted = (reason as { name?: string } | null)?.name === "AbortError";
            if (!aborted) callbacks.onError(reason instanceof Error ? reason.message : String(reason));
        } finally {
            done = true;
            if (flushTimer) {
                window.clearTimeout(flushTimer);
                flushTimer = 0;
            }
        }
    })();

    return { abort: () => { done = true; controller.abort(); }, isDone: () => done };
}

export function isRunning(state: NestingUiState | undefined): state is Extract<NestingUiState, { status: "running" }> {
    return state?.status === "running";
}
