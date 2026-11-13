/**
 * geometry.ts —— 钢笔几何（层 L1，纯函数）
 *
 * ⚠ 纯函数层：不许 import React / 不许碰 DOM / 不许读 store。
 *
 * ══════════════ 这个文件的定位 ══════════════
 *
 * 它是**适配层 + 补充层**，不是第二套实现。
 *
 * ★2026-11-13 更正（重要，写到这里才发现）：
 *   项目里早就有 `contour/algo/pathModel.ts`（457 行，纯函数，同样源自研森 board.js），
 *   它已经提供了：Vec2 / PenAnchor / PathCommand 类型、hasHandle、isCoincident、
 *   KAPPA、anchorsToCommands、commandsToPathD、commandsToAnchors、translateCommands。
 *   我起初在本文件把这些又实现了一遍 —— 那是"同一件事两个 owner"，必然分叉
 *   （本项目在 table.rows / rowCards 上已经吃过这个亏）。
 *   现已改为：**命令流相关的逻辑全部复用 pathModel**，本文件只做两件事：
 *     ① 类型适配（我们的 Anchor ↔ pathModel 的 PenAnchor）
 *     ② 补 pathModel 没有的几何能力（包围盒、几个判定）
 *
 * ══════════════ 为什么需要类型适配 ══════════════
 *
 * 三种锚点类型，形态不同但语义相通：
 *   · `BezierPoint`（bezier-utils，ContourData.points 用）：cpIn/cpOut **可选** + type 字段
 *   · `PenAnchor`（pathModel，构建命令流用）：cpIn/cpOut **必填**（无柄时 {0,0}）+ smooth 字段
 *   · 本文件 `Anchor`：cpIn/cpOut **可选**（与源码 `_penPoints` 一致，L211293-211304）
 *     + 两个锐角标志 `_breakCpOut` / `_skipCpIn`（源码 L180004-180005）
 *
 * 本文件选"可选"形态，因为源码就是可选、且与 ContourData.points 最接近。
 * 调 pathModel 的命令流函数时用 `toPenAnchors()` 现场转换，不复制逻辑。
 *
 * ══════════════ 已知偏离（项目既有实现 vs 源码，沿用不擅改）══════════════
 *
 * pathModel.commandsToPathD 与源码有两处不同：
 *   ① 源码 L21556 用 `toFixed(2)`；pathModel 原样输出（全精度）
 *   ② 源码 L21566 闭合时要求 `parts.length > 1` 才加 Z；pathModel 无条件加
 * 灌用项目既有行为：它是渲染层（contour/render.ts）正在用的实现，改它会动现有输出。
 * 这两处对钢笔无实际影响（钢笔以 `_pathContent` 为主数据源，pathD 字符串仅调试/兜底）。
 * 若以后要严格对齐源码，**改 pathModel 一处**即可，别在这里再写一份。
 */

import {
    type PathCommand as PathCommandModel,
    type PenAnchor,
    type Vec2 as Vec2Model,
    COINCIDENCE_EPS,
    HANDLE_EPS,
    KAPPA,
    anchorsToCommands as modelAnchorsToCommands,
    commandsToAnchors as modelCommandsToAnchors,
    commandsToPathD as modelCommandsToPathD,
    hasHandle as modelHasHandle,
    isCoincident as modelIsCoincident,
    translateCommands as modelTranslateCommands,
} from "../contour/algo/pathModel";

/** 点坐标 */
export type Vec2 = Vec2Model;

/** 路径命令（复用 pathModel 的类型，不是第二套）*/
export type PathCommand = PathCommandModel;

/**
 * 锚点：位置 + 两侧控制柄（柄是**相对锚点**的偏移量；无柄时缺省）。
 *
 * ⚠ 与 pathModel.PenAnchor 的区别：这里 cpIn/cpOut **可选**（源码 `_penPoints` 就是可选），
 *   调 pathModel 的命令流函数时用 `toPenAnchors()` 转换。
 */
export type Anchor = {
    x: number;
    y: number;
    cpIn?: Vec2;
    cpOut?: Vec2;
    /** 拖手柄时不写 cpOut（转锐角用）。源码 L180004 */
    _breakCpOut?: boolean;
    /** 拖手柄时不写 cpIn（断开联动）。源码 L180005 */
    _skipCpIn?: boolean;
};

