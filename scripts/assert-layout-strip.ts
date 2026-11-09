/**
 * 断言 —— 虚拟条带布局换算（virtualStrip.ts）
 *
 * 每条断言对应源项目/后端的一行，evidence 里写明位置。
 * 运行：npm run assert:layout
 */
import { SHEET_GAP_MM, buildVirtualStrip } from "../src/app/editor/business/layout/virtualStrip";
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

/** 造一件摆放 */
function pl(bin: number, x: number, y: number, angle = 0, rid = "r1", copyIndex = 0): NestingPlacementOut {
    return { rid, copyIndex, x, y, angle, bin };
}

const BIN_L = 2000; /* 板宽（x 方向）*/
const BIN_W = 1000; /* 板高（y 方向）*/
const EDGE = 5;

/* ══════════════ ① 常量照抄源项目 ══════════════ */
/* solver.worker.ts:52 `const SHEET_GAP_MM = 100;` */
eq("SHEET_GAP_MM = 100", SHEET_GAP_MM, 100, "solver.worker.ts:52 原文值");

/* ══════════════ ② 条带模式：x/y 都只 +edge，板连续切（无间隙）══════════════ */
{
    const strip = buildVirtualStrip([pl(0, 0, 0), pl(1, 2000 + 10, 20)], "strip", BIN_L, BIN_W, EDGE, 2);
    /* offsetSolution（solver.worker.ts:263-285）：x/y 都加 e */
    eq("条带 x +edge", strip.items[0].x, 0 + EDGE, "solver.worker.ts:276 x + e");
    eq("条带 y +edge", strip.items[0].y, 0 + EDGE, "solver.worker.ts:277 y + e");
    /* 条带模式板是连续切分：板 i 起点 = i*板宽，没有 gap */
    eq(
        "条带板起点连续（无间隙）",
        strip.plates.map((p) => p.x),
        [0, BIN_L],
        "sparrowNativeService.js:460 sheetIndex=floor(cx/binLength) → 板是切分不是并排",
    );
    near("条带总长 = 板数×板宽", strip.stripWidth, 2 * BIN_L + EDGE, 1e-6, "板覆盖范围 + edge");
}

/* ══════════════ ③ 板材模式：x 加板起点（含间隙），y 只加 edge ══════════════ */
{
    const strip = buildVirtualStrip([pl(0, 10, 20), pl(1, 30, 40)], "sheets", BIN_L, BIN_W, EDGE, 2);
    const gap = SHEET_GAP_MM;
    /* buildVirtualStrip（solver.worker.ts:222-240）：
       x = 板内 x + 本板起点(offs[i]) + edge；y = 板内 y + edge（**不加板位移**）*/
    near("板材第0张 x", strip.items[0].x, 10 + 0 + EDGE, 1e-6, "solver.worker.ts:231 板起点+段内偏移+edge");
    near("板材第0张 y", strip.items[0].y, 20 + EDGE, 1e-6, "solver.worker.ts:232 y 只加 edge");
    near("板材第1张 x", strip.items[1].x, 30 + (BIN_L + gap) + EDGE, 1e-6, "板 1 起点 = 板宽+间隙");
    near(
        "板材第1张 y（不加板位移）",
        strip.items[1].y,
        40 + EDGE,
        1e-6,
        "solver.worker.ts:218 原文「y 不加位移（证据：官方 refY 不参与零件定位）」",
    );
    /* 板沿 X 横向并排（不是上下）*/
    eq(
        "板沿 X 并排",
        strip.plates.map((p) => p.x),
        [0, BIN_L + gap],
        "用户口径 2026-11-09：X 横向排开，不要上下接一起",
    );
    near(
        "板材总长 = 2*板宽 + 1*间隙",
        strip.stripWidth,
        2 * BIN_L + gap + EDGE,
        1e-6,
        "板覆盖范围（含间隙）+ edge",
    );
    /* 板高就是 binWidth，不随张数变化（这点和"上下堆叠"的做法根本不同）*/
    near("板材总高 = 板宽方向尺寸", strip.stripHeight, BIN_W + 2 * EDGE, 1e-6, "多张板不叠高");
}

/* ══════════════ ④ 总长要覆盖实际最右零件（源项目踩过的坑）══════════════ */
/* solver.worker.ts:242-248 原文：官方摆位可能"第2张右移"，只按宽之和算会让最右那张超出→导出报边界错 */
{
    const strip = buildVirtualStrip([pl(0, 0, 0), pl(1, 3000, 0)], "sheets", BIN_L, BIN_W, EDGE, 2);
    /* 3000 + 板1起点(2100) + edge = 5105 > 板覆盖范围 4105+edge */
    near("总长覆盖最右零件", strip.stripWidth, 3000 + (BIN_L + SHEET_GAP_MM) + EDGE + EDGE, 1e-6,
        "solver.worker.ts:246-250 maxRight 必须覆盖实际摆位");
}

/* ══════════════ ⑤ 板数：至少 1，且覆盖实际用到的板号 ══════════════ */
{
    const s1 = buildVirtualStrip([], "strip", BIN_L, BIN_W, EDGE, 0);
    eq("空摆放也有 1 张板", s1.plates.length, 1, "Math.max(1, ...)");
    const s2 = buildVirtualStrip([pl(3, 0, 0)], "sheets", BIN_L, BIN_W, EDGE, 1);
    eq("板号 3 → 至少 4 张板", s2.plates.length, 4, "usedMaxBin+1，否则零件会画到板外");
}

/* ══════════════ ⑥ 边距为 0 时不偏移 ══════════════ */
{
    const strip = buildVirtualStrip([pl(0, 0, 0)], "strip", BIN_L, BIN_W, 0, 1);
    eq("edge=0 时 x 不偏移", strip.items[0].x, 0, "offsetSolution 里 e=0");
    near("edge=0 时总长 = 板宽", strip.stripWidth, BIN_L, 1e-6, "无额外边距");
}

/* ══════════════ ⑦ 角度原样传递（不换算）══════════════ */
/* sparrowNativeService.js:448 rotation 就是度；后端 :452 自己转弧度 */
{
    const strip = buildVirtualStrip([pl(0, 0, 0, 90)], "strip", BIN_L, BIN_W, EDGE, 1);
    eq("角度原样（90 度不换算）", strip.items[0].angle, 90, "sparrowNativeService.js:448/452");
}

/* ══════════════ 汇总 ══════════════ */
console.log(`\n[虚拟条带] 通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("[虚拟条带] 全部通过 ✅");
