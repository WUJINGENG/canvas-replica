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
 * 不做什么：不改存档里的点（修复只进请求）、不碰解析器、不发请求。
 */
import polygonClipping from "polygon-clipping";
import { normalizePolygonToOrigin } from "./virtualStrip";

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

export function prepareEngineRing(points: ReadonlyArray<Pt>): PreparedRing {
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
