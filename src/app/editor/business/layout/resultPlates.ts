/**
 * resultPlates.ts —— 从**落库结果**还原板框（板材 N 个 / 条带 1 个 / 容器 N 个）。
 *
 * 唯一实现：排版画布（LayoutStage）画旧结果、导出切割 DXF / 报告（exportNesting）都用它，
 * 所以导出的每张板与画布上看到的是同一套 X 起点与尺寸（★ GB-16 P6 从 LayoutStage 挪出来共用）。
 */
import type { BusinessLayoutParams, BusinessLayoutResult } from "../types";
import type { NestingPlateBox } from "./types";

/** 从落库结果还原板框（板材 N 个 / 条带 1 个 / 容器 N 个）*/
export function platesOfResult(result: BusinessLayoutResult, params: BusinessLayoutParams): NestingPlateBox[] {
    const L = Number(result.costproPlateL) || Number(params.binLength) || 1;
    const H = Number(result.costproPlateW) || Number(params.binWidth) || 1;
    const gap = Number(result.costproGap) || 0;
    const n = Math.max(1, Number(result.costproSheets) || 1);
    /* 条带模式：costproGap=0 且给了 stripLength → 只 1 个框，宽 = 材料长度 */
    if (gap <= 0 && result.costproStripLength) {
        return [{ index: 0, x: 0, w: Math.max(1, result.costproStripLength), h: H }];
    }
    /*
     * 不规则容器：每张皮**自己的**外接框 + **官方 X 起点**（costproSheetOffsets）。
     * 这与 worker 的 buildVirtualStrip 用同一套 offsets，所以轮廓/零件永远对齐
     * （Workspace.tsx:342-347 原文警告：用不同 offsets 会"零件画在 A 皮、统计写 B 皮"）。
     * 拿不到 → 退回统一板尺寸（单容器时等价）。
     */
    const cs = result.costproContainers;
    if (cs && cs.length) {
        const offs = result.costproSheetOffsets;
        let cursor = 0;
        return cs.map((box, i) => {
            const w = Math.max(1, Number(box?.w) || L);
            const h = Math.max(1, Number(box?.h) || H);
            const x = Array.isArray(offs) && Number.isFinite(Number(offs[i])) ? Number(offs[i]) : cursor;
            cursor += w + gap;
            return { index: i, x, w, h };
        });
    }
    /* 矩形板：同样以落库的 X 起点为准（与零件同一套）；旧结果没有 → 等宽并排 */
    const offs = result.costproSheetOffsets;
    const useOffs = Array.isArray(offs) && offs.length === n && offs.every((v) => Number.isFinite(Number(v)));
    return Array.from({ length: n }, (_, i) => ({ index: i, x: useOffs ? Number(offs![i]) : i * (L + gap), w: L, h: H }));
}
