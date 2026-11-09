/**
 * 排版运行层 · 通信（消费后端 NDJSON，归一化成画布能画的结构）
 *
 * 边界（单一 owner）：
 *   · fetch 不在这里 —— 走 platform/backend.ts 的 streamNesting（项目规矩：唯一 fetch 入口）
 *   · 状态不在这里 —— 由 runner.ts 持有、EditorStage 展示
 *   · 这里只做：读记录、归一化、节流回调
 *
 * ══════════ 归一化的依据（后端原文，非推测）══════════
 *   sparrow placements 项（sparrowNativeService.js:461-471）：
 *     { key, id: item_id, name, rotation: **弧度**, translation:[tx,ty], sheetIndex, points, areaMm2 }
 *   nestfab 结果：CSV 解析时已 `angleDeg = 弧度 * 180 / Math.PI`（nestfabService.js:parseResultCSV），
 *     即 nestfab 侧的 angle 已经是**度**。
 *   → 两个引擎角度单位不同，必须按引擎分别换算（这里显式区分，不猜）。
 *
 *   utilization 两个引擎都是 **百分数（×100）**（sparrowNativeService.js:508 / nestfabStreamService.js:347-386），
 *   我们契约按 0~1，所以这里 /100。
 *
 *   零件身份：sparrow 用 `id = item_id`（入参下标）+ name；nestfab 的 name 形如 `rid#copyIndex`。
 *   统一做法：先取 name，再按 rid 分组顺序补 copyIndex（两引擎同构）。
 */
import { streamNesting } from "../../../platform/backend";
import type {
    NestingOutcome,
    NestingPlacementOut,
    NestingPreview,
    NestingRequest,
    NestingUiState,
} from "./types";

/** 中间解事件的最小形状（后端 event 顶层字段）*/
type RawEventRecord = {
    kind?: string;
    type?: string;
    phase?: string;
    sequence?: number;
    solution?: {
        strip_width?: number;
        layout?: { placed_items?: unknown[] };
        costproSheets?: number;
    };
    nestStats?: unknown;
    result?: Record<string, unknown>;
    message?: string;
};

/** 回调（runner 用）*/
export type NestingCallbacks = {
    /** 阶段推进（探索中 / 减板中…）*/
    onPhase?: (phase: string) => void;
    /** 中间解（已按 intervalMs 节流）*/
    onPreview?: (preview: NestingPreview) => void;
    /** 后端给的本次运行 id（用于「停止」时通知后端；只回调一次）*/
    onRunId?: (runId: string) => void;
    /** 最终结果 */
    onResult: (outcome: NestingOutcome) => void;
    /** 失败（后端 message 原文）*/
    onError: (message: string) => void;
};

/** 一次运行的句柄 */
export type NestingRun = {
    /** 中止（用户点停止 / 节点被删）*/
    abort: () => void;
    /** 是否已结束（含正常结束与报错）*/
    isDone: () => boolean;
};

/** 中间解回调的最小间隔（后端每秒可推几十条，逐条重绘会卡）*/
const PREVIEW_INTERVAL_MS = 200;

/**
 * 启动一次流式排样。
 *
 * 注意：调用方（runner.ts）负责把 abort 存起来，并在节点删除/用户点停止时调用它。
 */
export function startNesting(
    request: NestingRequest,
    ridByIndex: string[],
    callbacks: NestingCallbacks,
): NestingRun {
    const controller = new AbortController();
    let done = false;
    let lastPreviewAt = 0;
    /** 后端 runId 只回传一次 */
    let reportedRunId = "";
    /** 节流期间攒下的最新中间解（丢弃旧的，只画最新的）*/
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
        const now = Date.now();
        const wait = lastPreviewAt + PREVIEW_INTERVAL_MS - now;
        if (wait <= 0) {
            flushPreview();
        } else if (!flushTimer) {
            flushTimer = window.setTimeout(flushPreview, wait);
        }
    };

    void (async () => {
        try {
            await streamNesting(
                request,
                (recordRaw) => {
                    const record = recordRaw as RawEventRecord;
                    const kind = String(record.kind ?? "");

                    /* 首次拿到 runId 就回传（停止时要靠它通知后端）*/
                    if (!reportedRunId) {
                        const rid = String(
                            (record as { runId?: unknown }).runId ??
                                (record.result as { runId?: unknown } | undefined)?.runId ??
                                "",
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
                        const outcome = normalizeOutcome(record.result ?? {}, request.engine, ridByIndex);
                        if (outcome) callbacks.onResult(outcome);
                        else callbacks.onError("排样返回了空结果（零件可能全部没排进去）");
                        return;
                    }

                    if (kind !== "event") return;

                    /* ── 阶段事件 ── */
                    if (record.type === "phase") {
                        if (record.phase) callbacks.onPhase?.(String(record.phase));
                        return;
                    }

                    /* ── 中间解（live / candidate）── */
                    if (record.type === "live" || record.type === "candidate") {
                        const preview = normalizePreview(record, ridByIndex);
                        if (preview) pushPreview(preview);
                    }
                },
                controller.signal,
            );
        } catch (reason) {
            /* 用户主动中止不算错误（AbortError）*/
            const aborted = (reason as { name?: string } | null)?.name === "AbortError";
            if (!aborted) {
                callbacks.onError(reason instanceof Error ? reason.message : String(reason));
            }
        } finally {
            done = true;
            if (flushTimer) {
                window.clearTimeout(flushTimer);
                flushTimer = 0;
            }
        }
    })();

    return {
        abort: () => {
            done = true;
            controller.abort();
        },
        isDone: () => done,
    };
}

