/**
 * 排版 · 通信与归一化（= 源项目 `solver.worker.ts` 的角色）
 *
 * ══════════ 职责边界 ══════════
 *   本文件 = 源项目 worker 的角色：把后端 NDJSON 翻译成**数据层 mm 坐标**，
 *   并统一成"虚拟条带"（多张板沿 X 并排），同时产出画板框要用的 costpro* 元数据。
 *   ⚠ 不画、不持有状态、不进 React 生命周期（流持有者见 runner.ts）。
 *
 * ══════════ 坐标契约（三层，别混）══════════
 *   ① 后端原样：缩圈坐标系（可用区 = 板尺寸 − 2×edge），角度是**度**
 *   ② 数据层（本文件输出）：虚拟条带 mm 坐标 = 原样 + 板位移 + edge，y **向上为正**
 *      依据：solver.worker.ts:717 `offsetSolution(sol, EDGE_SPACING_MM)`（两种模式都 +edge）
 *            solver.worker.ts:222-240 `buildVirtualStrip`（板材再加板位移）
 *   ③ 画布世界坐标（LayoutStage）：x=xMm，y=−yMm，每零件 translate(x,−y) rotate(−θ) scale(1,−1)
 *      依据：Workspace.tsx:205 / 317-319
 *
 * ══════════ 角度单位 ══════════
 *   两个引擎都是**度**，一律不换算：
 *     sparrowNativeService.js:448 取 .rotation（度）→ :452 后端自己乘 π/180
 *     nestfabStreamService.js:69 parseResultCSV `rotDeg = rad * 180 / π`
 *
 * ══════════ live vs candidate ══════════
 *   都接受（用户口径 2026-11-09「要看」）：
 *     sparrowNativeService.js:13-14 —— live=过程快照(非可行解，可能重叠) / candidate=可行解
 *   源项目也两者都显示（useSolver.ts:164-167 都存 r.latest），并明确提示"中间过程可能有重叠"。
 */
import { streamNesting } from "../../../platform/backend";
import { buildVirtualStrip } from "./virtualStrip";
import type {
    NestingMode,
    NestingOutcome,
    NestingPlacementOut,
    NestingPlateMeta,
    NestingPreview,
    NestingRequest,
    NestingUiState,
} from "./types";

/** 中间解事件的最小形状 */
type RawEventRecord = {
    kind?: string;
    type?: string;
    phase?: string;
    sequence?: number;
    solution?: {
        strip_width?: number;
        layout?: { placed_items?: unknown[] };
        layouts?: unknown[];
        costproSheets?: number;
    };
    /**
     * 逐板官方统计 —— **只有 candidate 帧带**（sparrowNativeService.js:759）。
     * live 帧只推 solution（:703-709），所以画布不能假设它一定存在。
     */
    nestStats?: Record<string, unknown>[];
    result?: Record<string, unknown>;
    message?: string;
    runId?: string;
};

/** 归一化上下文：决定虚拟条带怎么算（来自请求参数）*/
type StripContext = {
    mode: NestingMode;
    /** 板长（板材模式 = 传后端的 binLength；条带模式 = 用户填的材料长度）*/
    plateL: number;
    /** 材料宽度（y 方向）*/
    plateW: number;
    /** 板边距 */
    edge: number;
    /**
     * 容器模式：各张容器外接框宽（worker 的 perContainerW，solver.worker.ts:246）。
     * 每张皮宽度可以不同 → 摆位兜底是 i*(该张宽+gap)，必须用它，不能统一用板长。
     */
    perContainerW?: number[];
    /**
     * 官方 X 起点（worker 的 offsets，solver.worker.ts:458-466）。
     * NestFab 有 refX → 用它；sparrow 没有 → 走兜底（不传）。
     */
    offsets?: number[] | null;
};

