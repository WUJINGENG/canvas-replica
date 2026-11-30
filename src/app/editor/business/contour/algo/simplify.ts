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

/**
 * 特征角保留阈值（度）—— 2026-11-30 用户「突出角、剪口、转角都不能丢失」。
 *
 * 【为什么是 30】（外部锚定在三份真实 DXF，不是拍的）
 *   · 森卡·人造革：接缝转角 94.8% ≥10°、50.7% 落在 80~100°（直角类）
 *   · 君梓·1317真皮：剪口 127°、突出角 63°（邻边仅 5.6mm）
 *   · 瀚艺·JB053：  剪口 128~133°、突出角 53~66°（一边 3.6mm、一边 735mm 的台阶）
 *   → 真实特征角全部 ≥30°；而曲边采样点每点转角 P90 仅 26.68°。
 *   30° 这条线把「必须留的真角」和「该被 RDP 抹平的曲边采样」干净分开。
 */
export const CORNER_KEEP_DEG = 30;

/**
 * 特征角的最小邻边长（像素）—— **光看角度不够，必须再卡边长**。
 *
 * 【为什么需要这第二个条件】（被 scripts/assert-contour-simplify.ts 的 2.3 逼出来的）
 *   沿像素走的台阶，每个点转角就有 45~90°（x 每次 +1、y 在 0/0.5 交替 → 邻边仅 1.12px）。
 *   只按角度判，锯齿台阶会被整排误认成"特征角"全部保留 → 600 点一个不删，
 *   正好把 GB-19「不要歪歪扭扭」的核心承诺打回原形。
 *   真实 DXF 的特征颈最短 3.6mm（瀚艺突出角），3072px 对应约 940mm → 1px≈0.3mm → ≈12px。
 *   台阶 1.12px vs 真实最小特征 ≈12px，差一个数量级 → 取 4px：
 *   离台阶有 3.6 倍余量，离真实最小特征又远低于它，不会误伤。
 */
export const CORNER_MIN_EDGE_PX = 4;

