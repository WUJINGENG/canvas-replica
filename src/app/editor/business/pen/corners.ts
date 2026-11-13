/**
 * corners.ts —— 圆角与渲染优先级（层 L5，纯函数）
 *
 * ⚠ 纯函数层：不许 import React / 不许碰 DOM。
 *
 * 来源：board.js
 *   Ctt  圆角命令流（只对两侧皆尖角的点）  L26595
 *   Eu   渲染优先级（四种来源）            L26698
 *   m1   柄非零判定                        L26560
 *
 * ★圆角算法是**两遍**的（源码如此，一遍做不出来）：
 *   第一遍：给每个点算出「倒角起点 incoming」「倒角终点 outgoing」「是否倒角」
 *   第二遍：把点连成命令流 —— 直线到 incoming，再用三次贝塞尔从 incoming 弯到 outgoing
 *   若合成一遍，相邻两点的倒角会互相覆盖（源码用两个数组正是为此）。
 */

import {
    type Anchor,
    type PathCommand,
    type Vec2,
    anchorsToCommands,
    commandsToPathD,
    curveTo,
    hasHandle,
    lineTo,
    moveTo,
    pathDIsClosed,
} from "./geometry";

/** 圆角零判定（源码 L26559 `const du = 0.000001`）*/
const DU = 0.000001;

/** 单个点的倒角结果 */
type CornerResult = {
    /** 倒角起点（从该点朝前一个点方向退让后的位置）*/
    incoming: Vec2;
    /** 倒角终点（从该点朝后一个点方向退让后的位置）*/
    outgoing: Vec2;
    /** 这个点是否真的倒角了 */
    rounded: boolean;
};

/**
 * 第一遍：算每个点的倒角结果。
 * 源码：L26599-26657
 *
 * 只对**两侧都是尖角**的点倒角：
 *   · 前一点无 cpOut 且自身无 cpIn（进入侧是直线）
 *   · 自身无 cpOut 且后一点无 cpIn（离开侧是直线）
 * 任一侧有柄 → 不倒角（那侧已经是曲线了）
 *
 * 切线长（L26638）：`min(radius / tan(半角), 邻边 × 0.49)`
 *   · `radius / tan(半角)` 是几何上"恰好相切"的长度
 *   · `× 0.49` 是保护：两条邻边各占一半，超过就会互相吃掉
 */
function computeCorners(points: Anchor[], radius: number): CornerResult[] {
    const n = points.length;
    return points.map((p, i) => {
        const prev = points[(i - 1 + n) % n];
        const next = points[(i + 1) % n];

        /* 源码 L26602-26603：两侧都必须"无柄" */
        const enterIsStraight = !hasHandle(prev.cpOut) && !hasHandle(p.cpIn);
        const leaveIsStraight = !hasHandle(p.cpOut) && !hasHandle(next.cpIn);
        if (!enterIsStraight || !leaveIsStraight) {
            return { incoming: p, outgoing: p, rounded: false };
        }

        const lenPrev = Math.hypot(prev.x - p.x, prev.y - p.y);
        const lenNext = Math.hypot(next.x - p.x, next.y - p.y);
        if (lenPrev <= DU || lenNext <= DU) {
            return { incoming: p, outgoing: p, rounded: false };
        }

        /* 源码 L26620-26629：两个单位方向向量 + 夹角 */
        const toPrev = { x: (prev.x - p.x) / lenPrev, y: (prev.y - p.y) / lenPrev };
        const toNext = { x: (next.x - p.x) / lenNext, y: (next.y - p.y) / lenNext };
        const dot = Math.max(-1, Math.min(1, toPrev.x * toNext.x + toPrev.y * toNext.y));
        const angle = Math.acos(dot);
        const tanHalf = Math.tan(angle / 2);

        /* 源码 L26631：退化的三种情况都不倒角 */
        if (angle <= DU || Math.abs(Math.PI - angle) <= DU || tanHalf <= DU) {
            return { incoming: p, outgoing: p, rounded: false };
        }

        /* 源码 L26638：切线长 */
        const tangent = Math.min(radius / tanHalf, lenPrev * 0.49, lenNext * 0.49);
        if (tangent <= DU) {
            return { incoming: p, outgoing: p, rounded: false };
        }

        return {
            /* 源码 L26647-26654：朝两个邻点各退 tangent */
            incoming: { x: p.x + toPrev.x * tangent, y: p.y + toPrev.y * tangent },
            outgoing: { x: p.x + toNext.x * tangent, y: p.y + toNext.y * tangent },
            rounded: true,
        };
    });
}

/**
 * 锚点 + 半径 → 带圆角的命令流。
 * 源码：L26595 `const Ctt = (t__penPoints, e, n)`
 *
 * 前置条件（源码 L26596）：闭合 && 点数≥3 && 半径>0，否则**原样返回直线命令流**。
 */
