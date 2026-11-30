/**
 * fit.ts —— 轮廓「几何意图」的唯一 owner（纯函数、无 DOM、Node 可直跑断言）
 *
 * ══════════════ 为什么要有这一层 ══════════════
 * 提取链路原本只有两层：
 *   simplify.ts  —— 删点（RDP + 共线合并 + 面积回正），只管「少」
 *   bezier-utils —— 表示（点 → BezierPoint）
 * 中间**缺了一层**：这条边到底是直线、圆弧、还是自由曲线？角在哪里？
 *
 * 缺它的直接后果（用户报「很多锯齿」的根因）：
 *   RDP 删完剩下的是「折角点」，转角多在 4°~30°；而提取时调的是
 *   `convertToBezierPoints(ext, false)`（contourPipeline.ts:341）—— 连拐角判定都跳过，
 *   全部无柄 corner → anchorsToCommands 全出 line-to → **折线原样落盘 = 锯齿**。
 *
 * ══════════════ 与商业产品的对应关系 ══════════════
 * potrace / Illustrator 图像描摹 / Scan2CAD 都是同一条流水线：
 *   ① 拐角检测（potrace 的 alphamax）→ 本文件 CORNER_DEG
 *   ② 分段（角点之间）              → splitAtCorners
 *   ③ 逐段拟合图元（线 / 圆 / 贝塞尔）→ fitSpan + fitCubic
 *   ④ 相邻同型图元合并              → mergePrimitives
 *
 * ══════════════ 为什么可以「大胆」（用户 2026-11-30 口径）══════════════
 * 「真实世界 DXF 模板锚点很少，要大胆些，因为我们最后摆正、缩放的」
 *   · 底图 3072px 对应实物约 940mm → 1px ≈ 0.3mm，而切割公差本来就是 0.1~0.5mm
 *   · 像素台阶在物理尺度上没有意义，最后还要 align.ts 摆正 + 按 mm 缩放
 *   → 所以容差按「允许偏离像素边界多少」给，而不是追求贴住每一个台阶。
 *   真实模板的一个直角件应该是 4~8 个锚点，不是 1771 个。
 *
 * ══════════════ 容差不另立旋钮（避免第二个 owner）══════════════
 * 拟合容差直接复用已有的「锚点精简度」`simplifyPx`（params.ts 的三旋钮之一）：
 *   两者语义相同 —— "允许离原始像素边界最远多少"。
 *   再开一个"拟合容差"旋钮 = 同一件事两个 owner，用户也分不清该拖哪个。
 *
 * ══════════════ 输出契约 ══════════════
 * 返回 BezierPoint[]，可直接喂给 buildPathContent（→ _pathContent）：
 *   · 角点：type='corner'，直线两侧无柄 → line-to；圆弧侧带柄 → curve-to
 *   · 圆弧：按 KAPPA 拆成 ≤90° 的三次曲线段（与 holeGeom.circleHolePoints 同一近似）
 *   · 自由曲线：最小二乘三次贝塞尔，误差超限自动再切
 * 另外返回 arcs 元信息 —— **仅供导出层反推 DXF 原生 ARC/CIRCLE 用**，
 * 不写进 ContourData（画布几何的唯一真相仍是 points / _pathContent）。
 */
import { signedAreaOf, type Pt } from "./simplify";
import type { BezierPoint } from "./bezier-utils";

/**
 * 拐角判定阈值（度）：相邻两段方向变化超过它 → 认定为「角」，在此切开。
 * 为什么是这个量级：真实模板的角是 90°/45°/倒角 15°+；而 RDP 后圆弧上的
 * 残留台阶通常 <15°。取 30° 既能保住家具件的直角，又不会把圆滑过渡打断。
 */
export const CORNER_DEG = 30;

/** 单段三次贝塞尔的最大圆心角（度）：超过就拆多段，保证圆/弧的近似误差 */
const MAX_ARC_SWEEP_DEG = 90;

