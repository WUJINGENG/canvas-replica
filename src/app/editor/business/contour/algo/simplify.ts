/**
 * simplify.ts —— 轮廓锚点精简的**唯一实现**（纯函数，无 DOM，Node 可直跑断言）
 *
 * 【为什么有它】（GB-19，用户 2026-11-26：「不要歪歪扭扭的」，决策 1a/4a/5a）
 *   提取出来的轮廓沿像素走，台阶高 0.5~1px；原来 vision.ts 用 ε=0.3px 的 RDP，
 *   ε 比台阶还小 → 每个台阶都留成一个尖角锚点（一条直边几十个点上下错半像素）。
 *   这里统一做三步：
 *     ① 闭合 RDP（两最远点切环，ε 默认 2px）—— 去掉台阶与 1px 级边缘噪声；
 *     ② 共线合并（转角 < 4° 且删掉后偏差 ≤ ε）—— 直边只留两端；
 *     ③ 面积回正（沿顶点角平分线整体偏移 d = ΔA / 周长，迭代两次）—— RDP 会系统性削掉外凸，
 *        回正后面积与原环一致，尺寸核对 / 排版用料不受影响。
 *   实测（真实图纸 5 条，见 scripts/assert-contour-simplify.ts，默认 2px）：锚点从旧实现再降一截，面积 0.000%，
 *   最大偏差落在 ε+0.6px 内，摆正外接框变化 ≤1px。
 *
 * 【谁调它】（全项目只有这一份精简，别处不许再写 RDP）
 *   · 自动提取：vision.extractContourGroups（外环 + 孔）
 *   · 整理锚点：writeback.simplifyContourAnchors（已有轮廓，可撤销）
 *   · 皮张导入：layoutNode 导入容器轮廓（单位 mm；调用处钉死 ε=1mm，不随像素默认走）
 *
 * 单位：与输入点同单位（提取 = 图片像素，皮张 = mm）。
 */

export type Pt = { x: number; y: number };

/** 默认精简阈值（像素）——「锚点精简度」旋钮默认值的唯一来源（params.ts 引用它） */
export const DEFAULT_SIMPLIFY_PX = 2;
/** 共线判定角（度）：转角小于它、且删点偏差 ≤ ε 才合并 */
export const COLLINEAR_DEG = 4;

export type SimplifyOptions = {
    /** 最大偏差（与点同单位），默认 DEFAULT_SIMPLIFY_PX */
    epsilon?: number;
    /** 面积回正，默认开 */
    keepArea?: boolean;
};

const segDist = (p: Pt, a: Pt, b: Pt): number => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

const turnDeg = (a: Pt, b: Pt, c: Pt): number => {
    const v1x = b.x - a.x, v1y = b.y - a.y, v2x = c.x - b.x, v2y = c.y - b.y;
    const den = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    if (!(den > 0)) return 0;
    return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / den))) * 180) / Math.PI;
};

/** 有向面积（鞋带公式）*/
export function signedAreaOf(ring: readonly Pt[]): number {
    let s = 0;
    for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
}

const perimeterOf = (ring: readonly Pt[]): number => {
    let s = 0;
    for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        s += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return s;
};

/** 开放折线 RDP（迭代栈版，长折线不会爆栈）—— 首尾必留 */
export function simplifyPolyline(pts: readonly Pt[], epsilon: number = DEFAULT_SIMPLIFY_PX): Pt[] {
    const n = pts.length;
    if (n < 3) return pts.map((p) => ({ x: p.x, y: p.y }));
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;
    const stack: Array<[number, number]> = [[0, n - 1]];
    while (stack.length) {
        const [i0, i1] = stack.pop()!;
        let dmax = 0;
        let idx = -1;
        for (let i = i0 + 1; i < i1; i++) {
            const d = segDist(pts[i], pts[i0], pts[i1]);
            if (d > dmax) {
                dmax = d;
                idx = i;
            }
        }
        if (idx >= 0 && dmax > epsilon) {
            keep[idx] = 1;
            stack.push([i0, idx], [idx, i1]);
        }
    }
    const out: Pt[] = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push({ x: pts[i].x, y: pts[i].y });
    return out;
}

/** 闭合环 RDP：从相距最远的两点切成两半各自精简（闭合环的标准做法，切点不随起点漂）*/
function simplifyClosed(ring: readonly Pt[], epsilon: number): Pt[] {
    const n = ring.length;
    let i0 = 0;
    let best = -1;
    for (let i = 0; i < n; i++) {
        const d = Math.hypot(ring[i].x - ring[0].x, ring[i].y - ring[0].y);
        if (d > best) {
            best = d;
            i0 = i;
        }
    }
    const rot = ring.slice(i0).concat(ring.slice(0, i0));
    let j = 0;
    best = -1;
    for (let i = 0; i < n; i++) {
        const d = Math.hypot(rot[i].x - rot[0].x, rot[i].y - rot[0].y);
        if (d > best) {
            best = d;
            j = i;
        }
    }
    if (j === 0) return rot.map((p) => ({ x: p.x, y: p.y }));
    const h1 = simplifyPolyline(rot.slice(0, j + 1), epsilon);
    const h2 = simplifyPolyline(rot.slice(j).concat([rot[0]]), epsilon);
    return h1.slice(0, -1).concat(h2.slice(0, -1));
}

