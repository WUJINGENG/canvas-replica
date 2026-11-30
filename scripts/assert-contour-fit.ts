/**
 * 轮廓几何拟合断言（fit.ts —— 「几何意图」层）
 *
 * 运行：npx esbuild scripts/assert-contour-fit.ts --bundle --platform=node --format=esm \
 *         --outfile=scripts/assert-contour-fit.mjs --alias:@=./src --external:react --external:react-dom --loader:.css=empty && node scripts/assert-contour-fit.mjs
 *
 * 为什么单独一组（不复用 simplify 的断言）：
 *   simplify 只管「删点」，fit 管「这条边是直线/圆弧/曲线、角在哪」。
 *   两件事、两个 owner、两套判据。fit 的核心承诺是：
 *     ① 该直的直、该圆的圆、该尖的尖（真实模板锚点极少）
 *     ② 拟合后的曲线离原始点不超过容差（= 锯齿被压到容差内）
 *     ③ 面积不缩水（排版用料靠它）
 *   这三条 simplify 断言一条都覆盖不到。
 *
 * 数据：合成图形（矩形/圆/L形/圆角矩形，真值已知）+ scripts/fixtures/contour-rings-real.json
 *       （后端真实纸样抠图跑出的 5 条环，1537~4133 点）。
 */
import { readFileSync } from "node:fs";
import { fitRing, CORNER_DEG, type FitResult } from "../src/app/editor/business/contour/algo/fit";
import { simplifyRing, signedAreaOf, type Pt } from "../src/app/editor/business/contour/algo/simplify";
import { bezierContourToPolyline } from "../src/app/editor/business/contour/algo/bezier-utils";

let pass = 0;
const fails: string[] = [];
const ok = (name: string, cond: boolean, detail = "") => {
    if (cond) pass += 1;
    else fails.push(`${name}${detail ? `\n    ${detail}` : ""}`);
};

/* ────────────────────── 工具 ────────────────────── */

/** 沿矩形周长每 step 像素走一圈，带 ±amp 的法向抖动（模拟像素台阶）*/
function jaggedRect(w: number, h: number, step = 3, amp = 0.5): Pt[] {
    const pts: Pt[] = [];
    const push = (x: number, y: number, nx: number, ny: number) => {
        const j = ((pts.length * 2654435761) % 1000) / 1000 - 0.5; // 稳定伪随机
        pts.push({ x: x + nx * j * 2 * amp, y: y + ny * j * 2 * amp });
    };
    for (let x = 0; x < w; x += step) push(x, 0, 0, -1);
    for (let y = 0; y < h; y += step) push(w, y, 1, 0);
    for (let x = w; x > 0; x -= step) push(x, h, 0, 1);
    for (let y = h; y > 0; y -= step) push(0, y, -1, 0);
    return pts;
}

/** 圆：每 degStep 度一个点，带 ±amp 径向抖动 */
function jaggedCircle(cx: number, cy: number, r: number, degStep = 3, amp = 0.5): Pt[] {
    const pts: Pt[] = [];
    let i = 0;
    for (let a = 0; a < 360; a += degStep) {
        const rad = (a * Math.PI) / 180;
        const j = (((i++ * 40503) % 1000) / 1000 - 0.5) * 2 * amp;
        pts.push({ x: cx + (r + j) * Math.cos(rad), y: cy + (r + j) * Math.sin(rad) });
    }
    return pts;
}

/** L 形（6 个直角），沿边走一圈带抖动 */
function jaggedL(step = 3, amp = 0.5): Pt[] {
    // 顶点：(0,0)(100,0)(100,40)(40,40)(40,100)(0,100)
    const V: Pt[] = [
        { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 40 },
        { x: 40, y: 40 }, { x: 40, y: 100 }, { x: 0, y: 100 },
    ];
    const pts: Pt[] = [];
    let i = 0;
    for (let e = 0; e < V.length; e++) {
        const a = V[e], b = V[(e + 1) % V.length];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len; // 法向
        for (let s = 0; s < len; s += step) {
            const t = s / len;
            const j = (((i++ * 2246822519) % 1000) / 1000 - 0.5) * 2 * amp;
            pts.push({ x: a.x + (b.x - a.x) * t + nx * j, y: a.y + (b.y - a.y) * t + ny * j });
        }
    }
    return pts;
}