export function roundedCornerCommands(points: Anchor[], closed: boolean, radius: number): PathCommand[] {
    /* 源码 L26596-26598：不满足条件就退回普通命令流 */
    if (!closed || points.length < 3 || !Number.isFinite(radius) || radius <= 0) {
        return anchorsToCommands(points, closed);
    }

    const n = points.length;
    const corners = computeCorners(points, radius);
    const out: PathCommand[] = [];

    /* 源码 L26658-26660：从第 0 点的 outgoing 起步 */
    out.push(moveTo(corners[0].outgoing));

    for (let i = 0; i < n; i += 1) {
        const nextIdx = (i + 1) % n;
        const cur = points[i];
        const nxt = points[nextIdx];
        const curCorner = corners[i];
        const nextCorner = corners[nextIdx];

        /* 源码 L26667-26682：任一侧倒角 → 直线走到下一点的倒角起点；否则走原曲线/直线 */
        if (curCorner.rounded || nextCorner.rounded) {
            out.push(lineTo(nextCorner.incoming));
        } else {
            const c1 = hasHandle(cur.cpOut)
                ? { x: cur.x + (cur.cpOut?.x ?? 0), y: cur.y + (cur.cpOut?.y ?? 0) }
                : null;
            const c2 = hasHandle(nxt.cpIn)
                ? { x: nxt.x + (nxt.cpIn?.x ?? 0), y: nxt.y + (nxt.cpIn?.y ?? 0) }
                : null;
            if (c1 || c2) {
                out.push(curveTo(nxt, c1 || cur, c2 || nxt));
            } else {
                out.push(lineTo(nxt));
            }
        }

        /* 源码 L26684-26694：下一点倒角了 → 三次贝塞尔弯过拐角
           控制点取「起点→顶点」的 2/3 与「终点→顶点」的 2/3（近似圆弧）*/
        if (nextCorner.rounded) {
            const c1 = {
                x: nextCorner.incoming.x + (nxt.x - nextCorner.incoming.x) * (2 / 3),
                y: nextCorner.incoming.y + (nxt.y - nextCorner.incoming.y) * (2 / 3),
            };
            const c2 = {
                x: nextCorner.outgoing.x + (nxt.x - nextCorner.outgoing.x) * (2 / 3),
                y: nextCorner.outgoing.y + (nxt.y - nextCorner.outgoing.y) * (2 / 3),
            };
            out.push(curveTo(nextCorner.outgoing, c1, c2));
        }
    }

    return out;
}

/** 决定「该画什么」所需的最小图层描述（对应研森 brush 图层字段）*/
export type RenderSource = {
    /** 是否闭合（研森用 brushPath 是否以 Z 结尾判断）*/
    brushPath?: string;
    /** 圆角半径 */
    cornerRadius?: number;
    /** 命令流（主数据源）*/
    pathContent?: PathCommand[];
    /** 锚点（次数据源）*/
    penPoints?: Anchor[];
};

/** 渲染优先级（源码 L26698 的分支顺序）*/
export type RenderKind = "corner" | "pathContent" | "penPoints" | "brushPath" | "empty";

/**
 * 按优先级决定该用哪个来源渲染，并给出最终 path d。
 * 源码：L26698 `const Eu = (t) => {...}`
 *
 * 优先级（**顺序不能变**，源码这么定的）：
 *   ① 闭合 && 圆角>0 && 点数≥3 → 现算圆角
 *   ② 有 pathContent           → 用它
 *   ③ 有 penPoints             → 用 ko 重建
 *   ④ 兜底                     → brushPath 原字符串
 */
export function resolveRenderPath(layer: RenderSource): { kind: RenderKind; pathD: string } {
    const closed = pathDIsClosed(layer.brushPath);
    const radius = Math.max(0, Number(layer.cornerRadius) || 0);
    const points = layer.penPoints ?? [];
    const commands = layer.pathContent ?? [];

    /* ① 圆角优先 */
    if (closed && radius > 0 && points.length >= 3) {
        return { kind: "corner", pathD: commandsToPathD(roundedCornerCommands(points, closed, radius), closed) };
    }
    /* ② 命令流 */
    if (commands.length > 0) {
        return { kind: "pathContent", pathD: commandsToPathD(commands, closed) };
    }
    /* ③ 锚点重建 */
    if (points.length > 0) {
        return { kind: "penPoints", pathD: commandsToPathD(anchorsToCommands(points, closed), closed) };
    }
    /* ④ 兜底 */
    const raw = layer.brushPath || "";
    return { kind: raw ? "brushPath" : "empty", pathD: raw };
}