/* ══════════════ 归一化 ══════════════ */

/** 从一条原始摆放里取出身份（name 优先进；name 是 `rid#copyIndex` 形态时拆开）*/
function identityOf(raw: Record<string, unknown>, ridByIndex: string[]): { rid: string; copyIndex: number | null } {
    const rawName = typeof raw.name === "string" ? raw.name : "";
    if (rawName) {
        const hash = rawName.indexOf("#");
        if (hash > 0) {
            const n = Number(rawName.slice(hash + 1));
            return { rid: rawName.slice(0, hash), copyIndex: Number.isFinite(n) ? n : null };
        }
        return { rid: rawName, copyIndex: null };
    }
    /* 没有 name（sparrow 某些路径）→ 用入参下标反查 */
    const idx = Number(raw.id ?? raw.item_id);
    if (Number.isFinite(idx) && ridByIndex[idx]) return { rid: ridByIndex[idx], copyIndex: null };
    return { rid: "", copyIndex: null };
}

/**
 * 统一取一条摆放的几何。
 * 优先用 `points`（后端已把旋转+平移算进绝对坐标）。
 * x/y 用 translation（没有就取 points 的包围盒左下角）。
 * angle：**sparrow 是弧度、nestfab 已是度**，按引擎换算。
 */
function placementOf(
    raw: Record<string, unknown>,
    ridByIndex: string[],
    fallbackCopy: number,
): NestingPlacementOut | null {
    const { rid, copyIndex } = identityOf(raw, ridByIndex);
    if (!rid) return null;

    const ptsRaw = raw.points;
    const points: Array<[number, number]> = Array.isArray(ptsRaw)
        ? (ptsRaw as unknown[])
              .map((q) => (Array.isArray(q) ? [Number(q[0]), Number(q[1])] : [NaN, NaN]) as [number, number])
              .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
        : [];

    let x = NaN;
    let y = NaN;
    const tr = raw.translation;
    if (Array.isArray(tr) && tr.length >= 2) {
        x = Number(tr[0]);
        y = Number(tr[1]);
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        if (!points.length) return null;
        x = Math.min(...points.map((p) => p[0]));
        y = Math.min(...points.map((p) => p[1]));
    }

    /**
     * 角度：**两个引擎都是「度」，一律不换算**。依据（全是后端原文）：
     *   sparrowNativeService.js:448  const rot = ...transformation.rotation   ← 就是度
     *   sparrowNativeService.js:452  const rad = (rot * Math.PI) / 180        ← 后端自己转弧度
     *   sparrowNativeService.js:717  rotMax(itemId, deg) 里 (deg*PI)/180     ← 同样按度处理
     * NestFab 侧 parseResultCSV 也已把弧度乘 180/PI 转成度。
     * 上一版我在这里又给 sparrow 乘 180/PI → 90 度变 5156 度，零件朝向乱跳。
     */
    const rawAngle = Number(raw.rotation ?? raw.angle ?? raw.angleDeg ?? 0);
    const angle = rawAngle;

    const bin = Number(raw.sheetIndex ?? raw.sheet ?? 0) || 0;

    return {
        rid,
        copyIndex: copyIndex ?? fallbackCopy,
        x,
        y,
        angle: Number.isFinite(angle) ? Number(angle.toFixed(3)) : 0,
        bin: Math.max(0, Math.trunc(bin)),
    };
}

/**
 * 给同一 rid 的多件补 copyIndex。
 * 为什么需要：sparrow 的 name 只写 rid（多件同名），必须按出现顺序编号，
 * 否则画布无法区分"第几件"，反写用料表也会串。
 */
function assignCopyIndex(list: NestingPlacementOut[]): NestingPlacementOut[] {
    const seen = new Map<string, number>();
    return list.map((p) => {
        const used = seen.get(p.rid) ?? -1;
        const next = p.copyIndex != null && p.copyIndex > used ? p.copyIndex : used + 1;
        seen.set(p.rid, next);
        return { ...p, copyIndex: next };
    });
}

