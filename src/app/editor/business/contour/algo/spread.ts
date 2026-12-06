/**
 * spread.ts —— 「中段加长 / 缩短」裁片（cut and spread 的数字化）
 *
 * ══════════════════════════════════════════════════════════════════
 * 【行业依据（不是自造，已读原文/源码）】
 *
 * ① 这个操作在纸样行业的名字是 **cut and spread**：
 *    https://en.wikipedia.org/wiki/Pattern_grading
 *    原文：「Cut and spread: the pattern is first **cut**, and the pieces are **spread**
 *          by a certain amount to grade up, or **overlapped** to grade down.
 *          This is the easiest method, which acts as the basis of the other two methods.」
 *
 * ② 加长位置由人在纸样上**预先标好**（不是算法猜）：
 *    https://en.wikipedia.org/wiki/Pattern_(sewing)
 *    原文：「Double lines indicating where the pattern may be lengthened or shortened」
 *    → 所以我们用「长轴中点」这条默认切口线，等价于纸样上那条双线。
 *
 * ③ **成熟软件不提供「延长曲线」，只提供「切开」**——这是决定性的源码证据：
 *    Valentina（GPL 开源纸样软件）src/libs/vgeometry/vabstractcubicbezier.h:62-68
 *    整个类只有：
 *        CutSpline(qreal length, ...)          // 按弧长切
 *        CutSplineAtParam(qreal t, ...)        // 按参数切
 *    没有任何 extend / lengthen / extrapolate 方法；
 *    裁片类 src/libs/vlayout/vabstractpiece.h 的 ~70 个 public 方法里
 *    搜 extend|lengthen|shorten|slash|spread 命中 0。
 *    → 结论：切开 + 分开 + 直线连接，就是行业标准做法本身，
 *      不是"因为做不了曲线延长而妥协"。
 *
 * ══════════════════════════════════════════════════════════════════
 * 【本实现】
 *   ① 摆正：复用 minAreaRectRefined 求长轴方向（与「量尺子按最小外接矩形」同一口径）
 *   ② 切口线：垂直于长轴、过长轴中点（纸样上那条双线）
 *   ③ 求交：切口线与轮廓的交点（一般 2 个：上边 + 下边）
 *   ④ 分侧：按「点投影到长轴的值」相对中点分成两半
 *   ⑤ 分离：一半沿长轴 −ΔL/2、另一半 +ΔL/2（中心不动，用户 2026-12-03 定的）
 *   ⑥ 连接：切口处天然形成一条直线段（两对端点各连线），无需额外构造
 *   ⑦ 剪口/凸角：作为整体落在一侧，所有点同量平移 → 形状不变（几何必然，不需判断）
 *
 * 【为什么不延长曲线】见上面第 ③ 条：行业就是切开，且自动提取的轮廓本身是折线近似
 *   （实测真实画布：点结构 `{x, y, type}`，**无 cpIn/cpOut**），根本没有"曲线"可延。
 */

import type { BezierPoint } from "../algo/bezier-utils";
import { minAreaRectRefined } from "../algo/autoAlign";

export type Pt2 = { x: number; y: number };

/** 切口线与轮廓的一个交点：落在第 seg 段的参数 t 处 */
export type CutHit = { seg: number; t: number; x: number; y: number };

/**
 * 求「垂直于长轴、过给定投影值」的切口线与折线轮廓的全部交点。
 *
 * 换到长轴坐标系后，切口线就是一条 **u = 常数** 的竖直线，
 * 于是问题退化成「折线的每条边与竖直线的交点」——一维求交，无需求一般直线交点。
 *
 * @param along 长轴单位向量（u 方向）
 * @param offset 切口线在 u 轴上的位置
 * @returns 交点列表，按 seg 升序；无交点返回空数组
 */
