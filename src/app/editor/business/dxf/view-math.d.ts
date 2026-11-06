// view-math.d.ts —— 给 business/dxf/view-math.js（照抄参考实现 viewMath.js）补类型
//
// ⚠ 修正记录（2026-11-06）：早先这里把视图写成了 `{ x, y, z }` —— 那是 **viewBox** 的形状。
//   实际实现（view-math.js L41）是 `{ tx, ty, z }`：tx/ty 是**屏幕像素**平移，z 是缩放倍数。
//   渲染用 CSS：`transform: translate(tx px, ty px) scale(z)`，`transform-origin: 0 0`。

import type { DxfBBox } from "./geometry.js";

/** 视图状态：像素平移 + 缩放倍数 */
export type DxfView = {
    /** 平移 x（屏幕像素） */
    tx: number;
    /** 平移 y（屏幕像素） */
    ty: number;
    /** 缩放倍数 */
    z: number;
};

/** SVG viewBox（数据坐标，单位 mm，y 已翻转） */
export type DxfViewBox = { x: number; y: number; w: number; h: number };

/** 恒等视图（原样，不缩放不平移） */
export declare const IDENTITY: DxfView;

/** 按包围盒算「整图」那一帧的 viewBox（留 4% 边，y 取负） */
export declare function fitBBox(bounds: DxfBBox): DxfViewBox;

/** 按像素平移 */
export declare function panByPixels(view: DxfView, dxPx: number, dyPx: number): DxfView;

/** 以画布内某点为中心缩放（保持该点下的图点不动）；默认范围 0.2×~80× */
export declare function zoomAtPoint(
    view: DxfView,
    px: number,
    py: number,
    factor: number,
    options?: { minZ?: number; maxZ?: number },
): DxfView;

/** 把某个数据点移到画布中央（保持当前缩放） */
export declare function centerOnDataPoint(
    view: DxfView,
    viewBox: DxfViewBox,
    rect: { width: number; height: number },
    x: number,
    y: number,
): DxfView;
