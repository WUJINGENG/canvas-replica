/**
 * 断言 —— 虚拟条带换算 + 画布世界坐标变换
 *
 * 核心思路：**用矩阵手算验证**画布变换 == 数学契约。
 *   数学契约（validate.ts:5-8）：mm 点 = R(θ)·p + t
 *   画布变换（Workspace.tsx:205）：SVG 点 = translate(x, −y) · rotate(−θ) · scale(1, −1) · p
 *   期望：SVG 点 = (mm 点的 x, **−mm 点的 y**)
 * 这三者能对上，画布就一定摆对。
 *
 * 运行：npm run assert:layout
 */
import { SHEET_GAP_MM, buildVirtualStrip, platesUsedMm , normalizePolygonToOrigin, outlinePathOf } from "../src/app/editor/business/layout/virtualStrip";
import type { NestingPlacementOut } from "../src/app/editor/business/layout/types";

let pass = 0;
const failures: string[] = [];

function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}
function near(name: string, actual: number, expected: number, eps: number, evidence: string): void {
    if (Math.abs(actual - expected) <= eps) pass += 1;
    else failures.push(`${name}\n    实际=${actual}\n    期望=${expected}±${eps}\n    依据=${evidence}`);
}

/* ══════════════ ① 矩阵工具（验证画布变换用）══════════════ */

type M = [number, number, number, number, number, number]; /* [a,b,c,d,e,f] 同 SVG matrix */
const mul = (m: M, n: M): M => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: M, p: [number, number]): [number, number] => [
    m[0] * p[0] + m[2] * p[1] + m[4],
    m[1] * p[0] + m[3] * p[1] + m[5],
];
const T = (x: number, y: number): M => [1, 0, 0, 1, x, y];
const R = (deg: number): M => {
    const r = (deg * Math.PI) / 180;
    return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
};
const S = (sx: number, sy: number): M => [sx, 0, 0, sy, 0, 0];

/** 画布变换（照 Workspace.tsx:205）*/
const canvasMatrix = (xMm: number, yMm: number, angleDeg: number): M =>
    mul(mul(T(xMm, -yMm), R(-angleDeg)), S(1, -1));

/** 数学契约（照 validate.ts:5-8）：mm 点 = R(θ)·p + t */
const modelMatrix = (xMm: number, yMm: number, angleDeg: number): M => mul(T(xMm, yMm), R(angleDeg));

/* ══════════════ ② 核心断言：画布变换 == 数学契约 + y 取负 ══════════════ */
{
    /* 一件 10×10 正方形，位置 (50,20)，逆时针转 90° */
    const pts: [number, number][] = [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
    ];
    const xMm = 50;
    const yMm = 20;
    const angle = 90;

    const cm = canvasMatrix(xMm, yMm, angle);
    const mm = modelMatrix(xMm, yMm, angle);

    for (const p of pts) {
        const svgPt = apply(cm, p);
        const mmPt = apply(mm, p);
        /* 契约：SVG 点 = (mm.x, −mm.y) */
        near(`SVG x == mm x（点 ${p}）`, svgPt[0], mmPt[0], 1e-9, "Workspace.tsx:205 vs validate.ts:5-8");
        near(`SVG y == −mm y（点 ${p}）`, svgPt[1], -mmPt[1], 1e-9, "Workspace.tsx:317-319「零件落在 y ∈ [-W,0]」");
    }

    /* 手算核对两个角（不依赖上面的通用公式，防止两边一起错）：
       R(90)·(10,0) + (50,20) = (0,10)+(50,20) = (50,30) → SVG (50, −30)
       R(90)·(0,10) + (50,20) = (−10,0)+(50,20) = (40,20) → SVG (40, −20) */
    const corner1 = apply(cm, [10, 0]);
    near("手算：角 (10,0) → SVG x = 50", corner1[0], 50, 1e-9, "R(90)·(10,0)=(0,10)，+t=(50,30)");
    near("手算：角 (10,0) → SVG y = −30", corner1[1], -30, 1e-9, "同上，y 取负");
    const corner2 = apply(cm, [0, 10]);
    near("手算：角 (0,10) → SVG x = 40", corner2[0], 40, 1e-9, "R(90)·(0,10)=(−10,0)，+t=(40,20)");
    near("手算：角 (0,10) → SVG y = −20", corner2[1], -20, 1e-9, "同上，y 取负");
}