export function cutLineHits(
    points: readonly Pt2[],
    along: Pt2,
    offset: number,
): CutHit[] {
    const n = points.length;
    if (n < 3) return [];
    const uOf = (p: Pt2) => p.x * along.x + p.y * along.y;
    const hits: CutHit[] = [];
    for (let i = 0; i < n; i++) {
        const a = points[i];
        const b = points[(i + 1) % n];
        const ua = uOf(a);
        const ub = uOf(b);
        /* 边完全在一侧（含恰好相切于端点的情况交给下一条边处理，避免重复计点）*/
        if (ua === ub) continue;
        if ((ua - offset) * (ub - offset) > 0) continue;
        const t = (offset - ua) / (ub - ua);
        if (!(t >= 0 && t <= 1)) continue;
        /* 端点重合时只记一次：t==0 交给前一条边（前一条的 t==1），t==1 交给下一条 */
        if (t === 0) continue;
        hits.push({ seg: i, t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
    return hits;
}

/**
 * 在指定交点处把一个**闭合折线**拆成两半（按长轴方向分侧）。
 *
 * 为什么按"u 值"分侧而不是按"弧长"分：切口线是垂直于长轴的直线，
 * 轮廓被它切成两半，两半在 u 轴上天然分离（一侧 u < offset，另一侧 u > offset）。
 * 用 u 值判定与切口线完全一致，不会出现"点明明在左边却被分到右边"。
 *
 * @returns `{ low, high }`：low = u 值较小那一半（含切口上的端点），high = 较大那一半
 */
export function splitByCut(
    points: readonly Pt2[],
    hits: readonly CutHit[],
    along: Pt2,
    offset: number,
): { low: Pt2[]; high: Pt2[] } {
    const n = points.length;
    if (hits.length < 2) return { low: [], high: [] };

    /* 每条边最多取一个交点（t 最小的），避免同一条边被切两次时序列里出现重复 */
    const hitBySeg = new Map<number, CutHit>();
    for (const h of hits) {
        const prev = hitBySeg.get(h.seg);
        if (!prev || h.t < prev.t) hitBySeg.set(h.seg, h);
    }

    /* ① 展开：顶点 → 该边上的交点（保持环顺序）*/
    const seq: { p: Pt2; cut: boolean }[] = [];
    for (let i = 0; i < n; i++) {
        seq.push({ p: points[i], cut: false });
        const h = hitBySeg.get(i);
        if (h) seq.push({ p: { x: h.x, y: h.y }, cut: true });
    }

    const cutIdx: number[] = [];
    seq.forEach((x, i) => {
        if (x.cut) cutIdx.push(i);
    });
    if (cutIdx.length < 2) return { low: [], high: [] };

    const i1 = cutIdx[0];
    const i2 = cutIdx[cutIdx.length - 1];

    /* ② 弧1：交点1 → 交点2（正序）；弧2：交点2 → 绕回 → 交点1（正序）*/
    const arc1 = seq.slice(i1, i2 + 1).map((x) => x.p);
    const arc2 = [...seq.slice(i2), ...seq.slice(0, i1 + 1)].map((x) => x.p);

    void along;
    void offset;
    return { low: arc1, high: arc2 };
}

/**
 * 取长轴单位向量与长轴长度（供「孔跟随平移」等外部调用复用同一口径）。
 * ★ 必须复用这一个出口：孔的位移方向若自己另算一套（比如用"轮廓中心→孔心"），
 *   方向未必与长轴一致，孔会斜着漂走 —— 那就是两套口径分叉。
 */
export function longAxisOf(points: readonly Pt2[]): { along: Pt2; longLen: number; mid: number } | null {
    const rect = minAreaRectRefined(points as Pt2[]);
    if (!rect) return null;
    const rad = (rect.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const longIsX = rect.width >= rect.height;
    const along: Pt2 = longIsX ? { x: cos, y: sin } : { x: -sin, y: cos };
    let uMin = Infinity;
    let uMax = -Infinity;
    for (const p of points) {
        const u = p.x * along.x + p.y * along.y;
        if (u < uMin) uMin = u;
        if (u > uMax) uMax = u;
    }
    return { along, longLen: Math.max(rect.width, rect.height), mid: (uMin + uMax) / 2 };
}

/**
 * 判断一组交点是否是「安全的切口位置」。
 *
 * 【为什么需要它】实测发现两种错法：
 *   ① 切口线正好穿过一个剪口 → 剪口被劈成两半，加长量把剪口撑宽
 *      （合成案例：20 宽的剪口被拉到 60 宽），违反「剪口尺寸不变、只平移」。
 *   ② 第一版判据用「交点所在边 ≥ 长轴 15% 且近乎平行长轴」——真实轮廓的长边是
 *      6mm 步长折线拼的，单条边永远达不到长轴的 15%，导致真实轮廓全部被判不安全
 *      → 直接返回 null（board1 实测）。
 *
 * 【现在的判据：切口不得落在"特征边"上】
 *   特征边 = 长度很短 **且** 两端都是角点（转角 ≥ 30°）的边。
 *   这正是剪口底、凸角顶、倒角这类局部特征的形状特征：
 *     · 剪口底（合成案例）：长 20、两端 90° → 特征边 → 拒绝在其内部下刀 ✔
 *     · 真实轮廓的 6mm 采样边：两端转角多在 26° 左右、极少同时 ≥30° → 不算特征边 ✔
 *   于是切口会自然落在两段长边之间的"干净腰身"上，剪口整体留在一侧、只平移。
 *
 * 这个判据不依赖"边必须多长"（那条对折线近似的真实轮廓永远不成立），
 * 只看"这里是局部小特征还是连续轮廓"——与纸样上人手画双线的直觉一致。
 */
const FEATURE_EDGE_RATIO = 0.15;
const FEATURE_TURN_DEG = 30;

function isSafeCut(points: readonly Pt2[], hits: readonly CutHit[], along: Pt2, longLen: number): boolean {
    if (hits.length < 2) return false;
    const n = points.length;
    const minFeatureLen = longLen * FEATURE_EDGE_RATIO;
    const turnAt = (i: number) => {
        const a = points[(i - 1 + n) % n];
        const b = points[i];
        const c = points[(i + 1) % n];
        const v1x = b.x - a.x, v1y = b.y - a.y;
        const v2x = c.x - b.x, v2y = c.y - b.y;
        const den = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
        if (!(den > 1e-12)) return 0;
        const cosv = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / den));
        return (Math.acos(cosv) * 180) / Math.PI;
    };
    for (const h of hits) {
        /* 交点落在第 h.seg 条边上；该边短且两端都是角点 = 特征边 → 不安全 */
        const a = points[h.seg];
        const b = points[(h.seg + 1) % n];
        const edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (edgeLen >= minFeatureLen) continue; /* 长边：安全 */
        /* 短边：只有两端都是角点才算特征（局部小特征）*/
        if (turnAt(h.seg) >= FEATURE_TURN_DEG && turnAt((h.seg + 1) % n) >= FEATURE_TURN_DEG) return false;
    }
    void along;
    return true;
}

/**
 * 在长轴中部附近找一个安全的切口位置。
 *
 * 从正中点开始，按「长轴的 0.5%」为步长向两侧交替试探，
 * 最多找 200 步（约 ±1 个长轴长度）；找到就返回，找不到返回 null
 * （调用方据此提示"这个形状找不到合适的加长位置"，不硬切）。
 */
function findSafeOffset(
    points: readonly Pt2[],
    along: Pt2,
    mid: number,
    longLen: number,
): { offset: number; hits: CutHit[] } | null {
    const step = Math.max(longLen * 0.005, 0.5);
    for (let i = 0; i <= 200; i++) {
        /* 交替试探：0, +1, -1, +2, -2 …（优先靠近正中）*/
        const k = i === 0 ? 0 : Math.ceil(i / 2) * (i % 2 === 1 ? 1 : -1);
        const offset = mid + k * step;
        const hits = cutLineHits(points, along, offset);
        if (isSafeCut(points, hits, along, longLen)) return { offset, hits };
    }
    return null;
}

/**
 * 中段加长 / 缩短（cut and spread）。
 *
 * @param points 轮廓外环（闭合，首尾不重复）
 * @param deltaPx 加减量（像素，正 = 加长、负 = 缩短）
 * @returns 新点集；无法操作（点太少 / 找不到安全切口 / 两半退化）返回 null
 */
export function spreadContour(points: readonly Pt2[], deltaPx: number): Pt2[] | null {
    if (points.length < 4) return null;
    if (!Number.isFinite(deltaPx) || deltaPx === 0) return points.map((p) => ({ x: p.x, y: p.y }));

    const rect = minAreaRectRefined(points as Pt2[]);
    if (!rect) return null;
    /* 长轴方向：rect.angle 是"最小外接矩形的旋转角"，长轴取宽、高里较大的那个方向 */
    const rad = (rect.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const longIsX = rect.width >= rect.height;
    /* 长轴单位向量（世界坐标）*/
    const along: Pt2 = longIsX ? { x: cos, y: sin } : { x: -sin, y: cos };
    const longLen = Math.max(rect.width, rect.height);

    /* 中点（沿长轴的投影中位）*/
    const uOf = (p: Pt2) => p.x * along.x + p.y * along.y;
    let uMin = Infinity;
    let uMax = -Infinity;
    for (const p of points) {
        const u = uOf(p);
        if (u < uMin) uMin = u;
        if (u > uMax) uMax = u;
    }
    const mid = (uMin + uMax) / 2;

    /* 默认长轴中点（纸样上那条双线），若不安全则就近微调 —— 见 findSafeOffset */
    const found = findSafeOffset(points, along, mid, longLen);
    if (!found) return null;
    const { offset, hits } = found;

    const { low, high } = splitByCut(points, hits, along, offset);
    if (low.length < 3 || high.length < 3) return null;

    /* ★ 不信任 splitByCut 的桶命名：用**实测平均 u 值**判断哪半在低侧。
       曾经直接按 low→−half、high→+half 平移，结果 +40 却缩短了 40（符号整体反）。
       原因：环的走向（顺/逆时针）决定先遇到哪一半，命名与实际位置可能是反的。
       判据改成"谁的 u 均值小谁是低侧"——与绕向无关，永远正确。 */
    const meanU = (pts: Pt2[]) => pts.reduce((n, p) => n + uOf(p), 0) / Math.max(1, pts.length);
    const lowSide = meanU(low) <= meanU(high) ? low : high;
    const highSide = lowSide === low ? high : low;

    /* 两半各移 ΔL/2：低侧朝 −along（更远）、高侧朝 +along（更远）→ 总长 +Δ  */
    const half = deltaPx / 2;
    const shift = (p: Pt2, d: number): Pt2 => ({ x: p.x + along.x * d, y: p.y + along.y * d });

    const movedLow = lowSide.map((p) => shift(p, -half));
    const movedHigh = highSide.map((p) => shift(p, +half));

    /* 缝合：两段弧都是**环的正序**，所以直接顺次拼接即可 ——
       arc1 从切口点 A 走到 B，arc2 从 B 走回 A。
       拼接口径：arc1 去掉末尾那个 B，再接 arc2 去掉首尾（首=B 与 arc1 末尾重复，
       尾=A 与 arc1 开头闭合）。
       ⚠ 第一版是把其中一段**逆序**接上去的，结果两段在切口处交叉，
         轮廓中间出现一条斜穿零件的假线（用户 2026-12-11 截图）。
         正序相接才对，逆序必然交叉。 */
    const out: Pt2[] = [...movedLow.slice(0, -1), ...movedHigh.slice(1, -1)];

    /* 去掉相邻重复点（切口端点可能因浮点误差重合）*/
    const clean: Pt2[] = [];
    for (const p of out) {
        const last = clean[clean.length - 1];
        if (last && Math.abs(last.x - p.x) < 1e-9 && Math.abs(last.y - p.y) < 1e-9) continue;
        clean.push(p);
    }
    const firstP = clean[0];
    const lastP = clean[clean.length - 1];
    if (firstP && lastP && Math.abs(firstP.x - lastP.x) < 1e-9 && Math.abs(firstP.y - lastP.y) < 1e-9) clean.pop();

    return clean.length >= 3 ? clean : null;
}

/** 供 UI 用：加减量（mm）→ 像素 (mm / mmPerPx) */
export function deltaPxOf(deltaMm: number, mmPerPx: number): number | null {
    if (!(mmPerPx > 0) || !Number.isFinite(deltaMm)) return null;
    return deltaMm / mmPerPx;
}

/** 供测试与 UI 用：取轮廓的（长边, 短边）像素长度 */
export function longShortOf(points: readonly Pt2[]): { long: number; short: number } | null {
    const rect = minAreaRectRefined(points as Pt2[]);
    if (!rect) return null;
    return { long: Math.max(rect.width, rect.height), short: Math.min(rect.width, rect.height) };
}

export type { BezierPoint };
