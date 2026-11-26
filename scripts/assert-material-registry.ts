/**
 * assert-material-registry.ts —— GB-16 P3 料种注册表 + 一次分桶 + 按桶参数（真函数、真 fixture，不复刻逻辑）
 *
 * 锁这几件事：
 *   A 注册表：类别 → 料种 / 排法；不认识的 = unknown（D10），不再当五金静默跳过
 *   B 一次分桶：未识别料种单独成桶；用户指定后桶键不变（勾选 / 排除不丢）；无括号备注不拆桶
 *   C 真数据：四张 KS 卡没有未识别料种；KS1315 皮张只挂皮料桶
 *   D 按桶参数：规格来自备注、手改只改本桶、来源可见；与备注不一致给出 BOM 偏差
 *   E 一维：排版卡与 producer 同一批行（排除 / 行勾选两边一致）
 *
 * 运行：在 assert:layout 链里。
 */
import { readFileSync } from "node:fs";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { materialKindOf, nestMethodOf, resolveKindOf, isNestable2D } from "@/app/editor/business/layout/materialRules";
import { bucketRowsOf, woodBucketsOf, woodPlanRowsOf } from "@/app/editor/business/layout/bucketing";
import { bucketParamsOf, buildNestingRequest } from "@/app/editor/business/layout/params";
import { buildWoodGroups, layoutWood, DEFAULT_KERF_MM } from "@/app/editor/business/layout/wood1d";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
};
const eq = (name: string, a: unknown, b: unknown) => ok(name, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

type Graph = { nodes: any[]; connections: any[] };
const FIX: Record<string, Graph> = JSON.parse(readFileSync(new URL("./fixtures/layout-util-real.json", import.meta.url), "utf8"));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const layoutNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout);
const layoutOf = (g: Graph) => layoutNodeOf(g).params.business.layout;
const modelOf = (g: Graph) => layoutModelOf(g.nodes as never, g.connections as never, layoutNodeOf(g).id);
const produce = (g: Graph): any[] =>
    SOURCE_PRODUCERS.get("nesting")!(layoutNodeOf(g), { nodes: g.nodes, connections: g.connections, producers: SOURCE_PRODUCERS } as never) as any[];
const mk = (cat: string, name: string, size: string, qty: string, remark = ""): string[] => {
    const c = new Array<string>(12).fill("");
    c[0] = cat; c[1] = name; c[3] = size; c[4] = qty; c[7] = remark;
    return c;
};

/* ══════ A 注册表 ══════ */
{
    eq(
        "A1 已知类别 → 料种",
        ["环保板材", "封板", "海绵", "头层牛皮", "人造革", "辅布", "木方", "螺丝", "白胚", "其他人工"].map((c) => materialKindOf(c)),
        ["board", "board", "sponge", "leather", "fabric", "fabric", "wood", "generic", "generic", "generic"],
    );
    eq("A2 不认识 / 空类别 → unknown（D10，不当五金）", [materialKindOf("某新料"), materialKindOf("")], ["unknown", "unknown"]);
    eq(
        "A3 排法由注册表给",
        ["board", "sponge", "leather", "fabric", "wood", "generic", "unknown"].map((k) => nestMethodOf(k as never)),
        ["sheet", "sheet", "hide", "roll", "1d", "none", "none"],
    );
    ok("A4 unknown 不进二维", !isNestable2D("unknown"));
    eq("A5 用户指定只对 unknown 生效（已知料种不许改口径）", [resolveKindOf("某新料", { 某新料: "wood" }), resolveKindOf("环保板材", { 环保板材: "fabric" })], ["wood", "board"]);
}

