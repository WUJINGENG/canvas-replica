/**
 * assert-contour-spread.mjs —— 「中段加长 / 缩短」（cut and spread）断言
 *
 * 依据（已读原文/源码，不是自造）：
 *   · https://en.wikipedia.org/wiki/Pattern_grading —— cut and spread 是纸样放码的基础方法
 *   · https://en.wikipedia.org/wiki/Pattern_(sewing) —— 加长位置是纸样上预先标的双线
 *   · Valentina src/libs/vgeometry/vabstractcubicbezier.h:62-68 —— 只有 CutSpline，无延长曲线
 *   · Valentina src/libs/vlayout/vabstractpiece.h —— 70 个 public 方法里无 lengthen/shorten
 *
 * 用户 2026-12-03 定：切口默认长轴中点；两半各移 ΔL/2（中心不动）。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const ENTRY = join(HERE, "_spread-entry.ts");
const OUT = join(HERE, "_spread.mjs");
writeFileSync(
    ENTRY,
    [
        'export * as S from "../src/app/editor/business/contour/algo/spread";',
        'export * as G from "../src/app/editor/business/contour/export/geometry";',
    ].join("\n"),
);
try {
    execFileSync("npx", ["esbuild", ENTRY, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`, "--alias:@=./src"], {
        cwd: ROOT, stdio: "pipe", shell: true,
    });
} finally {
    if (existsSync(ENTRY)) unlinkSync(ENTRY);
}
const { S } = await import(pathToFileURL(OUT).href);

const results = [];
let group = "";
const setGroup = (g) => (group = g);
const ok = (c, label, detail) => results.push({ group, label, pass: !!c, detail });
const eq = (a, b, label) => results.push({ group, label, pass: JSON.stringify(a) === JSON.stringify(b), detail: JSON.stringify(a) === JSON.stringify(b) ? "" : `${JSON.stringify(a).slice(0, 60)} vs ${JSON.stringify(b).slice(0, 60)}` });
const near = (a, b, tol, label) => results.push({ group, label, pass: Math.abs(a - b) <= tol, detail: `${a.toFixed(3)} vs ${b.toFixed(3)} ±${tol}` });

/* ══════════════ 一、矩形（最基础，先证明算法对）══════════════ */
setGroup("一、矩形");
{
    /* 300×120 的矩形，长轴 = x 方向 */
    const rect = [
        { x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 120 }, { x: 0, y: 120 },
    ];
    const before = S.longShortOf(rect);
    near(before.long, 300, 1e-6, "初始长边 = 300");
    near(before.short, 120, 1e-6, "初始短边 = 120");

    const plus = S.spreadContour(rect, 40);
    ok(!!plus, "加长 40 有结果");
    if (plus) {
        const a = S.longShortOf(plus);
        near(a.long, 340, 0.01, "★加长 40 → 长边 340");
        near(a.short, 120, 0.01, "★短边不变（仍 120）");
        /* 中心不动 */
        const cBefore = center(rect), cAfter = center(plus);
        near(cAfter.x, cBefore.x, 0.01, "★中心 x 不动");
        near(cAfter.y, cBefore.y, 0.01, "★中心 y 不动");
        /* ★ 形状不能错乱 —— 第一版漏了这条，导致用户实测出现斜穿假线 */
        ok(!hasSelfIntersection(plus), "★加长后轮廓不自相交（无斜穿假线）");
        /* 点数会因切口插入而变（切口两端各插一点、拼接时合并一个端点），只要求不减少 */
        ok(plus.length >= rect.length, `点数不减少（${rect.length}→${plus.length}，切口处插入新点属正常）`);
    }

    const minus = S.spreadContour(rect, -40);
    ok(!!minus, "缩短 40 有结果");
    if (minus) {
        const a = S.longShortOf(minus);
        near(a.long, 260, 0.01, "★缩短 40 → 长边 260");
        near(a.short, 120, 0.01, "★短边不变（仍 120）");
    }
}

/* ══════════════ 二、带剪口的轮廓（剪口只平移不变形）══════════════ */
setGroup("二、带剪口的轮廓");
{
    /* 300×120 的矩形，上边中点挖一个 10 深、20 宽的剪口 */
    const notch = [
        { x: 0, y: 0 }, { x: 140, y: 0 },
        { x: 140, y: 10 }, { x: 160, y: 10 },   // 剪口
        { x: 160, y: 0 },
        { x: 300, y: 0 }, { x: 300, y: 120 }, { x: 0, y: 120 },
    ];
    /* ★ 最稳健的判据：加长只沿长轴（本例 x）平移，所以**y 值集合必须完全不变**
       （切口处会新增点，点数本来就该变多，所以比"去重后的 y 值集合"，
        不能比逐点列表 —— 那样只要新增点就必然不等）。 */
    const ySetOf = (pts) => [...new Set(pts.map((p) => +p.y.toFixed(6)))].sort((a, b) => a - b);
    const notchSpanOf = (pts) => {
        /* 剪口 = y 值不在 0 / 120 上的点组成的水平跨度 */
        const mid = pts.filter((p) => p.y > 1e-6 && p.y < 120 - 1e-6);
        if (!mid.length) return null;
        const xs = mid.map((p) => p.x);
        return Math.max(...xs) - Math.min(...xs);
    };
    ok(notchSpanOf(notch) === 20, `原剪口跨度 = 20（实测 ${notchSpanOf(notch)}）`);
    const plus = S.spreadContour(notch, 40);
    ok(!!plus, "带剪口 → 加长有结果");
    if (plus) {
        eq(ySetOf(plus), ySetOf(notch), "★y 值集合完全不变（加长只沿长轴平移 → 剪口形状不变）");
        ok(notchSpanOf(plus) === 20, `★剪口跨度仍 20（不被撑宽，实测 ${notchSpanOf(plus)}）`);
        const a = S.longShortOf(plus);
        near(a.long, 340, 0.01, "★带剪口加长 40 → 长边 340");
        near(a.short, 120, 0.01, "带剪口 → 短边不变");
    }
}