/** 直线判定的额外余量：段长越短，允许的相对偏差越大（避免短边被硬拟合）*/
const LINE_SLACK = 1.15;

/** 圆弧拟合后允许的半径离散度（相对 r）：超过说明不是真圆，退回贝塞尔 */
const ARC_RADIUS_SPREAD = 0.06;

/** 圆弧最小圆心角（度）：太小的弧用一条贝塞尔反而更准，不必标成 ARC */
const ARC_MIN_SWEEP_DEG = 20;

/* ══════════════════════ 图元模型 ══════════════════════ */

/** 一条拟合出来的图元（span = 在输入环上的下标区间，[i0, i1] 闭区间）*/
/**
 * 一条拟合出来的图元。
 * ★ 一律携带**坐标**，不携带下标 —— 因为 fitSpan 处理的是「某个跨度」的点数组，
 *   它的下标域是 span 内 0..len-1，而 fitRing 要按全局环装配。
 *   早先用下标（i0/i1）在 fitRing 里索引全局 pts，下标域不一致 → 越界取到 undefined 崩。
 *   携带坐标后，图元自带端点，装配时不再做任何下标换算。
 */
type Primitive =
    | { kind: "line"; err: number; a: Pt; b: Pt }
    | { kind: "arc"; err: number; cx: number; cy: number; r: number; a0: number; a1: number; cw: boolean }
    | { kind: "cubic"; err: number; segs: { p0: Pt; c1: Pt; c2: Pt; p3: Pt }[] };

/** 导出口径的圆弧（供 DXF 出 ARC / CIRCLE 实体）*/
export type FittedArc = {
    cx: number;
    cy: number;
    r: number;
    /** 起始/终止角（弧度）；整圆时 a1 - a0 = 2π */
    a0: number;
    a1: number;
    /** 是否顺时针（与环绕向一致）*/
    cw: boolean;
    /** 整圆（闭合环只有一个圆）*/
    full: boolean;
};

export type FitResult = {
    /** 画布几何的唯一真相：直接进 buildPathContent / ContourData.points */
    anchors: BezierPoint[];
    /** 拟合识别出的圆弧（导出层用；画布不读）*/
    arcs: FittedArc[];
    /** 最大偏离输入点的距离（与输入同单位）*/
    maxDeviation: number;
    /** 角点数 */
    corners: number;
    /** 整环被识别为一个圆 */
    isCircle: boolean;
};

/* ══════════════════════ 小工具 ══════════════════════ */

const finite = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

/** 去掉闭合环末尾的重复首点（vision.closedRing 会补一个）*/
function stripClosing(ring: readonly Pt[]): Pt[] {
    if (ring.length < 2) return ring.map((p) => ({ x: p.x, y: p.y }));
    const f = ring[0];
    const l = ring[ring.length - 1];
    return f.x === l.x && f.y === l.y ? ring.slice(0, -1).map((p) => ({ x: p.x, y: p.y })) : ring.map((p) => ({ x: p.x, y: p.y }));
}

/** 有向转角（度，0~180）：b 处前后进向的夹角，直线 = 0 */
function turnDegAt(a: Pt, b: Pt, c: Pt): number {
    const v1x = b.x - a.x, v1y = b.y - a.y;
    const v2x = c.x - b.x, v2y = c.y - b.y;
    const den = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    if (!(den > 0)) return 0;
    return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / den))) * 180) / Math.PI;
}

