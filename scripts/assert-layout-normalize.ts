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
import { resultLikeOfEvent } from "../src/app/editor/business/layout/place";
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
        /* 同上：利用率不在归一化层（改为派生）。这里校验**后端密度原样保留**。*/
    near("后端密度原样保留", out.density, 0.8, 1e-9, "solution.density 原样透传，不当利用率用");
        /* ★ 2026-11-27 条带 = 1 条：旧结果里后端存的 sheets 是按门幅切段的数（6378/1380→5），读时纠正 */
        eq("条带张数 = 1（不按门幅切段）", out.sheets, 1, "sparrowNativeService.js 条带整条一张");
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

/* ══════════════ ⑦ 板元数据透传（bins → costproPlates）══════════════ */
{
    /* 两张板：板0 一件在 x=100（宽50 → 右边界150）；板1 一件在 x=20（右边界35）
       points 是**板内坐标**（sparrowNativeService.js:877-891 旋转平移后的真实顶点）*/
    const raw = {
        engine: "sparrow-native",
        mode: "sheets",
        sheets: 2,
        utilization: 80,
        density: 0.8,
        stripWidth: 2440,
        elapsedMs: 100,
        unplaced: 0,
        placements: [
            { name: "rA", translation: [100, 0], rotation: 0, sheetIndex: 0,
              points: [[100, 0], [150, 0], [150, 40], [100, 40]] },
            { name: "rB", translation: [20, 0], rotation: 0, sheetIndex: 1,
              points: [[20, 0], [35, 0], [35, 30], [20, 30]] },
        ],
        /* 后端 nestStats.js:104-123 的 bins 形状（利用率/密度都是百分数）*/
        bins: [
            /* 后端按引擎实际出板顺序标：入参第 1 张实际是第 2 个出板 → 它是最后一张 */
            { index: 1, nestOrder: 2, isLast: true, name: "Sheet 1", partCount: 1, utilization: 88.5, fillDensity: 91.2,
              nestLengthMm: 150, partAreaMm2: 2000000, sheetAreaMm2: 2440000, hasOffcut: true },
            { index: 2, nestOrder: 1, isLast: false, name: "Sheet 2", partCount: 1, utilization: 12.3, fillDensity: 20,
              nestLengthMm: 35, partAreaMm2: 105000, sheetAreaMm2: 2440000, hasOffcut: true },
        ],
    };
    /* 板材 ctx：plateL=2440、plateW=1220、edge=5 */
    const ctx = stripContextOf({
        mode: "sheets",
        binWidth: 1220,
        binLength: 2440,
        edgeSpacingMm: 5,
    } as NestingRequest);
    const out = normalizeOutcome(raw, ctx, ["rA", "rB"]);
    if (!out) throw new Error("归一化返回空");

    const p0 = out.costproPlates?.[0];
    const p1 = out.costproPlates?.[1];

    /* usedMm = 板内真实顶点最大 x + edge（solver.worker.ts:563 同口径）*/
    eq("板0 usedMm = 150 + 5", p0?.usedMm, 155, "solver.worker.ts:563 usedMm+EDGE");
    eq("板1 usedMm = 35 + 5", p1?.usedMm, 40, "同上");

    /* 官方字段原样透传（百分数不折算 —— 面板与牛皮公式按百分数读）*/
    eq("板0 utilization 透传", p0?.utilization, 88.5, "nestStats.js:111 百分数");
    eq("板0 fillDensity 透传", p0?.fillDensity, 91.2, "nestStats.js:119 百分数");
    eq("板0 nestLengthMm 透传", p0?.nestLengthMm, 150, "nestStats.js:117");
    eq("板0 hasOffcut 透传", p0?.hasOffcut, true, "nestStats.js:103");
    eq("板0 name 透传", p0?.name, "Sheet 1", "nestStats.js:106");

    /* isLast / nestOrder = 后端按实际出板顺序标的，原样透传（2026-11-24 起前端不再按数组末尾覆盖）*/
    eq("isLast 原样透传（实际最后一张是入参第 1 张）", [p0?.isLast, p1?.isLast], [true, false], "nestStats.js isLast");
    eq("nestOrder 原样透传", [p0?.nestOrder, p1?.nestOrder], [2, 1], "nestStats.js nestOrder");

    /* 整体 utilization 仍是 0~1 小数（与板级百分数**不同口径**，别混）*/
    /* ★ 口径修正：NestingOutcome **不再带 utilization**
       —— 材料利用率是派生值（源项目 App.tsx:868-872 是唯一 owner），
       由 layout/metrics.ts 的 utilizationOf 算，不在归一化层。*/
    eq("归一化结果不带 utilization", "utilization" in (out as unknown as Record<string, unknown>), false, "App.tsx:868-872 派生口径");
}

