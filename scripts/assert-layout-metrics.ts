/**
 * 断言 —— 派生指标（metrics.ts）
 * 依据：App.tsx:864（totalArea）、:868-872（utilization 两级口径）、validate.ts（netArea）
 */
import {
    netAreaOf,
    totalAreaOf,
    utilizationOf,
    type UtilizationSource,
} from "../src/app/editor/business/layout/metrics";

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

/* ══ ① netAreaOf：鞋带公式绝对值（validate.ts 的 netArea）══ */
{
    /* 10×10 正方形 = 100（顺时针给点也应是正数：netArea 取绝对值）*/
    const ccw: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    near("正方形 100", netAreaOf(ccw), 100, 1e-9, "validate.ts netArea = |area(outer)|");
    const cw: [number, number][] = [[0, 0], [0, 10], [10, 10], [10, 0]];
    near("顺时针也 100（取绝对值）", netAreaOf(cw), 100, 1e-9, "同上 Math.abs");
    eq("点数不足 → 0", netAreaOf([[0, 0], [1, 1]]), 0, "length<3");
    eq("null → 0", netAreaOf(null), 0, "调用方可能传 null");
    eq("undefined → 0", netAreaOf(undefined), 0, "同上");
}

/* ══ ② totalAreaOf：Σ(净面积 × 数量)（App.tsx:864）══ */
{
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]]; /* 100 */
    const rect: [number, number][] = [[0, 0], [20, 0], [20, 10], [0, 10]]; /* 200 */
    /* 手算：100×3 + 200×2 = 300 + 400 = 700 */
    near("Σ面积×数量", totalAreaOf([{ points: square, qty: 3 }, { points: rect, qty: 2 }]), 700, 1e-9,
        "App.tsx:864 reduce(netArea*quantity)");
    /* 数量 0 的件不参与 */
    near("qty=0 不计", totalAreaOf([{ points: square, qty: 0 }]), 0, 1e-9, "×0");
    /* 无几何的件跳过 */
    near("无几何跳过", totalAreaOf([{ points: null, qty: 5 }, { points: square, qty: 1 }]), 100, 1e-9,
        "points<3 → continue");
    eq("空数组", totalAreaOf([]), 0, "reduce 初值 0");
}

/* ══ ③ utilizationOf：官方优先（App.tsx:869-870）══ */
{
    const withOfficial: UtilizationSource = {
        mode: "sheets",
        stripWidth: 2000,
        nestSummary: {
            sheetsUsed: 1,
            nests: 1,
            partsNested: 2,
            totalPartAreaMm2: 200,
            usedSheetAreaMm2: 1000,
            utilization: 20,
            nestLengthMm: 100,
            nestEfficiency: null,
        },
    };
    /* 官方给 20% → 直接用，**不**用 totalArea/(宽×长) 重算 */
    near("官方 nestSummary 优先", utilizationOf(withOfficial, 999999, 1000), 20, 1e-9,
        "App.tsx:869 nestSummary.utilization>0 → 直接用");
}

/* ══ ④ 回退：需求面积 ÷ (材料宽 × 已排长) × 100（App.tsx:871）══ */
{
    /* 无 nestSummary 或 =0 → 回退。手算：500 / (1000×2000) ×100 = 0.025% */
    const noSummary: UtilizationSource = { mode: "strip", stripWidth: 2000 };
    near("条带回退口径", utilizationOf(noSummary, 500, 1000), (500 / (1000 * 2000)) * 100, 1e-12,
        "App.tsx:871 totalArea/(materialWidth*usedLength)*100");
    /* nestSummary 存在但 utilization=0 → 也回退 */
    const zeroSummary: UtilizationSource = {
        mode: "sheets",
        stripWidth: 1000,
        nestSummary: {
            sheetsUsed: 0, nests: 1, partsNested: 0, totalPartAreaMm2: 0,
            usedSheetAreaMm2: 0, utilization: 0, nestLengthMm: 0, nestEfficiency: null,
        },
    };
    near("官方=0 → 回退", utilizationOf(zeroSummary, 100, 100), (100 / (100 * 1000)) * 100, 1e-12,
        "nestSummary.utilization>0 才用官方");
}

/* ══ ⑤ 边界：无结果 / 分母为 0 ══ */
{
    eq("无结果 → 0", utilizationOf(null, 500, 1000), 0, "App.tsx:868 result? : 0");
    eq("undefined → 0", utilizationOf(undefined, 500, 1000), 0, "同上");
    eq("已排长 0 → 0", utilizationOf({ mode: "strip", stripWidth: 0 }, 500, 1000), 0, "分母保护");
    eq("材料宽 0 → 0", utilizationOf({ mode: "strip", stripWidth: 1000 }, 500, 0), 0, "分母保护");
}

console.log(`\n[派生指标] 通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("[派生指标] 全部通过 ✅");