/** 点到线段 ab 的距离 */
function segDist(p: Pt, a: Pt, b: Pt): number {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/* ══════════════════════ ① 拐角检测 ══════════════════════ */

/**
 * 找出所有角点的下标。
 *
 * 两步：
 *   ① 逐顶点算转角，> CORNER_DEG 即为候选角。
 *   ② 团簇归并 —— **判据是几何距离，不是下标相邻**。
 *
 * ★ 为什么不能用「下标差 ≤2」归并（实测踩过，2026-11-30 用户报「剪口被吃掉」）：
 *   一个矩形剪口有四个紧邻角，其中**底部两个转角符号相同、下标只差 1~2**，
 *   但它们在几何上相距十几~几十像素，是两个**真实**的角。
 *   按下标归并会把剪口底边塌成一个点 → 剪口整体消失。
 *   而「一个真 90° 角被像素台阶糊成 2~3 个候选角」的情况，这些候选点彼此只相距
 *   1~3px。所以正确的区分是**空间距离**：
 *     距离 < CORNER_MERGE_PX → 同一个角被糊开，留最尖的；
 *     距离 ≥ CORNER_MERGE_PX → 两个不同的特征，都留。
 */
const CORNER_MERGE_PX = 4;

function findCorners(ring: Pt[], n: number): number[] {
    const raw: { i: number; deg: number }[] = [];
    for (let i = 0; i < n; i++) {
        const a = ring[(i - 1 + n) % n];
        const b = ring[i];
        const c = ring[(i + 1) % n];
        const deg = turnDegAt(a, b, c);
        if (deg > CORNER_DEG) raw.push({ i, deg });
    }
    /* keep / keepDeg 平行：已保留角的下标与其转角 */
    const keep: number[] = [];
    const keepDeg: number[] = [];
    for (const cur of raw) {
        const p = ring[cur.i];
        const at = keep.length - 1;
        if (at >= 0) {
            const q = ring[keep[at]];
            if (Math.hypot(p.x - q.x, p.y - q.y) < CORNER_MERGE_PX) {
                /* 同一个角被像素台阶糊开 → 只留更尖的那个（位置也换成更尖的）*/
                if (cur.deg > keepDeg[at]) {
                    keep[at] = cur.i;
                    keepDeg[at] = cur.deg;
                }
                continue;
            }
        }
        keep.push(cur.i);
        keepDeg.push(cur.deg);
    }
    return keep;
}

/* ══════════════════════ ② 直线 / 圆 拟合 ══════════════════════ */

/** 一段点列对「首尾连线」的最大偏差 */
function lineError(pts: Pt[]): number {
    if (pts.length < 3) return 0;
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (dist(a, b) < 1e-9) return 0;
    let m = 0;
    for (let i = 1; i < pts.length - 1; i++) m = Math.max(m, segDist(pts[i], a, b));
    return m;
}

/**
 * 代数圆拟合（Kåsa 法）：解 x²+y²+Ax+By+C=0 的最小二乘。
 * 三式以上才有唯一解；共线或退化返回 null。
 */
function fitCircleLS(pts: Pt[]): { cx: number; cy: number; r: number } | null {
    if (pts.length < 3) return null;
    // Kåsa 代数圆拟合：最小化 Σ(x²+y²+Ax+By+C)²，对 A/B/C 解正规方程
    //   A·Sxx + B·Sxy + C·Sx = -(Sx3 + Sxy2)
    //   A·Sxy + B·Syy + C·Sy = -(Sx2y + Sy3)
    //   A·Sx  + B·Sy  + C·m  = -Sz
    let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0;
    let Sx3 = 0, Sy3 = 0, Sx2y = 0, Sxy2 = 0, Sz = 0;
    for (const p of pts) {
        const x = p.x, y = p.y, x2 = x * x, y2 = y * y;
        Sx += x; Sy += y; Sxx += x2; Syy += y2; Sxy += x * y;
        Sx3 += x2 * x; Sy3 += y2 * y; Sx2y += x2 * y; Sxy2 += x * y2;
        Sz += x2 + y2;
    }
    const m = pts.length;
    const M = [
        [Sxx, Sxy, Sx, -(Sx3 + Sxy2)],
        [Sxy, Syy, Sy, -(Sx2y + Sy3)],
        [Sx, Sy, m, -Sz],
    ];
    const det = (a: number[][]) =>
        a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
        a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
        a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
    const D = det(M);
    if (!(Math.abs(D) > 1e-9)) return null;
    const Mx = [[M[0][3], M[0][1], M[0][2]], [M[1][3], M[1][1], M[1][2]], [M[2][3], M[2][1], M[2][2]]];
    const My = [[M[0][0], M[0][3], M[0][2]], [M[1][0], M[1][3], M[1][2]], [M[2][0], M[2][3], M[2][2]]];
    const Mz = [[M[0][0], M[0][1], M[0][3]], [M[1][0], M[1][1], M[1][3]], [M[2][0], M[2][1], M[2][3]]];
    const A = det(Mx) / D, B = det(My) / D, C = det(Mz) / D;
    const cx = -A / 2, cy = -B / 2;
    const r2 = cx * cx + cy * cy - C;
    if (!(r2 > 0)) return null;
    return { cx, cy, r: Math.sqrt(r2) };
}

/** 一段点列对拟合圆的最大径向偏差 + 圆心角跨度 + 方向 */
function circleError(pts: Pt[], c: { cx: number; cy: number; r: number }): { err: number; spread: number; sweep: number; cw: boolean } | null {
    if (pts.length < 3) return null;
    let err = 0;
    let minR = Infinity;
    let maxR = -Infinity;
    for (const p of pts) {
        const d = Math.hypot(p.x - c.cx, p.y - c.cy);
        err = Math.max(err, Math.abs(d - c.r));
        if (d < minR) minR = d;
        if (d > maxR) maxR = d;
    }
    const ang = (p: Pt) => Math.atan2(p.y - c.cy, p.x - c.cx);
    // 沿点序累计转角（处理跨 ±π 的绕回）
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
        let d = ang(pts[i]) - ang(pts[i - 1]);
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        acc += d;
    }
    return {
        err,
        spread: c.r > 0 ? (maxR - minR) / c.r : 1,
        sweep: Math.abs(acc),
        cw: acc < 0,
    };
}

