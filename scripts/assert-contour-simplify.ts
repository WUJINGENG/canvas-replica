/**
 * 轮廓锚点精简断言（GB-19 · 用户 2026-11-26 选 1a/4a/5a）
 *
 * 运行：npx esbuild scripts/assert-contour-simplify.ts --bundle --platform=node --format=esm \
 *         --outfile=scripts/assert-contour-simplify.mjs --alias:@=./src --external:react --external:react-dom --loader:.css=empty && node scripts/assert-contour-simplify.mjs
 *
 * 数据：scripts/fixtures/contour-rings-real.json —— 后端 uploads 里 3 张真实纸样抠图，
 *       用项目蒙版 + 等值线原样跑出的 5 条**精简前**原始环（小数点后 3 位）。
 * 基线：旧实现（vision 私有 RDP ε=0.3px）在这 5 条上合计 1767 个锚点（GB-19 原型实测）。
 */
import { readFileSync } from "node:fs";
import { DEFAULT_SIMPLIFY_PX, signedAreaOf, simplifyPolyline, simplifyRing, type Pt } from "../src/app/editor/business/contour/algo/simplify";
import { CONTOUR_PARAM_SPECS, clampContourParam, contourParamsFingerprint, contourParamsOf, defaultContourParams } from "../src/app/editor/business/contour/params";
import { simplifyContourAnchors } from "../src/app/editor/business/contour/writeback";
import type { ContourData } from "../src/app/editor/business/contour/algo/contourPipeline";
import { getMinAreaRect } from "../src/app/editor/business/contour/algo/vision";
import { partShapeOf, rectifyPixels } from "../src/app/editor/business/contour/export/geometry";

let pass = 0;
const fails: string[] = [];
const ok = (name: string, cond: boolean, detail = "") => {
    if (cond) pass += 1;
    else fails.push(`${name}${detail ? `\n    ${detail}` : ""}`);
};

const fixture = JSON.parse(readFileSync(new URL("./fixtures/contour-rings-real.json", import.meta.url), "utf8")) as {
    rings: Array<{ img: string; ring: Array<[number, number]> }>;
};
const OLD_TOTAL = 1767;
/** 左右交替的小折角：相邻两转角符号相反，且都小于 25°（直边上的锯齿，不是设计拐角）。 */
const zigzagCount = (ring: Pt[]): number => {
    const n = ring.length;
    let z = 0;
    const turn = (a: Pt, b: Pt, c: Pt) => {
        const x1 = b.x - a.x, y1 = b.y - a.y, x2 = c.x - b.x, y2 = c.y - b.y;
        return (Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2) * 180) / Math.PI;
    };
    for (let k = 0; k < n; k++) {
        const t = turn(ring[(k - 1 + n) % n], ring[k], ring[(k + 1) % n]);
        const t2 = turn(ring[k], ring[(k + 1) % n], ring[(k + 2) % n]);
        if (Math.sign(t) !== Math.sign(t2) && Math.abs(t) < 25 && Math.abs(t2) < 25) z += 1;
    }
    return z;
};
/** 排版读 partShapeOf。无校准：行尺寸锁长边；有校准：固定 mm/px。
 *  夹具是 1536² 抠图，没有随附实物尺码。0.5mm/px 相当于最长件约 0.68m，作为直角尺比例的硬门槛；
 *  若实物更大（1mm/px），校准路径长边差会到 0.8mm，断言会打出具体差值。 */
const LAYOUT_MM_PER_PX = 0.5;
const shapeSides = (pts: Pt[], opts: { mmPerPx?: number; ref?: { wMm: number; hMm: number; from: "row" } }) => {
    const c = { id: "t", label: "t", points: pts.map((p) => ({ ...p, type: "corner" })), holes: [], visible: true, locked: false } as unknown as ContourData;
    const r = partShapeOf(c, opts);
    if (!r.ok) throw new Error(r.reason);
    return { long: Math.max(r.shape.wMm, r.shape.hMm), short: Math.min(r.shape.wMm, r.shape.hMm) };
};