/** 零判定默认容差（源码 Q5 的 1e-8）*/
export const EPS = COINCIDENCE_EPS;

/** 柄"有内容"的容差（源码 m1 的 1e-6）*/
export { HANDLE_EPS, KAPPA };

/* ══════════════ 一、直接复用 pathModel 的（无包装）══════════════ */

/** 柄是否有效（容差 1e-6，容忍空值）。源码 m1 L26560 */
export const hasHandle = modelHasHandle;

/** 两点是否重合（1e-8）。源码 zc L20557 */
export const isCoincident = modelIsCoincident;

/** 命令流平移（c1/c2 一起偏移）。源码 k0 L20945 */
export const translateCommands = modelTranslateCommands;

/** 命令流 → path d。源码 cs L21548 */
export const commandsToPathD = modelCommandsToPathD;

/* ══════════════ 二、类型适配 ══════════════ */

/**
 * 可选柄的 Anchor → pathModel 必填柄的 PenAnchor。
 *
 * 只做形态转换，**不做任何几何判断**：缺的柄填 {0,0}，
 * pathModel 内部的 `hasHandle({0,0})` 会判为"无柄"，行为与可选形态一致。
 *
 * smooth 字段：两柄都有内容且方向相反 → 平滑；否则尖角。
 * （与 land.ts 的初始平滑标记同一判据，源码 L211339）
 */
export function toPenAnchors(anchors: Anchor[]): PenAnchor[] {
    return anchors.map((a) => {
        const cpIn = a.cpIn ? { x: a.cpIn.x, y: a.cpIn.y } : { x: 0, y: 0 };
        const cpOut = a.cpOut ? { x: a.cpOut.x, y: a.cpOut.y } : { x: 0, y: 0 };
        const smooth =
            modelHasHandle(cpOut) &&
            modelHasHandle(cpIn) &&
            Math.abs(cpIn.x + cpOut.x) < 0.5 &&
            Math.abs(cpIn.y + cpOut.y) < 0.5;
        return { x: a.x, y: a.y, cpIn, cpOut, smooth };
    });
}

/**
 * PenAnchor → 可选柄的 Anchor。
 * 零柄还原成 undefined，保持"无柄"的语义（源码 `_penPoints` 无柄就是 undefined）。
 */
export function fromPenAnchors(anchors: PenAnchor[]): Anchor[] {
    return anchors.map((a) => {
        const out: Anchor = { x: a.x, y: a.y };
        if (modelHasHandle(a.cpIn)) out.cpIn = { x: a.cpIn.x, y: a.cpIn.y };
        if (modelHasHandle(a.cpOut)) out.cpOut = { x: a.cpOut.x, y: a.cpOut.y };
        return out;
    });
}

/* ══════════════ 三、命令流 ⇄ 锚点（复用 pathModel + 适配）══════════════ */

/**
 * 锚点 → 命令流。
 * 逻辑在 pathModel.anchorsToCommands（源码 ko L21127），这里只做类型适配。
 */
export function anchorsToCommands(anchors: Anchor[], closed = false): PathCommand[] {
    if (anchors.length === 0) return [];
    return modelAnchorsToCommands(toPenAnchors(anchors), closed);
}

/**
 * 命令流 → 锚点。
 * 逻辑在 pathModel.commandsToAnchors（源码 aX L20985，含多子路径归并），这里只做类型适配。
 */
export function commandsToAnchors(commands: PathCommand[]): Anchor[] {
    if (commands.length === 0) return [];
    return fromPenAnchors(modelCommandsToAnchors(commands));
}

/* ══════════════ 四、本文件新增的能力 ══════════════ */

/**
 * 向量是否为零（两轴都 < eps）。
 * 源码：L20560 `function Q5(t, e = 1e-8)`
 *
 * ⚠ 与 `isZeroHandle` 不同：本函数**不容忍空值**（源码也是）；
 *   判"柄是否存在"要用 `hasHandle`（容差 1e-6，不是 1e-8）。
 */
export function isZeroVector(v: Vec2, eps: number = EPS): boolean {
    return Math.abs(v.x) < eps && Math.abs(v.y) < eps;
}