/* ══════════════════════ ③ 三次贝塞尔拟合 ══════════════════════ */

/** 弦长累加参数化（比等分更贴合，potrace 同法）*/
function chordParams(pts: Pt[]): number[] {
    const t = [0];
    for (let i = 1; i < pts.length; i++) t.push(t[i - 1] + dist(pts[i - 1], pts[i]));
    const total = t[t.length - 1] || 1;
    return t.map((v) => v / total);
}

/**
 * 固定端点 + 固定切向的三次贝塞尔最小二乘拟合。
 *   P(t) = (1-t)³P0 + 3(1-t)²t·(P0+α·T0) + 3(1-t)t²·(P3+β·T3) + t³P3
 * 对 α、β 是线性的 → 直接解 2x2 正规方程。
 * T0 / T3 为单位切向量。返回的控制柄是**绝对坐标**（c1/c2）。
 */
function fitCubicFixedTangent(pts: Pt[], t0: Pt, t3: Pt): { p0: Pt; c1: Pt; c2: Pt; p3: Pt; err: number } | null {
    if (pts.length < 2) return null;
    const p0 = pts[0];
    const p3 = pts[pts.length - 1];
    const ts = chordParams(pts);
    // 基函数中 α、β 的系数
    let A11 = 0, A12 = 0, A22 = 0, b1 = 0, b2 = 0;
    for (let i = 1; i < pts.length - 1; i++) {
        const t = ts[i];
        const u = 1 - t;
        const f1 = 3 * u * u * t; // α 的标量
        const f2 = 3 * u * t * t; // β 的标量
        const v1x = f1 * t0.x, v1y = f1 * t0.y;
        const v2x = f2 * t3.x, v2y = f2 * t3.y;
        // 目标残差 = Q - 端点插值部分
        const bx = pts[i].x - (u * u * u * p0.x + 3 * u * u * t * p0.x + 3 * u * t * t * p3.x + t * t * t * p3.x);
        const by = pts[i].y - (u * u * u * p0.y + 3 * u * u * t * p0.y + 3 * u * t * t * p3.y + t * t * t * p3.y);
        A11 += v1x * v1x + v1y * v1y;
        A12 += v1x * v2x + v1y * v2y;
        A22 += v2x * v2x + v2y * v2y;
        b1 += v1x * bx + v1y * by;
        b2 += v2x * bx + v2y * by;
    }
    const det = A11 * A22 - A12 * A12;
    if (!(Math.abs(det) > 1e-12)) return null;
    let alpha = (b1 * A22 - b2 * A12) / det;
    let beta = (A11 * b2 - A12 * b1) / det;
    // 手柄不能反向/过长：钳到 [0, 段长×0.55]（超过会自交、出现鼓包）。
    // ★ 这里**不能因为算出负值就返回 null**：负 α/β 只代表「该端点切向与走向相反」，
    //   钳到 0 就退化成「该侧无柄」，仍是一条合法曲线。
    //   早先返回 null 会让 fitCubicChain 一路二分到底、最后吐出一条直线，
    //   实测把 leather2 / board1 的鼓包压扁 → 面积漂 7.9% / 12.6%、偏差冲到 166px。
    const chord = dist(p0, p3) || 1;
    const cap = chord * 0.55;
    alpha = Math.max(0, Math.min(cap, alpha));
    beta = Math.max(0, Math.min(cap, beta));
    const c1 = { x: p0.x + alpha * t0.x, y: p0.y + alpha * t0.y };
    const c2 = { x: p3.x + beta * t3.x, y: p3.y + beta * t3.y };
    let err = 0;
    for (let i = 1; i < pts.length - 1; i++) err = Math.max(err, dist(bezAt(p0, c1, c2, p3, ts[i]), pts[i]));
    return { p0, c1, c2, p3, err };
}

