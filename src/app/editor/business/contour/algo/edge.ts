/**
 * edge.ts —— 「点在轮廓的哪条边上」+「把那条边转正」两个纯几何函数
 *
 * 【来源与性质：照抄，不是推导】
 *   · nearestOnContour ← 源项目 `contourforge/pen/penInteraction.ts` L363-435（逐行照抄）
 *       源码注释标明它本身照抄旧项目 book.js L22658-22726（9 点采样）
 *   · alignContourToEdge ← 源项目 `contourforge/pen/contourOps.ts` L631-700（逐行照抄）
 *       源码注释标明它本身照抄旧项目 `performAlignment`（ImageProcessor.tsx L3208-3260）
 *
 * 【为什么放在 algo/ 而不是 pen/】
 *   这两个文件在原项目里确实躺在 pen 目录下，但**它们不是手绘交互**：
 *   一个是"点到线段/曲线的最近点"，一个是"绕中心旋转使某条边与轴平行"，都是纯几何。
 *   我们现在把轮廓节点做成"自动提取专用"，手动拉直仍然要用它们 ——
 *   所以按**职责**归到 algo 层，不按原目录归（目录是历史包袱，不是语义）。
 *
 * 【口径：逐值不变】
 *   采样点数 9、吸附到最近的 90° 倍数、旋转中心取 `prevRect.cx/cy`（缺 rect 就绕原点，**不兜底**）、
 *   控制柄只旋转不平移、转完 rect 重算为轴对齐包围盒（angle=0）—— 全部与原文一致。
 */
import type { Vec2 } from "./pathModel";

/**
 * 锚点的最小形状（**泛型约束**，不是新类型）。
 * 用泛型而不用具体类型：轮廓点在本项目是 `BezierPoint`（带 type/smooth），
 * 硬转成某个固定锚点类型会丢字段、也让编译器逼我们写 `as unknown as` 这种脏转换。
 * 与源项目 `alignByRightAngle<T extends BezierPointLike>` 同一写法。
 */
type AnchorLike = { x: number; y: number; cpIn?: Vec2; cpOut?: Vec2 };

/** 轮廓上的最近点（段下标 = 该段起点锚点的下标） */
export type NearestOnContour = {
    segIndex: number;
    t: number;
    x: number;
    y: number;
    dist: number;
};

/** 三次贝塞尔求值（源码同名私有函数，照抄） */
function cubicAt(p0: Vec2, c1: Vec2, c2: Vec2, p1: Vec2, t: number): Vec2 {
    const mt = 1 - t;
    const a = mt * mt * mt;
    const b = 3 * mt * mt * t;
    const c = 3 * mt * t * t;
    const d = t * t * t;
    return {
        x: a * p0.x + b * c1.x + c * c2.x + d * p1.x,
        y: a * p0.y + b * c1.y + c * c2.y + d * p1.y,
    };
}

/** 源码采样 9 点（`NEAREST_SAMPLES`，照抄不改） */
const NEAREST_SAMPLES = 9;

/**
 * 点到轮廓的最近点。
 *   · 直线段 → 点到线段投影
 *   · 曲线段（任一端有控制柄）→ 三次贝塞尔采样取最近（源码同样采样，不是解析解）
 */
export function nearestOnContour<T extends AnchorLike>(points: readonly T[], x: number, y: number, closed: boolean): NearestOnContour | null {
    const n = points.length;
    if (n < 2) return null;
    const segCount = closed ? n : n - 1;
    let best: NearestOnContour | null = null;

    for (let i = 0; i < segCount; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % n];
        if (!a || !b) continue;

        const hasOut = !!a.cpOut && (Math.abs(a.cpOut.x) > 1e-8 || Math.abs(a.cpOut.y) > 1e-8);
        const hasIn = !!b.cpIn && (Math.abs(b.cpIn.x) > 1e-8 || Math.abs(b.cpIn.y) > 1e-8);

        if (hasOut || hasIn) {
            // 曲线段：采样找最近
            const c1 = { x: a.x + (a.cpOut?.x ?? 0), y: a.y + (a.cpOut?.y ?? 0) };
            const c2 = { x: b.x + (b.cpIn?.x ?? 0), y: b.y + (b.cpIn?.y ?? 0) };
            for (let k = 0; k <= NEAREST_SAMPLES; k += 1) {
                const t = k / NEAREST_SAMPLES;
                const q = cubicAt(a, c1, c2, b, t);
                const d = Math.hypot(x - q.x, y - q.y);
                if (!best || d < best.dist) best = { segIndex: i, t, x: q.x, y: q.y, dist: d };
            }
        } else {
            // 直线段：投影
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const l2 = dx * dx + dy * dy;
            let tt = l2 > 1e-12 ? ((x - a.x) * dx + (y - a.y) * dy) / l2 : 0;
            tt = Math.max(0, Math.min(1, tt));
            const px = a.x + tt * dx;
            const py = a.y + tt * dy;
            const d = Math.hypot(x - px, y - py);
            if (!best || d < best.dist) best = { segIndex: i, t: tt, x: px, y: py, dist: d };
        }
    }
    return best;
}

