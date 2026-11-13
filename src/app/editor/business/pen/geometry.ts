/**
 * geometry.ts —— 钢笔几何原语（纯函数层 L1）
 *
 * ⚠ 本文件是**纯函数层**：不许 import React / 不许碰 DOM / 不许读 store。
 *    原因：这一层必须能被 node 断言覆盖（见 scripts/assert-pen.mjs --layer=geometry）。
 *
 * 来源：研森智能画布构建产物 `board.js`（反编译），每个函数的源码行号写在注释里。
 *   board.js 位置：C:\Users\17833\Desktop\0001\design-spec\_decompiled\board.js
 *   原始产物：_raw\js\infinite-board-tools-DjEmqG8m.js（4.57MB / 1879 行）
 *
 * 搬迁原则：**行为等价**。变量名按我们项目的命名习惯重写（源码里是压缩名 t/e/n/r），
 *          数学与阈值一字不改，断言里带源码行号。
 */

/** 点坐标（画布坐标或局部坐标，由调用方约定） */
export type Vec2 = { x: number; y: number };

/** 路径命令：与研森 `_pathContent` 完全同构 */
export type PathCommand =
    | { command: "move-to"; params: Vec2 }
    | { command: "line-to"; params: Vec2 }
    | { command: "curve-to"; params: { x: number; y: number; c1x: number; c1y: number; c2x: number; c2y: number } };

/** 锚点：局部坐标 + 两侧控制柄（相对锚点）*/
export type Anchor = {
    x: number;
    y: number;
    cpIn?: Vec2;
    cpOut?: Vec2;
};

/** 默认容差（源码 L20560 Q5 默认 1e-8）*/
export const EPS = 1e-8;

/** 柄非零容差（源码 L26560 m1 用的 du = 1e-6）*/
export const HANDLE_EPS = 1e-6;

export {};