/** 三次贝塞尔取点 */
function bezAt(p0: Pt, c1: Pt, c2: Pt, p3: Pt, t: number): Pt {
    const u = 1 - t;
    return {
        x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y,
    };
}

/** 在 p 处估计单位切向（用前后各 k 个点的中心差分，抗台阶噪声）*/
function tangentAt(pts: Pt[], i: number, k = 2): Pt {
    const n = pts.length;
    const a = pts[Math.max(0, i - k)];
    const b = pts[Math.min(n - 1, i + k)];
    const dx = b.x - a.x, dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
}

/**
 * 一段点列 → 一到多条三次贝塞尔（误差超限就在最大偏差处二分）。
 * 返回沿段方向排列的锚点（不含首点，含末点）。
 */
function fitCubicChain(pts: Pt[], tol: number, depth = 0): { p0: Pt; c1: Pt; c2: Pt; p3: Pt }[] {
    if (pts.length < 2) return [];
    const t0 = tangentAt(pts, 0);
    const t3 = tangentAt(pts, pts.length - 1);
    const one = fitCubicFixedTangent(pts, t0, t3);
    if (one && (one.err <= tol || depth >= 4 || pts.length < 6)) {
        return [{ p0: one.p0, c1: one.c1, c2: one.c2, p3: one.p3 }];
    }
    // 找偏差最大的点作为切分处
    let worst = Math.floor(pts.length / 2);
    let wm = -1;
    if (one) {
        const ts = chordParams(pts);
        for (let i = 1; i < pts.length - 1; i++) {
            const d = dist(bezAt(one.p0, one.c1, one.c2, one.p3, ts[i]), pts[i]);
            if (d > wm) { wm = d; worst = i; }
        }
    }
    /* ★ 切分点必须让两侧都「严格变短」，否则无限递归（实测爆栈过）：
       worst=1 → 右侧 slice(1) 只少一个点，配合 depth 仍可能反复；
       这里钳到 [2, n-2]，且两侧都至少 3 点，递归必然收敛。 */
    worst = Math.max(2, Math.min(pts.length - 2, worst));
    if (pts.length < 5 || worst <= 1 || worst >= pts.length - 1) {
        // 已经切不动了：有解就用（哪怕超容差），没解退化成直线
        if (one) return [{ p0: one.p0, c1: one.c1, c2: one.c2, p3: one.p3 }];
        return [{ p0: pts[0], c1: pts[0], c2: pts[pts.length - 1], p3: pts[pts.length - 1] }];
    }
    const left = fitCubicChain(pts.slice(0, worst + 1), tol, depth + 1);
    const right = fitCubicChain(pts.slice(worst), tol, depth + 1);
    return left.concat(right);
}