/** 拟合曲线（锚点→折线）到原始点集的最大偏差：每个原始点到拟合折线最近点的距离取最大 */
function maxDeviation(ring: Pt[], fitted: Pt[]): number {
    let worst = 0;
    for (const p of ring) {
        let best = Infinity;
        for (let i = 0; i < fitted.length; i++) {
            const a = fitted[i], b = fitted[(i + 1) % fitted.length];
            best = Math.min(best, segDist(p, a, b));
        }
        worst = Math.max(worst, best);
    }
    return worst;
}
function segDist(p: Pt, a: Pt, b: Pt): number {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
const anchorsToPoly = (r: FitResult): Pt[] => bezierContourToPolyline(r.anchors, 24);

/* ══════════════════ 一、矩形：该直直、该尖尖 ══════════════════ */
{
    const ring = jaggedRect(120, 80);
    const r = fitRing(ring, { tolPx: 2 });
    const poly = anchorsToPoly(r);
    ok("1.1 矩形锚点极少（≤12，不是几百）", r.anchors.length <= 12, `实际 ${r.anchors.length}（原 ${ring.length} 点）`);
    ok("1.2 四个角都判成 corner", r.anchors.filter((a) => a.type === "corner").length >= 4, `corner=${r.anchors.filter((a) => a.type === "corner").length}`);
    ok("1.3 面积不缩水（±3%）", Math.abs(Math.abs(signedAreaOf(poly)) - Math.abs(signedAreaOf(ring))) / Math.abs(signedAreaOf(ring)) < 0.03,
        `拟合 ${Math.abs(signedAreaOf(poly)).toFixed(0)} vs 原 ${Math.abs(signedAreaOf(ring)).toFixed(0)}`);
    ok("1.4 锯齿被压进容差（最大偏差 ≤ 2.5px）", maxDeviation(ring, poly) <= 2.5, `最大偏差 ${maxDeviation(ring, poly).toFixed(2)}px`);
    ok("1.5 无圆弧误判（矩形不该出 ARC）", r.arcs.length === 0, `arcs=${r.arcs.length}`);
}

/* ══════════════════ 二、圆：拟合成整圆 ══════════════════ */
{
    const ring = jaggedCircle(100, 100, 60);
    const r = fitRing(ring, { tolPx: 2 });
    ok("2.1 识别为整圆", r.isCircle, `isCircle=${r.isCircle} anchors=${r.anchors.length}`);
    ok("2.2 只有一个 ARC 且是 full", r.arcs.length === 1 && r.arcs[0].full === true, JSON.stringify(r.arcs.map((a) => ({ full: a.full, r: +a.r.toFixed(1) }))));
    ok("2.3 半径 ≈ 60（±2）", r.arcs.length === 1 && Math.abs(r.arcs[0].r - 60) <= 2, r.arcs[0] ? `r=${r.arcs[0].r.toFixed(2)}` : "无弧");
    ok("2.4 圆心 ≈ (100,100)", r.arcs.length === 1 && Math.hypot(r.arcs[0].cx - 100, r.arcs[0].cy - 100) <= 2, r.arcs[0] ? `c=(${r.arcs[0].cx.toFixed(1)},${r.arcs[0].cy.toFixed(1)})` : "无弧");
    ok("2.5 锚点少（≤8，KAPPA 四段）", r.anchors.length <= 8, `实际 ${r.anchors.length}`);
    ok("2.6 面积 ≈ πr²（±3%）", Math.abs(Math.abs(signedAreaOf(anchorsToPoly(r))) - Math.PI * 3600) / (Math.PI * 3600) < 0.03,
        `拟合 ${Math.abs(signedAreaOf(anchorsToPoly(r))).toFixed(0)} vs 理论 ${(Math.PI * 3600).toFixed(0)}`);
}

/* ══════════════════ 三、L 形：6 个直角全保住 ══════════════════ */
{
    const ring = jaggedL();
    const r = fitRing(ring, { tolPx: 2 });
    ok("3.1 L 形锚点 ≤ 14", r.anchors.length <= 14, `实际 ${r.anchors.length}（原 ${ring.length} 点）`);
    ok("3.2 六个角都判 corner（凹角也算）", r.anchors.filter((a) => a.type === "corner").length >= 6, `corner=${r.anchors.filter((a) => a.type === "corner").length}`);
    ok("3.3 锯齿压进容差（≤2.5px）", maxDeviation(ring, anchorsToPoly(r)) <= 2.5, `最大偏差 ${maxDeviation(ring, anchorsToPoly(r)).toFixed(2)}px`);
    ok("3.4 不误判成圆", !r.isCircle && r.arcs.length === 0, `isCircle=${r.isCircle} arcs=${r.arcs.length}`);
}

/* ══════════════════ 四、退化与兜底 ══════════════════ */
{
    const tri: Pt[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 8 }, { x: 0, y: 0 }];
    const r = fitRing(tri, { tolPx: 2 });
    ok("4.1 点太少（<4）原样返回 corner", r.anchors.length === 3 && r.anchors.every((a) => a.type === "corner"), JSON.stringify(r.anchors.map((a) => a.type)));
    const two: Pt[] = [{ x: 0, y: 0 }, { x: 5, y: 5 }];
    ok("4.2 两点环不抛错", (() => { try { fitRing(two, { tolPx: 2 }); return true; } catch { return false; } })());
    const allSame: Pt[] = Array.from({ length: 20 }, () => ({ x: 3, y: 4 }));
    ok("4.3 全重合点不抛错、不产出 NaN", (() => { try { const x = fitRing(allSame, { tolPx: 2 }); return x.anchors.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y)); } catch { return false; } })());
}

