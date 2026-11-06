// waste-rect.d.ts —— 给 business/dxf/waste-rect.js 补类型
// 板材利用率计算（把裁片排进板材）；字段含义见 waste-rect.js 内注释。

import type { DxfPart } from "./parts";

export declare function computeWasteForParts(
    parts: DxfPart[],
    options?: {
        onProgress?: (done: number, total: number) => void;
        chunk?: number;
        gridCap?: number;
        minAreaCm2?: number;
    },
): { wMm: number; hMm: number; bbox: { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number; cx: number; cy: number }; holeCount: number };