/* ══════════════════════ ④ 逐段分类拟合 ══════════════════════ */

/**
 * 一个「角点之间」的跨度 → 图元序列。
 * 判定顺序（先便宜后贵）：直线 → 圆弧 → 贝塞尔。
 * 顺序不能换：真实模板的直边若先试圆拟合，会因为"三点定圆"把直线拟成超大半径圆。
 */
function fitSpan(pts: Pt[], tol: number): Primitive[] {
    const n = pts.length;
    if (n < 2) return [];
    const first = pts[0];
    const last = pts[n - 1];

    // —— 直线 ——
    const le = lineError(pts);
    if (le <= tol * LINE_SLACK) {
        return [{ kind: "line", err: le, a: { ...first }, b: { ...last } }];
    }

    // —— 圆弧 ——
    if (n >= 3) {
        const c = fitCircleLS(pts);
        if (c) {
            const ce = circleError(pts, c);
            const sweepDeg = ce ? (ce.sweep * 180) / Math.PI : 0;
            if (ce && ce.err <= tol && ce.spread <= ARC_RADIUS_SPREAD && sweepDeg >= ARC_MIN_SWEEP_DEG && sweepDeg <= 350) {
                const a0 = Math.atan2(first.y - c.cy, first.x - c.cx);
                const a1 = Math.atan2(last.y - c.cy, last.x - c.cx);
                return [{ kind: "arc", err: ce.err, cx: c.cx, cy: c.cy, r: c.r, a0, a1, cw: ce.cw }];
            }
        }
    }

    // —— 自由曲线（贝塞尔链，误差自动再切）——
    // 链里每段自带 p0/c1/c2/p3 坐标，直接交出，不做任何下标换算。
    const chain = fitCubicChain(pts, tol);
    if (chain.length === 0) {
        // 兜底：拟合失败（退化/共点）就当直线，至少不丢几何
        return [{ kind: "line", err: le, a: { ...first }, b: { ...last } }];
    }
    return [{ kind: "cubic", err: 0, segs: chain }];
}

/* ══════════════════════ ⑤ 主入口 ══════════════════════ */

/**
 * 拟合一条闭合环。
 *
 * @param ring  simplify 之后的环（可含末尾重复首点，内部会去掉）
 * @param opts.tolPx  容差（与输入同单位）—— 传「锚点精简度」simplifyPx
 * @returns anchors 直接进 buildPathContent；arcs 供导出层出 ARC/CIRCLE
 *
 * 失败兜底：任何一步算不出来（点太少 / 全共点 / 退化）→ 原样返回无柄 corner 点，
 * 行为退回改造前，绝不抛错把整条轮廓弄丢。
 */