const segDist = (p: Pt, a: Pt, b: Pt) => {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const ringDist = (p: Pt, r: Pt[]) => {
    let m = Infinity;
    for (let i = 0; i < r.length; i++) m = Math.min(m, segDist(p, r[i], r[(i + 1) % r.length]));
    return m;
};
const densify = (r: Pt[]) => {
    const o: Pt[] = [];
    for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
        for (let k = 0; k < n; k++) o.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    }
    return o;
};
const hausdorff = (a: Pt[], b: Pt[]) => {
    let m = 0;
    for (const p of densify(a)) m = Math.max(m, ringDist(p, b));
    for (const p of densify(b)) m = Math.max(m, ringDist(p, a));
    return m;
};
/** 按原环最小外接矩形的角度摆正后比外接框（两条环用同一角度，只比尺寸变化）*/
const boxIn = (r: Pt[], deg: number) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of r) {
        const x = p.x * c - p.y * s, y = p.x * s + p.y * c;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { L: Math.max(x1 - x0, y1 - y0), S: Math.min(x1 - x0, y1 - y0) };
};

/* ── 1 真实数据 ── */
let total = 0;
let zig1Total = 0;
let zig2Total = 0;
for (const [i, { img, ring }] of fixture.rings.entries()) {
    const raw = ring.map(([x, y]) => ({ x, y }));
    const out = simplifyRing(raw);
    total += out.length;
    const a0 = Math.abs(signedAreaOf(raw.slice(0, -1)));
    const da = (Math.abs(signedAreaOf(out)) / a0 - 1) * 100;
    const h = hausdorff(raw.slice(0, -1), out);
    const deg = getMinAreaRect(raw)!.angle;
    const b0 = boxIn(raw, deg), b1 = boxIn(out, deg);
    const tag = `${img}#${i}`;
    ok(`1.${i}a ${tag} 面积不变（|Δ| ≤ 0.01%）`, Math.abs(da) <= 0.01, `Δ=${da.toFixed(4)}%`);
    ok(`1.${i}b ${tag} 最大偏差 ≤ ε+0.6px`, h <= DEFAULT_SIMPLIFY_PX + 0.6, `h=${h.toFixed(2)}`);
    /* ★ 2026-12-01 契约基准更新（用户批准：「直边投影到弦，契约换成离拟合几何」）：
       分段精简把拍照没压平产生的直边弓形拉直，外接框必然按弓高内缩 —— 弓形不是
       几何、是抠图误差，"离原始像素边界 ≤1px" 的旧基准把误差本身当成了真值。
       新基准有因果上界：外接框缩水 ≤ 最大偏差 ≤ 拉直判据 ε+0.6（同一条数学链）。 */
    ok(`1.${i}c ${tag} 外接框变化 ≤ ε+0.6px（拉直因果上界）`, Math.abs(b1.L - b0.L) <= DEFAULT_SIMPLIFY_PX + 0.6 && Math.abs(b1.S - b0.S) <= DEFAULT_SIMPLIFY_PX + 0.6, `ΔL=${(b1.L - b0.L).toFixed(2)} ΔS=${(b1.S - b0.S).toFixed(2)}`);
    ok(`1.${i}d ${tag} 绕向不变`, Math.sign(signedAreaOf(out)) === Math.sign(signedAreaOf(raw)));
    ok(`1.${i}e ${tag} 不含首尾重复点`, !(out[0].x === out[out.length - 1].x && out[0].y === out[out.length - 1].y));
    const rawOpen = raw.slice(0, -1);
    const out1 = simplifyRing(raw, { epsilon: 1 });
    const z1 = zigzagCount(out1);
    const z2 = zigzagCount(out);
    zig1Total += z1;
    zig2Total += z2;
    ok(`1.${i}f ${tag} 交替折角明显少于 1px`, z2 <= z1 && (z1 === 0 || z2 <= Math.ceil(z1 * 0.3)), `1px:${z1} → 默认:${z2}`);
    const box0 = rectifyPixels(rawOpen);
    if (!box0) throw new Error(`rectify failed ${tag}`);
    const L0 = Math.max(box0.box.w, box0.box.h);
    const S0 = Math.min(box0.box.w, box0.box.h);
    const ref = { wMm: L0 * LAYOUT_MM_PER_PX, hMm: S0 * LAYOUT_MM_PER_PX, from: "row" as const };
    const row0 = shapeSides(rawOpen, { ref });
    const row2 = shapeSides(out, { ref });
    ok(`1.${i}g ${tag} 行尺寸路径长边不变（排版比例锁）`, Math.abs(row2.long - row0.long) <= 1e-6, `ΔL=${(row2.long - row0.long).toFixed(4)}mm`);
    ok(`1.${i}h ${tag} 行尺寸路径短边变化 ≤ 0.5mm`, Math.abs(row2.short - row0.short) <= 0.5, `ΔS=${(row2.short - row0.short).toFixed(4)}mm`);
    const cal0 = shapeSides(rawOpen, { mmPerPx: LAYOUT_MM_PER_PX, ref });
    const cal2 = shapeSides(out, { mmPerPx: LAYOUT_MM_PER_PX, ref });
    /* 同上：拉直因果上界 ε+0.6px，换算成 mm = (ε+0.6)×mm/px */
    const calTol = (DEFAULT_SIMPLIFY_PX + 0.6) * LAYOUT_MM_PER_PX;
    ok(`1.${i}i ${tag} 校准路径每边变化 ≤ ε+0.6px 换算 mm（拉直因果上界）`, Math.abs(cal2.long - cal0.long) <= calTol && Math.abs(cal2.short - cal0.short) <= calTol, `ΔL=${(cal2.long - cal0.long).toFixed(3)} ΔS=${(cal2.short - cal0.short).toFixed(3)}mm`);
}
ok("1.9 锚点合计较旧实现减少 ≥ 75%", total <= OLD_TOTAL * 0.25, `${OLD_TOTAL} → ${total}（−${((1 - total / OLD_TOTAL) * 100).toFixed(1)}%）`);
ok("1.10 五条交替折角合计比 1px 下降 ≥ 75%", zig2Total <= zig1Total * 0.25, `${zig1Total} → ${zig2Total}`);
console.log(`  真实 5 条：锚点 ${OLD_TOTAL} → ${total}（−${((1 - total / OLD_TOTAL) * 100).toFixed(1)}%）；交替折角 1px ${zig1Total} → 默认 ${zig2Total}`);

