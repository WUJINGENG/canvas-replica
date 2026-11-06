// waste-rect.d.ts —— 给 business/dxf/waste-rect.js（照抄自原项目 wasteRect.js）补类型
//
// ⚠ 修正记录（2026-11-06）：早先这里把 `computeWasteForParts` 的返回类型写成了
//   「同步对象」—— 那是 `computeWasteRect`（单片，内部函数）的形状，不是这个导出的。
//   实际实现（waste-rect.js L76-89）是 async 且返回 Map，类型已按实现改正。

import type { DxfPart } from "./parts.js";

/**
 * 单片裁片的空余矩形（在裁片包围盒内，找出「不落在裁片材料上」的最大矩形区域）。
 * 语义见 waste-rect.js 头注释：会写进尺寸串的「空」段，parser 解析、processor 按负数量扣减。
 */
export type DxfWasteRect = {
    /** 空余宽度（mm） */
    wMm: number;
    /** 空余高度（mm） */
    hMm: number;
    /** 空余矩形在数据坐标里的左上角 x（mm） */
    xMm: number;
    /** 空余矩形在数据坐标里的左上角 y（mm） */
    yMm: number;
    /** 面积（cm²）；小于 minAreaCm2 的不会返回 */
    areaCm2: number;
    /** 来源标记，固定 "waste" */
    source: "waste";
    /** 该裁片的内孔数量（给界面显示用） */
    holeCount: number;
};

/**
 * 批量计算空余矩形（**按需**功能，不会在导入时自动跑）。
 * @returns partId → 空余矩形；null = 该片没有达到阈值的空余
 */
export declare function computeWasteForParts(
    parts: DxfPart[],
    options?: {
        onProgress?: (done: number, total: number) => void;
        chunk?: number;
        /** 网格上限（默认 110；Deepnest 原值 300，纯 JS 点测试太慢） */
        gridCap?: number;
        /** 小于该面积（cm²）不返回，默认 5（与 Deepnest 的 Min Empty Area 默认值一致） */
        minAreaCm2?: number;
    },
): Promise<Map<number | string, DxfWasteRect | null>>;
