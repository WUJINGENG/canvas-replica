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
 *   KAPPA、anchorsToCommands、commandsToPathD（命令流 → 锚点 / 平移 / 包围盒随局部坐标落库一起删了，2026-11-26）。
 *   我起初在本文件把这些又实现了一遍 —— 那是"同一件事两个 owner"，必然分叉
 *   （本项目在 table.rows / rowCards 上已经吃过这个亏）。
 *   现已改为：**命令流相关的逻辑全部复用 pathModel**，本文件只做两件事：
 *     ① 类型适配（我们的 Anchor ↔ pathModel 的 PenAnchor）
 *     ② 补 pathModel 没有的几何能力（几个判定 + 路径编辑内核）
 *
 * ══════════════ 为什么需要类型适配 ══════════════
 *
 * 三种锚点类型，形态不同但语义相通：
 *   · `BezierPoint`（bezier-utils，ContourData.points 用）：cpIn/cpOut **可选** + type 字段
 *   · `PenAnchor`（pathModel，构建命令流用）：cpIn/cpOut **必填**（无柄时 {0,0}）+ smooth 字段
 *   · 本文件 `Anchor`：cpIn/cpOut **可选**（与源码 `_penPoints` 一致，L211293-211304）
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
    commandsToPathD as modelCommandsToPathD,
    hasHandle as modelHasHandle,
    isCoincident as modelIsCoincident,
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
    /**
     * 显式平滑标记（编辑已有轮廓时由 ContourData.points[].type 带进来）。
     * 有它就以它为准（平滑 = 两柄共线联动，长度各自保留，同 bezier-utils.constrainHandles）；
     * 没有（绘制态的草稿点）才按几何判（两柄等长反向）。
     */
    smooth?: boolean;
};

/** 零判定默认容差（源码 Q5 的 1e-8）*/
export const EPS = COINCIDENCE_EPS;

/** 柄"有内容"的容差（源码 m1 的 1e-6）*/
export { HANDLE_EPS, KAPPA };

/** 平滑判定：两柄反向的容差（源码 L211339 `|cpOut.x+cpIn.x|<0.5 && |cpOut.y+cpIn.y|<0.5`）*/
export const SMOOTH_SUM_EPS = 0.5;

/**
 * 一个锚点算不算"平滑点"（两柄都有内容、方向相反、长度相当）。
 * 源码 L211339。★全项目唯一判据：toPenAnchors / land.initialSmoothFlags / 编辑态都调它。
 */
export function isSmoothAnchor(a: Anchor): boolean {
    if (!modelHasHandle(a.cpOut) || !modelHasHandle(a.cpIn)) return false;
    if (a.smooth !== undefined) return a.smooth;
    return Math.abs(a.cpIn!.x + a.cpOut!.x) < SMOOTH_SUM_EPS && Math.abs(a.cpIn!.y + a.cpOut!.y) < SMOOTH_SUM_EPS;
}

/**
 * 一个锚点的落库平滑标记：有显式标记用它，没有按几何判。
 * 新建（land / commitPenContour）与编辑回写共用这一个口径。
 */
export function smoothFlagOf(a: Anchor): boolean {
    return a.smooth ?? isSmoothAnchor(a);
}

/** 改了点的类型：带显式标记的点同步改标记；没有标记（绘制草稿）保持不写，由几何判 */
export function withSmooth(a: Anchor, smooth: boolean): Anchor {
    return a.smooth === undefined ? a : { ...a, smooth };
}

/* ══════════════ 一、直接复用 pathModel 的（无包装）══════════════ */

/** 柄是否有效（容差 1e-6，容忍空值）。源码 m1 L26560 */
export const hasHandle = modelHasHandle;

/** 两点是否重合（1e-8）。源码 zc L20557 */
export const isCoincident = modelIsCoincident;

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
        return { x: a.x, y: a.y, cpIn, cpOut, smooth: isSmoothAnchor(a) };
    });
}

/* ══════════════ 三、锚点 → 命令流（复用 pathModel + 适配）══════════════ */

/**
 * 锚点 → 命令流。
 * 逻辑在 pathModel.anchorsToCommands（源码 ko L21127），这里只做类型适配。
 */