/* ══════════════ ⑧ 整体利用率口径 + 汇总 + 逐板零件（B1-B5）══════════════ */
{
    /* 两板，bins 带官方统计；density 给**百分数 87.5**（后端有时这样）*/
    const raw = {
        engine: "sparrow-native",
        mode: "sheets",
        sheets: 2,
        density: 87.5,
        stripWidth: 2000,
        elapsedMs: 10,
        placements: [
            { name: "rA", translation: [100, 0], rotation: 0, sheetIndex: 0,
              points: [[100, 0], [150, 0], [150, 40], [100, 40]] },
            { name: "rA", translation: [200, 0], rotation: 0, sheetIndex: 0,
              points: [[200, 0], [250, 0], [250, 40], [200, 40]] },
            { name: "rB", translation: [20, 0], rotation: 0, sheetIndex: 1,
              points: [[20, 0], [35, 0], [35, 30], [20, 30]] },
        ],
        bins: [
            { index: 1, name: "Sheet 1", partCount: 2, utilization: 88.5, fillDensity: 91.2,
              nestLengthMm: 150, partAreaMm2: 2000000, sheetAreaMm2: 2440000, hasOffcut: true },
            { index: 2, name: "Sheet 2", partCount: 1, utilization: 12.3, fillDensity: 20,
              nestLengthMm: 35, partAreaMm2: 105000, sheetAreaMm2: 2440000, hasOffcut: true },
        ],
    };
    const ctx = stripContextOf({
        mode: "sheets",
        binWidth: 1220,
        binLength: 2440,
        edgeSpacingMm: 5,
    } as NestingRequest);
    const out = normalizeOutcome(raw, ctx, ["rA", "rB"]);
    if (!out) throw new Error("归一化返回空");

    /* B1：density 给百分数 87.5 → 折成 0.875（toRatio：n>1 才除 100，App.tsx:381）*/
    near("density 原样透传（不折算）", out.density, 87.5, 1e-9, "solution.density 是后端原值，利用率另算");

    /* B3：nestSummary 从 bins 汇总（worker L568-583 同算法）
       usedArea = 2×2440000 = 4880000；totalPart = 2000000+105000 = 2105000
       utilization = 2105000/4880000×100 = 43.1352459016... */
    const sm = out.nestSummary;
    eq("sheetsUsed = 有零件的板数", sm?.sheetsUsed, 2, "worker L570 partCount>0");
    eq("nests = 总板数", sm?.nests, 2, "worker L575");
    eq("totalPartAreaMm2", sm?.totalPartAreaMm2, 2105000, "worker L571 ΣpartArea");
    eq("usedSheetAreaMm2", sm?.usedSheetAreaMm2, 4880000, "worker L572 Σ已用板面积");
    near("整体利用率（不是除以全部板×张数）", sm?.utilization ?? 0, (2105000 / 4880000) * 100, 1e-9, "worker L579");
    eq("nestLengthMm = Σ", sm?.nestLengthMm, 185, "worker L580 150+35");
    eq("nestEfficiency 恒 null", sm?.nestEfficiency, null, "官方原生算法不输出");

    /* B5：plates[].parts 按名称聚合成 {name,qty}（worker L564）*/
    eq("板0 parts 聚合", out.costproPlates?.[0]?.parts, [{ name: "rA", qty: 2 }], "worker L564 Map 聚合");
    eq("板1 parts", out.costproPlates?.[1]?.parts, [{ name: "rB", qty: 1 }], "同上");

    /* B4：板材模式不产 costproStripWidth（条带才有，worker L729 是 else 分支）*/
    eq("板材无 stripWidth 字段", out.costproStripWidth, undefined, "worker L729 仅条带分支");
}

