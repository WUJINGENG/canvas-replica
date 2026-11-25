/**
 * contour/export/annotate.ts —— 件内文字标注（源项目 ImageProcessor.tsx:4154-4174 逐条口径）
 *
 *   位置：外轮廓形心，水平居中；首行 y = 形心 + 1.5×字高，逐行下移 1.5×字高
 *   字高：min(物理宽, 物理高) × 0.04（mm）
 *   内容（自上而下）：
 *     ① 物料名称 partName（空则省略）
 *     ② `{片名}: {宽/10}x{高/10} cm`（物理 mm，1 位小数）
 *     ③ `Qty: {件数}`
 *     ④ `Area: {面积} m2` 或 `sq ft`（外轮廓真实面积，不扣孔）
 *   图层 = 该件图层（与轮廓同层）。
 */
import type { ExportShape, Pt } from "./geometry";

export type AreaUnit = "m2" | "ft2";

export const TEXT_HEIGHT_RATIO = 0.04;
export const TEXT_LINE_GAP = 1.5;

export function areaText(areaMm2: number, unit: AreaUnit): string {
    const m2 = areaMm2 / 1e6;
    return unit === "ft2" ? `${(m2 * 10.7639104).toFixed(2)} sq ft` : `${m2.toFixed(2)} m2`;
}

export function annotationLines(
    c: { partName?: string; copyCount?: number; physicalWidth?: number; physicalHeight?: number },
    layerName: string,
    shape: Pick<ExportShape, "areaMm2">,
    unit: AreaUnit,
): string[] {
    const w = Number(c.physicalWidth) || 0;
    const h = Number(c.physicalHeight) || 0;
    const name = String(c.partName ?? "").trim();
    return [
        ...(name ? [name] : []),
        `${layerName}: ${(w / 10).toFixed(1)}x${(h / 10).toFixed(1)} cm`,
        `Qty: ${Math.max(1, Math.round(Number(c.copyCount) || 1))}`,
        `Area: ${areaText(shape.areaMm2, unit)}`,
    ];
}

export function textHeightOf(physW: number, physH: number): number {
    return Math.min(Number(physW) || 0, Number(physH) || 0) * TEXT_HEIGHT_RATIO;
}

/** 每行落点（相对件自身坐标；调用方再加件的平移量）*/
export function annotationPositions(centroid: Pt, height: number, count: number): Pt[] {
    const out: Pt[] = [];
    let y = centroid.y + height * TEXT_LINE_GAP;
    for (let i = 0; i < count; i++) {
        out.push({ x: centroid.x, y });
        y -= height * TEXT_LINE_GAP;
    }
    return out;
}
