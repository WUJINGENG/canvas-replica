// units.d.ts —— 给 business/dxf/units.js 补类型
// 单位换算（mm / cm / 平方米）；字段含义见 units.js 内注释。

/** 尺寸（mm） */
export type DxfSizeMm = { wMm: number; hMm: number };

/** 尺寸串（cm），带镂空时形如 "41*46.5空25*24" */
export declare function formatSizeCm(size: DxfSizeMm, waste?: { wMm: number; hMm: number } | null): string;

/** 面积（平方米） */
export declare function areaM2(wMm: number, hMm: number): number;
