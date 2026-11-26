/**
 * patch.ts —— 轮廓「标量字段」修改的**纯逻辑**（无 React、无 DOM、无 store）
 *
 * 逐条对应源项目 `src/lib/contour/contour-props.ts`（业务层纯逻辑，唯一实现）。
 *
 * ★ 边界（源项目文件头原话，必须守住）：
 *   · 这里**只改标量字段**（名称/物料/数量/mm 尺寸/颜色/显隐/锁定）。
 *   · 改 `points` / `holes` 必须走 `writeback.withSyncedGeometry`（要重建 `_pathContent`），
 *     绝不能在这里顺手改几何 —— 否则 `_pathContent` 与 points 会不一致。
 *   · 一律返回**新数组 + 新对象**，不原地改：撤销栈存的是浅拷贝快照。
 *
 * ★ 为什么描边宽度（strokeWidth）不在这里：用户 2026-11-08 裁定去掉 ——
 *   它唯一的实际用途「描边转轮廓」已划给钢笔节点，留在这里就是只改预览线粗的死控件。
 */
import type { ContourData } from "./algo/contourPipeline";

/**
 * 面板可写的字段白名单。
 * 用 Pick 而不是 Partial<ContourData>：Partial 会允许把 points / _pathContent 一起传进来，
 * 编译期就挡不住"从面板改几何"这种越界。
 */
export type ContourPropPatch = Partial<
    Pick<ContourData, "label" | "partName" | "copyCount" | "physicalWidth" | "physicalHeight" | "color" | "fillColor" | "visible" | "locked">
>;

/** mm 尺寸保留 1 位小数（源项目同口径：旧项目 ImageProcessor.tsx:5410） */
function round1(value: number): number {
    return Math.round(value * 10) / 10;
}

/** 非负数字兜底：NaN / 负数一律归 0（输入框清空时会是 null） */
function safeNumber(value: unknown): number {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * 改一条轮廓的标量字段。
 *
 * @returns 新数组；`contourId` 不存在时**原样返回入参**（引用不变），调用方据此判断"没改到东西"
 */
export function patchContour(contours: readonly ContourData[], contourId: string, patch: ContourPropPatch): ContourData[] {
    let hit = false;
    const next = contours.map((contour) => {
        if (contour.id !== contourId) return contour;
        hit = true;
        return { ...contour, ...patch } as ContourData;
    });
    return hit ? next : (contours as ContourData[]);
}

/**
 * 改实际尺寸（mm）—— **含比例锁联动**。
 *
 * 口径（源项目 contour-props.ts L91-115，注释引自旧项目 ImageProcessor.tsx:5395-5435）：
 *   · 只改 physicalWidth/Height 两个标量，**几何 points 一点不动**（mm 是标定，不是缩放图形）；
 *   · 锁了比例时，改任意一边按"改之前的宽高比"推另一边；
 *   · 原来有一边是 0（没标定过）→ 无法算比例，只改被改的那一边。
 *
 * ★ 用户 2026-11-08 选 A（源项目口径）：不做"改 mm 连图形一起缩放"。
 */
export function resizeContourMm(
    contour: Pick<ContourData, "physicalWidth" | "physicalHeight">,
    next: { width?: number; height?: number },
    aspectLocked: boolean,
): { physicalWidth: number; physicalHeight: number } {
    const prevW = safeNumber(contour.physicalWidth);
    const prevH = safeNumber(contour.physicalHeight);
    const width = next.width === undefined ? prevW : round1(safeNumber(next.width));
    const height = next.height === undefined ? prevH : round1(safeNumber(next.height));

    if (!aspectLocked || prevW <= 0 || prevH <= 0) return { physicalWidth: width, physicalHeight: height };

    const ratio = prevW / prevH;
    if (next.width !== undefined) return { physicalWidth: width, physicalHeight: round1(width / ratio) };
    if (next.height !== undefined) return { physicalWidth: round1(height * ratio), physicalHeight: height };
    return { physicalWidth: width, physicalHeight: height };
}

/** 尺寸文案：两边都有值才显示，否则 "—"（列表 tooltip 用） */
export function contourSizeText(contour: Pick<ContourData, "physicalWidth" | "physicalHeight">): string {
    const w = safeNumber(contour.physicalWidth);
    const h = safeNumber(contour.physicalHeight);
    if (w <= 0 && h <= 0) return "—";
    return `${round1(w)} × ${round1(h)} mm`;
}

/**
 * 删一条轮廓，并算出删完之后该选中谁。
 *
 * 规则（源项目 removeContour，避免"删掉当前选中后界面空白"）：
 *   · 删的不是当前选中 → 选中保持不变；
 *   · 删的是当前选中 → 选同位置的下一条；已经是最后一条 → 选前一条；删光了 → null。
 */
export function removeContour(
    contours: readonly ContourData[],
    contourId: string,
    activeContourId: string | null,
): { contours: ContourData[]; activeContourId: string | null } {
    const index = contours.findIndex((contour) => contour.id === contourId);
    if (index < 0) return { contours: contours as ContourData[], activeContourId };
    const next = contours.filter((contour) => contour.id !== contourId);
    if (activeContourId !== contourId) return { contours: next, activeContourId };
    const fallback = next[Math.min(index, next.length - 1)] ?? null;
    return { contours: next, activeContourId: fallback ? fallback.id : null };
}


/** 一次改多条的标量字段（隐藏 / 锁定）；仍只走标量白名单，几何不在这里改。 */
export function patchContours(contours: readonly ContourData[], ids: readonly string[], patch: ContourPropPatch): ContourData[] {
    let next = contours as ContourData[];
    for (const id of ids) {
        const after = patchContour(next, id, patch);
        next = after;
    }
    return next;
}

/**
 * 一次删多条，并算出删完之后该选中谁。
 * 规则与 removeContour 相同：当前选中还在就保留；否则落到被删段的原位置。
 */
export function removeContours(
    contours: readonly ContourData[],
    ids: readonly string[],
    activeContourId: string | null,
): { contours: ContourData[]; activeContourId: string | null } {
    const drop = new Set(ids);
    if (!drop.size) return { contours: contours as ContourData[], activeContourId };
    const first = contours.findIndex((contour) => drop.has(contour.id));
    const next = contours.filter((contour) => !drop.has(contour.id));
    if (next.length === contours.length) return { contours: contours as ContourData[], activeContourId };
    if (activeContourId && next.some((contour) => contour.id === activeContourId)) {
        return { contours: next, activeContourId };
    }
    const fallback = next[Math.min(Math.max(first, 0), next.length - 1)] ?? null;
    return { contours: next, activeContourId: fallback ? fallback.id : null };
}