export function fitRing(ring: readonly Pt[], opts: { tolPx?: number; cornerDeg?: number } = {}): FitResult {
    const tol = Math.max(0.5, finite(opts.tolPx) || 2);
    const pts = stripClosing(ring);
    const n = pts.length;
    const fallback = (): FitResult => ({
        anchors: pts.map((p) => ({ x: p.x, y: p.y, type: "corner" as const })),
        arcs: [],
        maxDeviation: 0,
        corners: n,
        isCircle: false,
    });
    if (n < 4) return fallback();

    /* —— 整环是一个圆？（孔、圆件最常见的情况）—— */
    const whole = fitCircleLS(pts);
    if (whole) {
        const we = circleError(pts.concat([pts[0]]), whole);
        const sweepDeg = we ? (we.sweep * 180) / Math.PI : 0;
        if (we && we.err <= tol && we.spread <= ARC_RADIUS_SPREAD && sweepDeg > 320) {
            const anchors = arcToAnchors(whole.cx, whole.cy, whole.r, 0, Math.PI * 2, false);
            return {
                anchors,
                arcs: [{ cx: whole.cx, cy: whole.cy, r: whole.r, a0: 0, a1: Math.PI * 2, cw: !!we.cw, full: true }],
                maxDeviation: we.err,
                corners: 0,
                isCircle: true,
            };
        }
    }

    /* —— ① 拐角检测 —— */
    const corners = findCorners(pts, n);

    /* —— ② 按角切成若干「跨度」，逐段拟合 —— */
    const cuts = corners.length >= 2 ? corners : [0];
    const prims: Primitive[] = [];
    for (let s = 0; s < cuts.length; s++) {
        const from = cuts[s];
        const to = cuts[(s + 1) % cuts.length];
        const span: Pt[] = [];
        if (to > from) {
            for (let i = from; i <= to; i++) span.push(pts[i]);
        } else {
            for (let i = from; i < n; i++) span.push(pts[i]);
            for (let i = 0; i <= to; i++) span.push(pts[i]);
        }
        if (span.length < 2) continue;
        prims.push(...fitSpan(span, tol));
    }
    if (prims.length === 0) return fallback();

    /* —— ③ 图元 → 锚点（图元自带坐标，不做下标换算）—— */
    const anchors: BezierPoint[] = [];
    const arcs: FittedArc[] = [];
    let maxDev = 0;
    for (const p of prims) {
        maxDev = Math.max(maxDev, p.err);
        if (p.kind === "line") {
            pushAnchor(anchors, p.a, "corner");
            pushAnchor(anchors, p.b, "corner");
        } else if (p.kind === "arc") {
            arcs.push({ cx: p.cx, cy: p.cy, r: p.r, a0: p.a0, a1: p.a1, cw: p.cw, full: false });
            const seg = arcToAnchors(p.cx, p.cy, p.r, p.a0, p.a1, p.cw);
            for (const s of seg) pushAnchor(anchors, s, s.type === "corner" ? "corner" : "smooth", s.cpIn, s.cpOut);
        } else {
            /* 贝塞尔链：段端点即锚点；控制柄按 BezierPoint 契约存「相对偏移」。
               首段起点是角点（无入柄），其后各段衔接点两侧都有柄 → smooth。 */
            for (let k = 0; k < p.segs.length; k++) {
                const s = p.segs[k];
                if (k === 0) pushAnchor(anchors, s.p0, "corner");
                const prev = anchors[anchors.length - 1];
                if (prev && prev.x === s.p0.x && prev.y === s.p0.y) {
                    prev.cpOut = { x: s.c1.x - s.p0.x, y: s.c1.y - s.p0.y };
                    if (prev.cpIn) prev.type = "smooth";
                }
                pushAnchor(anchors, s.p3, "smooth", { x: s.c2.x - s.p3.x, y: s.c2.y - s.p3.y }, undefined);
            }
        }
    }

    /* —— ④ 合并重复锚点（相邻跨度共享同一个角点）—— */
    const merged = dedupeAnchors(anchors);
    if (merged.length < 3) return fallback();

    const cornerCount = merged.filter((a) => a.type === "corner").length;
    return { anchors: merged, arcs, maxDeviation: maxDev, corners: cornerCount, isCircle: false };
}

