/**
 * layout/engineGeometry.ts —— 零件几何进排样引擎前的**唯一**校验 / 修复口（2026-11-26）
 *
 * 用户实测：排版卡「开始排版」→「排样失败：Simple polygon has non-consecutive duplicate vertices」。
 *   报错原文出自 jagua-rs 1.0.0 io/import.rs:278，后端 sparrow-native lib.rs:306 原样转出，整单失败。
 *   根因：DXF 里每条外轮廓画了两遍，解析器（dxf-parser.js connectElements）把两遍接成**绕两圈**的点串；
 *   4d226c6 后无片名的片也拿到几何，坏点串第一次送进了引擎。解析器不在本修复范围（改它牵连存档身份）。
 *
 * 本文件只做两件事，调用方只有 params.buildNestingRequest（送排唯一入口）与 freshness（解释没送排的零件）：
 *   ① engineRingIssue  —— 按引擎**导入口径**逐条复刻地判：这串点引擎收不收
 *        后端预处理  sparrowNativeService.js:394-409（ensureCCW → normalizeToOrigin → 显式闭合）
 *        jagua 导入  jagua-rs-1.0.0 io/import.rs:268-281（去收尾点 → 去相邻重复 → 不相邻重复即拒）
 *                    geometry/primitives/simple_polygon.rs:43-55（点数 / 重复点 / 边相交 / 零面积）
 *                    geometry/primitives/edge.rs:193-240（边相交判据，含端点相接）
 *        ★ jagua 用 f32：坐标先 Math.fround，每步运算也 fround —— f64 下不重的点在 f32 下可能重。
 *   ② prepareEngineRing —— 收就原样放行（请求逐字节不变）；不收就用 polygon-clipping 求并集取外圈，
 *        只有「并集恰好一块、无洞、外框不变、面积 = 原点串面积 / 整数圈数」才算修好，否则判修不了、给原因。
 *        面积基准不能用解析器的 areaMm2（那是外框面积），只能用点串自己的有向面积。
 *
 * ③ shapeDigestOf —— ★ 2026-11-27 形状指纹（排版结果签名、DXF 存档几何指纹**同一个函数**）：
 *        取引擎实际收到的那份几何（②的结果），规范化后 hash。刷新 / 重新解析 / 绕两圈 / 换起点 / 换方向 / 平移都不变，
 *        只有形状真的变了才变。修不了的零件也有指纹（带「跳过」前缀）—— 跳过件同样是排版输入的一部分。
 *
 * 不做什么：不改存档里的点（修复只进请求）、不碰解析器、不发请求。
 */
import polygonClipping from "polygon-clipping";
import { normalizePolygonToOrigin } from "./virtualStrip";
import { hash32 } from "./params";

type Pt = readonly [number, number];
export type EngineRing = Array<[number, number]>;

/** 外框允许误差（mm）：并集只会在交点处插点，外框应逐位不变；留 0.01mm 给浮点 */
const BOX_EPS_MM = 0.01;
/** 面积允许误差（相对）：重复描边的两圈不是逐点相同（178 点版 + 61 点版），留千分之一 */
const AREA_REL_EPS = 1e-3;

/* ══════════════ ① 引擎收不收（逐条复刻，出处见文件头）══════════════ */

const f = Math.fround;

/** float-cmp `approx_eq!(f32, a, b)` 默认口径：epsilon = f32::EPSILON 或 4 ulps */
function approxEqF32(a: number, b: number): boolean {
    if (a === b) return true;
    if (Math.abs(a - b) <= 1.1920929e-7) return true;
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat32(0, a);
    view.setFloat32(4, b);
    const ia = view.getInt32(0);
    const ib = view.getInt32(4);
    if (ia < 0 !== ib < 0) return false;
    return Math.abs(ia - ib) <= 4;
}