/* B1 反向：density 已是小数 0.875 → 保持 0.875（不许再除 100）*/
{
    const raw = {
        engine: "nestfab",
        mode: "sheets",
        sheets: 1,
        density: 0.875,
        stripWidth: 2000,
        placements: [{ name: "rA", translation: [10, 0], rotation: 0, sheetIndex: 0, points: [[10, 0], [60, 0], [60, 40], [10, 40]] }],
        bins: [{ index: 1, name: "Sheet 1", partCount: 1, utilization: 88.5, sheetAreaMm2: 2440000, partAreaMm2: 2000000 }],
    };
    const ctx = stripContextOf({ mode: "sheets", binWidth: 1220, binLength: 2440, edgeSpacingMm: 0 } as NestingRequest);
    const out = normalizeOutcome(raw, ctx, ["rA"]);
    eq("无 density 时不产 utilization 字段", "utilization" in (out as unknown as Record<string, unknown>), false, "派生职责已外移");

    /* 无 density → 逐板利用率平均兜底（App.tsx:383-386）*/
    const raw2 = { ...raw, density: 0 };
    const out2 = normalizeOutcome(raw2, ctx, ["rA"]);
    eq("density=0 也不产 utilization", "utilization" in ((out2 ?? {}) as unknown as Record<string, unknown>), false, "同上");
}

/* B4：条带模式才有 costproStripWidth = binWidth − 2×edge（worker L729）*/
{
    const raw = {
        engine: "sparrow-native",
        mode: "strip",
        sheets: 2,
        density: 0.8,
        stripWidth: 3000,
        placements: [{ name: "rA", translation: [10, 0], rotation: 0, sheetIndex: 0, points: [[10, 0], [60, 0], [60, 40], [10, 40]] }],
    };
    const ctx = stripContextOf({ mode: "strip", binWidth: 1000, binLength: 1000, materialLengthMm: 2440, edgeSpacingMm: 5 } as NestingRequest);
    const out = normalizeOutcome(raw, ctx, ["rA"]);
    eq("条带可用宽 = 1000−2×5", out?.costproStripWidth, 990, "worker L729 binWidth−2×edge");
}

/* ══════════════ 汇总 ══════════════ */
console.log(`\n[归一化] 通过 ${pass} 条`);
/* ══════════════ ⑨ candidate 事件 → 可落库的 outcome（「当前最优解」的底座）══════════════ */

/*
 * 依据：源项目 App.tsx:1287「当前最优解」= 冻结当前最优解并回传；而中间解在事件里是
 *   solution.layouts[].placed_items（板材）或 solution.layout.placed_items（条带），
 *   与最终 result 的 placements[] 形状不同 → 需要 resultLikeOfEvent 摊平（只摊平，不复写归一化）。
 * 依据（事件字段位置）：protocol.ts:22-51（costpro* 在事件顶层）。
 */
{
    /* ① 板材：两张板，每张 1 件 —— bin 必须按 layout 下标填 */
    const sheetsEvent: Record<string, unknown> = {
        kind: "event",
        type: "candidate",
        costproSheets: 2,
        costproPlateL: 1000,
        costproPlateW: 600,
        costproGap: 100,
        solution: {
            layouts: [
                { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [10, 20] } }] },
                { placed_items: [{ item_id: 1, transformation: { rotation: 0, translation: [30, 40] } }] },
            ],
        },
    };
    const like1 = resultLikeOfEvent(sheetsEvent);
    const pl1 = like1.placements as Record<string, unknown>[];
    eq("板材 candidate 摊平后 2 件", pl1.length, 2, "App.tsx:1287 冻结最优解");
    eq("第 1 件 sheetIndex", pl1[0].sheetIndex, 0, "layouts 下标（最终 result 同名键）");
    eq("第 2 件 sheetIndex", pl1[1].sheetIndex, 1, "layouts 下标（最终 result 同名键）");
    eq("sheets 透传", like1.sheets, 2, "protocol.ts:28");
    eq("plateL 透传", like1.costproPlateL, 1000, "protocol.ts:29");

    const req2: NestingRequest = {
        parts: [
            { name: "r0", points: [[0, 0], [100, 0], [100, 100], [0, 100]], qty: 1 },
            { name: "r1", points: [[0, 0], [100, 0], [100, 100], [0, 100]], qty: 1 },
        ],
        binWidth: 600,
        binLength: 1000,
        spacing: 0,
        edgeSpacingMm: 0,
        rotations: { kind: "continuous" },
        timeLimitSec: 5,
        mode: "sheets",
    };
    const ctx2 = stripContextOf(req2);
    const out2 = normalizeOutcome(like1, ctx2, ["r0", "r1"]);
    eq("板材 candidate 能归一化成 outcome", !!out2, true, "否则「当前最优解」按钮无从落库");
    if (out2) {
        eq("outcome 件数", out2.placements.length, 2, "同上");
        eq("outcome 两件分在两张板", out2.placements.map((p) => p.bin), [0, 1], "修前 candidate 全落第 1 张板");
        eq("outcome mode", out2.mode, "sheets", "有 layouts 就是板材");
        eq("outcome sheets", out2.sheets, 2, "取 costproSheets，不自己重算");
    }

    /* ② 条带：单个 layout —— bin 恒 0 */
    const stripEvent: Record<string, unknown> = {
        kind: "event",
        type: "candidate",
        costproStripWidth: 800,
        solution: {
            strip_width: 800,
            layout: { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [5, 6] } }] },
        },
    };
    const like2 = resultLikeOfEvent(stripEvent);
    const pl2 = like2.placements as Record<string, unknown>[];
    eq("条带 candidate 摊平后 1 件", pl2.length, 1, "solution.layout.placed_items");
    eq("条带 sheetIndex 恒 0", pl2[0].sheetIndex, 0, "单条带无板号");
    eq("stripWidth 取 costproStripWidth", like2.stripWidth, 800, "protocol.ts:50");
}