/** 从请求构造上下文（照 solver.worker.ts:363-394 的板尺寸规则）*/
export function stripContextOf(request: NestingRequest): StripContext {
    const isSheets = request.mode === "sheets";
    /**
     * 容器模式：各张外接框宽（照 solver.worker.ts:246 的 perContainerW）。
     * 只在真有 containers 时给；矩形/条带为 undefined → buildVirtualStrip 走统一板长。
     */
    const perContainerW = Array.isArray(request.containers) && request.containers.length
        ? request.containers.map((poly) => {
              let mn = Infinity;
              let mx = -Infinity;
              for (const q of poly) {
                  const x = Number(Array.isArray(q) ? q[0] : 0);
                  if (!Number.isFinite(x)) continue;
                  if (x < mn) mn = x;
                  if (x > mx) mx = x;
              }
              return Number.isFinite(mn) && mx > mn ? mx - mn : 0;
          })
        : undefined;
    return {
        mode: request.mode,
        plateL: isSheets ? request.binLength : (request.materialLengthMm ?? request.binLength),
        plateW: request.binWidth,
        edge: request.edgeSpacingMm,
        ...(perContainerW ? { perContainerW } : {}),
        /* sparrow 不返回官方 offsets（后端只有 NestFab 的 refX）→ 这里不给，走兜底 */
    };
}

export type NestingCallbacks = {
    onPhase?: (phase: string) => void;
    /** 中间解（已按 intervalMs 节流；坐标已是虚拟条带 mm）*/
    onPreview?: (preview: NestingPreview) => void;
    onResult: (outcome: NestingOutcome) => void;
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

/* ══════════════ 归一化 ══════════════ */

/** 从一条原始摆放取身份（name 是 `rid#copyIndex` 形态时拆开）*/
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
    const idx = Number(raw.id ?? raw.item_id);
    if (Number.isFinite(idx) && ridByIndex[idx]) return { rid: ridByIndex[idx], copyIndex: null };
    return { rid: "", copyIndex: null };
}

/**
 * 一条原始摆放 → 数据层 placement（**后端原样坐标**，还没加板位移/edge）。
 * 角度不换算（两个引擎都是度）。
 */
function placementOf(
    raw: Record<string, unknown>,
    ridByIndex: string[],
    fallbackCopy: number,
    bin: number,
): NestingPlacementOut | null {
    const { rid, copyIndex } = identityOf(raw, ridByIndex);
    if (!rid) return null;

    const tr = raw.translation;
    let xMm = NaN;
    let yMm = NaN;
    if (Array.isArray(tr) && tr.length >= 2) {
        xMm = Number(tr[0]);
        yMm = Number(tr[1]);
    }
    /* 中间解是 transformation.translation；若没有，退用 points 的包围盒左下角 */
    if (!Number.isFinite(xMm) || !Number.isFinite(yMm)) {
        const pts = raw.points;
        if (!Array.isArray(pts) || !pts.length) return null;
        const xs: number[] = [];
        const ys: number[] = [];
        for (const q of pts as unknown[]) {
            if (!Array.isArray(q)) continue;
            const x = Number(q[0]);
            const y = Number(q[1]);
            if (Number.isFinite(x) && Number.isFinite(y)) {
                xs.push(x);
                ys.push(y);
            }
        }
        if (!xs.length) return null;
        xMm = Math.min(...xs);
        yMm = Math.min(...ys);
    }

    const angleRaw = Number(raw.rotation ?? raw.angle ?? raw.angleDeg ?? 0);
    const rawBin = Number(raw.sheetIndex ?? raw.sheet ?? bin);
    const reflected = (raw as { reflected?: unknown }).reflected;

    return {
        rid,
        copyIndex: copyIndex ?? fallbackCopy,
        xMm,
        yMm,
        angleDeg: Number.isFinite(angleRaw) ? Number(angleRaw.toFixed(4)) : 0,
        ...(reflected === true ? { reflected: true } : {}),
        bin: Number.isFinite(rawBin) ? Math.max(0, Math.trunc(rawBin)) : 0,
    };
}

/**
 * 一件"已摆放零件"沿 X 的最大占用（mm）。
 * 后端结果 placement 自带 points（已旋转平移的真实顶点，sparrowNativeService.js:877-891），
 * 直接取顶点最大 x —— 这是后端 :106-112 修正后的口径（包围盒四角近似会虚报）。
 * 拿不到 points 的旧数据 → 返回 null（调用方退回 translation.x，不猜）。
 */