/* ══════════════ ③ 角度为 0 时：SVG = (x+p, −(y+p)) ══════════════ */
{
    const cm = canvasMatrix(30, 40, 0);
    const p = apply(cm, [10, 5]);
    near("0°：SVG x = xMm + px", p[0], 40, 1e-9, "无旋转时直接平移");
    near("0°：SVG y = −(yMm + py)", p[1], -45, 1e-9, "y 取负");
}

/* ══════════════ ④ 虚拟条带：常数 ══════════════ */
eq("SHEET_GAP_MM = 100", SHEET_GAP_MM, 100, "solver.worker.ts:52 原文值");

/* ══════════════ ⑤ 条带模式：都 +edge，只 1 个框 ══════════════ */
{
    const pl = (bin: number, x: number, y: number): NestingPlacementOut => ({
        rid: "r1",
        copyIndex: 0,
        xMm: x,
        yMm: y,
        angleDeg: 0,
        bin,
    });
    const strip = buildVirtualStrip([pl(0, 10, 20)], "strip", 2000, 1000, 5, 1);
    near("条带 x + edge", strip.placements[0].xMm, 15, 1e-9, "solver.worker.ts:717 offsetSolution");
    near("条带 y + edge", strip.placements[0].yMm, 25, 1e-9, "同上（x/y 都加）");
    eq("条带只 1 个框", strip.plates.length, 1, "Workspace.tsx:396-399 条带只画 1 个绿框");
    near("条带框宽 = 材料长度", strip.plates[0].w, 2000, 1e-9, "绿框按用户填的材料长度画");
}

/* ══════════════ ⑥ 板材模式：x 加板位移（含 gap），y 不加 ══════════════ */
{
    const pl = (bin: number, x: number, y: number): NestingPlacementOut => ({
        rid: "r1",
        copyIndex: 0,
        xMm: x,
        yMm: y,
        angleDeg: 0,
        bin,
    });
    const strip = buildVirtualStrip([pl(0, 10, 20), pl(1, 30, 40)], "sheets", 2000, 1000, 5, 2);
    near("板材第0张 x", strip.placements[0].xMm, 10 + 0 + 5, 1e-9, "板起点0 + edge");
    near("板材第0张 y", strip.placements[0].yMm, 20 + 5, 1e-9, "y 只加 edge");
    near(
        "板材第1张 x",
        strip.placements[1].xMm,
        30 + (2000 + 100) + 5,
        1e-9,
        "solver.worker.ts:221 `i*(plateL+gap)`",
    );
    near(
        "板材第1张 y（不加板位移）",
        strip.placements[1].yMm,
        40 + 5,
        1e-9,
        "solver.worker.ts:218「y 不加位移（官方 refY 不参与零件定位）」",
    );
    eq(
        "板沿 X 并排",
        strip.plates.map((p) => p.x),
        [0, 2000 + 100],
        "export/svg.ts:31 `(n-1)*(L+gap)+L` 同源",
    );
    near("整条宽度 = (n-1)*(L+gap)+L", strip.width, 2000 + 100 + 2000, 1e-9, "export/svg.ts:31");
}

/* ══════════════ ⑦ 板数兜底 ══════════════ */
{
    const strip = buildVirtualStrip([], "sheets", 2000, 1000, 0, 0);
    eq("空摆放也有 1 张板", strip.plates.length, 1, "Math.max(1, ...)");
    const s2 = buildVirtualStrip(
        [{ rid: "r", copyIndex: 0, xMm: 0, yMm: 0, angleDeg: 0, bin: 3 }],
        "sheets",
        2000,
        1000,
        0,
        1,
    );
    eq("板号 3 → 至少 4 张", s2.plates.length, 4, "否则零件画到板外");
}