/** edge.rs edge_intersection（calc_loc=false）：外框不重叠 → 否；平行 → 否；t、u ∈ [0,1] → 相交（含端点相接）*/
function edgesCollide(p1: Pt, p2: Pt, p3: Pt, p4: Pt): boolean {
    const [x1, y1] = p1;
    const [x2, y2] = p2;
    const [x3, y3] = p3;
    const [x4, y4] = p4;
    if (Math.max(Math.min(x1, x2), Math.min(x3, x4)) > Math.min(Math.max(x1, x2), Math.max(x3, x4))) return false;
    if (Math.max(Math.min(y1, y2), Math.min(y3, y4)) > Math.min(Math.max(y1, y2), Math.max(y3, y4))) return false;
    const tNom = f(f(f(x2 - x4) * f(y4 - y3)) - f(f(y2 - y4) * f(x4 - x3)));
    const denom = f(f(f(x2 - x1) * f(y4 - y3)) - f(f(y2 - y1) * f(x4 - x3)));
    const uNom = f(f(f(x2 - x4) * f(y2 - y1)) - f(f(y2 - y4) * f(x2 - x1)));
    if (denom === 0) return false;
    const t = f(tNom / denom);
    const u = f(uNom / denom);
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function signedArea(points: ReadonlyArray<Pt>): number {
    let s = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
}

function boxOf(points: ReadonlyArray<Pt>): [number, number, number, number] {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of points) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    return [minX, minY, maxX, maxY];
}

/**
 * 引擎会不会拒收这串点（mm，任意起点 / 方向 / 是否重复收尾点）。
 * @returns null = 收；否则中文原因（给用户看）
 */
export function engineRingIssue(points: ReadonlyArray<Pt>): string | null {
    if (points.length < 3) return "轮廓点不足 3 个";
    if (!points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return "轮廓里有无效坐标";
    /* 后端预处理：逆时针 → 归零 → 显式闭合 */
    const ccw = signedArea(points) < 0 ? points.slice().reverse() : points.slice();
    const closed = normalizePolygonToOrigin(ccw);
    closed.push(closed[0]);
    /* jagua 导入（f32）*/
    const q: Array<[number, number]> = closed.map(([x, y]) => [f(x), f(y)]);
    if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
    const n0 = q.length;
    const drop: number[] = [];
    for (let i = 0; i < n0; i += 1) {
        const j = (i + 1) % n0;
        if (approxEqF32(q[i][0], q[j][0]) && approxEqF32(q[i][1], q[j][1])) drop.push(i);
    }
    for (const i of drop.reverse()) if (i < q.length) q.splice(i, 1);
    if (new Set(q.map(([x, y]) => `${x},${y}`)).size !== q.length) return "轮廓有不相邻的重复顶点（常见于同一条轮廓描了两遍）";
    if (q.length < 3) return "轮廓点不足 3 个";
    const n = q.length;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (i + 1 === j || (i === 0 && j === n - 1)) continue;
            if (edgesCollide(q[i], q[(i + 1) % n], q[j], q[(j + 1) % n])) return `轮廓自相交（第 ${i + 1}、${j + 1} 条边相交）`;
        }
    }
    let sigma = 0;
    for (let i = 0; i < n; i += 1) {
        const j = (i + 1) % n;
        sigma = f(sigma + f(f(q[i][1] + q[j][1]) * f(q[i][0] - q[j][0])));
    }
    if (sigma === 0) return "轮廓面积为 0";
    return null;
}

/* ══════════════ ② 收就放行，不收就修（修不了给原因）══════════════ */

export type PreparedRing =
    | { ok: true; points: EngineRing; repaired: boolean }
    | { ok: false; reason: string };

const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));

/**
 * 同一串点只判 / 修一次（送排、签名、过期判定都调它；按数组身份缓存，点串本身不可变）。
 * ⚠ 返回值是共享的，调用方不得原地改。
 */
const preparedCache = new WeakMap<ReadonlyArray<Pt>, PreparedRing>();
export function prepareEngineRing(points: ReadonlyArray<Pt>): PreparedRing {
    const hit = preparedCache.get(points);
    if (hit) return hit;
    const out = prepareUncached(points);
    preparedCache.set(points, out);
    return out;
}