function maxXOfPl(raw: Record<string, unknown>): number | null {
    const pts = raw.points;
    if (!Array.isArray(pts) || !pts.length) return null;
    let mx = -Infinity;
    for (const q of pts as unknown[]) {
        if (!Array.isArray(q)) continue;
        const x = Number(q[0]);
        if (Number.isFinite(x) && x > mx) mx = x;
    }
    return Number.isFinite(mx) ? mx : null;
}

/**
 * 后端逐板统计 → 我们的板元数据（**live/candidate 与最终 bins 同一套公式**）。
 *   来源：nestStats.js 的 buildNestStats 输出（nestStats.js:104-123）
 * ⚠ 该函数**不产 isLast** —— 官方位次信息后端没透传，所以这里不填 isLast（不猜）。
 */
function toPlateStats(list: Record<string, unknown>[]): NestingPlateMeta[] {
    return list.map((st, i) => {
        const num = (v: unknown): number | undefined => {
            const n = Number(v);
            return Number.isFinite(n) ? n : undefined;
        };
        return {
            index: num(st.index) ?? i + 1,
            name: st.name ? String(st.name) : undefined,
            items: num(st.partCount) ?? 0,
            utilization: num(st.utilization),
            fillDensity: num(st.fillDensity),
            nestLengthMm: num(st.nestLengthMm),
            partAreaMm2: num(st.partAreaMm2),
            sheetAreaMm2: num(st.sheetAreaMm2),
            hasOffcut: st.hasOffcut === true,
            /* isLast 后端不给 → 不填（不猜；见函数注释）*/
        };
    });
}

/** 给同一 rid 的多件补 copyIndex（sparrow 的 name 只写 rid，多件同名）*/
function assignCopyIndex(list: NestingPlacementOut[]): NestingPlacementOut[] {
    const seen = new Map<string, number>();
    return list.map((p) => {
        const used = seen.get(p.rid) ?? -1;
        const next = p.copyIndex != null && p.copyIndex > used ? p.copyIndex : used + 1;
        seen.set(p.rid, next);
        return { ...p, copyIndex: next };
    });
}

/** 从 result/中间解的 placed_items 取原始摆放（统一处理两种容器形态）*/
function collectRaw(
    items: unknown[],
    ridByIndex: string[],
    bin: number,
): NestingPlacementOut[] {
    const out: NestingPlacementOut[] = [];
    for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const r = raw as Record<string, unknown>;
        /* 形态一：{ item_id, transformation:{translation,rotation,reflected} }（后端中间解/结果）*/
        if (r.transformation && !r.points) {
            const idx = Number(r.item_id);
            const rid = ridByIndex[idx] ?? "";
            if (!rid) continue;
            const t = r.transformation as {
                rotation?: number;
                translation?: [number, number];
                reflected?: boolean;
            };
            out.push({
                rid,
                copyIndex: 0,
                xMm: Number(t.translation?.[0] ?? 0) || 0,
                yMm: Number(t.translation?.[1] ?? 0) || 0,
                angleDeg: Number(t.rotation ?? 0) || 0,
                ...(t.reflected === true ? { reflected: true } : {}),
                bin,
            });
            continue;
        }
        /* 形态二：后端已算好的 placement（带 name/translation/rotation）*/
        const one = placementOf(r, ridByIndex, 0, bin);
        if (one) out.push(one);
    }
    return out;
}