/**
 * 刚体旋转一组点（含柄）—— **全项目唯一的画几回转函数**。
 * 孔也必须走它：拉直只转外环会让孔留在原地 → 孔与外轮廓错位（用户 2026-12-01
 * 点名的"关联/引用"缺陷）。所以函数做成对任意点集通用，调用方把每个环都传进来。
 */
function rotateRingAround<T extends AnchorLike>(points: readonly T[], cx: number, cy: number, cos: number, sin: number): T[] {
    return points.map((p): T => {
        const nx = p.x - cx;
        const ny = p.y - cy;
        const next: T = {
            ...p,
            x: nx * cos - ny * sin + cx,
            y: nx * sin + ny * cos + cy,
        };
        if (p.cpIn) next.cpIn = { x: p.cpIn.x * cos - p.cpIn.y * sin, y: p.cpIn.x * sin + p.cpIn.y * cos };
        if (p.cpOut) next.cpOut = { x: p.cpOut.x * cos - p.cpOut.y * sin, y: p.cpOut.x * sin + p.cpOut.y * cos };
        return next;
    });
}

/**
 * 轴对齐 —— 把某条边（a→b）转到最近的水平/垂直方向，整条轮廓跟着转。
 *
 * @param prevRect 只用到它的 cx/cy（旋转中心）；缺失就绕原点，**不做兜底**
 * @param holes 该轮廓的孔 —— 与 points 用**同一个**旋转中心/角度一起转，
 *              保证多子路径刚体一致（漏转会让孔留在原地，见 rotateRingAround 注释）
 * @returns null = 点集退化（<2 点 或 边长为 0），调用方原样不动
 */
export function alignContourToEdge<T extends AnchorLike>(
    points: readonly T[],
    prevRect: { cx?: number; cy?: number } | null | undefined,
    a: Vec2,
    b: Vec2,
    holes: readonly (readonly T[])[] = [],
): {
    points: T[];
    holes: T[][];
    rect: { cx: number; cy: number; width: number; height: number; angle: number };
} | null {
    if (points.length < 2) return null;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.hypot(dx, dy) < 1e-9) return null;

    const angle = Math.atan2(dy, dx);
    const snapAngle = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    const rotationNeeded = snapAngle - angle;
    const cos = Math.cos(rotationNeeded);
    const sin = Math.sin(rotationNeeded);

    // 旋转中心：照老项目 `const cx = c.rect?.cx || 0` —— rect 缺失就绕原点
    const cx = Number(prevRect?.cx) || 0;
    const cy = Number(prevRect?.cy) || 0;

    const rotated = rotateRingAround(points, cx, cy, cos, sin);
    const rotatedHoles = holes.map((h) => rotateRingAround(h, cx, cy, cos, sin));

    // 摆正后的 rect = 轴对齐包围盒（老项目 performAlignment 末尾同口径，angle=0）
    // ★ 孔也计入包围盒：孔可能凸出在原来的点集之外，漏掉会让 rect 偏小
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const visit = (list: readonly T[]) => {
        for (const p of list) {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        }
    };
    visit(rotated);
    for (const h of rotatedHoles) visit(h);
    return {
        points: rotated,
        holes: rotatedHoles,
        rect: { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, width: maxX - minX, height: maxY - minY, angle: 0 },
    };
}