/** 追加锚点（保留已有柄）*/
function pushAnchor(list: BezierPoint[], p: Pt, type: "corner" | "smooth", cpIn?: Pt, cpOut?: Pt): void {
    const hit = list.find((a) => a.x === p.x && a.y === p.y);
    if (hit) {
        if (cpIn && !hit.cpIn) hit.cpIn = cpIn;
        if (cpOut && !hit.cpOut) hit.cpOut = cpOut;
        if (hit.type === "corner" && type === "smooth" && (hit.cpIn || hit.cpOut)) hit.type = "smooth";
        return;
    }
    const bp: BezierPoint = { x: p.x, y: p.y, type };
    if (cpIn) bp.cpIn = cpIn;
    if (cpOut) bp.cpOut = cpOut;
    list.push(bp);
}

/** 去掉坐标完全相同的相邻锚点（含首尾环绕）*/
function dedupeAnchors(list: BezierPoint[]): BezierPoint[] {
    const out: BezierPoint[] = [];
    for (const a of list) {
        const prev = out[out.length - 1];
        if (prev && prev.x === a.x && prev.y === a.y) {
            if (a.cpIn && !prev.cpIn) prev.cpIn = a.cpIn;
            if (a.cpOut && !prev.cpOut) prev.cpOut = a.cpOut;
            if (prev.type === "corner" && (prev.cpIn || prev.cpOut)) prev.type = "smooth";
            continue;
        }
        out.push({ ...a });
    }
    if (out.length > 2) {
        const f = out[0], l = out[out.length - 1];
        if (f.x === l.x && f.y === l.y) {
            if (l.cpOut && !f.cpOut) f.cpOut = l.cpOut;
            if (l.cpIn && !f.cpIn) f.cpIn = l.cpIn;
            out.pop();
        }
    }
    return out;
}

/**
 * 圆弧 → 三次贝塞尔锚点序列（每 ≤90° 一段，KAPPA 系数）。
 * 与 holeGeom.circleHolePoints 同一近似口径，保证画布上圆/弧的视觉一致。
 * 柄为**相对锚点偏移**（BezierPoint 契约）。
 */
function arcToAnchors(cx: number, cy: number, r: number, a0: number, a1: number, cw: boolean): BezierPoint[] {
    let span = a1 - a0;
    if (!cw) {
        while (span < 0) span += 2 * Math.PI;
    } else {
        while (span > 0) span -= 2 * Math.PI;
    }
    const total = Math.abs(span);
    if (!(total > 1e-9) || !(r > 0)) return [];
    const dir = span >= 0 ? 1 : -1;
    const pieces = Math.max(1, Math.ceil((total * 180) / Math.PI / MAX_ARC_SWEEP_DEG));
    const step = (total / pieces) * dir; // 每片的带符号圆心角（弧度）
    // 每片控制柄长度 = (4/3)·tan(|step|/4)·r（KAPPA 在 90° 时正好 = 0.5523·r）
    const L = (4 / 3) * Math.tan(Math.abs(step) / 4) * r;
    const out: BezierPoint[] = [];
    for (let i = 0; i <= pieces; i++) {
        const a = a0 + step * i;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        // 行进方向上的单位切向（逆时针 dir=+1 → (-sin,cos)；顺时针 dir=-1 取反）
        const tx = -Math.sin(a) * dir;
        const ty = Math.cos(a) * dir;
        const bp: BezierPoint = { x: px, y: py, type: "smooth" };
        if (i > 0) bp.cpIn = { x: -tx * L, y: -ty * L }; // 回指上一片
        if (i < pieces) bp.cpOut = { x: tx * L, y: ty * L }; // 前指下一片
        out.push(bp);
    }
    return out;
}

/** 拟合后的锚点数（诊断/断言用）*/
export const fitAnchorCount = (r: FitResult): number => r.anchors.length;

/** 环的原始点数（对比锚点缩减比）*/
export const ringCount = (ring: readonly Pt[]): number => stripClosing(ring).length;

/** 面积（复用 simplify 的唯一实现，不另写鞋带公式）*/
export const ringArea = signedAreaOf;