/** 共线合并（闭合环）：转角 < COLLINEAR_DEG 且删点偏差 ≤ ε 的点去掉，至少留 3 点 */
function mergeCollinear(ring: Pt[], epsilon: number): Pt[] {
    const pts = ring.slice();
    let changed = true;
    while (changed && pts.length > 3) {
        changed = false;
        for (let i = 0; i < pts.length && pts.length > 3; i++) {
            const a = pts[(i - 1 + pts.length) % pts.length];
            const b = pts[i];
            const c = pts[(i + 1) % pts.length];
            if (turnDeg(a, b, c) < COLLINEAR_DEG && segDist(b, a, c) <= epsilon) {
                pts.splice(i, 1);
                changed = true;
                i -= 1;
            }
        }
    }
    return pts;
}

/**
 * 面积回正：沿顶点外法向（两条邻边外法向的角平分线）整体偏移 d = (|A₀| − |A|) / 周长。
 * 外法向按绕向取（有向面积 > 0 时边 (dx,dy) 的外法向是 (dy,−dx)），与坐标轴朝向无关。
 * 尖角处偏移量按 1/cos(半角) 放大，下限 cos=0.5 防止极尖角飞出去。
 */
function correctArea(ring: Pt[], targetAbsArea: number): Pt[] {
    let cur = ring;
    for (let iter = 0; iter < 2; iter++) {
        const a = signedAreaOf(cur);
        const per = perimeterOf(cur);
        if (!(per > 0) || a === 0) return cur;
        const d = (targetAbsArea - Math.abs(a)) / per;
        if (Math.abs(d) < 1e-9) return cur;
        const s = a > 0 ? 1 : -1;
        const n = cur.length;
        cur = cur.map((p, i) => {
            const prev = cur[(i - 1 + n) % n];
            const next = cur[(i + 1) % n];
            const e1x = p.x - prev.x, e1y = p.y - prev.y, e2x = next.x - p.x, e2y = next.y - p.y;
            const l1 = Math.hypot(e1x, e1y) || 1;
            const l2 = Math.hypot(e2x, e2y) || 1;
            const n1x = (s * e1y) / l1, n1y = (-s * e1x) / l1;
            const n2x = (s * e2y) / l2, n2y = (-s * e2x) / l2;
            let mx = n1x + n2x;
            let my = n1y + n2y;
            const ml = Math.hypot(mx, my);
            if (!(ml > 1e-9)) return { x: p.x, y: p.y };
            mx /= ml;
            my /= ml;
            const k = d / Math.max(mx * n1x + my * n1y, 0.5);
            return { x: p.x + mx * k, y: p.y + my * k };
        });
    }
    return cur;
}

/**
 * 闭合环精简（唯一入口）。
 * 输入首尾重复点会先去掉；**输出不含**首尾重复点（调用方按自己的契约决定要不要补）。
 * 点数 < 4 的环原样返回（已经不能再简）。
 */
export function simplifyRing(ring: readonly Pt[], opts: SimplifyOptions = {}): Pt[] {
    const epsilon = Number.isFinite(opts.epsilon) && (opts.epsilon as number) > 0 ? (opts.epsilon as number) : DEFAULT_SIMPLIFY_PX;
    let pts = ring.map((p) => ({ x: p.x, y: p.y }));
    if (pts.length > 1) {
        const f = pts[0];
        const l = pts[pts.length - 1];
        if (f.x === l.x && f.y === l.y) pts = pts.slice(0, -1);
    }
    if (pts.length < 4) return pts;
    const target = Math.abs(signedAreaOf(pts));
    let out = mergeCollinear(simplifyClosed(pts, epsilon), epsilon);
    /* 一个点都没删 → 原样返回（不做无意义的面积微调，引用语义上的"没变"）*/
    if (out.length < 3 || out.length === pts.length) return pts;
    /* 起点稳定：让输出从原环首点（若被保留）开始，锚点 0 不因精简而换位 */
    const k = out.findIndex((p) => p.x === pts[0].x && p.y === pts[0].y);
    if (k > 0) out = out.slice(k).concat(out.slice(0, k));
    if (opts.keepArea !== false) out = correctArea(out, target);
    return out;
}
