// parts.d.ts —— 给 lib/dxf/parts.js（照抄自原项目）补类型
// 为什么要有这个文件：parts.js 是纯 JS（照抄原项目，保证行为一致），TS 侧 import 需要知道签名。
// 规则：只声明**我们真正用到的导出**，不做过度建模；字段含义见 parts.js 内注释。

export type DxfPreset = {
    /** 类别（从文件名推断，可能为空） */
    category: string;
    /** 名称（从文件名推断，可能为空） */
    name: string;
};

export type DxfPartWaste = {
    wMm: number;
    hMm: number;
    bbox: { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number; cx: number; cy: number };
    holeCount: number;
};

export type DxfPart = {
    /** 轮廓序号（本轮内部坐标，预览/高亮用） */
    id: number;
    /** 子部件名称（来自 DXF 里 `Piece Name:` 字段） */
    pieceName: string;
    /** 工艺列：位置标注（Annotation）或材料标记 */
    spec: string;
    wMm: number;
    hMm: number;
    /** 外形尺寸串（cm），带镂空时形如 "41*46.5空25*24" */
    sizeCm: string;
    areaM2: number;
    qty: number;
    /** 最大内孔；null = 没有镂空 */
    waste: DxfPartWaste | null;
    holes: Array<{ points: Array<[number, number]>; bbox: DxfPartWaste["bbox"] }>;
    /** 外轮廓点（mm）：每个点是 [x, y] 二元组 */
    points: Array<[number, number]>;
    bbox: DxfPartWaste["bbox"];
    areaMm2: number;
    /**
     * 几何**内容身份**（12 位十六进制短哈希，来自原项目 pieceId.js）：
     * 只由几何（包围盒/面积/轮廓点/内孔）决定，与解析顺序、片名都无关。
     * 解析器升级/图纸重导出后，同一片几何得到的仍是同一个 pieceId —— 下游节点靠它认片。
     */
    pieceId?: string;
    /** 同一文件里几何完全相同的重复片：第 1 片 = 1，第 2 片起递增（避免互相顶掉） */
    pieceOccurrence?: number;
};

export type DxfParseStats = {
    contourCount: number;
    namedCount: number;
    specCount: number;
    holeCount: number;
    rawContourCount: number;
};

export type DxfPartsResult = {
    fileName: string;
    source: string;
    insunits: number;
    unitScaleToMM: number;
    preset: DxfPreset;
    parts: DxfPart[];
    parserVersion: string;
    orphanTextCount: number;
    droppedCount: number;
    stats: DxfParseStats;
};

export declare function parseDxfToParts(
    input: Uint8Array | ArrayBuffer | string,
    options?: { fileName?: string; minAreaMm2?: number },
): DxfPartsResult;

export declare const PARSER_VERSION: string;