/* ══════ B 一次分桶 ══════ */
{
    const rows = [
        { rid: "a", c: mk("某新料", "X", "10*10", "1") },
        { rid: "b", c: mk("环保板材", "9MM", "40*30", "1", "(1220*2440)") },
        { rid: "c", c: mk("螺丝", "M6", "", "4") },
        { rid: "d", c: mk("", "", "", "") },
    ];
    const plain = bucketRowsOf(rows);
    eq("B1 未识别料种单独成桶、不进二维 / 一维", [plain.unknown.map((b) => b.category), plain.nest2d.length, plain.wood.length], [["某新料"], 1, 0]);
    eq("B2 五金计数、空行不算", plain.generic, 1);
    const asWood = bucketRowsOf(rows, { 某新料: "wood" });
    eq("B3 指定成木方 → 进一维，桶键不变", [asWood.wood[0]?.key, asWood.wood[0]?.assigned, asWood.unknown.length], [plain.unknown[0].key, true, 0]);
    const asBoard = bucketRowsOf(rows, { 某新料: "board" });
    const nb = asBoard.nest2d.find((b) => b.category === "某新料");
    eq("B4 指定成板材 → 进二维，桶键不变、排法 sheet", [nb?.key, nb?.kind, nb?.method], [plain.unknown[0].key, "board", "sheet"]);
    const fab = bucketRowsOf([
        { rid: "x1", c: mk("人造革", "通配", "10*10", "1", "") },
        { rid: "x2", c: mk("人造革", "通配", "10*10", "1", "加厚款") },
        { rid: "x3", c: mk("人造革", "通配", "10*10", "1", "幅宽（1.4）") },
    ]);
    eq("B5 备注没写括号规格（空 / 纯文字）不拆桶", fab.nest2d.map((b) => [b.key, b.rows.length]), [["人造革|通配|1.4", 3]]);
    const sp = bucketRowsOf([{ rid: "s", c: mk("海绵", "25D", "50*40*5", "1", "（1500）") }]).nest2d[0];
    eq("B6 海绵规格：门幅 1500 × 长 2000", sp?.spec, { method: "sheet", widthMm: 1500, lengthMm: 2000, fromDefault: false });
}

/* ══════ C 真数据 ══════ */
for (const key of ["KS1271", "KS1076", "KS1075", "KS1077", "KS1315"]) {
    const m = modelOf(FIX[key]);
    ok(`C1 ${key} 没有未识别料种（不会冒红桶）`, m.unknownGroups.length === 0, m.unknownGroups.map((u) => u.category));
}
{
    const g = clone(FIX.KS1315);
    const m = modelOf(g);
    const hide = m.groups.find((x) => x.method === "hide")!;
    const bp = bucketParamsOf(layoutOf(g), hide);
    ok("C2 KS1315 牛皮桶 = hide，用卡上皮张", !!hide && bp.containers.length === layoutOf(g).containers.length && bp.params.containerKind === "outline", { n: bp.containers.length });
    /* 把 KS1271 的板材桶放到带皮张的卡上：皮张不再波及非皮料桶 */
    const g2 = clone(FIX.KS1271);
    layoutOf(g2).containers = clone(layoutOf(g).containers);
    const board = modelOf(g2).groups.find((x) => x.method === "sheet")!;
    const bb = bucketParamsOf(layoutOf(g2), board);
    ok("C3 卡上有皮张，板材桶仍按板材排（容器只挂皮料桶）", bb.containers.length === 0 && bb.params.containerKind === "sheet", bb.params.containerKind);
    const req = buildNestingRequest({ params: bb.params, group: board, containers: bb.containers } as never) as any;
    ok("C4 板材桶的排样请求不带皮张", req.ok && !(req.request?.containers?.length), req.error ?? req.request?.containers?.length);
}

