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

export type SimplifyOptions = {
    /** 最大偏差（与点同单位），默认 DEFAULT_SIMPLIFY_PX */
    epsilon?: number;
    /** 面积回正，默认开 */
    keepArea?: boolean;
    /**
     * 角点保护，默认开。开：先按特征角（转角≥30°）找出切点，沿角把闭合环切成若干开放段，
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
 * 段边界角点阈值（度）—— 锚定三份真实 DXF（2026-11-30 实测）：
 *   森卡接缝转角 94.8%≥10°、50.7% 在 80~100°；君梓剪口 127°/突出 63°；瀚艺剪口 128~133°。
 *   而曲边采样点每点转角 P90 仅 26.68° → 30° 把「真角」与「曲边采样/台阶」干净分开。
 */
const CORNER_KEEP_DEG = 30;

/**
 * 直线段容差 = **契约值本身**（ε + 0.6px，见 assert-contour-simplify 1.2b/1.4b）。
 *
 * 【为什么必须等于契约值，不是 ε+1.5 也不是相对弦长】（实测两次踩坑）
 *   · 相对项 0.8‰×弦长：board1 的 1400px 长边 → 容差 11px，把端部 5~10px 的**真实斜切**
 *     当波浪填平 → 面积虚增 0.18%、回正后每边缩 2.9px（断言 1.4c/1.4h）。
 *     直边歪扭来自纸面起伏 + 抠图噪声，幅值由成像质量决定（≤3px），与边长无关。
 *   · 绝对 ε+1.5=3.5px：leather2 分段后摆正框短边缩 2.31px（>1px 契约）。
 *   因果账：删掉一个内部点，输出折线离它最远 = 该点到两端连线的距离。
 *   所以只要「段内 maxDev ≤ 契约值」，删点后**任意点离原始边界的偏离都不超过契约值**，
 *   摆正框缩水也被同一上界约束 → 判据取 ε+0.6，与既有契约同源，不是调出来的数。
 *   超过它的段（真实斜切、深曲边）判为曲线段，内部点保留。
 */
function straightTol(chord: number, epsilon: number): number {
    void chord;
    return epsilon + 0.6;
}

/**
 * 粗环上的角点下标（段边界）：转角 ≥ CORNER_KEEP_DEG 且邻边不是像素碎步。
 * 邻边下限 max(4px, ε)：真实特征颈最短 3.6mm≈12px，台阶步长 ≤ε —— 两个数量级的间隙。
 * ★ 深度判据**不在这里**：毛刺已由 removeSpikes 在切段前统一剔除（一件事一个 owner）。
 *   到 cornerIndices 时环上已无浅毛刺角，这里只负责"哪些是真角点"。
 */
function cornerIndices(ring: readonly Pt[], epsilon: number): number[] {
    const n = ring.length;
    const out: number[] = [];
    if (n < 4) return out;
    const minEdge = Math.max(4, epsilon);
    for (let i = 0; i < n; i++) {
        const a = ring[(i - 1 + n) % n];
        const b = ring[i];
        const c = ring[(i + 1) % n];
        if (turnDeg(a, b, c) < CORNER_KEEP_DEG) continue;
        if (Math.hypot(b.x - a.x, b.y - a.y) < minEdge && Math.hypot(c.x - b.x, c.y - b.y) < minEdge) continue;
        out.push(i);
    }
    return out;
}

/**
 * 分段精简 —— 复刻真实 DXF 模板的画法（用户 2026-12-01：「根据大轮廓分成 5 段，
 * 剪口和突出单独来看」；样本实测森卡平均 8.4 段/轮廓、62.8% 直线段只有 2 顶点）。
 *
 * 【流程】
 *   ① simplifyClosed（传统 RDP，dmax>ε 才留）得粗环 —— 像素台阶已删；
 *   ② cornerIndices 找角点（转角≥30°+邻边≥max(4px,ε)）→ 切成段。**剪口/突出角的
 *      顶点天然是角点**，作为段端点必留 —— 这就是「单独来看」：不参与直线/曲线判定；
 *      毛刺假角不在这里判 —— 它的深度（1~2.8px）≤ ε，由后面 mergeCollinear 的
 *      距离判据统一删（一个判据覆盖共线/台阶/毛刺，不另立 owner）；
 *   ④ 每段判直线：内部点到首尾弦 maxDev ≤ straightTol(=ε+0.6) → 只留两端。
 *      同时解决：直边弓形点（拍照没压平）被删 = 拉直；锚点随之下降。
 *   ⑤ 曲线段：内部点原样保留（样本曲线也是折线近似，6.34mm 步长，不用贝塞尔）。
 *   ⑥ 外接框四至点必留 —— board1 实测：端部极值点被删 → 摆正框缩 2.9px，违反契约。
 *
 * 【无角点的环】（纯圆/纯凸件）→ 整环视为一条曲线段，粗环原样返回。
 */
function simplifyClosedProtected(ring: readonly Pt[], epsilon: number): Pt[] {
    const coarse = simplifyClosed(ring, epsilon);
    const n = coarse.length;
    if (n < 4) return coarse;
    const cs = cornerIndices(coarse, epsilon);
    if (cs.length < 2) return coarse;

    /* 外接框四至点（按原始环找，粗环点是原环点子集，坐标回标）—— 永不删 */
    let oMinX = 0, oMaxX = 0, oMinY = 0, oMaxY = 0;
    for (let i = 1; i < ring.length; i++) {
        if (ring[i].x < ring[oMinX].x) oMinX = i;
        if (ring[i].x > ring[oMaxX].x) oMaxX = i;
        if (ring[i].y < ring[oMinY].y) oMinY = i;
        if (ring[i].y > ring[oMaxY].y) oMaxY = i;
    }
    const extreme = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
        const p = coarse[i];
        for (const oi of [oMinX, oMaxX, oMinY, oMaxY]) {
            if (p.x === ring[oi].x && p.y === ring[oi].y) extreme[i] = 1;
        }
    }

    const keep = new Uint8Array(n);
    for (const i of cs) keep[i] = 1;
    keep[0] = 1; /* 锚点 0 = 起点稳定契约的基准 */
    for (let s = 0; s < cs.length; s++) {
        const a = cs[s];
        const b = cs[(s + 1) % cs.length];
        const idx: number[] = [];
        if (b > a) {
            for (let i = a; i <= b; i++) idx.push(i);
        } else {
            for (let i = a; i < n; i++) idx.push(i);
            for (let i = 0; i <= b; i++) idx.push(i);
        }
        if (idx.length < 3) continue; /* 相邻角点之间没有内部点 */
        const A = coarse[idx[0]];
        const B = coarse[idx[idx.length - 1]];
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const chord = Math.hypot(dx, dy);
        if (!(chord > 8)) {
            for (const i of idx) keep[i] = 1; /* 弦太短：小特征段，整段保留 */
            continue;
        }
        const nx = -dy / chord;
        const ny = dx / chord;
        let maxDev = 0;
        for (let k = 1; k < idx.length - 1; k++) {
            const p = coarse[idx[k]];
            const d = Math.abs((p.x - A.x) * nx + (p.y - A.y) * ny);
            if (d > maxDev) maxDev = d;
        }
        if (maxDev > straightTol(chord, epsilon)) {
            /* 曲线段：内部点是形状本身，保留 */
            for (let k = 1; k < idx.length - 1; k++) keep[idx[k]] = 1;
        }
        /* 直线段：内部点不 keep → 只留两端 = 样本的两点直线画法 */
    }
    for (let i = 0; i < n; i++) if (extreme[i]) keep[i] = 1;

    const out: Pt[] = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push({ x: coarse[i].x, y: coarse[i].y });
    return out.length >= 3 ? out : coarse;
}