function prepareUncached(points: ReadonlyArray<Pt>): PreparedRing {
    const issue = engineRingIssue(points);
    if (!issue) return { ok: true, points: points.map(([x, y]) => [x, y] as [number, number]), repaired: false };
    if (points.length < 3 || !points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return { ok: false, reason: issue };

    let merged: ReturnType<typeof polygonClipping.union>;
    try {
        merged = polygonClipping.union([points.map(([x, y]) => [x, y] as [number, number])]);
    } catch (e) {
        return { ok: false, reason: `${issue}，自动合并失败（${e instanceof Error ? e.message : String(e)}）` };
    }
    if (merged.length !== 1) return { ok: false, reason: `${issue}，合并后${merged.length ? `裂成 ${merged.length} 块` : "什么都不剩"}，无法判断哪块是零件` };
    if (merged[0].length > 1) return { ok: false, reason: `${issue}，合并后带 ${merged[0].length - 1} 个洞，送排会改变面积` };
    const outer: EngineRing = merged[0][0].map(([x, y]) => [x, y] as [number, number]);
    const last = outer[outer.length - 1];
    if (outer.length > 1 && last[0] === outer[0][0] && last[1] === outer[0][1]) outer.pop();

    /* 外框不变 */
    const b0 = boxOf(points);
    const b1 = boxOf(outer);
    const boxDiff = Math.max(...b0.map((v, i) => Math.abs(v - b1[i])));
    if (!(boxDiff <= BOX_EPS_MM)) return { ok: false, reason: `${issue}，合并后外框变了 ${fmt(boxDiff)}mm` };

    /* 面积不变：原点串 = 同一块形状绕 k 圈 → |有向面积| = k × 合并后面积，k 必须是正整数 */
    const rawArea = Math.abs(signedArea(points));
    const area = Math.abs(signedArea(outer));
    const turns = area > 0 ? Math.round(rawArea / area) : 0;
    if (!(turns >= 1) || Math.abs(rawArea / turns - area) > AREA_REL_EPS * area) {
        return { ok: false, reason: `${issue}，合并后面积对不上（原轮廓 ${fmt(rawArea / 100)}cm²，合并后 ${fmt(area / 100)}cm²）` };
    }

    const after = engineRingIssue(outer);
    if (after) return { ok: false, reason: `${issue}，合并后仍不合格：${after}` };
    return { ok: true, points: outer, repaired: true };
}

/* ══════════════ ③ 形状指纹（签名口径唯一实现）══════════════ */

/**
 * 签名口径版本。规范化规则一改就 +1：指纹串都带这个版本前缀，前缀不同 = 不可比
 * （调用方按「核对中」处理、等几何到了重算，绝不因为口径升级把结果判成过期）。
 */
export const SHAPE_DIGEST_VERSION = 2;
const SENDABLE_PREFIX = `g${SHAPE_DIGEST_VERSION}:`;
const SKIPPED_PREFIX = `x${SHAPE_DIGEST_VERSION}:`;
/**
 * 量化：0.01mm 一格，两步取整 —— 先吸掉浮点噪声（1e-6mm），再取 0.01mm 整格。
 *   CAD 坐标常落在 .xx5 上：直接 Math.round((x - minX) * 100) 时，整体平移后减法的末位误差会让 .5 两边跳
 *   （真实人造革 34 片里 2 片平移后指纹变了 —— assert-layout-refresh 3）。先取到 1e-6 整格，.xx5 就是精确的 .5，舍入方向固定。
 *   不用 toFixed：字符串舍入在 .xx5 边界上同样不稳定。
 */
const NOISE_PER_MM = 1e6;
const NOISE_PER_QUANT = 1e4;
const quantize = (mm: number) => Math.round(Math.round(mm * NOISE_PER_MM) / NOISE_PER_QUANT);

/** 整数点的二倍有向面积（量化后算，不受浮点影响）*/
function area2(q: ReadonlyArray<readonly [number, number]>): number {
    let s = 0;
    for (let i = 0; i < q.length; i += 1) {
        const a = q[i];
        const b = q[(i + 1) % q.length];
        s += a[0] * b[1] - b[0] * a[1];
    }
    return s;
}

/**
 * 规范化（★ 形状指纹的唯一口径）：
 *   ① 平移：外框左下角归零（整体平移不算变化）
 *   ② 量化：0.01mm 整数格
 *   ③ 去相邻重复点（含首尾闭合点）、去共线点（整数叉积 = 0，反复到不再变）
 *   ④ 方向：统一逆时针
 *   ⑤ 起点：最小 (x, y) 的顶点；并列时取整串字典序最小的那个旋转
 * 不做的：不判引擎收不收（那是 ②）、不改面积 / 形状。
 */
export function canonicalRing(points: ReadonlyArray<Pt>): Array<[number, number]> {
    let minX = Infinity;
    let minY = Infinity;
    for (const [x, y] of points) {
        if (Number.isFinite(x) && x < minX) minX = x;
        if (Number.isFinite(y) && y < minY) minY = y;
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return [];
    let q: Array<[number, number]> = [];
    for (const [x, y] of points) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        const p: [number, number] = [quantize(x - minX), quantize(y - minY)];
        const last = q[q.length - 1];
        if (!last || last[0] !== p[0] || last[1] !== p[1]) q.push(p);
    }
    while (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
    for (let changed = true; changed && q.length > 3; ) {
        changed = false;
        const keep: Array<[number, number]> = [];
        const n = q.length;
        for (let i = 0; i < n; i += 1) {
            const a = keep.length ? keep[keep.length - 1] : q[(i - 1 + n) % n];
            const b = q[i];
            const c = q[(i + 1) % n];
            const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
            const dup = b[0] === c[0] && b[1] === c[1];
            if (cross === 0 || dup) changed = true;
            else keep.push(b);
        }
        if (keep.length < 3) break;
        q = keep;
    }
    if (area2(q) < 0) q.reverse();
    let best = 0;
    const key = (s: number) => q.slice(s).concat(q.slice(0, s)).join(";");
    for (let i = 1; i < q.length; i += 1) {
        const a = q[i];
        const b = q[best];
        if (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])) best = i;
        else if (a[0] === b[0] && a[1] === b[1] && key(i) < key(best)) best = i;
    }
    return q.slice(best).concat(q.slice(0, best));
}

