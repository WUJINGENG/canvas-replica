// view-math.d.ts —— 给 business/dxf/view-math.js 补类型
// 矢量画布的缩放/平移数学；字段含义见 view-math.js 内注释。

import type { DxfBBox } from "./geometry";

/** 视图状态 */
export type DxfView = { x: number; y: number; z: number };

/** 恒等视图 */
export declare const IDENTITY: DxfView;

/** 按包围盒适配 */
export declare function fitBBox(bounds: DxfBBox): DxfView;

/** 按像素平移 */
export declare function panByPixels(view: DxfView, dxPx: number, dyPx: number): DxfView;

/** 以某点为锚缩放 */
export declare function zoomAtPoint(
    view: DxfView,
    px: number,
    py: number,
    factor: number,
    options?: { minZ?: number; maxZ?: number },
): DxfView;

/** 居中到某个数据点 */
export declare function centerOnDataPoint(view: DxfView, viewBox: DxfBBox, rect: { width: number; height: number }, x: number, y: number): DxfView;