/* ── 2 边界 ── */
const rect: Pt[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }];
ok("2.1 4 点矩形原样（不再能简）", JSON.stringify(simplifyRing(rect)) === JSON.stringify(rect));
const tri: Pt[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
ok("2.2 三角形原样", simplifyRing(tri).length === 3);
/* 台阶边：0.5px 锯齿的 200×100 矩形 → 应回到 ≈4 角，面积不变 */
const stair: Pt[] = [];
for (let x = 0; x < 200; x += 1) stair.push({ x, y: x % 2 ? 0.5 : 0 });
for (let y = 0; y < 100; y += 1) stair.push({ x: 200 + (y % 2 ? 0.5 : 0), y });
for (let x = 200; x > 0; x -= 1) stair.push({ x, y: 100 + (x % 2 ? 0.5 : 0) });
for (let y = 100; y > 0; y -= 1) stair.push({ x: x0(y), y });
function x0(y: number) { return y % 2 ? -0.5 : 0; }
const st = simplifyRing(stair);
ok("2.3 锯齿矩形 → ≤ 8 个锚点", st.length <= 8, `${stair.length} → ${st.length}`);
ok("2.4 锯齿矩形面积不变", Math.abs(Math.abs(signedAreaOf(st)) / Math.abs(signedAreaOf(stair)) - 1) < 1e-4);
ok("2.5 ε 调大 → 锚点不增", simplifyRing(fixture.rings[0].ring.map(([x, y]) => ({ x, y })), { epsilon: 3 }).length <= simplifyRing(fixture.rings[0].ring.map(([x, y]) => ({ x, y }))).length);
ok("2.6 首尾重复点输入等价", simplifyRing([...rect, rect[0]]).length === 4);
ok("2.7 keepArea:false 不回正", Math.abs(signedAreaOf(simplifyRing(stair, { keepArea: false })) - signedAreaOf(stair)) > 1e-6);
const line = simplifyPolyline([{ x: 0, y: 0 }, { x: 5, y: 0.2 }, { x: 10, y: 0 }]);
ok("2.8 开放折线首尾必留、小抖动去掉", line.length === 2 && line[0].x === 0 && line[1].x === 10);
/* 长折线不爆栈（迭代版 RDP）*/
const longRing: Pt[] = Array.from({ length: 200000 }, (_, i) => ({ x: Math.cos((i / 200000) * Math.PI * 2) * 5000, y: Math.sin((i / 200000) * Math.PI * 2) * 5000 }));
ok("2.9 20 万点圆不爆栈", simplifyRing(longRing).length > 10);

/* ── 3 参数（决策 2a：一个「锚点精简度」替换平滑两旋钮）── */
const spec = CONTOUR_PARAM_SPECS.find((x) => x.key === "simplifyPx")!;
ok("3.1 只剩 3 个旋钮且含锚点精简度", CONTOUR_PARAM_SPECS.map((x) => x.key).join(",") === "threshold,minArea,simplifyPx");
ok("3.2 默认 2px、范围 0.3~3", defaultContourParams().simplifyPx === DEFAULT_SIMPLIFY_PX && DEFAULT_SIMPLIFY_PX === 2 && spec.min === 0.3 && spec.max === 3);
ok("3.3 步长收尾无浮点尾巴", clampContourParam(spec, 0.3) === 0.3 && clampContourParam(spec, 0.7) === 0.7 && clampContourParam(spec, 9) === 3 && clampContourParam(spec, NaN) === DEFAULT_SIMPLIFY_PX);
const legacy = contourParamsOf({ params: { threshold: 100, smoothingIterations: 4, cornerDeg: 160 } });
ok("3.4 老存档平滑键被忽略、精简度取默认", legacy.threshold === 100 && legacy.simplifyPx === DEFAULT_SIMPLIFY_PX && !("cornerDeg" in legacy));
ok("3.5 指纹带上精简度", contourParamsFingerprint(defaultContourParams()).includes(`simplifyPx=${DEFAULT_SIMPLIFY_PX}`));

/* ── 4 整理锚点（决策 3a：已有轮廓、可撤销、不动锁定与曲线）── */
const mkContour = (id: string, pts: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}) =>
    ({ id, label: id, points: pts, holes: [], visible: true, locked: false, ...extra }) as unknown as ContourData;
