/**
 * shapes.ts —— 形状几何（层 L4）
 *
 * 来源：board.js
 *   va  形状分派（9 种）        L29349
 *   P0  弧形（ellipse 扇形/环） L29377
 *   ret 多边形（带圆角）        L29652
 *   iet 星形（带圆角）          L29693
 *   O0  正多边形顶点            L29432
 *   Nu  星形顶点                L29470
 *   Att 圆角矩形                L26743
 *   buildShapeLayer 形状落库   InfiniteBoardPage L10834
 *
 * ★ 9 种形状是源码实证结果（最初统计的 6 种不全）：
 *   rect / ellipse / line / triangle / polygon / star / bubble / arrow-left / arrow-right
 */

/** 9 种形状类型（顺序与源码 dispatch 一致）*/
export const SHAPE_TYPES = [
    "rect",
    "ellipse",
    "line",
    "triangle",
    "polygon",
    "star",
    "bubble",
    "arrow-left",
    "arrow-right",
] as const;

export type ShapeType = (typeof SHAPE_TYPES)[number];

export {};
