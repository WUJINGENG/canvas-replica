/**
 * hitTest.ts —— 钢笔命中测试（层 L5，纯函数，零 React / 零 DOM）
 *
 * ★为什么单独一层：绘制态（Ctrl/Alt 命中草稿点）、编辑态（点锚点/手柄/线段）、光标反馈，以及选择档的对象点选 / 框选，
 *   都要回答同一个问题 —— "鼠标下面是什么"。
 *   只允许这里回答一次，状态机和光标都读它的结果，不各判一遍。
 *
 * ★规则（行业通行做法：Figma 矢量编辑 / Illustrator 直接选择 / Sketch）：
 *   ① 半径是**屏幕像素**（HIT_PX），换成图像单位 = HIT_PX / zoom —— 缩放后手感不变
 *   ② 手柄与锚点一起比，取**全局最近**的那个（不是"按点顺序第一个"）；
 *      距离相同时手柄优先（手柄画在锚点上面）
 *   ③ 只有手柄/锚点都没命中，才看线段（线段优先级最低）
 *   ④ 看不见的手柄不能命中（由调用方传 handleVisible）
 */
import { type Anchor, type Vec2, hasHandle, isLineSegment, nearestOnSegment, pointOnSegment, segmentBezier, segmentCount } from "./geometry";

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
 * @param opts.baseIndex 本段 points 在**扁平数组**里的起始下标（多子路径按环调用时用）。
 *        锚点/手柄/线段命中返回的下标都会加上它 —— 否则点孔返回的是"孔内序号"，
 *        调用方当全局下标用就会误改外环的点。
 */
export function hitTest(
    points: Anchor[],
    closed: boolean,
    at: Vec2,
    r: number,
    opts: { handleVisible?: (index: number) => boolean; segments?: boolean; baseIndex?: number } = {},
): PenHit | null {
    const base = opts.baseIndex ?? 0;
    let best = null as PenHit | null;
    const consider = (hit: PenHit) => {
        if (hit.dist > r) return;
        /* 更近者胜；等距时手柄胜（手柄在上层）*/
        if (!best || hit.dist < best.dist || (hit.dist === best.dist && hit.kind === "handle" && best.kind !== "handle")) {
            best = hit;
        }
    };
    points.forEach((p, i) => {
        const gi = base + i;
        if (!opts.handleVisible || opts.handleVisible(gi)) {
            for (const side of ["cpOut", "cpIn"] as const) {
                const v = p[side];
                if (v && hasHandle(v)) {
                    consider({ kind: "handle", index: gi, side, dist: Math.hypot(at.x - (p.x + v.x), at.y - (p.y + v.y)) });
                }
            }
        }
        consider({ kind: "anchor", index: gi, dist: Math.hypot(at.x - p.x, at.y - p.y) });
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
        consider({ kind: "segment", index: base + s, t: near.t, dist: near.dist });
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


/** 选择档用的一条轮廓（与 PenEditable 的几何字段对齐，不依赖 React） */
export type ContourPick = { id: string; points: Anchor[]; closed: boolean };

/** 折线化一条轮廓（直线段保留端点，曲线按段均匀取样），给面积命中和框选外接框用 */
export function flattenContour(points: Anchor[], closed: boolean, curveSteps = 8): Vec2[] {
    if (points.length === 0) return [];
    if (points.length === 1) return [{ x: points[0].x, y: points[0].y }];
    const steps = Math.max(2, curveSteps);
    const out: Vec2[] = [];
    const segs = segmentCount(points.length, closed);
    for (let s = 0; s < segs; s += 1) {
        const { p0, p3 } = segmentBezier(points, s);
        if (s === 0) out.push({ x: p0.x, y: p0.y });
        if (isLineSegment(points, s)) {
            out.push({ x: p3.x, y: p3.y });
            continue;
        }
        for (let i = 1; i <= steps; i += 1) out.push(pointOnSegment(points, s, i / steps));
    }
    return out;
}

/** 偶奇规则：点是否在多边形内 */
export function pointInPolygon(poly: readonly Vec2[], at: Vec2): boolean {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const xi = poly[i].x;
        const yi = poly[i].y;
        const xj = poly[j].x;
        const yj = poly[j].y;
        if ((yi > at.y) !== (yj > at.y) && at.x < ((xj - xi) * (at.y - yi)) / (yj - yi) + xi) {
            inside = !inside;
        }
    }
    return inside;
}

/** 折线化后的轴对齐外接框 */
export function contourBounds(points: Anchor[], closed = true): { x: number; y: number; w: number; h: number } | null {
    const flat = flattenContour(points, closed);
    if (!flat.length) return null;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of flat) {
        if (p.x < x0) x0 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.x > x1) x1 = p.x;
        if (p.y > y1) y1 = p.y;
    }
    if (!Number.isFinite(x0) || !Number.isFinite(y0)) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * 对象级点选：优先沿边命中（与 pickContourAt 同一半径），否则看闭合填充（后画的在上）。
 * 打开的路径没有填充，只能命中描边。
 */
export function pickContourObjectAt(candidates: readonly ContourPick[], at: Vec2, r: number): string | null {
    const edge = pickContourAt(candidates, at, r);
    if (edge) return edge;
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
        const c = candidates[i];
        if (!c.closed || c.points.length < 3) continue;
        const poly = flattenContour(c.points, true);
        if (poly.length >= 3 && pointInPolygon(poly, at)) return c.id;
    }
    return null;
}

/**
 * 框选整条轮廓：外接框完全落在矩形内才算（与排版画布「完全包含」同一判据）。
 * 不只看锚点是否在框内。
 */
export function contoursInRect(candidates: readonly ContourPick[], a: Vec2, b: Vec2): string[] {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const h = Math.abs(b.y - a.y);
    const ids: string[] = [];
    for (const c of candidates) {
        const box = contourBounds(c.points, c.closed);
        if (!box) continue;
        if (box.x >= x && box.y >= y && box.x + box.w <= x + w && box.y + box.h <= y + h) ids.push(c.id);
    }
    return ids;
}