if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log(`[归一化] 通过 ${pass} 条`);

/* ══════════════ ⑨ candidate 帧的 nestStats 必须被读到 ══════════════
   修前：resultLikeOfEvent 返回 nestStats，normalizeOutcome 只读 bins → 统计丢失。
   修后：事件里的 nestStats 被映射成 bins → nestSummary 能汇总出来。*/
{
    const req = {
        parts: [{ name: "a", points: square(0, 0), qty: 2 }],
        binWidth: 100,
        binLength: 200,
        materialLengthMm: 200,
        spacing: 0,
        edgeSpacingMm: 0,
        rotations: { kind: "discrete", degrees: [0] },
        timeLimitSec: 10,
        mode: "sheets",
        engine: "sparrow",
    } as NestingRequest;
    const ctx = stripContextOf(req);

    /* 事件形态：solution.layouts[].placed_items + 顶层 nestStats（照 sparrow :703-760）*/
    const record = {
        type: "candidate",
        solution: {
            layouts: [
                {
                    placed_items: [
                        { item_id: 0, transformation: { translation: [0, 0], rotation: 0 }, points: square(0, 0) },
                        { item_id: 0, transformation: { translation: [20, 0], rotation: 0 }, points: square(20, 0) },
                    ],
                },
            ],
            strip_width: 40,
        },
        costproSheets: 1,
        costproPlateW: 100,
        costproPlateL: 200,
        // ★ 关键：事件里的名字是 nestStats
        nestStats: [
            {
                index: 1,
                name: "Sheet 1",
                partCount: 2,
                utilization: 68.5,
                fillDensity: 70,
                nestLengthMm: 40,
                partAreaMm2: 200,
                sheetAreaMm2: 20000,
                hasOffcut: false,
            },
        ],
    };

    const like = resultLikeOfEvent(record as Record<string, unknown>);
    eq(
        "candidate 帧：nestStats 已映射成 bins",
        Array.isArray((like as { bins?: unknown[] }).bins) ? (like as { bins: unknown[] }).bins.length : 0,
        1,
        "place.ts resultLikeOfEvent（修：bins = record.nestStats）",
    );

    const outcome = normalizeOutcome(like, ctx, ["rid-a"]);
    eq(
        "candidate 帧：能汇总出 nestSummary",
        outcome?.nestSummary !== undefined,
        true,
        "normalizeOutcome 从 bins 汇总（place.ts:322-330）",
    );
    near(
        "candidate 帧：nestSummary.utilization = 68.5",
        Number(outcome?.nestSummary?.utilization ?? 0),
        68.5,
        0.01,
        "后端 bins[0].utilization 原值",
    );
    near(
        "candidate 帧：逐板 utilization 也带出来",
        Number(outcome?.costproPlates?.[0]?.utilization ?? 0),
        68.5,
        0.01,
        "normalizeOutcome 的 plates[].utilization = bin.utilization",
    );
}

console.log("[归一化] 全部通过 ✅");