export function anchorsToCommands(anchors: Anchor[], closed = false): PathCommand[] {
    if (anchors.length === 0) return [];
    return modelAnchorsToCommands(toPenAnchors(anchors), closed);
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

/** 三次贝塞尔单轴取值（源码 L62239-62240 内联公式）*/
function cubicAt(p0: number, c1: number, c2: number, p3: number, t: number): number {
    const m = 1 - t;
    return m * m * m * p0 + 3 * m * m * t * c1 + 3 * m * t * t * c2 + t * t * t * p3;
}

/* ══════════════ 五、路径编辑（编辑态的几何内核）══════════════
 *
 * 来源：源项目 CostPro-AI `src/contourforge/pen/contourOps.ts`
 *   insertAnchorOnSegment（L168，de Casteljau 分割）/ removeAnchorAt（L226）/ setAnchorType（L253）
 * 移植成本项目 Anchor 形态（柄可选、相对锚点）。★编辑态的几何只在这里，
 * 状态机（draft.ts）与命中测试（hitTest.ts）都调这里，不各写一份。
 *
 * 约定：segment i = 从 points[i] 到 points[(i+1) % n]；闭合路径多一段"末点→首点"。
 */

/** 路径至少要几个锚点（开放 2 / 闭合 3）—— 删点时低于它就拒绝 */
export function minAnchors(closed: boolean): number {
    return closed ? 3 : 2;
}

/** 段数 */
export function segmentCount(pointCount: number, closed: boolean): number {
    if (pointCount < 2) return 0;
    return closed ? pointCount : pointCount - 1;
}

/** 某段的四个贝塞尔控制点（缺柄 = 控制点落在锚点上，与 anchorsToCommands 的渲染口径一致）*/
export function segmentBezier(points: Anchor[], seg: number): { p0: Vec2; c1: Vec2; c2: Vec2; p3: Vec2 } {
    const n = points.length;
    const a = points[seg];
    const b = points[(seg + 1) % n];
    return {
        p0: { x: a.x, y: a.y },
        c1: hasHandle(a.cpOut) ? { x: a.x + a.cpOut!.x, y: a.y + a.cpOut!.y } : { x: a.x, y: a.y },
        c2: hasHandle(b.cpIn) ? { x: b.x + b.cpIn!.x, y: b.y + b.cpIn!.y } : { x: b.x, y: b.y },
        p3: { x: b.x, y: b.y },
    };
}

/** 这一段是不是直线（两端都没有朝向这段的柄）*/
export function isLineSegment(points: Anchor[], seg: number): boolean {
    const n = points.length;
    return !hasHandle(points[seg].cpOut) && !hasHandle(points[(seg + 1) % n].cpIn);
}

/**
 * 段上参数 t 处的点。
 * ★直线段的 t 是**线性**参数（按长度比例），曲线段是贝塞尔参数 ——
 *   nearestOnSegment / insertAnchorOnSegment 都按同一口径，插点就落在鼠标投影处。
 */
export function pointOnSegment(points: Anchor[], seg: number, t: number): Vec2 {
    const { p0, c1, c2, p3 } = segmentBezier(points, seg);
    if (isLineSegment(points, seg)) return lerp(p0, p3, t);
    return { x: cubicAt(p0.x, c1.x, c2.x, p3.x, t), y: cubicAt(p0.y, c1.y, c2.y, p3.y, t) };
}

/** 段上离 at 最近的点（先粗采样，再在最近区间里细分两轮；零长度段也安全）*/
export function nearestOnSegment(points: Anchor[], seg: number, at: Vec2): { t: number; dist: number; point: Vec2 } {
    /* 直线段（两端都没柄）：精确投影。自动提取的轮廓几乎全是直线段，几百上千段也不卡 */
    if (isLineSegment(points, seg)) {
        const { p0, p3 } = segmentBezier(points, seg);
        const dx = p3.x - p0.x;
        const dy = p3.y - p0.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 < EPS ? 0 : Math.max(0, Math.min(1, ((at.x - p0.x) * dx + (at.y - p0.y) * dy) / len2));
        const point = { x: p0.x + dx * t, y: p0.y + dy * t };
        return { t, dist: Math.hypot(point.x - at.x, point.y - at.y), point };
    }
    const COARSE = 32;
    let bestT = 0;
    let bestD = Infinity;
    const probe = (t: number) => {
        const p = pointOnSegment(points, seg, t);
        const d = Math.hypot(p.x - at.x, p.y - at.y);
        if (d < bestD) {
            bestD = d;
            bestT = t;
        }
    };
    for (let s = 0; s <= COARSE; s += 1) probe(s / COARSE);
    let span = 1 / COARSE;
    for (let round = 0; round < 3; round += 1) {
        const center = bestT;
        for (let s = -8; s <= 8; s += 1) probe(Math.min(1, Math.max(0, center + (s / 8) * span)));
        span /= 8;
    }
    return { t: bestT, dist: bestD, point: pointOnSegment(points, seg, bestT) };
}

function lerp(p: Vec2, q: Vec2, u: number): Vec2 {
    return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u };
}

/**
 * 在第 seg 段的参数 t 处插入锚点，**曲线形状不变**（de Casteljau 分割）。
 * 源项目 contourOps.ts L168：
 *   左半段 P0→Q0→R0→S，右半段 S→R1→Q2→P3
 *   P0.cpOut = Q0-P0；S.cpIn = R0-S；S.cpOut = R1-S；P3.cpIn = Q2-P3
 * 直线段（两端都没柄）插入的是无柄点：直线仍是直线，不凭空造柄。
 * 原锚点只在**本来就有**那一侧柄时才改写它。
 */