/* ══════════════ 三、幂等 / 往返 ══════════════ */
setGroup("三、往返");
{
    const rect = [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 120 }, { x: 0, y: 120 }];
    const up = S.spreadContour(rect, 40);
    ok(!!up, "先加长 40");
    if (up) {
        const back = S.spreadContour(up, -40);
        ok(!!back, "再缩短 40 有结果");
        if (back) {
            const a = S.longShortOf(back);
            near(a.long, 300, 0.5, "★加 40 再减 40 → 长边回到 300（±0.5）");
            near(a.short, 120, 0.01, "★短边仍 120");
        }
    }
}

/* ══════════════ 四、边界情况 ══════════════ */
setGroup("四、边界");
{
    ok(S.spreadContour([], 20) === null, "空点集 → null");
    ok(S.spreadContour([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], 20) === null, "3 点 → null（少于 4）");
    const tri = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 100 }, { x: 0, y: 100 }];
    const same = S.spreadContour(tri, 0);
    ok(same && same.length === tri.length, "Δ=0 → 原样返回（长度不变）");
    ok(S.deltaPxOf(20, 0.5) === 40, "20mm / 0.5mm每px = 40px");
    ok(S.deltaPxOf(20, 0) === null, "mmPerPx=0 → null");
}

/* ══════════════ 五、真实轮廓（用真实 PNG 提取的环）══════════════ */
setGroup("五、真实轮廓");
{
    const { readFileSync } = await import("node:fs");
    const fxPath = join(HERE, "fixtures", "contour-rings-real.json");
    if (existsSync(fxPath)) {
        const fx = JSON.parse(readFileSync(fxPath, "utf8"));
        /* 多相位测试：只挑带清晰长轴的样本（board1 16:1 最适合验证）*/
        const board = fx.rings[fx.rings.length - 1];
        const pts = board.ring.map(([x, y]) => ({ x, y }));
        const b0 = S.longShortOf(pts);
        console.log(`    真实 board1: ${pts.length} 点  长边 ${b0.long.toFixed(1)}px 短边 ${b0.short.toFixed(1)}px  比例 ${(b0.long / b0.short).toFixed(1)}:1`);
        const plus = S.spreadContour(pts, 30);
        ok(!!plus, "真实轮廓加长有结果（不是 null）");
        if (plus) {
            const b1 = S.longShortOf(plus);
            near(b1.long - b0.long, 30, 0.5, `★真实轮廓加长 30px → 长边实际 +${(b1.long - b0.long).toFixed(2)}px`);
            near(b1.short, b0.short, 0.5, `★真实轮廓短边不变（${b1.short.toFixed(2)} vs ${b0.short.toFixed(2)}）`);
            /* ★ 用户实测出事的正是真实轮廓：必须验不自相交 */
            ok(!hasSelfIntersection(plus), "★真实轮廓加长后不自相交（无斜穿假线）");
            console.log(`    加长后: ${plus.length} 点（原 ${pts.length} 点，切口处 +2）`);
        }
    } else {
        console.log("    （无真实夹具，跳过）");
    }
}

/**
 * 轮廓的**外接框中心**（不是所有点的算术平均）。
 * 为什么必须用外接框：剪口/切口会让点数变化，算术平均会随之漂移，
 * 那个漂移跟"排版位置有没有跑"无关。排版关心的是外接框中心。
 */
function center(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/** 两条线段是否真正交叉（不含端点接触）*/
function segCross(a, b, c, d) {
    const cr = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
    const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * 闭合折线是否自相交 —— **第一版漏掉的关键断言**。
 * 用户实测截图：加长后轮廓中间出现一条斜穿零件的假线，
 * 而当时的断言只查外接框长/短边（都"正确"），完全没检出形状错乱。
 */
function hasSelfIntersection(pts) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
        for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1) continue; /* 首尾相接的边不算 */
            if (segCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
        }
    }
    return false;
}

const failed = results.filter((r) => !r.pass);
if (existsSync(OUT)) unlinkSync(OUT);
let last = "";
for (const r of results) {
    if (r.group !== last) { console.log(`\n── ${r.group} ──`); last = r.group; }
    console.log(`  ${r.pass ? "✅" : "❌"} ${r.label}${r.detail ? `  [${r.detail}]` : ""}`);
}
console.log(`\n[轮廓中段加减] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