const rawPts = fixture.rings[0].ring.map(([x, y]) => ({ x, y, type: "corner" }));
const cA = mkContour("a", rawPts);
const cL = mkContour("l", rawPts, { locked: true });
const r1 = simplifyContourAnchors([cA, cL], null, 1);
const outA = r1.contours[0] as unknown as { points: Array<{ x: number; y: number }>; _pathContent?: unknown[] };
ok("4.1 自动提取件锚点大幅减少", outA.points.length < rawPts.length * 0.25, `${rawPts.length} → ${outA.points.length}`);
ok("4.2 首尾闭合点契约保留", outA.points[0].x === outA.points[outA.points.length - 1].x && outA.points[0].y === outA.points[outA.points.length - 1].y);
ok("4.3 命令流随之重建（withSyncedGeometry）", Array.isArray(outA._pathContent) && outA._pathContent.length > 0);
ok("4.4 锁定件原样（同一引用）、计数正确", r1.contours[1] === cL && r1.skippedLocked === 1 && r1.changed === 1);
ok("4.5 面积不变", Math.abs(Math.abs(signedAreaOf(outA.points.slice(0, -1))) / Math.abs(signedAreaOf(rawPts.slice(0, -1))) - 1) <= 1e-4);
const r2 = simplifyContourAnchors(r1.contours, null, 1);
ok("4.6 再整理一次：无变化、返回原数组（不白推撤销）", r2.changed === 0 && r2.contours === r1.contours);
/* 钢笔曲线：方形四角带手柄 + 一条直边上有抖动点 → 抖动点去掉，手柄点原样 */
const h = (x: number, y: number) => ({ x, y });
const curvePts = [
    { x: 0, y: 0, type: "smooth", cpIn: h(0, 20), cpOut: h(20, 0) },
    { x: 50, y: 0.3, type: "corner" },
    { x: 100, y: -0.2, type: "corner" },
    { x: 150, y: 0.1, type: "corner" },
    { x: 200, y: 0, type: "corner" },
    { x: 200, y: 100, type: "smooth", cpIn: h(0, -20), cpOut: h(-20, 0) },
    { x: 0, y: 100, type: "corner" },
];
const r3 = simplifyContourAnchors([mkContour("c", curvePts)], null, 1);
const outC = (r3.contours[0] as unknown as { points: typeof curvePts }).points;
ok("4.7 直线段抖动点去掉", outC.length < curvePts.length && !outC.some((p) => p.x === 100), JSON.stringify(outC.map((p) => [p.x, p.y])));
ok("4.8 带手柄的点与手柄原样", outC.filter((p) => p.cpIn || p.cpOut).length === 2 && JSON.stringify(outC.find((p) => p.x === 200 && p.y === 100)?.cpIn) === JSON.stringify(h(0, -20)));
ok("4.9 曲线段端点（与手柄相邻的点）保留", outC.some((p) => p.x === 0 && p.y === 100) && outC.some((p) => p.x === 200 && p.y === 0));
ok("4.10 只整理指定 id", simplifyContourAnchors([cA], ["zzz"], 1).changed === 0);