/**
 * 局部删点（闭合环）—— 一个判据覆盖三种"该删的点"，循环到稳定。
 *
 * 【判据】点到自己两邻连线的距离 ≤ ε → 删。
 *   这一条同时命中三类点，所以不需要为每类各写一个过滤器（曾写过 cornerDepth
 *   窗口式毛刺过滤，实测删点后窗口重算 → 逐轮蚕食不幂等，且偏离叠加破 Hausdorff 契约）：
 *   · 共线点：距离 ≈0（旧实现用"转角 < 4°"判共线，漏掉了"转角 4~30° 的浅台阶"，
 *     那是锯齿的主要来源；距离判据把它们一并覆盖）；
 *   · 像素台阶：转角 45~90° 但距离仅 0.5~1px（≤ε）→ 删；
 *   · 抠图毛刺：转角 30~60°、深度 1~2.8px（≤ε）→ 删。
 *   真剪口/突出角的深度 3.9~20px > ε → 距离判据天然留得住，不需要"开口深度"这套。
 *
 * 【为什么不再看转角】距离 ≤ε 已经蕴含"删掉它形状几乎不变"，
 *   转角大但距离小的点（毛刺/台阶）正是要删的；转角小距离大的点（长弧中点）
 *   距离判据自己就会拦住。再加转角条件只会漏删。
 *
 * 【幂等】循环到"没有任何点满足删除条件"才停 → 输出是自身的不动点。
 * 【保底】至少留 3 点。
 */
