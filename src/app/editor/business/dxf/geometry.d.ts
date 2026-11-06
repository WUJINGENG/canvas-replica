// geometry.d.ts —— 给 business/dxf/geometry.js 补类型
// 为什么要有：geometry.js 是纯 JS（照抄源项目，保证行为一致），TS 侧 import 需要知道签名。
// 规则：只声明**实际用到的导出**，不做过度建模；字段含义见 geometry.js 内注释。

/** 轮廓点集（mm）：每个点是 [x, y] */
export type DxfPoints = Array<[number, number]>;

/** 包围盒 */
export type DxfBBox = { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number; cx: number; cy: number };

/** 点是否在多边形内（winding number / nonzero 规则） */
export declare function pointInPolygon(point: [number, number], poly: DxfPoints): boolean;

/** 点集的包围盒 */
export declare function bboxOfPoints(pts: DxfPoints): DxfBBox;

/** 轮廓包含关系（判断孔在谁里面） */
export declare function buildContainment(contours: DxfPoints[]): number[];