/** 中间解 → 虚拟条带预览 */
export function normalizePreview(
    record: RawEventRecord,
    ctx: StripContext,
    ridByIndex: string[],
): NestingPreview | null {
    const solution = record.solution;
    if (!solution) return null;

    /* 板材模式：solution.layouts = 每张板一个 layout；条带模式：单个 solution.layout */
    const layoutsRaw = solution.layouts;
    const isSheets = Array.isArray(layoutsRaw);

    const raw: NestingPlacementOut[] = [];
    if (isSheets) {
        (layoutsRaw as Record<string, unknown>[]).forEach((layout, binIdx) => {
            const items = layout && Array.isArray(layout.placed_items) ? (layout.placed_items as unknown[]) : [];
            raw.push(...collectRaw(items, ridByIndex, binIdx));
        });
    } else {
        const items = Array.isArray(solution.layout?.placed_items)
            ? (solution.layout!.placed_items as unknown[])
            : [];
        raw.push(...collectRaw(items, ridByIndex, 0));
    }
    if (!raw.length) return null;

    const withCopy = assignCopyIndex(raw);

    /* 后端 strip_width（条带=总长；板材=单板宽）*/
    const stripWidthRaw = Number(solution.strip_width ?? 0) || 0;
    /* 板数：板材 = 实际板数；条带 = ceil(总长 / 板高)（sparrowNativeService.js:443）*/
    const sheetCount = isSheets
        ? Math.max(1, (layoutsRaw as unknown[]).length)
        : Math.max(1, Math.ceil((stripWidthRaw - 1e-6) / Math.max(1, ctx.plateW)));

    const strip = buildVirtualStrip(withCopy, ctx.mode, ctx.plateL, ctx.plateW, ctx.edge, sheetCount, ctx.perContainerW, ctx.offsets);

    return {
        sequence: Number(record.sequence ?? 0),
        mode: ctx.mode,
        placements: strip.placements,
        /* plates = **画几个框**（条带 1 个、板材 N 个）*/
        plates: strip.plates.map((p) => ({ index: p.index, x: p.x, w: p.w, h: p.h })),
        /* sheets = **实际用了几张板**（条带按总长切分算）*/
        sheets: sheetCount,
        /* 条带总长（后端口径）；板材模式下它是单板宽 */
        stripWidth: stripWidthRaw || strip.width,
        stripHeight: strip.height,
        /*
         * 逐板统计：**只有 candidate 帧有**（后端 :759），live 帧没有（:703-709）。
         * 没有就不带这个字段 —— 呈现层据此不画 Nest 行（绝不显示 0.00%）。
         * ⚠ isLast 后端不产（nestStats.js:104-123）→ 这里**不猜**，留空。
         */
        ...(Array.isArray(record.nestStats) && record.nestStats.length ? { stats: toPlateStats(record.nestStats) } : {}),
    };
}