/** 中间解归一化（画布实时画）*/
export function normalizePreview(
    record: RawEventRecord,
    ridByIndex: string[],
): NestingPreview | null {
    const solution = record.solution;
    if (!solution) return null;

    /**
     * 判 mode（后端原文）：
     *   板材分支（sparrowNativeService.js:952 / nestfabStreamService.js:366）结果带 mode:'sheets'，
     *     中间解形态是 solution.layouts = **每张板一个 layout**
     *   条带分支只有单个 solution.layout（一条连续条带）
     */
    const layoutsRaw = (solution as Record<string, unknown>).layouts;
    const isSheets = Array.isArray(layoutsRaw);

    /** 统一取出「板号 + placed_items」列表 */
    const perBin: { bin: number; items: Record<string, unknown>[] }[] = [];
    if (isSheets) {
        (layoutsRaw as Record<string, unknown>[]).forEach((layout, binIdx) => {
            const items =
                layout && Array.isArray((layout as Record<string, unknown>).placed_items)
                    ? ((layout as Record<string, unknown>).placed_items as Record<string, unknown>[])
                    : [];
            if (items.length) perBin.push({ bin: binIdx, items });
        });
    } else {
        const placedItems = solution.layout?.placed_items;
        const items: Record<string, unknown>[] = Array.isArray(placedItems)
            ? (placedItems as Record<string, unknown>[])
            : Array.isArray((solution as Record<string, unknown>).placements)
              ? ((solution as Record<string, unknown>).placements as Record<string, unknown>[])
              : [];
        if (items.length) perBin.push({ bin: 0, items });
    }

    if (!perBin.length) return null;

    const list: NestingPlacementOut[] = [];
    const rawList: Record<string, unknown>[] = [];
    for (const { bin, items } of perBin) {
        for (const raw of items) {
            /* 原始形态：item_id + transformation（后端中间解 / 结果都是这个形状）*/
            if (raw.transformation && !raw.points) {
                const idx = Number(raw.item_id);
                const rid = ridByIndex[idx] ?? "";
                if (!rid) continue;
                const t = raw.transformation as { rotation?: number; translation?: [number, number] };
                list.push({
                    rid,
                    copyIndex: 0,
                    x: Number(t.translation?.[0] ?? 0),
                    y: Number(t.translation?.[1] ?? 0),
                    /* 角度是**度**，不换算（见 placementOf 注释）*/
                    angle: Number((Number(t.rotation ?? 0) || 0).toFixed(3)),
                    bin: isSheets ? bin : 0,
                });
                continue;
            }
            const one = placementOf(raw, ridByIndex, 0);
            if (one) list.push({ ...one, bin: isSheets ? bin : one.bin });
        }
    }
    void rawList;

    if (!list.length) return null;

    /* 中间解按板号重排并补 copyIndex */
    const withCopy = assignCopyIndex(list);

    return {
        sequence: Number(record.sequence ?? 0),
        mode: isSheets ? ("sheets" as const) : ("strip" as const),
        placements: withCopy,
        sheets: Math.max(
            1,
            perBin.length,
            Number(solution.costproSheets ?? 0) || 0,
            withCopy.length ? Math.max(...withCopy.map((p) => p.bin)) + 1 : 1,
        ),
        stripWidth: Number(solution.strip_width ?? 0) || 0,
    };
}

/** 最终结果归一化 */
export function normalizeOutcome(
    resultRaw: Record<string, unknown>,
    engine: NestingRequest["engine"],
    ridByIndex: string[],
): NestingOutcome | null {
    const rawList = Array.isArray(resultRaw.placements)
        ? (resultRaw.placements as Record<string, unknown>[])
        : [];

    const list = rawList
        .map((raw) => placementOf(raw, ridByIndex, 0))
        .filter((p): p is NestingPlacementOut => !!p);

    if (!list.length) return null;

    const placements = assignCopyIndex(list);
    const sheetsRaw = Number(resultRaw.sheets);
    const sheets = Number.isFinite(sheetsRaw) && sheetsRaw > 0
        ? Math.trunc(sheetsRaw)
        : Math.max(...placements.map((p) => p.bin)) + 1;

    /* utilization 后端是百分数 → 归一化 0~1 */
    const utilRaw = Number(resultRaw.utilization ?? 0);
    const utilization = Number.isFinite(utilRaw) ? Math.min(1, Math.max(0, utilRaw / 100)) : 0;

    const densityRaw = Number(resultRaw.density ?? 0);
    const density = Number.isFinite(densityRaw) ? densityRaw : 0;

    const unplaced = Math.max(0, Math.trunc(Number(resultRaw.unplaced ?? 0) || 0));

    /* 判 mode：后端结果带 mode:'sheets' 就是板材，否则条带（依据见文件头）*/
    const mode: "sheets" | "strip" = resultRaw.mode === "sheets" ? "sheets" : "strip";

    return {
        engine: engine === "nestfab" ? "nestfab" : "sparrow",
        mode,
        sheets,
        utilization,
        density,
        stripWidth: Number(resultRaw.stripWidth ?? 0) || 0,
        placements,
        elapsedMs: Number(resultRaw.elapsedMs ?? 0) || 0,
        unplaced,
    };
}

/** 从运行态里取出"正在跑"的那部分（方便组件判断）*/
export function isRunning(state: NestingUiState | undefined): state is Extract<NestingUiState, { status: "running" }> {
    return state?.status === "running";
}