/**
 * 柄是否"归零"。
 * 源码：L93809 `N0`（空值返回 **true**，L93813 的兜底）
 *
 * ★空值返回 true 很关键：渲染时用 `cpIn && !N0(cpIn)` 判要不要画柄；
 *   若空值返回 false，会画出零长度柄。
 */
export function isZeroHandle(v: Vec2 | null | undefined): boolean {
    if (v) return Math.abs(v.x) < EPS && Math.abs(v.y) < EPS;
    return true;
}

/**
 * path d 字符串是否闭合（结尾是 Z）。
 * 源码：L26561 `Qz = (brushPath) => /z\s*$/i.test(...)`
 */
export function pathDIsClosed(d: string | null | undefined): boolean {
    return /z\s*$/i.test((d || "").trim());
}

/**
 * 取命令终点。
 * 源码：L20594 `Kr({ params })`
 */
export function endpointOf(cmd: PathCommand): Vec2 {
    return { x: cmd.params.x, y: cmd.params.y };
}

/** 造 move-to。源码 L20563 `bo`（pathModel 内联，这里提成构造器供圆角/状态机用）*/
export function moveTo(p: Vec2): PathCommand {
    return { command: "move-to", params: { x: p.x, y: p.y } };
}

/** 造 line-to。源码 L20572 `fs` */
export function lineTo(p: Vec2): PathCommand {
    return { command: "line-to", params: { x: p.x, y: p.y } };
}

/** 造 curve-to（终点、c1、c2）。源码 L20581 `Os` */
export function curveTo(p: Vec2, c1: Vec2, c2: Vec2): PathCommand {
    return { command: "curve-to", params: { x: p.x, y: p.y, c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y } };
}

/** 贝塞尔采样份数（源码 L62236 `for (let p = 1; p < 20; p++)`）*/
const BEZIER_SAMPLES = 20;

/** 三次贝塞尔单轴取值（源码 L62239-62240 内联公式）*/
function cubicAt(p0: number, c1: number, c2: number, p3: number, t: number): number {
    const m = 1 - t;
    return m * m * m * p0 + 3 * m * m * t * c1 + 3 * m * t * t * c2 + t * t * t * p3;
}

/**
 * 锚点数组的真实包围盒。
 * 源码：L62217 `Pg`
 *
 * ⚠ **必须按贝塞尔采样求，不能只取控制点**：控制点在外侧，直接取会让盒子偏大
 *   （源码 L62236-62248 就是采样）。断言里有专门一条盯这点。
 */
export function bboxOfAnchors(points: Anchor[]): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);

        if (i < points.length - 1) {
            const a = points[i];
            const b = points[i + 1];
            if (a.cpOut && b.cpIn) {
                const c1x = a.x + a.cpOut.x;
                const c1y = a.y + a.cpOut.y;
                const c2x = b.x + b.cpIn.x;
                const c2y = b.y + b.cpIn.y;
                for (let s = 1; s < BEZIER_SAMPLES; s += 1) {
                    const t = s / BEZIER_SAMPLES;
                    const x = cubicAt(a.x, c1x, c2x, b.x, t);
                    const y = cubicAt(a.y, c1y, c2y, b.y, t);
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
    }

    return { minX, minY, maxX, maxY };
}

/**
 * 命令流的真实包围盒（同样按曲线采样）。
 * 源码：L20887 `Wc`
 */
export function bboxOfCommands(
    commands: PathCommand[],
): { minX: number; minY: number; maxX: number; maxY: number } | null {
    if (commands.length === 0) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let prev: Vec2 | null = null;

    const include = (x: number, y: number) => {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    };

    for (const cmd of commands) {
        const end = endpointOf(cmd);
        if (cmd.command === "curve-to" && prev) {
            const { c1x, c1y, c2x, c2y, x, y } = cmd.params;
            for (let s = 0; s <= BEZIER_SAMPLES; s += 1) {
                const t = s / BEZIER_SAMPLES;
                include(cubicAt(prev.x, c1x, c2x, x, t), cubicAt(prev.y, c1y, c2y, y, t));
            }
        } else {
            include(end.x, end.y);
        }
        prev = end;
    }

    return { minX, minY, maxX, maxY };
}
