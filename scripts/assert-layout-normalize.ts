/**
 * 阶段 1 · 追加断言：结果归一化（用后端**真实返回结构**验证）
 *
 * 模拟数据严格照后端源码的形状写：
 *   sparrow placements（sparrowNativeService.js:461-471）：
 *     { key, id, name, rotation: 弧度, translation:[x,y], sheetIndex, points, areaMm2 }
 *   sparrow 结果（:489-512）：
 *     { engine, sheets, density, stripWidth, placements, utilization: 百分数, elapsedMs, unplaced }
 *   nestfab placements：name 形如 `rid#copyIndex`，angle 已是度
 */
import { normalizeOutcome, stripContextOf } from "../src/app/editor/business/layout/client";
import type { NestingRequest } from "../src/app/editor/business/layout/types";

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

const square = (x: number, y: number): number[][] => [
    [x, y],
    [x + 10, y],
    [x + 10, y + 10],
    [x, y + 10],
];

/* ══════════════ ① sparrow 结果归一化 ══════════════ */
{
    const raw = {
        engine: "sparrow-native",
        sheets: 2,
        density: 0.8,
        stripWidth: 4880,
        elapsedMs: 1234,
        unplaced: 0,
        /* 后端是百分数（sparrowNativeService.js:508 `* 100`）*/
        utilization: 76.56,
        placements: [
            {
                key: "0-0",
                id: 0,
                name: "r1",
                /* ★ rotation 是**度**（sparrowNativeService.js:448 取值，:452 后端自己转弧度）*/
                rotation: 90,
                translation: [10, 20],
                sheetIndex: 0,
                points: square(10, 20),
                areaMm2: 100,
            },
            {
                key: "0-1",
                id: 0,
                name: "r1",
                rotation: 0,
                translation: [40, 20],
                sheetIndex: 1,
                points: square(40, 20),
                areaMm2: 100,
            },
        ],
    };

    /* 条带模式 ctx：板长=材料长=2000，材料宽=1000，无边距 */
    const ctx = stripContextOf({ mode: "strip", binWidth: 1000, binLength: 1000, materialLengthMm: 2000, edgeSpacingMm: 0 } as NestingRequest);
    const out = normalizeOutcome(raw, ctx, ["r1"]);
    if (!out) {
        failures.push("sparrow 归一化返回 null（不应该）");
    } else {
        near("利用率 百分数→0~1", out.utilization, 0.7656, 1e-9, "sparrowNativeService.js:508 后端 ×100");
        eq("张数原样", out.sheets, 2, "sparrowNativeService.js:493");
        eq("条带总长", out.stripWidth, 4880, "sparrowNativeService.js:495");
        eq("件数", out.placements.length, 2, "两件都要保留");
        /* 弧度 → 度（sparrowNativeService.js:465 rotation 是弧度，第 455-458 行用 cos/sin 证明）*/
        eq("第一件角度原样（度，不换算）", out.placements[0].angleDeg, 90, "sparrowNativeService.js:448 rotation 即度");
        eq("第一件 x", out.placements[0].xMm, 10, "translation[0]");
        eq("第一件 y", out.placements[0].yMm, 20, "translation[1]");
        eq("第一件板号", out.placements[0].bin, 0, "sheetIndex");
        eq("第二件板号", out.placements[1].bin, 1, "sheetIndex");
        /* 同一个 rid 两件 → copyIndex 必须递增（否则画布无法区分第几件）*/
        eq(
            "同 rid 两件的 copyIndex",
            out.placements.map((p) => p.copyIndex),
            [0, 1],
            "qty>1 时后端展开成多件（用户口径 2026-11-09 确认）",
        );
    }
}

/* ══════════════ ② nestfab 结果归一化（name 带 #copyIndex、角度已是度）══════════════ */
{
    const raw = {
        engine: "nestfab",
        sheets: 1,
        density: 0.62,
        stripWidth: 1220,
        elapsedMs: 2000,
        unplaced: 1,
        utilization: 62.5,
        placements: [
            {
                name: "r9#0",
                rotation: 45,
                translation: [5, 6],
                sheetIndex: 0,
                points: square(5, 6),
                areaMm2: 100,
            },
            {
                name: "r9#1",
                rotation: 0,
                translation: [50, 6],
                sheetIndex: 0,
                points: square(50, 6),
                areaMm2: 100,
            },
        ],
    };

    const ctx = stripContextOf({ mode: "strip", binWidth: 1000, binLength: 1000, materialLengthMm: 2000, edgeSpacingMm: 0 } as NestingRequest);
    const out = normalizeOutcome(raw, ctx, []);
    if (!out) {
        failures.push("nestfab 归一化返回 null（不应该）");
    } else {
        eq("nestfab 角度不换算（已是度）", out.placements[0].angleDeg, 45, "nestfabService.js parseResultCSV 已 ×180/π");
        eq("nestfab rid 从 name 拆出", out.placements[0].rid, "r9", "name 形如 rid#copyIndex");
        eq(
            "nestfab copyIndex 取 #后数字",
            out.placements.map((p) => p.copyIndex),
            [0, 1],
            "nestfabStreamService.js:100 `name = base#q`",
        );
        eq("unplaced 透传", out.unplaced, 1, "nestfabStreamService.js:383");
        eq("引擎名归一化", out.engine, "nestfab", "");
    }
}

/* ══════════════ ③ 边界：空 placements 返回 null（让上层报错而不是画空白）══════════════ */
{
    const ctx = stripContextOf({ mode: "strip", binWidth: 1000, binLength: 1000, materialLengthMm: 2000, edgeSpacingMm: 0 } as NestingRequest);
    const out = normalizeOutcome({ placements: [] }, ctx, []);
    eq("空结果 → null", out, null, "上层据此提示「零件可能全部没排进去」");
}

/* ══════════════ 汇总 ══════════════ */
console.log(`\n[归一化] 通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("[归一化] 全部通过 ✅");
