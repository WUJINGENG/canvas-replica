// svg-path.d.ts —— 给 business/dxf/svg-path.js 补类型
// 轮廓 → SVG path；字段含义见 svg-path.js 内注释。

import type { DxfPart } from "./parts";
import type { DxfPoints } from "./geometry";

/** 点集 → SVG path 的 d 属性 */
export declare function toPathAttr(points: DxfPoints, tf?: unknown): string;

/** 缩略图几何（按给定盒子算缩放与留白） */
export declare function thumbGeometry(
    part: DxfPart,
    options?: { box?: number; pad?: number },
): { transform: string; width: number; height: number };