/** 最终结果 → 虚拟条带 + costpro 元数据 */
export function normalizeOutcome(
    resultRaw: Record<string, unknown>,
    ctx: StripContext,
    ridByIndex: string[],
): NestingOutcome | null {
    const rawList = Array.isArray(resultRaw.placements)
        ? (resultRaw.placements as Record<string, unknown>[])
        : [];
    const raw = collectRaw(rawList, ridByIndex, 0);
    if (!raw.length) return null;

    const withCopy = assignCopyIndex(raw);

    const sheetsRaw = Number(resultRaw.sheets);
    const sheetCount = Number.isFinite(sheetsRaw) && sheetsRaw > 0
        ? Math.trunc(sheetsRaw)
        : Math.max(...withCopy.map((p) => p.bin)) + 1;

    /**
     * 实际板数（报表口径）：**后端结果自带 sheets 就原样用**
     *   （sparrowNativeService.js:443 已按 ceil(总长/binLength) 算好、:493 返回；
     *     nestfabStreamService.js 同构）。前端只在后端没给时兜底，**不许重算覆盖**。
     */
    const backendStripWidth = Number(resultRaw.stripWidth ?? resultRaw.strip_width ?? 0) || 0;
    const realSheets = Number.isFinite(sheetsRaw) && sheetsRaw > 0
        ? Math.trunc(sheetsRaw)
        : ctx.mode === "sheets"
          ? sheetCount
          : Math.max(1, Math.ceil((backendStripWidth - 1e-6) / Math.max(1, ctx.plateW)));

    const strip = buildVirtualStrip(withCopy, ctx.mode, ctx.plateL, ctx.plateW, ctx.edge, sheetCount, ctx.perContainerW, ctx.offsets);


    /**
     * 逐板元数据（照源项目 costproPlates：worker 的 sheetsMeta + 后端 bins[] 同一口径）。
     * 后端 bins[] = nestStats.js 输出：{index,name,partCount,utilization(百分数),
     *   fillDensity(百分数),nestLengthMm,partAreaMm2,sheetAreaMm2,hasOffcut}
     * ⚠ 字段白名单要**全带**（AGENTS §11：挑字段会静默漏新字段 —— 牛皮用量公式
     *   就是被 fillDensity/isLast 漏掉逼着前端自己重算的，WoodPage.jsx:456-467 记着这个坑）。
     */
    const officialBins = (Array.isArray(resultRaw.bins) ? resultRaw.bins : []) as Record<string, unknown>[];

    /* 板内已排长度：按**原始坐标**（buildVirtualStrip 之前）的真实顶点算，再 +edge
       —— 与 solver.worker.ts:563 同口径（画布可视坐标 = 板内 + edge）*/
    const rawByBin = new Map<number, number>();
    for (let i = 0; i < rawList.length; i += 1) {
        const raw = rawList[i] as Record<string, unknown>;
        const binRaw = Number(raw.sheetIndex ?? raw.sheet ?? 0);
        const bin = Number.isFinite(binRaw) ? Math.max(0, Math.trunc(binRaw)) : 0;
        /* 后端 points 是**板内坐标**（未加板位移），直接可用 */
        const mx = maxXOfPl(raw);
        const fallback = Number((raw.translation as number[] | undefined)?.[0] ?? 0) || 0;
        const right = mx ?? fallback;
        if (right > (rawByBin.get(bin) ?? 0)) rawByBin.set(bin, right);
    }

    const plates: NestingPlateMeta[] = strip.plates.map((_plate, i) => {
        const inPlate = strip.placements.filter((p) => p.bin === i);
        const bin = officialBins[i] ?? {};
        const num = (v: unknown): number | undefined => {
            const n = Number(v);
            return Number.isFinite(n) ? n : undefined;
        };
        /* 该板排了哪些料（照 solver.worker.ts:564：按名称聚合成 {name,qty}）*/
        const agg = new Map<string, number>();
        for (const p of inPlate) agg.set(p.rid, (agg.get(p.rid) ?? 0) + 1);

        return {
            index: num(bin.index) ?? i + 1,
            name: bin.name ? String(bin.name) : undefined,
            items: inPlate.length,
            parts: [...agg.entries()].map(([name, qty]) => ({ name, qty })),
            /* 板内已排 + edge（画布可视口径，solver.worker.ts:563）*/
            usedMm: Math.round(((rawByBin.get(i) ?? 0) + ctx.edge) * 100) / 100,
            utilization: num(bin.utilization),
            fillDensity: num(bin.fillDensity),
            nestLengthMm: num(bin.nestLengthMm),
            partAreaMm2: num(bin.partAreaMm2),
            sheetAreaMm2: num(bin.sheetAreaMm2),
            hasOffcut: bin.hasOffcut === true,
            /* ⚠ 兜底：官方 nestID 未透传（见 types.ts isLast 注释）→ 入参最后一张 */
            isLast: i === strip.plates.length - 1,
        };
    });

    /**
     * 整体汇总（照 solver.worker.ts:568-583 **整套**算，不挑字段）：
     *   utilisation = Σ零件面积 ÷ Σ**已用**板面积（不是除以全部板×张数）
     * 后端 sparrow 的 nestSummary 恒为 null（sparrowNativeService.js:977），
     * 所以这里优先用后端的、没有就从 bins（= nestStats 输出）自己汇总。
     */
    const backendSummary = resultRaw.nestSummary as Record<string, unknown> | null | undefined;
    const nestSummary = (() => {
        if (backendSummary && typeof backendSummary === "object") {
            const nm = (v: unknown) => {
                const n = Number(v);
                return Number.isFinite(n) ? n : 0;
            };
            return {
                sheetsUsed: nm(backendSummary.sheetsUsed),
                nests: nm(backendSummary.nests),
                partsNested: nm(backendSummary.partsNested),
                totalPartAreaMm2: nm(backendSummary.totalPartAreaMm2),
                usedSheetAreaMm2: nm(backendSummary.usedSheetAreaMm2),
                utilization: nm(backendSummary.utilization),
                nestLengthMm: nm(backendSummary.nestLengthMm),
                nestEfficiency: null,
            };
        }
        /* 后端没给 → 从 bins 汇总（与 worker 的算法逐行一致）*/
        const list = officialBins.filter(Boolean);
        if (!list.length) return undefined;
        const usedList = list.filter((b) => (Number(b.partCount) || 0) > 0);
        const totalPart = list.reduce((n, b) => n + (Number(b.partAreaMm2) || 0), 0);
        const usedArea = usedList.reduce((n, b) => n + (Number(b.sheetAreaMm2) || 0), 0);
        return {
            sheetsUsed: usedList.length,
            nests: strip.plates.length,
            partsNested: list.reduce((n, b) => n + (Number(b.partCount) || 0), 0),
            totalPartAreaMm2: Math.round(totalPart),
            usedSheetAreaMm2: Math.round(usedArea),
            utilization: usedArea > 0 ? (totalPart / usedArea) * 100 : 0,
            nestLengthMm: list.reduce((n, b) => n + (Number(b.nestLengthMm) || 0), 0),
            nestEfficiency: null,
        };
    })();

    /* 引擎名从后端结果取（sparrowNativeService.js:490 'sparrow-native' / nestfabStreamService.js:365 'nestfab'）*/
    const engineRaw = String(resultRaw.engine ?? "").toLowerCase();

    return {
        engine: engineRaw.includes("nestfab") ? "nestfab" : "sparrow",
        mode: ctx.mode,
        /* sheets = 实际板数（报表口径）*/
        sheets: realSheets,
        density: Number(resultRaw.density ?? 0) || 0,
        /* stripWidth = 后端条带总长（条带模式）；板材模式下它是单板宽，画框用 costproPlateL */
        stripWidth: backendStripWidth || strip.width,
        stripHeight: strip.height,
        placements: strip.placements,
        elapsedMs: Number(resultRaw.elapsedMs ?? 0) || 0,
        unplaced: Math.max(0, Math.trunc(Number(resultRaw.unplaced ?? 0) || 0)),
        /* costproSheets = 画几个框（板材 N 个 / 条带 1 个）*/
        costproSheets: strip.plates.length,
        costproPlateL: ctx.plateL,
        costproPlateW: ctx.plateW,
        costproGap: ctx.mode === "sheets" ? 100 : 0,
        costproStripLength: ctx.mode === "sheets" ? undefined : ctx.plateL,
        costproPlates: plates,
        /* 每张板的 X 起点（与 buildVirtualStrip 摆零件用的是同一套）*/
        costproSheetOffsets: strip.offsets,
        ...(nestSummary ? { nestSummary } : {}),
        /* ── 不规则容器（后端 sparrowNativeService.js:1020-1021 / :981）──
           · containers：逐容器外接框。后端在容器模式下**用它们覆盖了 binWidth/binLength**（:568-575），
             所以画布尺寸必须信这个，不能信用户填的板宽板长。
           · containerOverflow：落在轮廓外的件数（引擎改善阶段已知问题）→ >0 提示用户。*/
        ...(Array.isArray((resultRaw.stats as Record<string, unknown> | undefined)?.containers) &&
        ((resultRaw.stats as Record<string, unknown>).containers as unknown[]).length
            ? {
                  costproContainers: (
                      (resultRaw.stats as Record<string, unknown>).containers as Record<string, unknown>[]
                  ).map((c, i) => ({
                      index: Number(c.index) || i,
                      w: Number(c.w) || 0,
                      h: Number(c.h) || 0,
                      area: Number(c.area) || 0,
                  })),
              }
            : {}),
        ...(Number(resultRaw.containerOverflow) > 0
            ? { containerOverflow: Math.trunc(Number(resultRaw.containerOverflow)) }
            : {}),
        /* 条带可用宽度 = binWidth − 2×edge（solver.worker.ts:729 同式；板材模式无此概念）*/
        ...(ctx.mode === "strip"
            ? { costproStripWidth: Math.max(1, ctx.plateW - 2 * ctx.edge) }
            : {}),
    };
}

export function isRunning(state: NestingUiState | undefined): state is Extract<NestingUiState, { status: "running" }> {
    return state?.status === "running";
}