export type SimplifyOptions = {
    /** 最大偏差（与点同单位），默认 DEFAULT_SIMPLIFY_PX */
    epsilon?: number;
    /** 面积回正，默认开 */
    keepArea?: boolean;
    /**
     * 角点保护，默认开。开：先按 CORNER_KEEP_DEG 找出特征角，沿角把闭合环切成若干开放段，
     * 每段独立 RDP —— 特征角作为段端点**必留**，不会被"离弦距离"摊薄删掉（治突出角/剪口丢失）。
     * 关：退回旧的"整环一把 RDP"（simplifyClosed）。保留此开关只为改前/改后对照测试。
     */
    protectCorners?: boolean;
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

/**
 * 闭合环上的特征角下标：转角 ≥ CORNER_KEEP_DEG **且** 两侧邻边都不是像素级碎步。
 *
 * 边长下限取 max(CORNER_MIN_EDGE_PX, epsilon)：
 *   · epsilon 是"允许离原始边界多远"，台阶的步长必然 ≤ ε（否则 RDP 本就该保留它），
 *     所以用 ε 当下限能把台阶挡在外面，且**自动适配单位**（提取=px、皮张=mm）。
 *   · 真实特征颈（剪口 5.6mm、突出角 3.6mm）远大于 ε，不会被误伤。
 * 判据与 mergeCollinear 用同一个 turnDeg（同一段规则不再各判一次）。
 */
function cornerIndices(ring: readonly Pt[], epsilon: number): number[] {
    const n = ring.length;
    const out: number[] = [];
    if (n < 4) return out;
    const minEdge = Math.max(CORNER_MIN_EDGE_PX, epsilon);
    for (let i = 0; i < n; i++) {
        const a = ring[(i - 1 + n) % n];
        const b = ring[i];
        const c = ring[(i + 1) % n];
        if (turnDeg(a, b, c) < CORNER_KEEP_DEG) continue;
        // 两侧邻边都太短（像素碎步）→ 是台阶不是特征，跳过
        if (Math.hypot(b.x - a.x, b.y - a.y) < minEdge && Math.hypot(c.x - b.x, c.y - b.y) < minEdge) continue;
        out.push(i);
    }
    return out;
}

/**
 * 角点保护版闭合环精简（治「突出角 / 剪口被删」）。
 *
 * 【旧做法为什么丢角】simplifyClosed 把整环切成两半各跑一把 RDP，切点是「相距最远的两点」。
 *   RDP 的判据只有「这点离首尾连线多远」。一条 735mm 长边末端有个 3.6mm 的小台阶
 *   （瀚艺·JB053 实测的真实突出角），它到**整段长弦**的垂直距离被摊薄到 ε 以下 →
 *   整段拉直，台阶消失。真实 DXF 模板里它是显式端点，永远不会被摊薄。
 *
 * 【为什么不能直接在原始环上判角】（实测踩过两次）
 *   ① d3-contour 输出的环逐像素走，一条 18px 真实边被拆成 18 个 1px 台阶点，
 *      角点两侧边长在原始环上都是 1px → 按「邻边长度」判角判出 0 个，保护形同虚设。
 *   ② 若只按角度判，像素台阶本身就有 45~90° 转角 → 锯齿全被当特征角留下
 *      （断言 2.3 实测 600 点一个不删），把 GB-19「不要歪歪扭扭」打回原形。
 *   ③ 若切点只用角点，simplifyClosed 的那对「最远点」会落到段内被删 →
 *      外接框缩 1px，违反「摆正后每边变化 ≤1px」的尺寸契约（断言 1.0c/1.3c 实测）。
 *
 * 【本实现的三步】
 *   ① 先按旧尺度整环 RDP 得粗环 —— 删除尺度与改造前一致，粗环点（含那对最远点）
 *      天然满足既有尺寸契约；
 *   ② 粗环点回落到原始环下标，**全部**作为切点；
 *   ③ 逐段独立 simplifyPolyline —— 段端点 = 粗环点必留（外接框/面积不变），
 *      而段内的弦从「半圈周长」缩到「一条边」，长边末端的小台阶相对自己段弦的
 *      偏离不再被摊薄，超过 ε 就自动留下。
 *   复用已有 simplifyPolyline，不新写删除逻辑；粗环无变化时结果与旧版逐点相同。
 */
function simplifyClosedProtected(ring: readonly Pt[], epsilon: number): Pt[] {
    const coarse = simplifyClosed(ring, epsilon);
    const n = ring.length;
    if (coarse.length < 4 || n < 4) return coarse;

    /* ② 粗环点 → 原始环下标（RDP 保留点必与原环某点同坐标；用 Map 避免 O(n·k) 扫描）*/
    const at = new Map<string, number>();
    for (let i = 0; i < n; i++) {
        const k = `${ring[i].x}|${ring[i].y}`;
        if (!at.has(k)) at.set(k, i);
    }
    const seen = new Set<number>();
    for (const t of coarse) {
        const k = at.get(`${t.x}|${t.y}`);
        if (k !== undefined) seen.add(k);
    }
    const cuts = [...seen].sort((a, b) => a - b);
    if (cuts.length < 3) return coarse;

    /* ③ 逐段 RDP（段端点必留）*/
    const out: Pt[] = [];
    for (let s = 0; s < cuts.length; s++) {
        const a = cuts[s];
        const b = cuts[(s + 1) % cuts.length];
        const seg: Pt[] = [];
        if (b > a) {
            for (let i = a; i <= b; i++) seg.push(ring[i]);
        } else {
            for (let i = a; i < n; i++) seg.push(ring[i]);
            for (let i = 0; i <= b; i++) seg.push(ring[i]);
        }
        const sm = simplifyPolyline(seg, epsilon);
        /* 段首点 = 上一段末点（同一个粗环点），拼接只跳过首点，末点留着 */
        for (let i = out.length === 0 ? 0 : 1; i < sm.length; i++) out.push(sm[i]);
    }
    /* 闭合：最后一段末点 = 首点，去掉重复（输出契约：不含首尾重复点）*/
    if (out.length > 1) {
        const f = out[0];
        const l = out[out.length - 1];
        if (f.x === l.x && f.y === l.y) out.pop();
    }
    return out.length >= 3 ? out : coarse;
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
    /* 角点保护（默认开）：沿特征角切段各跑 RDP，角点作段端点必留。
       关掉 = 旧的整环一把 RDP，只留给改前/改后对照测试用。 */
    const reduced = opts.protectCorners === false ? simplifyClosed(pts, epsilon) : simplifyClosedProtected(pts, epsilon);
    let out = mergeCollinear(reduced, epsilon);
    /* 一个点都没删 → 原样返回（不做无意义的面积微调，引用语义上的"没变"）*/
    if (out.length < 3 || out.length === pts.length) return pts;
    /* 起点稳定：让输出从原环首点（若被保留）开始，锚点 0 不因精简而换位 */
    const k = out.findIndex((p) => p.x === pts[0].x && p.y === pts[0].y);
    if (k > 0) out = out.slice(k).concat(out.slice(0, k));
    if (opts.keepArea !== false) out = correctArea(out, target);
    return out;
}