function mergeCollinear(ring: Pt[], epsilon: number): Pt[] {
    const pts = ring.slice();
    let changed = true;
    while (changed && pts.length > 3) {
        changed = false;
        for (let i = 0; i < pts.length && pts.length > 3; i++) {
            const a = pts[(i - 1 + pts.length) % pts.length];
            const b = pts[i];
            const c = pts[(i + 1) % pts.length];
            if (segDist(b, a, c) <= epsilon) {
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
 *
 * ★ keepIdx（默认无）：这些点**不参与移动**。分段精简填平凹侧波浪后面积不降反升，
 *   回正系数变负 = 全体向内收 —— 极值点（外接框四至）若跟着收，摆正后每边缩 2.9px，
 *   违反「≤1px」尺寸契约（board1 实测）。面积是全局软约束，外接框是排版硬契约：
 *   冻结 4 个极值点，其余点照常回正，面积误差由它们吸收。
 */
function correctArea(ring: Pt[], targetAbsArea: number, keepIdx?: Uint8Array): Pt[] {
    let cur = ring;
    /* 迭代到收敛：d = (target−|a|)/周长 是一阶线性近似，每轮按当前面积重算（牛顿式），
       残差平方级下降。原来固定 2 轮对"删点较多、周长缩短"的形状欠收敛
       （leather1#1 回正前欠 0.30%，2 轮后仍残 0.0105% > 0.01% 契约）。
       收敛判据：|d| 小到位移 < 1e-4px 量级即停；上限 8 轮防退化振荡。 */
    for (let iter = 0; iter < 8; iter++) {
        const a = signedAreaOf(cur);
        const per = perimeterOf(cur);
        if (!(per > 0) || a === 0) return cur;
        const d = (targetAbsArea - Math.abs(a)) / per;
        if (Math.abs(d) < 1e-4) return cur;
        const s = a > 0 ? 1 : -1;
        const n = cur.length;
        cur = cur.map((p, i) => {
            if (keepIdx && keepIdx[i]) return { x: p.x, y: p.y };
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
    /* 分段精简（默认开）：粗环 → 角点切段 → 直线段只留两端、曲线段保留、角点/极值点必留。
       关掉 = 整环一把 RDP（自适应 ε 仍生效），留给改前/改后对照测试用。 */
    const reduced = opts.protectCorners === false ? simplifyClosed(pts, epsilon) : simplifyClosedProtected(pts, epsilon);
    let out = mergeCollinear(reduced, epsilon);
    /* 一个点都没删 → 原样返回（不做无意义的面积微调，引用语义上的"没变"）*/
    if (out.length < 3 || out.length === pts.length) return pts;
    /* 起点稳定：让输出从原环首点（若被保留）开始，锚点 0 不因精简而换位 */
    const k = out.findIndex((p) => p.x === pts[0].x && p.y === pts[0].y);
    if (k > 0) out = out.slice(k).concat(out.slice(0, k));
    if (opts.keepArea !== false) {
        /* 只在"向内收"时冻结外接框四至点。
           因果：分段把凹侧波浪填平 → 面积不降反升 → 回正系数 d<0 = 全体向内收 →
           极值点跟着收，摆正框缩 1.3px（leather2#3 实测）。向内收必然缩框，所以
           d<0 时冻结四至（面积误差由其余点吸收）；d>0 向外扩不缩框、且四点矩形
           （锯齿矩形断言 2.4）全靠全体移动补面积，绝不能冻结。 */
        const aNow = Math.abs(signedAreaOf(out));
        const inward = aNow > target;
        let frozen: Uint8Array | undefined;
        if (inward) {
            const m = out.length;
            let eMinX = 0, eMaxX = 0, eMinY = 0, eMaxY = 0;
            for (let i = 1; i < m; i++) {
                if (out[i].x < out[eMinX].x) eMinX = i;
                if (out[i].x > out[eMaxX].x) eMaxX = i;
                if (out[i].y < out[eMinY].y) eMinY = i;
                if (out[i].y > out[eMaxY].y) eMaxY = i;
            }
            frozen = new Uint8Array(m);
            frozen[eMinX] = 1; frozen[eMaxX] = 1; frozen[eMinY] = 1; frozen[eMaxY] = 1;
        }
        out = correctArea(out, target, frozen);
    }
    return out;
}
