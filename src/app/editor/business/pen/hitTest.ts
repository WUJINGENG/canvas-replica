/**
 * hitTest.ts —— 钢笔命中测试（层 L5，纯函数，零 React / 零 DOM）
 *
 * ★为什么单独一层：绘制态（Ctrl/Alt 命中草稿点）、编辑态（点锚点/手柄/线段）、
 *   光标反馈（悬停时显示"加点/闭合/转换"）都要回答同一个问题 —— "鼠标下面是什么"。
 *   只允许这里回答一次，状态机和光标都读它的结果，不各判一遍。
 *
 * ★规则（行业通行做法：Figma 矢量编辑 / Illustrator 直接选择 / Sketch）：
 *   ① 半径是**屏幕像素**（HIT_PX），换成图像单位 = HIT_PX / zoom —— 缩放后手感不变
 *   ② 手柄与锚点一起比，取**全局最近**的那个（不是"按点顺序第一个"）；
 *      距离相同时手柄优先（手柄画在锚点上面）
 *   ③ 只有手柄/锚点都没命中，才看线段（线段优先级最低）
 *   ④ 看不见的手柄不能命中（由调用方传 handleVisible）
 */
import { type Anchor, type Vec2, hasHandle, nearestOnSegment, segmentBezier, segmentCount } from "./geometry";

/** 命中半径（屏幕像素）。沿用研森 K0t = 7（board.js L93789）*/
export const HIT_PX = 7;

/** 屏幕像素 → 当前坐标单位（zoom = 1 图像单位占多少屏幕像素）*/
export function screenToUnits(px: number, zoom: number): number {
    return px / Math.max(zoom, 0.01);
}

/** 命中半径（图像单位）*/
export function hitRadius(zoom: number): number {
    return screenToUnits(HIT_PX, zoom);
}

/** 命中结果 */
export type PenHit =
    | { kind: "handle"; index: number; side: "cpIn" | "cpOut"; dist: number }
    | { kind: "anchor"; index: number; dist: number }
    | { kind: "segment"; index: number; t: number; dist: number };

/**
 * 鼠标下面是什么。
 * @param r 命中半径（图像单位，= hitRadius(zoom)）
 */
export function hitTest(
    points: Anchor[],
    closed: boolean,
    at: Vec2,
    r: number,
    opts: { handleVisible?: (index: number) => boolean; segments?: boolean } = {},
): PenHit | null {
    let best = null as PenHit | null;
    const consider = (hit: PenHit) => {
        if (hit.dist > r) return;
        /* 更近者胜；等距时手柄胜（手柄在上层）*/
        if (!best || hit.dist < best.dist || (hit.dist === best.dist && hit.kind === "handle" && best.kind !== "handle")) {
            best = hit;
        }
    };
    points.forEach((p, i) => {
        if (!opts.handleVisible || opts.handleVisible(i)) {
            for (const side of ["cpOut", "cpIn"] as const) {
                const v = p[side];
                if (v && hasHandle(v)) {
                    consider({ kind: "handle", index: i, side, dist: Math.hypot(at.x - (p.x + v.x), at.y - (p.y + v.y)) });
                }
            }
        }
        consider({ kind: "anchor", index: i, dist: Math.hypot(at.x - p.x, at.y - p.y) });
    });
    if (best || !opts.segments) return best;

    const segs = segmentCount(points.length, closed);
    for (let s = 0; s < segs; s += 1) {
        /* 粗筛：曲线整段落在控制点包围盒里，鼠标离盒子超过 r 就不可能命中（大轮廓 hover 不卡）*/
        const { p0, c1, c2, p3 } = segmentBezier(points, s);
        if (
            at.x < Math.min(p0.x, c1.x, c2.x, p3.x) - r ||
            at.x > Math.max(p0.x, c1.x, c2.x, p3.x) + r ||
            at.y < Math.min(p0.y, c1.y, c2.y, p3.y) - r ||
            at.y > Math.max(p0.y, c1.y, c2.y, p3.y) + r
        ) {
            continue;
        }
        const near = nearestOnSegment(points, s, at);
        consider({ kind: "segment", index: s, t: near.t, dist: near.dist });
    }
    return best;
}

/**
 * 编辑态"点到了哪条轮廓"（换编辑对象用）：沿线段命中，取最近。
 * 只在调用方给的候选里找（候选 = 本帧画面上的轮廓；能不能编辑由调用方的 blockReason 决定）。
 */
export function pickContourAt(
    candidates: readonly { id: string; points: Anchor[]; closed: boolean }[],
    at: Vec2,
    r: number,
): string | null {
    let bestId: string | null = null;
    let bestD = Infinity;
    for (const c of candidates) {
        const hit = hitTest(c.points, c.closed, at, r, { segments: true });
        if (hit && hit.dist < bestD) {
            bestD = hit.dist;
            bestId = c.id;
        }
    }
    return bestId;
}

/** 点是否在矩形内（框选用；矩形两角任意顺序）*/
export function anchorsInRect(points: Anchor[], a: Vec2, b: Vec2): number[] {
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    const out: number[] = [];
    points.forEach((p, i) => {
        if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) out.push(i);
    });
    return out;
}
