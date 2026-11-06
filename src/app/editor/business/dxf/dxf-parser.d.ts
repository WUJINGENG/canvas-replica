// dxf-parser.d.ts —— 给 business/dxf/dxf-parser.js 补类型
// DXF 文本解析器（照抄原项目）；字段含义见 dxf-parser.js 内注释。

import type { DxfPoints } from "./geometry";

/** 解析出来的 DXF 几何 */
export type DxfGeometry = {
    insunits: number;
    blocks: Record<string, unknown>;
    entities: unknown[];
};

/** 轮廓 → 裁片骨架 */
export type DxfRawPart = {
    points: DxfPoints;
    holes?: Array<{ points: DxfPoints }>;
    pieceName?: string;
    spec?: string;
};

/** 解析 DXF 文本 → 几何 */
export declare function parseDxf(text: string): DxfGeometry;

/** 几何 → 裁片骨架 */
export declare function convertParts(text: string): DxfRawPart[];

/** 是否二进制 DXF */
export declare function isBinaryDxf(text: string): boolean;

/** 把线段接成闭合轮廓 */
export declare function connectElements(segments: Array<{ points: DxfPoints }>, threshold: number): DxfPoints[];

/** 去重轮廓 */
export declare function dedupeContour(pts: DxfPoints): DxfPoints;
