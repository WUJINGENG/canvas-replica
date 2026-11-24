/**
 * assert-layout-util-contract.ts —— 排版利用率「契约」断言（2026-11-24，第 1+2 步）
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
import { COL } from "@/app/editor/business/reviewRows";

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

/* ══════ B KS1315 头层牛皮（nestfab，无 costproContainers）══════ */
console.log("\n[B] KS1315 头层牛皮");
{
    const g = FIX.KS1315;
    ok("B0 真实结果确实没有 costproContainers（nestfab）", !("costproContainers" in firstResult(g)));
    const { suggestions, issues } = readLayoutUtil(produce(g));
    ok("B1 有 1 条建议、无原因", suggestions.length === 1 && issues.length === 0, JSON.stringify(issues));
    const s = suggestions[0];
    ok("B2 利用率 = 71.40%", !!s && (s.util * 100).toFixed(2) === "71.40", String(s?.util));
    const p = payloads(g)[0];
    ok("B3 用量单位 = SF", p.usageUnit === "SF", String(p.usageUnit));
    ok("B4 用量 ≈ 86.42 SF（真实面积 3.783 + 3.848 m²，皮 2 按密度 82.94% 打折）", near(p.usage!, 86.42, 5e-4), String(p.usage));
    ok("B5 算式写明按真实面积", /真实面积/.test(String(p.usageFormula)) && /3\.783m²/.test(String(p.usageFormula)));
    console.log(`  修前 31.35（SF÷张，被静默丢弃）→ 修后 ${(s.util * 100).toFixed(2)}%｜${p.usageFormula}`);

    /* B6 导入了第 3 张皮但没排件 → 不计入，数值不变 */
    const g2 = clone(g);
    const r2 = firstResult(g2);
    r2.costproPlates.push({ index: 3, name: "皮 3", items: 0, parts: [], isLast: false, sheetAreaMm2: 4000000 });
    const s2 = readLayoutUtil(produce(g2)).suggestions[0];
    ok("B6 空皮不进用量（仍 71.40%）", !!s2 && (s2.util * 100).toFixed(2) === "71.40", String(s2?.util));
    ok("B6' 算式注明空皮不计", /另有 1 张皮没排件/.test(String(payloads(g2)[0].usageFormula)));

    /* B7 isLast 落在空皮上 → 末张按入参顺序取最后一张排了件的（与修前同口径），数值不变 */
    const g3 = clone(g2);
    const r3 = firstResult(g3);
    r3.costproPlates[1].isLast = false;
    r3.costproPlates[2].isLast = true;
    const s3 = readLayoutUtil(produce(g3)).suggestions[0];
    ok("B7 isLast 在空皮上 → 末张取最后一张排了件的", !!s3 && (s3.util * 100).toFixed(2) === "71.40", String(s3?.util));
}

/* ══════ C 算不出 → 原因（不再静默）══════ */
console.log("\n[C] 算不出必须给原因");
{
    /* C1 牛皮缺真实面积（旧结果）→ usage 原因，点名哪张皮 */
    const g = clone(FIX.KS1315);
    for (const p of firstResult(g).costproPlates) delete p.sheetAreaMm2;
    const { suggestions, issues } = readLayoutUtil(produce(g));
    ok("C1 缺皮面积 → 0 建议 1 原因", suggestions.length === 0 && issues.length === 1);
    ok("C1' 原因 = usage，点名 sheetAreaMm2", issues[0]?.code === "usage" && /第 1、2 张皮缺真实面积/.test(issues[0]?.reason ?? ""), issues[0]?.reason);
    ok("C1'' 绝不落回按张算", !payloads(g).some((p) => p.util != null));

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
    const g5 = clone(FIX.KS1315);
    for (const n of g5.nodes) for (const rc of n.params?.protocolParams?.table?.rowCards ?? []) rc.c[COL.utilization] = "";
    const i5 = readLayoutUtil(produce(g5)).issues;
    ok("C5 缺利用率 → needsUtilInput", i5.length === 1 && i5[0].code === "needsUtilInput", JSON.stringify(i5));

    /* C6 排版卡没连行 → noRows 原因 */
    const g6 = clone(FIX.KS1076);
    g6.connections = [];
    const i6 = readLayoutUtil(produce(g6)).issues;
    ok("C6 没连行 → 4 桶 noRows", i6.length === 4 && i6.every((i) => i.code === "noRows"), JSON.stringify(i6));

    /* C7 送排的行都被删了 → noRows 原因 */
    const g7 = clone(FIX.KS1315);
    firstResult(g7).selectedRids = ["gone"];
    const i7 = readLayoutUtil(produce(g7)).issues;
    ok("C7 送排行都不在 → noRows", i7.length === 1 && i7[0].code === "noRows" && /重排/.test(i7[0].reason), JSON.stringify(i7));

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
        { index: 1, name: "皮 1", partCount: 1, utilization: 38.8, fillDensity: 79.5, nestLengthMm: 900, partAreaMm2: 1468577, sheetAreaMm2: 3783030, hasOffcut: true },
        { index: 2, name: "皮 2", partCount: 1, utilization: 81.6, fillDensity: 82.9, nestLengthMm: 1781, partAreaMm2: 3140527, sheetAreaMm2: 3848017, hasOffcut: true },
        { index: 3, name: "皮 3", partCount: 0, utilization: 0, fillDensity: 0, nestLengthMm: 0, partAreaMm2: 0, sheetAreaMm2: 4000000, hasOffcut: false },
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
    const pick = (o: typeof fin) => (o?.costproPlates ?? []).map((p) => [p.items, p.sheetAreaMm2, p.fillDensity, p.isLast]);
    ok("D1 两条路径的逐张数据一致（件数/真实面积/密度/末张）", JSON.stringify(pick(fin)) === JSON.stringify(pick(cand)), JSON.stringify([pick(fin), pick(cand)]));
    const use = (o: typeof fin) =>
        layoutUsageOf({ category: "头层牛皮", mode: "sheets", stripUsedMm: 0, plateL: 1840, sheets: 3, plates: o?.costproPlates ?? [], hideVersion: 95 });
    const uf = use(fin);
    const uc = use(cand);
    ok("D2 两条路径算出同一个 SF 用量", uf.ok && uc.ok && near(uf.value, uc.value), JSON.stringify([uf, uc]));
    ok("D3 空的第 3 张皮不计（isLast 在空皮上 → 末张取皮 2 打折）", uf.ok && /另有 1 张皮没排件/.test(uf.formula) && /#2 3\.848m²×密度82\.9%/.test(uf.formula), uf.ok ? uf.formula : uf.reason);
}

console.log(`\n[利用率契约] 通过 ${pass} 条，失败 ${fail} 条`);
if (fail) process.exit(1);