/** 规范化点串 → 指纹正文（两个 32 位 FNV 拼 64 位，只比「变没变」，不做安全用途）*/
function ringDigest(points: ReadonlyArray<Pt>): string {
    const text = canonicalRing(points).map(([x, y]) => `${x},${y}`).join(";");
    return hash32(text) + hash32(`${text.length}|${text}`);
}

const digestCache = new WeakMap<ReadonlyArray<Pt>, string>();
/**
 * 零件形状指纹（排版签名 / DXF 存档几何指纹共用）：取引擎实际收到的几何（prepareEngineRing），规范化后 hash。
 *   引擎收（含修好的）→ `g<版本>:…`；修不了、会被跳过 → `x<版本>:…`（按原点串规范化）。
 */
export function shapeDigestOf(points: ReadonlyArray<Pt>): string {
    const hit = digestCache.get(points);
    if (hit) return hit;
    const ring = prepareEngineRing(points);
    const out = ring.ok ? SENDABLE_PREFIX + ringDigest(ring.points) : SKIPPED_PREFIX + ringDigest(points);
    digestCache.set(points, out);
    return out;
}

/** 皮张（容器）指纹：容器不过引擎关口，直接规范化（同一套规则）*/
export function containerDigestOf(points: ReadonlyArray<Pt>): string {
    return SENDABLE_PREFIX + ringDigest(points);
}

/** 这份指纹是不是「修不了、跳过」的件 */
export function isSkippedDigest(digest: string): boolean {
    return digest.startsWith(SKIPPED_PREFIX);
}

/** 这份指纹是不是现在这套口径算的（老口径 / 缺 = 不可比）*/
export function isCurrentDigest(digest: string | undefined): digest is string {
    return !!digest && (digest.startsWith(SENDABLE_PREFIX) || digest.startsWith(SKIPPED_PREFIX));
}