/* ══════════════ ⑧ platesUsedMm（画布虚线/文案的数据源）══════════════ */
{
    const pl = (bin: number, x: number): NestingPlacementOut => ({
        rid: "r1",
        copyIndex: 0,
        xMm: x,
        yMm: 0,
        angleDeg: 0,
        bin,
    });
    /* 板材两板：板0 最右缘 155（=150板内+5edge）；板1 最右缘 40 */
    const strip = buildVirtualStrip(
        [pl(0, 150), pl(0, 20), pl(1, 35)],
        "sheets",
        2000,
        1000,
        5,
        2,
    );
    const used = platesUsedMm(strip.placements, strip.plates);
    eq("板0 used = 150+5", used[0], 155, "solver.worker.ts:563 usedMm+EDGE");
    eq("板1 used = 35+5", used[1], 40, "同上");
    /* 条带：1 个框，used = 条带最右缘（含 edge）*/
    const strip2 = buildVirtualStrip([pl(0, 100)], "strip", 2440, 1000, 5, 1);
    eq("条带 used = 100+5", platesUsedMm(strip2.placements, strip2.plates)[0], 105, "plate.x=0");
    /* 空摆放 → 全 0（虚线不画）*/
    const strip3 = buildVirtualStrip([], "sheets", 2000, 1000, 5, 2);
    eq("空 → used 全 0", platesUsedMm(strip3.placements, strip3.plates), [0, 0], "u<=0 不画虚线");
}

/* ══════════════ ⑨ 不规则容器（规范化 / 轮廓路径 / 逐张偏移）══════════════ */
{
    /* 规范化：平移到左下角 (0,0)（后端 sparrowNativeService.js:238-242 同口径）*/
    const raw: Array<[number, number]> = [[1000, 500], [4000, 500], [4000, 2500], [1000, 2500]];
    const norm = normalizePolygonToOrigin(raw);
    eq("minX 归零", Math.min(...norm.map((p) => p[0])), 0, "normalizeToOrigin");
    eq("minY 归零", Math.min(...norm.map((p) => p[1])), 0, "同上");
    eq("外接宽保持 3000", Math.max(...norm.map((p) => p[0])), 3000, "形状不变，只平移");
    eq("外接高保持 2000", Math.max(...norm.map((p) => p[1])), 2000, "同上");
    eq("点数不变", norm.length, raw.length, "不增删点");
    eq("空输入 → 空", normalizePolygonToOrigin([]).length, 0, "保护");

    /* 轮廓路径：**y 取负** + 闭合 Z（Workspace.tsx:29-37）*/
    const d = outlinePathOf([[0, 0], [10, 0], [10, 5]]);
    eq("y 取负", d, "M0.00,0.00L10.00,0.00L10.00,-5.00Z", "Workspace.tsx:34 -q[1]");
    eq("空点串 → 空", outlinePathOf([]), "", "L36 d ? d+Z : 空串");

    /* 逐张容器偏移：兜底 = 按显示顺序逐张累加「该张宽+gap」（2026-11-24 由 i*(w_i+gap) 改：
       皮宽不同时旧式会重叠/留空，且与 LayoutStage 轮廓兜底不同源）*/
    const perW = [1000, 3000];
    const stripC = buildVirtualStrip([], "sheets", 3000, 2000, 0, 2, perW);
    eq("第1张起点 0", stripC.offsets[0], 0, "i=0");
    eq("第2张起点 = 第1张宽 1000 + gap 100", stripC.offsets[1], 1100, "累加，不是 i*(w_i+gap)");
    eq("各张用自己的宽", stripC.plates.map((p) => p.w), [1000, 3000], "perContainerW");
    eq("总宽覆盖最右边界", stripC.width, 6100, "max(offs+w, (n-1)*(L+g)+L)");
    /* 显示顺序 = 实际出板顺序（nestOrders）：入参第 2 张先出 → 它在最左 */
    const stripO = buildVirtualStrip([], "sheets", 3000, 2000, 0, 2, perW, null, [2, 1]);
    eq("按出板顺序：第2张起点 0、第1张起点 3000+100", stripO.offsets, [3100, 0], "metrics.sheetDisplayOrder");
    eq("按出板顺序：板身份不变", stripO.plates.map((p) => [p.index, p.w]), [[0, 1000], [1, 3000]], "只动 x");

    /* 官方 offsets 优先（NestFab refX；长度必须对得上）*/
    const stripD = buildVirtualStrip([], "sheets", 3000, 2000, 0, 2, perW, [0, 2100]);
    eq("官方 offsets 生效", stripD.offsets, [0, 2100], "solver.worker.ts:458-460");
    eq("长度不符则忽略", buildVirtualStrip([], "sheets", 3000, 2000, 0, 2, perW, [0]).offsets[1], 1100, "回退兜底 = 累加");
}

/* ══════════════ 汇总 ══════════════ */
console.log(`\n[虚拟条带+世界坐标] 通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("[虚拟条带+世界坐标] 全部通过 ✅");