/* ══════════════════ 五、容差越大越激进 ══════════════════ */
{
    /* ★ 喂 simplify 之后的环 —— fitRing 的契约就是「消费 simplify 的输出」（见 fit.ts 头）。
       直接喂原始噪声点时，±0.8px 抖动在 step=2 下会产生 38° 的假拐角，
       那不是 fit 该处理的事（去噪是 simplify 的职责），所以这里按真实管线测。 */
    const raw = jaggedRect(160, 120, 2, 0.8);
    const ring = simplifyRing(raw, { epsilon: 2 });
    const a2 = fitRing(ring, { tolPx: 2 }).anchors.length;
    const a6 = fitRing(ring, { tolPx: 6 }).anchors.length;
    ok("5.1 容差 6px 的锚点 ≤ 容差 2px", a6 <= a2, `tol2=${a2} tol6=${a6}`);
    ok("5.2 拟合后锚点远少于精简后点数", a2 <= Math.max(8, ring.length / 3) && a6 <= Math.max(8, ring.length / 3),
        `精简后 ${ring.length}，tol2=${a2}，tol6=${a6}`);
    ok("5.3 相对原始点数仍是数量级下降", a2 < raw.length / 10, `原 ${raw.length} → 精简 ${ring.length} → 拟合 ${a2}`);
}

/* ══════════════════ 六、真实夹具：大幅缩点且不失真 ══════════════════ */
{
    const fixture = JSON.parse(readFileSync(new URL("./fixtures/contour-rings-real.json", import.meta.url), "utf8")) as {
        rings: Array<{ img: string; ring: Array<[number, number]> }>;
    };
    let sumBefore = 0, sumAfter = 0;
    const rows: string[] = [];
    for (const f of fixture.rings) {
        const raw = f.ring.map((p) => ({ x: p[0], y: p[1] }));
        const simp = simplifyRing(raw, { epsilon: 2 });
        const r = fitRing(simp, { tolPx: 2 });
        sumBefore += raw.length;
        sumAfter += r.anchors.length;
        const dev = maxDeviation(simp, anchorsToPoly(r));
        const areaBefore = Math.abs(signedAreaOf(simp));
        const areaAfter = Math.abs(signedAreaOf(anchorsToPoly(r)));
        const drift = areaBefore > 0 ? Math.abs(areaAfter - areaBefore) / areaBefore : 0;
        rows.push(`  ${f.img.padEnd(10)} 原${String(raw.length).padStart(5)} → 精简${String(simp.length).padStart(4)} → 拟合${String(r.anchors.length).padStart(3)}  偏差${dev.toFixed(1)}px  面积漂${(drift * 100).toFixed(1)}%  弧${r.arcs.length}`);
        ok(`6.${rows.length} ${f.img} 拟合后锚点 ≤ 精简后点数`, r.anchors.length <= simp.length, `${r.anchors.length} vs ${simp.length}`);
        ok(`6.${rows.length}b ${f.img} 面积漂移 ≤ 5%`, drift <= 0.05, `漂移 ${(drift * 100).toFixed(2)}%`);
    }
    console.log("\n── 真实夹具逐条 ──");
    for (const line of rows) console.log(line);
    ok("6.9 真实件合计锚点降到原始的 5% 以下", sumAfter / sumBefore < 0.05, `原 ${sumBefore} → 拟合 ${sumAfter}（${((sumAfter / sumBefore) * 100).toFixed(2)}%）`);
}

/* ══════════════════ 七、拐角阈值语义 ══════════════════ */
{
    // 一个只有 20° 缓折的多边形：CORNER_DEG=30 时不该被当角（应拟成曲线），调低阈值才切
    const ring: Pt[] = [];
    for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI; // 半圆缓折
        ring.push({ x: 100 + 80 * Math.cos(a), y: 100 + 80 * Math.sin(a) });
    }
    const r = fitRing(ring, { tolPx: 1.5 });
    ok("7.1 缓折（每点 <10°）不被误判成几十个角", r.corners <= 4, `corners=${r.corners}（40 点，每点约 4.5°）`);
    ok("7.2 拐角阈值常量存在且合理（20~45°）", CORNER_DEG >= 20 && CORNER_DEG <= 45, `CORNER_DEG=${CORNER_DEG}`);
}

/* ────────────────────── 汇总 ────────────────────── */
console.log(`\n轮廓几何拟合：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
process.exit(fails.length ? 1 : 0);