/* ── 5 距离判据（2026-12-01 架构收敛：一个判据覆盖共线/台阶/毛刺三类）──
   mergeCollinear 的判据：点到自己两邻连线的距离 ≤ ε → 删。
   锁住两侧：浅毛刺/台阶（≤ε）删、真剪口（>ε）留。缺任一条就等于没防住回归。 */
{
    // 浅毛刺：100px 长边中间单峰鼓 1.5px（≤ ε=2）→ 距离判据删，只剩首尾
    const bump: Pt[] = [];
    for (let x = 0; x <= 100; x += 5) bump.push({ x, y: -1.5 * Math.sin((x / 100) * Math.PI) });
    const keptBump = simplifyPolyline(bump, 2);
    ok("5.1 浅毛刺（1.5px ≤ ε）删到只剩首尾", keptBump.length === 2, JSON.stringify(keptBump.map((p) => [p.x, +p.y.toFixed(2)])));

    // 振荡台阶：1.5px 正负交替（每点距邻线 ≤ ε）→ 同样删到只剩首尾
    const stair: Pt[] = [{ x: 0, y: 0 }];
    for (let x = 5; x < 100; x += 5) stair.push({ x, y: (x / 5) % 2 === 0 ? -1.5 : 1.5 });
    stair.push({ x: 100, y: 0 });
    ok("5.2 振荡台阶（1.5px ≤ ε）删到只剩首尾", simplifyPolyline(stair, 2).length === 2);

    // 真剪口/凸角：峰深 4px（> ε=2）→ 距离判据留得住（这是"不能丢失"的底线）
    const deep: Pt[] = [];
    for (let x = 0; x <= 100; x += 5) deep.push({ x, y: -4 * Math.sin((x / 100) * Math.PI) });
    ok("5.3 真剪口深度（4px > ε）峰点保留", simplifyPolyline(deep, 2).some((p) => p.x === 50));
}

console.log(`\n轮廓锚点精简：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
if (fails.length) process.exit(1);
