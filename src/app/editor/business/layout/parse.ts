/**
 * 排版 · 后端 JSON 解析（纯函数，无 React / 无网络）
 *
 * 职责：把后端返回的 placements / 中间解，翻译成**数据层 placement**（仍是后端原样坐标）。
 *   · 不负责摆位（place.ts）、不负责通信（client.ts）
 *   · 角度一律**度**，不换算（sparrowNativeService.js:448 / nestfabStreamService.js:69）
 *
 * 从 client.ts **等价抽出**（整段搬运，逻辑未改）。
 */
import type { NestingPlacementOut, NestingPlateMeta } from "./types";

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
    const reflected = (raw as { reflected?: unknown }).reflected;

    return {
        rid,
        copyIndex: copyIndex ?? fallbackCopy,
        xMm,
        yMm,
        angleDeg: Number.isFinite(angleRaw) ? Number(angleRaw.toFixed(4)) : 0,
        ...(reflected === true ? { reflected: true } : {}),
        bin: binOfRaw(raw, bin),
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
 * 后端逐板统计 → 我们的板元数据（**live/candidate 与最终 bins 同一套公式**；
 *   place.ts buildPlateMetas 也复用 plateStatOf，只补 items/parts/usedMm）。
 *   来源：nestStats.js 的 buildNestStats 输出（nestStats.js:104-123）
 * ★ 2026-11-14：`isLast` 现在由后端产（nestStats.js 按官方位次 index 最大值判定，
 *   依据 settings.ini `OnlyAssessLastSheetForRemnants=True` —— 官方只评估位次最后一张）。
 *   本函数只做**透传**，不自己推：NestFab 会重排板序，前端按数组末尾猜必然错
 *   （metrics.ts:162-164 早就是这句判据，缺的只是这个字段）。
 */
function plateStatOf(st: Record<string, unknown>, i: number): NestingPlateMeta {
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
        /**
         * 官方板尺寸（mm）—— 左上角引号里那串 `'2440x1220'` 就是它。
         * 后端 nestStats.js:115 产 `sheetDims: {w,h}`，这里原样透传，不换算、不猜。
         */
        ...(st.sheetDims && typeof st.sheetDims === "object"
            ? { sheetDims: st.sheetDims as { w?: number; h?: number } }
            : {}),
        /**
         * 后端给了就照用；**没给就留 undefined**（不填 false、不按末尾猜）。
         * 下游只经 metrics.lastSheetOf 消费（需同时有 nestOrder 才算可信）。
         */
        ...(typeof st.isLast === "boolean" ? { isLast: st.isLast } : {}),
        /** 引擎实际出板位次（新后端才有；lastSheetOf 凭它认定 isLast 可信）*/
        ...(num(st.nestOrder) != null ? { nestOrder: num(st.nestOrder) } : {}),
    };
}

function toPlateStats(list: Record<string, unknown>[]): NestingPlateMeta[] {
    return list.map((st, i) => plateStatOf(st, i));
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

/**
 * 一件摆放的板号（唯一判据，两种形态共用）：自带 sheetIndex / sheet 就用，否则用容器给的板号。
 * ★ 2026-11-24：形态一（item_id+transformation）原来只认容器板号 → candidate 帧摊平后
 *   （resultLikeOfEvent 写 sheetIndex）全落第 1 张板。
 */
function binOfRaw(raw: Record<string, unknown>, fallback: number): number {
    const n = Number(raw.sheetIndex ?? raw.sheet ?? fallback);
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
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
                bin: binOfRaw(r, bin),
            });
            continue;
        }
        /* 形态二：后端已算好的 placement（带 name/translation/rotation）*/
        const one = placementOf(r, ridByIndex, 0, bin);
        if (one) out.push(one);
    }
    return out;
}

/**
 * 零件点集按角度旋转后的**最大 X**（相对原点，mm）。
 *
 * 为什么需要（2026-11-15 实测 bug）：算"板内已排长度"要靠零件右沿。
 *   最终帧的 placements 自带旋转平移后的 `points` → 直接取 maxXOfPl 就行；
 *   但 candidate 帧的 placed_items **只有 `item_id + transformation`，没有 points** →
 *   老代码退回 `raw.translation[0]`（字段名还不匹配，实际是 `transformation.translation`）
 *   → 拿到 0 → `usedMm` 只剩边距（实测 best=10 vs 最终帧=420.06）。
 *   本函数用**前端已有的零件几何**（ctx.partPoints）补出右沿：
 *     右沿 = 摆放位置 x + 零件旋转后的最大 X
 *   旋转口径与后端一致（度、逆时针）：x' = x·cosθ − y·sinθ。
 */
function rotatedMaxXOf(
    points: ReadonlyArray<readonly [number, number]>,
    angleDeg: number,
): number | null {
    if (!Array.isArray(points) || !points.length) return null;
    const rad = (Number(angleDeg) || 0) * (Math.PI / 180);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let mx = -Infinity;
    for (const q of points) {
        if (!Array.isArray(q)) continue;
        const x = Number(q[0]);
        const y = Number(q[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        const rx = x * cos - y * sin;
        if (rx > mx) mx = rx;
    }
    return Number.isFinite(mx) ? mx : null;
}

/**
 * 一条原始摆放 → 零件右沿（板内坐标，**未加 edge/板位移**）。
 * ① 后端给了旋转后的 points → 直接取最大 x（与最终帧同口径）
 * ② 没给（candidate 帧）→ 用 transformation 的位置 + 零件几何算出的旋转最大 X
 * 两条都不通才返回 null（调用方据此不写 usedMm，绝不猜 0）。
 */
function rightEdgeOf(
    raw: Record<string, unknown>,
    ridByIndex: readonly string[],
    partPoints?: ReadonlyArray<ReadonlyArray<readonly [number, number]>> | null,
): number | null {
    const fromPoints = maxXOfPl(raw);
    if (fromPoints != null) return fromPoints;
    const tf = raw.transformation as { translation?: number[]; rotation?: number; reflected?: boolean } | undefined;
    const tr = (raw.translation as number[] | undefined) ?? tf?.translation;
    const x = Number(tr?.[0]);
    if (!Number.isFinite(x)) return null;
    /*
     * ★ 2026-11-27 角度要从 transformation 里取（用户实测：条带停止后标题 7334.86mm，零件实际只到约 6400mm）。
     *   candidate 帧的件是 `{ item_id, transformation:{ translation, rotation, reflected } }`，顶层没有 rotation →
     *   原来这里读到 0，把转了 90°/180° 的件按没转量右沿，长度虚报。镜像件先取反局部 y（与后端 extentOfShape 同口径）。
     */
    const angle = Number(raw.rotation ?? tf?.rotation ?? raw.angle ?? raw.angleDeg ?? 0) || 0;
    const reflected = raw.reflected === true || tf?.reflected === true;
    const { rid } = identityOf(raw, ridByIndex as string[]);
    const idx = rid ? ridByIndex.indexOf(rid) : -1;
    const base = idx >= 0 ? partPoints?.[idx] : undefined;
    const pts = base && reflected ? base.map(([px, py]) => [px, -py] as const) : base;
    const span = pts ? rotatedMaxXOf(pts, angle) : null;
    /* 零件几何拿不到时只返回摆放位置 —— 至少不是 0；调用方仍可从 bins 校正 */
    return span == null ? x : x + span;
}

export { identityOf, placementOf, maxXOfPl, plateStatOf, toPlateStats, assignCopyIndex, collectRaw, rotatedMaxXOf, rightEdgeOf };
export type { RawEventRecord };