/* ══════ D 按桶参数 ══════ */
{
    const g = clone(FIX.KS1271);
    const layout = layoutOf(g);
    const m = modelOf(g);
    const board = m.groups.find((x) => x.key === "环保板材|松木指接板-12MM|2400*1220*12")!;
    const fabric = m.groups.find((x) => x.key === "人造革|通配颜色|1.4")!;
    const bp = bucketParamsOf(layout, board);
    eq("D1 板材规格取备注 2400×1220（标「备注」）", [bp.params.binLength, bp.params.binWidth, bp.sources.binLength], [2400, 1220, "remark"]);
    eq("D2 老卡上的通用参数照旧生效（标「卡片」）", [bp.params.engine, bp.params.spacing, bp.sources.spacing], [layout.params.engine, layout.params.spacing, "card"]);
    eq("D3 老卡上存的旋转是用户选择，照旧", [bp.params.rotations, bp.sources.rotations], [layout.params.rotations, "card"]);
    const fp = bucketParamsOf(layout, fabric);
    eq("D4 人造革 = 卷材、门幅取备注 1.4 → 1400（不再沿用卡上的 1220 板规格）", [fp.params.containerKind, fp.params.binWidth], ["strip", 1400]);
    layout.paramsByBucket = { [board.key]: { spacing: 3 } };
    const bp2 = bucketParamsOf(layout, board);
    const fp2 = bucketParamsOf(layout, fabric);
    eq("D5 手改只改本桶（标「手改」），别的桶不动", [bp2.params.spacing, bp2.sources.spacing, fp2.params.spacing], [3, "manual", layout.params.spacing]);
    ok("D6 规格没改 → 不提示偏差", !bp2.specMismatch);
    layout.paramsByBucket = { [board.key]: { binLength: 2440 }, [fabric.key]: { binWidth: 1500 } };
    const bp3 = bucketParamsOf(layout, board);
    const fp3 = bucketParamsOf(layout, fabric);
    ok("D7 板规格与备注不一致 → BOM 偏 2440/2400", !!bp3.specMismatch && Math.abs(bp3.specMismatch.bomRatio - 2440 / 2400) < 1e-9, bp3.specMismatch);
    ok("D8 门幅与备注不一致 → BOM 偏 1500/1400", !!fp3.specMismatch && Math.abs(fp3.specMismatch.bomRatio - 1500 / 1400) < 1e-9, fp3.specMismatch);
    const fresh = bucketParamsOf({}, fabric);
    eq("D9 新卡（没存过旋转）按料种默认：革布半圈", [fresh.params.rotations, fresh.sources.rotations], ["half", "default"]);
}

/* ══════ E 一维：卡与 producer 同一批行 ══════ */
{
    const g = clone(FIX.KS1271);
    /* 往排版卡上游的核对表里加两种木方（真实写法：尺寸 cm、备注原料长 mm）*/
    const lnId = layoutNodeOf(g).id;
    const upId = g.connections.find((c: any) => c.to === lnId && (c.toPort === "rows" || c.toPort === "sheet"))?.from;
    const table = g.nodes.find((n: any) => n.id === upId);
    const cards = table?.params?.protocolParams?.table?.rowCards;
    ok("E0 fixture 的排版卡上游是核对表", Array.isArray(cards));
    if (Array.isArray(cards)) {
        cards.push(
            { rid: "w-1", c: mk("木方", "落叶松2×4", "83×2×4", "2", "（2000）") },
            { rid: "w-2", c: mk("木方", "落叶松2×4", "120×2×4", "1", "（2000）") },
            { rid: "w-3", c: mk("木方", "桉木3×4", "100×3×4", "1", "（2500）") },
        );
        const woodUtils = () => produce(g).filter((s) => s.sourceKind === "layoutUtil" && s.payload.category === "木方");
        const cardPlan = () => {
            const rows = woodPlanRowsOf(modelOf(g).woodGroups);
            return rows.length ? layoutWood(buildWoodGroups(rows), 1, DEFAULT_KERF_MM).map((r) => r.utilization).filter((u) => u > 0) : [];
        };
        const m0 = modelOf(g);
        eq("E1 两种木方 → 两个一维桶，二维不受影响", [m0.woodGroups.length, m0.skippedRows.wood], [2, 3]);
        eq("E2 producer 与卡同一份结果（全参与）", woodUtils().map((s) => s.payload.util), cardPlan());
        const larch = m0.woodGroups.find((x) => x.name === "落叶松2×4")!;
        layoutOf(g).excludedBuckets = [larch.key];
        eq("E3 排除一个桶：卡与 producer 都只剩另一种", [modelOf(g).woodGroups.length, woodUtils().length, woodUtils().map((s) => s.payload.util)], [1, 1, cardPlan()]);
        layoutOf(g).excludedBuckets = [];
        layoutOf(g).rowSelection = { [larch.key]: ["w-1"] };
        eq("E4 只勾一行：卡与 producer 同一批行", woodUtils().map((s) => s.payload.util), cardPlan());
        ok("E5 勾选器仍列出整桶（取消的行不消失）", modelOf(g).woodPickerGroups.find((x) => x.key === larch.key)?.parts.length === 2);
    }
}

console.log(`\n料种注册表 / 一次分桶 / 按桶参数（GB-16 P3）：${pass} 通过 / ${fail} 失败`);
if (fail) process.exit(1);