export function insertAnchorOnSegment(points: Anchor[], seg: number, t: number): Anchor[] {
    const n = points.length;
    if (n < 2 || seg < 0 || seg >= n) return points;
    const tt = Math.max(0, Math.min(1, t));
    const ia = seg;
    const ib = (seg + 1) % n;
    const a = points[ia];
    const b = points[ib];
    const { p0, c1, c2, p3 } = segmentBezier(points, seg);
    if (isLineSegment(points, seg)) {
        /* 直线段：按线性 t 插一个尖角点（与 nearestOnSegment 同口径），直线仍是直线，不凭空造柄 */
        const m = lerp(p0, p3, tt);
        const next = points.map((p) => ({ ...p }));
        next.splice(ia + 1, 0, { x: m.x, y: m.y, ...(a.smooth !== undefined ? { smooth: false } : {}) });
        return next;
    }
    const q0 = lerp(p0, c1, tt);
    const q1 = lerp(c1, c2, tt);
    const q2 = lerp(c2, p3, tt);
    const r0 = lerp(q0, q1, tt);
    const r1 = lerp(q1, q2, tt);
    const s = lerp(r0, r1, tt);

    /* 曲线上插的点两柄共线 → 平滑点（显式标记：长度不等也要联动）*/
    const mid: Anchor = { x: s.x, y: s.y, cpIn: { x: r0.x - s.x, y: r0.y - s.y }, cpOut: { x: r1.x - s.x, y: r1.y - s.y }, smooth: true };
    const next = points.map((p) => ({ ...p }));
    if (hasHandle(a.cpOut)) next[ia] = { ...next[ia], cpOut: { x: q0.x - a.x, y: q0.y - a.y } };
    if (hasHandle(b.cpIn)) next[ib] = { ...next[ib], cpIn: { x: q2.x - b.x, y: q2.y - b.y } };
    next.splice(ia + 1, 0, mid);
    return next;
}

/**
 * 删除一组锚点（相邻点的柄原样保留）。
 * 剩余点数低于 minAnchors(closed) → 返回 null（由上层提示"再删就不成路径了"，不偷偷删光）。
 */
export function removeAnchors(points: Anchor[], closed: boolean, indices: Iterable<number>): Anchor[] | null {
    const drop = new Set(indices);
    const next = points.filter((_, i) => !drop.has(i)).map((p) => ({ ...p }));
    if (next.length === points.length) return points;
    return next.length >= minAnchors(closed) ? next : null;
}

/** 整体平移一组锚点（柄是相对量，跟着走）*/
export function translateAnchors(points: Anchor[], indices: Iterable<number>, dx: number, dy: number): Anchor[] {
    const move = new Set(indices);
    return points.map((p, i) => (move.has(i) ? { ...p, x: p.x + dx, y: p.y + dy } : { ...p }));
}

/**
 * 尖角 ⇄ 平滑 切换（双击锚点）。源项目 setAnchorType（contourOps.ts L253）同语义：
 *   · 平滑点 → 尖角：去掉两侧柄
 *   · 尖角（无柄或断开的柄）→ 平滑：沿"前一点→后一点"方向生成一对对称柄，
 *     长度 = 到较近邻点距离的 1/3（开放路径端点只有一个邻点，就沿那一段）
 *   · 没有邻点或邻点重合（退化）→ 原样返回
 */

export function toggleAnchorSmooth(points: Anchor[], closed: boolean, index: number): Anchor[] {
    const n = points.length;
    const p = points[index];
    if (!p) return points;
    const next = points.map((q) => ({ ...q }));
    if (isSmoothAnchor(p)) {
        next[index] = withSmooth({ x: p.x, y: p.y, ...(p.smooth !== undefined ? { smooth: p.smooth } : {}) }, false);
        return next;
    }
    const prev = index > 0 ? points[index - 1] : closed && n > 2 ? points[n - 1] : null;
    const after = index < n - 1 ? points[index + 1] : closed && n > 2 ? points[0] : null;
    const from = prev ?? p;
    const to = after ?? p;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dirLen = Math.hypot(dx, dy);
    const dists = [prev, after].filter((q): q is Anchor => !!q).map((q) => Math.hypot(q.x - p.x, q.y - p.y));
    const len = dists.length ? Math.min(...dists) / 3 : 0;
    if (dirLen < EPS || len < EPS) return points;
    const ux = dx / dirLen;
    const uy = dy / dirLen;
    next[index] = withSmooth(
        { x: p.x, y: p.y, cpIn: { x: -ux * len, y: -uy * len }, cpOut: { x: ux * len, y: uy * len }, ...(p.smooth !== undefined ? { smooth: p.smooth } : {}) },
        true,
    );
    return next;
}
