/**
 * assert-layout-util-contract.ts —— 排版利用率「契约」断言（2026-11-24，第 1+2+3 步）
 *
 * 用户定稿：
 *   ① 算不出 / 算出离谱值 → 变换卡写明原因，不再静默丢弃
 *   ② 用量带单位，算不出就明说，不换口径硬算；牛皮皮面积 = 逐张 sheetAreaMm2，只计排了件的皮；
 *      板材反推分子分母都用排版卡参数板规格（结果冻结的 costproPlateL×W，如 2440×1220）；
 *      candidate 帧与最终结果走同一条归一化路径
 *
 * 真实数据：scripts/fixtures/layout-util-real.json —— 用户电脑 5 张画布的排版卡及其上游
 *   （KS1271/1075/1076/1077 共 14 份板材结果 + KS1315 头层牛皮 nestfab 结果；
 *    只删了 placements 与图片大字段，producer 输出与原图逐条一致，已核对）。
 */
import { readFileSync } from "node:fs";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import type { FlowSource, LayoutUtilPayload } from "@/app/editor/business/flow/source";
import { readLayoutUtil } from "@/app/editor/business/transform/transformLayoutUtil";
import { layoutUsageOf } from "@/app/editor/business/layout/usage";
import { normalizeOutcome, resultLikeOfEvent, stripContextOf } from "@/app/editor/business/layout/place";
import type { NestingRequest } from "@/app/editor/business/layout/types";
import { nestLabelOf, sheetDisplayOrder } from "@/app/editor/business/layout/metrics";
import { COL } from "@/app/editor/business/reviewRows";
/* ★ 2026-11-24：分桶（拿每桶的原始行）—— 给 result 注入引擎净用量要用 */
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { buildLedger, ledgerRequestOf } from "@/app/editor/business/layout/usageLedger";
import { stampFingerprints } from "./lib/stampFingerprint";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail = "") {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail ? " —— " + detail : ""}`);
    }
}
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

type Graph = { nodes: any[]; connections: any[] };
const FIX: Record<string, Graph> = JSON.parse(
    readFileSync(new URL("./fixtures/layout-util-real.json", import.meta.url), "utf8"),
);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const layoutOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout?.results);
const produce = (g: Graph): FlowSource[] =>
    SOURCE_PRODUCERS.get("nesting")!(layoutOf(g), { nodes: g.nodes, connections: g.connections, producers: SOURCE_PRODUCERS } as never);

/**
 * ★ 2026-11-24：给 fixture 的每份 result 注入**用量账本**（与 EditorStage.startNesting 同一套构造）。
 *   · 行 = 该桶的原始行，按本份结果的 selectedRids 过滤（缺字段 = 当时整桶都排）
 *   · 板规格 = 这份结果的板（fixture 里它就是当次请求参数）
 *   · 用量直接调后端引擎服务 —— 测试里不重造任何物料公式
 */
function withLedger(g: Graph, netUsageOfRows: (rows: { rid: string; c: string[] }[], o?: object) => any): Graph {
    const lay = layoutOf(g);
    if (!lay) return g;
    const results = lay.params.business.layout.results as Record<string, any>;
    for (const key of Object.keys(results)) {
        const rows = layoutModelOf(g.nodes as never, g.connections as never, lay.id).groups.find((x) => x.key === key)?.rows ?? [];
        if (!rows.length) continue;
        const selected: string[] = Array.isArray(results[key].selectedRids) ? results[key].selectedRids : rows.map((r) => r.rid);
        const sent = ledgerRequestOf(rows, selected);
        const L = Number(results[key].costproPlateL) || 0;
        const W = Number(results[key].costproPlateW) || 0;
        results[key].usageLedger = buildLedger(sent, netUsageOfRows(sent as never, { sheetSpec: L > 0 && W > 0 ? { lengthMm: L, widthMm: W } : undefined }));
    }
    /* ★ GB-16 P4：同时盖上输入指纹（没有指纹 = 改造前的结果 = 过期，不反写；过期判定另见 assert-freshness）*/
    stampFingerprints(g.nodes, g.connections);
    return g;
}

/* 动态 import：引擎服务用 createRequire 加载 dist-engine，静态 import 会被提升到 __dirname 之前 */
const { netUsageOfRows } = await import("../../CostPro-Backend-V2/src/services/engineNetUsageService.js");
for (const k of Object.keys(FIX)) withLedger(FIX[k], netUsageOfRows);

const payloads = (g: Graph) => produce(g).map((s) => s.payload as LayoutUtilPayload);
const firstResult = (g: Graph) => Object.values<any>(layoutOf(g).params.business.layout.results)[0];

/* ══════ A 真实板材：14 份，旧值 × 2400/2440（板规格统一成排版卡参数）══════
 * 旧值 = 修前同一份数据的反推值（分子按备注 2400×1220，分母按排版板 2440×1220）。
 * 新口径分子也按 2440×1220 → 每份严格 = 旧 × (2400×1220)/(2440×1220)。 */
const OLD_PLATE: [string, string, number][] = [
    ["KS1271", "E0夹板-4MM双橡", 0.8559782608695653],
    ["KS1271", "E1夹板-4MM双橡", 0.9227609427609427],
    ["KS1271", "松木指接板-12MM", 0.901251569365976],
    ["KS1076", "E0中纤板-4MM", 0.9114583333333334],
    ["KS1076", "E0中纤板-15MM", 0.9240979074312409],
    ["KS1076", "E0夹板-4MM双橡", 0.922330762639246],
    ["KS1076", "松木指接板-12MM", 0.8178333333333333],
    ["KS1075", "E0夹板-15MM", 0.8825879043600563],
    ["KS1075", "E1夹板-4MM双橡", 0.92],
    ["KS1075", "松木指接板-12MM", 0.8112029927151013],
    ["KS1075", "松木指接板-15MM", 0.884648896346973],
    ["KS1077", "E0夹板-4MM", 0.902611400462963],
    ["KS1077", "E0夹板-15MM", 0.8783207070707071],
    ["KS1077", "松木指接板-12MM", 0.8093011811023623],
];
const SPEC_RATIO = (2400 * 1220) / (2440 * 1220);
console.log("\n[A] 14 份真实板材：旧 → 新（板规格统一为排版卡 2440×1220）");
for (const [doc, name, old] of OLD_PLATE) {
    const g = FIX[doc];
    const { suggestions, issues } = readLayoutUtil(produce(g));
    const s = suggestions.find((x) => x.name === name);
    ok(`A ${doc} ${name} 有建议`, !!s, JSON.stringify(issues));
    if (!s) continue;
    ok(`A ${doc} ${name} = 旧 × 2400/2440`, near(s.util, old * SPEC_RATIO), `${s.util} vs ${old * SPEC_RATIO}`);
    console.log(`  ${doc} ${name.padEnd(14)} ${(old * 100).toFixed(2)}% → ${(s.util * 100).toFixed(2)}%`);
}
for (const doc of ["KS1271", "KS1075", "KS1076", "KS1077"]) {
    const { issues } = readLayoutUtil(produce(FIX[doc]));
    ok(`A ${doc} 无算不出的桶`, issues.length === 0, JSON.stringify(issues));
    const units = payloads(FIX[doc]).map((p) => p.usageUnit);
    ok(`A ${doc} 用量单位 = 张`, units.every((u) => u === "张"), String(units));
}

/* ══════ B KS1315 头层牛皮（nestfab，无 costproContainers）══════
 * 2026-11-24 用户定稿：满皮 = 整张面积×10.76÷满皮当量；没排满（NestFab 实际最后一张）
 *   = 零件面积×10.76÷满皮当量÷填充密度；只排了一张也算最后一张。
 * 真实数据（2026-11-24 重排后从用户电脑读取）：皮1 12 件 / 皮2 11 件。 */
console.log("\n[B] KS1315 头层牛皮");
const FULL95 = 825 / (95 * 10);
const sfFull = (sheetMm2: number) => (sheetMm2 / 1e6) * 10.76 / FULL95;
const sfLast = (partMm2: number, fill: number) => (partMm2 / 1e6) * 10.76 / FULL95 / (fill / 100);
/** 模拟新后端：按给定的实际出板位次标 nestOrder，排了件且位次最大者 isLast */
const withOrder = (g: Graph, orders: number[]) => {
    const plates = firstResult(g).costproPlates as any[];
    plates.forEach((p, i) => (p.nestOrder = orders[i]));
    const usedOrders = plates.filter((p) => p.items > 0).map((p) => p.nestOrder);
    plates.forEach((p) => (p.isLast = p.items > 0 && p.nestOrder === Math.max(...usedOrders)));
    return g;
};
{
    const g = FIX.KS1315;
    const [h1, h2] = firstResult(g).costproPlates as any[];
    ok("B0 真实结果确实没有 costproContainers（nestfab）", !("costproContainers" in firstResult(g)));

    /* B1 库里的现存结果是旧后端产的（没有 NestFab 实际顺序）→ 不猜，给原因让重排 */
    const r0 = readLayoutUtil(produce(g));
    ok("B1 旧结果（无 nestOrder）→ 0 建议 1 原因，提示重排",
        r0.suggestions.length === 0 && r0.issues.length === 1 && r0.issues[0].code === "usage" && /实际出板顺序/.test(r0.issues[0].reason) && /重排/.test(r0.issues[0].reason),
        JSON.stringify(r0.issues));

    /* B2 新后端：实际顺序 皮1→皮2（皮2 没排满）*/
    const gA = withOrder(clone(g), [1, 2]);
    const expA = sfFull(h1.sheetAreaMm2) + sfLast(h2.partAreaMm2, h2.fillDensity);
    const pA = payloads(gA)[0];
    const sA = readLayoutUtil(produce(gA)).suggestions[0];
    ok("B2 用量 = 皮1 整张 + 皮2 零件÷密度", near(pA.usage!, expA, 1e-9), `${pA.usage} vs ${expA}`);
    ok("B3 用量单位 = SF", pA.usageUnit === "SF", String(pA.usageUnit));
    /* 分子 Σ(实际用量×行利用率) 与排版顺序无关（13 行 Σ = 61.7043 SF）*/
    const actual = sA ? sA.util * pA.usage! : NaN;
    ok("B4 利用率 = 分子 61.7043 SF ÷ 排版用量", near(actual, 61.7043, 1e-5), `${actual}`);
    ok("B5 算式写明 满皮整张 / 没排满零件÷密度",
        /#1 整张3\.783m²（满皮）/.test(String(pA.usageFormula)) && /#2 零件1\.561m²÷密度81\.4%（没排满·最后一张）/.test(String(pA.usageFormula)),
        String(pA.usageFormula));
    console.log(`  实际顺序 皮1→皮2：${pA.usage!.toFixed(2)} SF，利用率 ${(sA.util * 100).toFixed(2)}%｜${pA.usageFormula}`);

    /* B6 导入了第 3 张皮但没排件 → 不计入、也不是最后一张，数值不变 */
    const g2 = clone(gA);
    firstResult(g2).costproPlates.push({ index: 3, name: "皮 3", items: 0, parts: [], nestOrder: 3, isLast: false, sheetAreaMm2: 4000000 });
    const p2 = payloads(g2)[0];
    ok("B6 空皮不进用量（数值不变）", near(p2.usage!, expA, 1e-9), String(p2.usage));
    ok("B6' 算式注明空皮不计", /另有 1 张皮没排件/.test(String(p2.usageFormula)));

    /* B7 NestFab 重排：实际顺序 皮2→皮1（入参第 1 张才是没排满的最后一张）→ 按实际顺序算 */
    const gB = withOrder(clone(g), [2, 1]);
    const expB = sfLast(h1.partAreaMm2, h1.fillDensity) + sfFull(h2.sheetAreaMm2);
    const pB = payloads(gB)[0];
    ok("B7 实际顺序 皮2→皮1 → 皮1 按零件÷密度、皮2 按整张；算式按出板编号（入参皮2 显示 #1）", near(pB.usage!, expB, 1e-9) && /#1 整张3\.848m²（满皮） #2 零件3\.048m²/.test(String(pB.usageFormula)), `${pB.usage} vs ${expB}`);
    ok("B7' 分子不变、利用率 = 分子 ÷ 新用量", near(pB.util! * pB.usage!, actual, 1e-9), `${pB.util}`);
    console.log(`  实际顺序 皮2→皮1：${pB.usage!.toFixed(2)} SF，利用率 ${((actual / expB) * 100).toFixed(2)}%`);

    /* B8 只排了一张、没排满 → 它就是最后一张（旧结果也成立：与顺序无关）*/
    const gC = clone(g);
    const rC = firstResult(gC);
    rC.costproPlates = [rC.costproPlates[1]];
    delete rC.costproPlates[0].isLast;
    const pC = payloads(gC)[0];
    const expC = sfLast(h2.partAreaMm2, h2.fillDensity);
    ok("B8 只排一张没排满 → 零件面积÷密度", near(pC.usage!, expC, 1e-9) && /没排满·最后一张/.test(String(pC.usageFormula)), `${pC.usage} vs ${expC}`);

    /* B9 两张皮只排了一张（第 2 张空）、旧结果无顺序 → 排了件的那张即最后一张 */
    const gD = clone(g);
    const rD = firstResult(gD);
    rD.costproPlates = [rC.costproPlates[0], { index: 2, name: "皮 2", items: 0, parts: [], isLast: true, sheetAreaMm2: 4000000 }];
    const pD = payloads(gD)[0];
    ok("B9 只有一张排了件（空皮上标了 isLast 也不认）→ 仍按那张零件÷密度", near(pD.usage!, expC, 1e-9), `${pD.usage} vs ${expC}`);
}

/* ══════ C 算不出 → 原因（不再静默）══════ */
console.log("\n[C] 算不出必须给原因");
{
    /* C1 牛皮满皮缺真实面积 → usage 原因，只点名满皮（没排满那张按零件面积算，不需要整张面积）*/
    const g = withOrder(clone(FIX.KS1315), [1, 2]);
    for (const p of firstResult(g).costproPlates) delete p.sheetAreaMm2;
    const { suggestions, issues } = readLayoutUtil(produce(g));
    ok("C1 缺皮面积 → 0 建议 1 原因", suggestions.length === 0 && issues.length === 1);
    ok("C1' 原因 = usage，只点名满皮第 1 张", issues[0]?.code === "usage" && /第 1 张皮缺真实面积/.test(issues[0]?.reason ?? ""), issues[0]?.reason);
    ok("C1'' 绝不落回按张算", !payloads(g).some((p) => p.util != null));
    /* C1b 最后一张缺填充密度 → 原因，不当满皮算 */
    const g1b = withOrder(clone(FIX.KS1315), [1, 2]);
    delete firstResult(g1b).costproPlates[1].fillDensity;
    const i1b = readLayoutUtil(produce(g1b)).issues;
    ok("C1b 最后一张缺填充密度 → 原因", i1b.length === 1 && /最后一张（第 2 张）缺零件面积或填充密度/.test(i1b[0].reason), JSON.stringify(i1b));

    /* C2 牛皮按卷材模式 → 单位不符原因 */
    const g2 = clone(FIX.KS1315);
    firstResult(g2).mode = "strip";
    const i2 = readLayoutUtil(produce(g2)).issues;
    ok("C2 牛皮卷材模式 → usage 原因", i2.length === 1 && i2[0].code === "usage" && /卷材模式/.test(i2[0].reason), i2[0]?.reason);

    /* C3 板材按卷材模式 → 米 vs 张，单位不符原因 */
    const g3 = clone(FIX.KS1271);
    for (const r of Object.values<any>(layoutOf(g3).params.business.layout.results)) r.mode = "strip";
    const i3 = readLayoutUtil(produce(g3)).issues;
    ok("C3 板材卷材模式 → 3 桶都报单位不符", i3.length === 3 && i3.every((i) => i.code === "usage" && /对不上/.test(i.reason)), JSON.stringify(i3));

    /* C4 板材缺板长（旧结果）→ 原因 */
    const g4 = clone(FIX.KS1077);
    for (const r of Object.values<any>(layoutOf(g4).params.business.layout.results)) delete r.costproPlateL;
    const i4 = readLayoutUtil(produce(g4)).issues;
    ok("C4 缺 costproPlateL → 原因", i4.length === 3 && i4.every((i) => /costproPlateL/.test(i.reason)), JSON.stringify(i4));

    /* C5 行利用率全空 → needsUtilInput 原因 */
    const g5 = withOrder(clone(FIX.KS1315), [1, 2]);
    for (const n of g5.nodes) for (const rc of n.params?.protocolParams?.table?.rowCards ?? []) rc.c[COL.utilization] = "";
    const i5 = readLayoutUtil(produce(g5)).issues;
    ok("C5 缺利用率 → needsUtilInput", i5.length === 1 && i5[0].code === "needsUtilInput", JSON.stringify(i5));

    /* C6 排版卡没连行 → 桶不在了 = 过期（GB-16 P4：原因由 layout/freshness 给出）*/
    const g6 = clone(FIX.KS1076);
    g6.connections = [];
    const i6 = readLayoutUtil(produce(g6)).issues;
    ok("C6 没连行 → 4 桶 stale（桶没零件了）", i6.length === 4 && i6.every((i) => i.code === "stale" && /没有零件/.test(i.reason)), JSON.stringify(i6));

    /* C7 送排的零件被删了 → 过期，提示重排 */
    const g7 = clone(FIX.KS1315);
    firstResult(g7).inputFingerprint.parts = { gone: { g: "g2:x", q: 1, s: "" } };
    const i7 = readLayoutUtil(produce(g7)).issues;
    ok("C7 送排零件不在 → stale", i7.length === 1 && i7[0].code === "stale" && /已不在本桶/.test(i7[0].reason) && /重排/.test(i7[0].reason), JSON.stringify(i7));

    /* C8 越界值（修前 KS1315 的 31.35）→ outOfRange 原因，带算式 */
    const src = (util: number): FlowSource => ({
        fromNodeId: "L", fromPort: "usage", sourceKind: "layoutUtil", identity: "头层牛皮\0x\0y",
        payload: { category: "头层牛皮", name: "x", desc: "y", util, usage: 1.968, usageFormula: "2 张 = …" },
    });
    const r8 = readLayoutUtil([src(31.354)]);
    ok("C8 31.35 → 0 建议", r8.suggestions.length === 0);
    ok("C8' outOfRange 原因写明 3135.4% + 算式", r8.issues[0]?.code === "outOfRange" && /3135\.4%/.test(r8.issues[0].reason) && /2 张/.test(r8.issues[0].reason), r8.issues[0]?.reason);
    ok("C8'' NaN/0 也报原因", readLayoutUtil([src(NaN)]).issues.length === 1 && readLayoutUtil([src(0)]).issues.length === 1);

    /* C9 革布卷材缺长度 / 非二维物料 → 原因（直接测唯一入口）*/
    const base = { mode: "strip" as const, stripUsedMm: 0, plateL: 0, sheets: 0, plates: [] };
    const u9 = layoutUsageOf({ ...base, category: "人造革" });
    ok("C9 革布缺 strip_width → 原因", !u9.ok && /strip_width/.test(u9.reason));
    const u10 = layoutUsageOf({ ...base, category: "卷棉" });
    ok("C10 非二维物料 → 原因", !u10.ok && /不是二维排版物料/.test(u10.reason));
    const u11 = layoutUsageOf({ ...base, category: "人造革", stripUsedMm: 2500, sets: 2 });
    ok("C11 革布卷材 2500mm ÷2 套 = 1.25 米", u11.ok && u11.unit === "米" && near(u11.value, 1.25));
}

/* ══════ D candidate 帧与最终结果同一条归一化路径 → 同一个用量 ══════ */
console.log("\n[D] candidate / 最终 同路径");
{
    const bins = [
        /* 后端按 NestFab 实际出板顺序标：皮1 nestID=2（最后一张）、皮2 nestID=1、空皮 3 */
        { index: 1, nestOrder: 2, isLast: true, name: "皮 1", partCount: 1, utilization: 38.8, fillDensity: 79.5, nestLengthMm: 900, partAreaMm2: 1468577, sheetAreaMm2: 3783030, hasOffcut: true },
        { index: 2, nestOrder: 1, isLast: false, name: "皮 2", partCount: 1, utilization: 81.6, fillDensity: 82.9, nestLengthMm: 1781, partAreaMm2: 3140527, sheetAreaMm2: 3848017, hasOffcut: true },
        { index: 3, nestOrder: 3, isLast: false, name: "皮 3", partCount: 0, utilization: 0, fillDensity: 0, nestLengthMm: 0, partAreaMm2: 0, sheetAreaMm2: 4000000, hasOffcut: false },
    ];
    const ctx = stripContextOf({ mode: "sheets", binWidth: 2720, binLength: 1840, edgeSpacingMm: 5 } as NestingRequest);
    const finalRaw = {
        engine: "nestfab", mode: "sheets", sheets: 3, costproPlateL: 1840, costproPlateW: 2720, bins,
        placements: [
            { name: "rA", translation: [100, 0], rotation: 0, sheetIndex: 0, points: [[100, 0], [150, 0], [150, 40], [100, 40]] },
            { name: "rB", translation: [20, 0], rotation: 0, sheetIndex: 1, points: [[20, 0], [35, 0], [35, 30], [20, 30]] },
        ],
    };
    const event = {
        kind: "event", type: "candidate", costproSheets: 3, costproPlateL: 1840, costproPlateW: 2720, nestStats: bins,
        solution: {
            layouts: [
                { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [100, 0] } }] },
                { placed_items: [{ item_id: 1, transformation: { rotation: 0, translation: [20, 0] } }] },
                { placed_items: [] },
            ],
        },
    };
    const fin = normalizeOutcome(finalRaw, ctx, ["rA", "rB"]);
    const cand = normalizeOutcome(resultLikeOfEvent(event), ctx, ["rA", "rB"]);
    const pick = (o: typeof fin) => (o?.costproPlates ?? []).map((p) => [p.items, p.sheetAreaMm2, p.fillDensity, p.isLast, p.nestOrder]);
    ok("D1 两条路径的逐张数据一致（件数/真实面积/密度/末张）", JSON.stringify(pick(fin)) === JSON.stringify(pick(cand)), JSON.stringify([pick(fin), pick(cand)]));
    const use = (o: typeof fin) =>
        layoutUsageOf({ category: "头层牛皮", mode: "sheets", stripUsedMm: 0, plateL: 1840, sheets: 3, plates: o?.costproPlates ?? [], hideVersion: 95 });
    const uf = use(fin);
    const uc = use(cand);
    ok("D2 两条路径算出同一个 SF 用量", uf.ok && uc.ok && near(uf.value, uc.value), JSON.stringify([uf, uc]));
    ok("D3 后端 isLast/nestOrder 原样透传（不再按数组末尾覆盖）", JSON.stringify(pick(fin).map((x) => [x[3], x[4]])) === JSON.stringify([[true, 2], [false, 1], [false, 3]]), JSON.stringify(pick(fin)));
    ok("D4 皮1（实际最后一张）按零件÷密度、皮2 满皮、空皮 3 不计",
        uf.ok && /另有 1 张皮没排件/.test(uf.formula) && /#1 整张3\.848m²（满皮） #2 零件1\.469m²÷密度79\.5%/.test(uf.formula),
        uf.ok ? uf.formula : uf.reason);
}

/* ══════ E 显示顺序 = 后端实际出板顺序（只动位置，不动身份）══════ */
console.log("\n[E] 显示顺序按实际出板顺序");
{
    const rect = (w: number): [number, number][] => [[0, 0], [w, 0], [w, 500], [0, 500]];
    const ctx = stripContextOf({
        mode: "sheets", binWidth: 500, binLength: 1000, edgeSpacingMm: 5, containers: [rect(1000), rect(800), rect(900)],
    } as unknown as NestingRequest);
    const binsOf = (orders: (number | undefined)[]) =>
        [1, 2, 3].map((index, i) => ({
            index, name: `皮 ${index}`, partCount: i < 2 ? 1 : 0, utilization: 10, fillDensity: 50,
            nestLengthMm: 100, partAreaMm2: i < 2 ? 1e5 : 0, sheetAreaMm2: 5e5,
            ...(orders[i] != null ? { nestOrder: orders[i], isLast: i === 0 } : {}),
        }));
    const placements = [
        { name: "rA", translation: [100, 0], rotation: 0, sheetIndex: 0, points: [[100, 0], [150, 0], [150, 40], [100, 40]] },
        { name: "rB", translation: [20, 0], rotation: 0, sheetIndex: 1, points: [[20, 0], [35, 0], [35, 30], [20, 30]] },
    ];
    /* NestFab 实际顺序：入参皮2 先出（nestID 1）、皮1 后出（2，没排满）、空皮3 最后（3）*/
    const fin = normalizeOutcome({ engine: "nestfab", mode: "sheets", sheets: 3, bins: binsOf([2, 1, 3]), placements }, ctx, ["rA", "rB"])!;
    ok("E1 X 起点按实际顺序累加：皮2=0、皮1=800+100、皮3=900+1000+100", JSON.stringify(fin.costproSheetOffsets) === "[900,0,2000]", JSON.stringify(fin.costproSheetOffsets));
    ok("E2 零件跟着自己的皮走（bin 不变，x = 板内 + 本皮起点 + 边距）",
        fin.placements.find((p) => p.rid === "rA")?.bin === 0 && fin.placements.find((p) => p.rid === "rA")?.xMm === 100 + 900 + 5 &&
        fin.placements.find((p) => p.rid === "rB")?.bin === 1 && fin.placements.find((p) => p.rid === "rB")?.xMm === 20 + 0 + 5,
        JSON.stringify(fin.placements.map((p) => [p.rid, p.bin, p.xMm])));
    ok("E3 逐板数据仍按导入身份排列（index 1,2,3 / 皮名不变）",
        JSON.stringify(fin.costproPlates?.map((p) => [p.index, p.name, p.nestOrder])) === JSON.stringify([[1, "皮 1", 2], [2, "皮 2", 1], [3, "皮 3", 3]]),
        JSON.stringify(fin.costproPlates?.map((p) => [p.index, p.name, p.nestOrder])));
    const event = {
        kind: "event", type: "candidate", costproSheets: 3, nestStats: binsOf([2, 1, 3]),
        solution: { layouts: [
            { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [100, 0] } }] },
            { placed_items: [{ item_id: 1, transformation: { rotation: 0, translation: [20, 0] } }] },
            { placed_items: [] },
        ] },
    };
    const cand = normalizeOutcome(resultLikeOfEvent(event), ctx, ["rA", "rB"])!;
    ok("E4 candidate 帧同一套 X 起点", JSON.stringify(cand.costproSheetOffsets) === JSON.stringify(fin.costproSheetOffsets), JSON.stringify(cand.costproSheetOffsets));
    const old = normalizeOutcome({ engine: "nestfab", mode: "sheets", sheets: 3, bins: binsOf([]), placements }, ctx, ["rA", "rB"])!;
    ok("E5 旧结果（无 nestOrder）保持原顺序（累加：0 / 1100 / 2000）", JSON.stringify(old.costproSheetOffsets) === "[0,1100,2000]", JSON.stringify(old.costproSheetOffsets));
    ok("E6 标题 Nest 编号 = 实际出板位次，皮名不变",
        nestLabelOf(fin.costproPlates![0], 0).startsWith("Nest 2 (x1)") && nestLabelOf(fin.costproPlates![1], 1).startsWith("Nest 1 (x1)") &&
        nestLabelOf(old.costproPlates![0], 0).startsWith("Nest 1 (x1)"));
    const use = (o: typeof fin) => layoutUsageOf({ category: "头层牛皮", mode: "sheets", stripUsedMm: 0, plateL: 1000, sheets: 3, plates: o.costproPlates ?? [], hideVersion: 95 });
    const u = use(fin);
    ok("E7 用量只看身份与最后一张，与摆放位置无关（皮1 没排满按零件÷密度）", u.ok && /#1 整张.* #2 零件/.test(u.formula), u.ok ? u.formula : u.reason);
    const r9 = layoutUsageOf({ category: "头层牛皮", mode: "sheets", stripUsedMm: 0, plateL: 1000, sheets: 3, hideVersion: 95,
        plates: (fin.costproPlates ?? []).map((p) => (p.index === 2 ? { ...p, sheetAreaMm2: undefined } : p)) });
    ok("E9 原因里的\"第 N 张\"也用出板编号（入参皮2 = 第 1 张）", !r9.ok && /第 1 张皮缺真实面积/.test(r9.reason), r9.ok ? r9.formula : r9.reason);
    ok("E8 位次重复/缺失 → 原顺序", JSON.stringify(sheetDisplayOrder([1, 1, 2], 3)) === "[0,1,2]" && JSON.stringify(sheetDisplayOrder([2, undefined, 1], 3)) === "[0,1,2]" && JSON.stringify(sheetDisplayOrder([3, 1, 2], 3)) === "[1,2,0]");
}

console.log(`\n[利用率契约] 通过 ${pass} 条，失败 ${fail} 条`);
if (fail) process.exit(1);
