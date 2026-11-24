/**
 * assert-util2d.ts —— 二维反推利用率（**完全照源项目口径**）
 *
 * 覆盖三层：
 *   A 备注解析（系数从备注括号来）
 *   B 系数与净用量、实际用量（采购单位）
 *   C 平均原利用率
 *   D 反推公式（分子分母同单位）
 *   E 物料描述与分桶键
 *   F 几何小工具
 */
import {
    rowUtil,
    avgUtilOf,
    solveUtilization2D,
    actualUsageSumOf,
    polygonAreaMm2,
} from "@/app/editor/business/layout/util2d";
import {
    parseRemarkParams,
    placeholdersOf,
    netUsageOf,
    actualUsageOf,
    materialKindOf,
    materialDescOf,
    bucketKeyOf,
} from "@/app/editor/business/layout/materialRules";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const near = (n: string, a: number, b: number, tol = 1e-9) =>
    ok(`${n}（期望 ${b}，实际 ${a}）`, Math.abs(a - b) <= tol, { actual: a, expect: b });
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

/* 12 列行：0类别 1名称 2子部件 3尺寸 4数量 5包板 6等份 7备注 8利用率 9单价 10拆分 11工艺 */
const row = (o: { cat?: string; name?: string; size?: string; qty?: string; remark?: string; util?: string }) => {
    const c = new Array<string>(12).fill("");
    c[0] = o.cat ?? ""; c[1] = o.name ?? ""; c[3] = o.size ?? ""; c[4] = o.qty ?? "";
    c[7] = o.remark ?? ""; c[8] = o.util ?? "";
    return c;
};

/* ══════ A 备注解析（系数来源）══════ */
{
    const p = parseRemarkParams("(1920*920)", "环保板材");
    eq("A1 备注括号解析出 v1/v2", [p.v1, p.v2], [1920, 920]);
    const d = parseRemarkParams("", "环保板材");
    eq("A2 空备注 → 类别默认 1220/2440", [d.v1, d.v2], [1220, 2440]);
    const d2 = parseRemarkParams("", "封板");
    eq("A3 封板默认 1920/920", [d2.v1, d2.v2], [1920, 920]);
    const one = parseRemarkParams("(95)", "头层牛皮");
    eq("A4 只写一个数 → v2 取默认", [one.v1, one.v2], [95, 0]);
    /* 全角括号也要认 */
    eq("A5 全角括号也认", parseRemarkParams("（2000）", "木方").v1, 2000);
    /* 取「最后一段」还是「第一段」：源项目取第一个括号内容 */
    ok("A6 备注无括号 → v1=默认", parseRemarkParams("注意：别搞错", "布类").v1 === 1.42);
}

/* ══════ B 系数 / 净用量 / 实际用量 ══════ */
{
    /* 板材：1220×2440 → 2.9768 ㎡/张 */
    near("B1 boardCoeff(1220×2440)=2.9768", placeholdersOf(1220, 2440).boardCoeff, (1220 * 2440) / 1e6);
    /* 封板备注 1920×920 → 1.7664 ㎡/张 */
    near("B2 boardCoeff(1920×920)=1.7664", placeholdersOf(1920, 920).boardCoeff, (1920 * 920) / 1e6);
    near("B3 fabricCoeff = v1-0.01", placeholdersOf(1.4, 0).fabricCoeff, 1.39);
    near("B4 spongeDivisor(1500)", placeholdersOf(1500, 0).spongeDivisor, 2000 * 1500 / 1e6);
    near("B5 leatherCoeff(95)", placeholdersOf(95, 0).leatherCoeff, 825 / (95 * 10));
    near("B6 woodLengthDiv(2000)", placeholdersOf(2000, 0).woodLengthDiv, 200);

    /* 类别 → 口径 */
    eq("B7 环保板材→board", materialKindOf("环保板材"), "board");
    eq("B8 封板→board", materialKindOf("封板"), "board");
    eq("B9 海绵→sponge", materialKindOf("海绵"), "sponge");
    eq("B10 记忆棉→sponge", materialKindOf("记忆棉"), "sponge");
    eq("B11 头层牛皮→leather", materialKindOf("头层牛皮"), "leather");
    eq("B12 人造革→fabric", materialKindOf("人造革"), "fabric");
    eq("B13 布类→fabric", materialKindOf("布类"), "fabric");
    eq("B14 木方→wood", materialKindOf("木方"), "wood");
    eq("B15 其它→generic", materialKindOf("螺丝"), "generic");

    /* 净用量 */
    const phBoard = placeholdersOf(1220, 2440);
    near(
        "B16 板材净用量 =(J*K*N)/10000",
        netUsageOf("board", row({ size: "95.5×66", qty: "1" }), phBoard),
        (95.5 * 66 * 1) / 10000,
    );
    near(
        "B17 木方净用量 =J*N/woodLengthDiv",
        netUsageOf("wood", row({ size: "83×2×4", qty: "2" }), placeholdersOf(2000, 0)),
        (83 * 2) / 200,
    );
    eq("B18 缺宽 → 0", netUsageOf("board", row({ size: "95.5", qty: "1" }), phBoard), 0);

    /* 实际用量（采购单位）—— 关键：要除系数 */
    const ph = placeholdersOf(1920, 920);
    near(
        "B19 板材实际用量 = 净/boardCoeff/U（张）",
        actualUsageOf("board", row({ size: "150×100", qty: "1", util: "0.8" }), ph),
        (150 * 100 / 10000) / ((1920 * 920) / 1e6) / 0.8,
    );
    near(
        "B20 牛皮实际用量含 ×10.7（SF）",
        actualUsageOf("leather", row({ size: "100×100", qty: "1", util: "0.9" }), placeholdersOf(95, 0)),
        ((100 * 100) / 10000) * 10.7 / (825 / (95 * 10)) / 0.9,
    );
    near(
        "B21 革布实际用量 = 净/fabricCoeff/U（米）",
        actualUsageOf("fabric", row({ size: "100×100", qty: "1", util: "1" }), placeholdersOf(1.42, 0)),
        ((100 * 100) / 10000) / 1.41,
    );
    near(
        "B22 利用率空 → 按 1（不除零）",
        actualUsageOf("board", row({ size: "150×100", qty: "1", util: "" }), ph),
        (150 * 100 / 10000) / ((1920 * 920) / 1e6),
    );
    /* 备注不同 → 用量不同（证明系数真的在起作用）*/
    const a1 = actualUsageOf("board", row({ size: "150×100", qty: "1", util: "0.8", remark: "(1220*2440)" }), placeholdersOf(...(() => { const p = parseRemarkParams("(1220*2440)", "环保板材"); return [p.v1, p.v2] as const; })()));
    const a2 = actualUsageOf("board", row({ size: "150×100", qty: "1", util: "0.8", remark: "(1920*920)" }), placeholdersOf(...(() => { const p = parseRemarkParams("(1920*920)", "环保板材"); return [p.v1, p.v2] as const; })()));
    ok("B23 备注板规格不同 → 实际用量不同", Math.abs(a1 - a2) > 1e-9, { a1, a2 });
}

/* ══════ C 平均原利用率 ══════ */
{
    near("C1 两行同 U", avgUtilOf([row({ qty: "1", util: "0.93" }), row({ qty: "2", util: "0.93" })]), 0.93);
    near("C2 算术平均", avgUtilOf([row({ qty: "1", util: "0.9" }), row({ qty: "1", util: "0.5" })]), 0.7);
    near("C3 空 U 不计入", avgUtilOf([row({ qty: "1", util: "0.9" }), row({ qty: "1", util: "" })]), 0.9);
    near("C4 数量 0 不计入", avgUtilOf([row({ qty: "1", util: "0.9" }), row({ qty: "0", util: "0.2" })]), 0.9);
    eq("C5 全空 → 0", avgUtilOf([row({ qty: "1", util: "" })]), 0);
    near("C6 rowUtil 取第 8 列", rowUtil(row({ util: "0.88" })), 0.88);
}

/* ══════ D 反推公式（分子分母必须同单位）══════ */
{
    /* 板材一桶：两行小件，配 2 张板（第一张满、第二张已排 156mm）
       ⚠ 数据要自洽：零件总净面积必须明显小于排版用量，否则算出来必然 >100% */
    const rows = [
        row({ cat: "环保板材", name: "9MM", size: "60×50", qty: "2", remark: "(1920*920)", util: "0.8" }),
        row({ cat: "环保板材", name: "9MM", size: "40×30", qty: "1", remark: "(1920*920)", util: "0.8" }),
    ];
    const ph = placeholdersOf(1920, 920);
    const actual = (60 * 50 * 2) / 10000 / ph.boardCoeff / 0.8 + (40 * 30 * 1) / 10000 / ph.boardCoeff / 0.8;
    near("D1 Σ实际用量（张）", actualUsageSumOf("环保板材", rows), actual);

    /* 排版用量：2 张 = 1 整张 + 末张 156/2440 */
    const usage = { value: 1 + 156 / 2440, formula: "test" };
    const solved = solveUtilization2D({ category: "环保板材", rows, usage });
    ok("D2 能算出", solved.ok === true, solved);
    near("D3 利用率 = Σ实际×平均U ÷ 排版用量", solved.util ?? 0, (actual * 0.8) / usage.value);
    ok("D4 有利用率时不标记兜底", solved.avgFallback === undefined);

    /* ★ 核心：单位一致才合理（<100% 且 >0）。若把张当面积算会得到荒谬值 */
    ok("D5 结果在 (0,1] 区间内", (solved.util ?? 0) > 0 && (solved.util ?? 0) <= 1, solved.util);

    /* 利用率全空 → 不产出、要求补利用率（2026-11-15 用户口径：没有原利用率就没有反写依据）*/
    const noU = solveUtilization2D({
        category: "环保板材",
        rows: [row({ cat: "环保板材", size: "150×100", qty: "1", remark: "(1920*920)", util: "" })],
        usage: { value: 1, formula: "t" },
    });
    ok("D6 利用率全空 → 不产出", noU.ok === false, noU);
    ok("D7 并标记缺利用率 + 行号", noU.needsUtilInput === true && JSON.stringify(noU.missingUtilRows) === "[1]", noU);

    /* 拒绝条件 */
    ok("D8 净用量 0 → 拒绝", solveUtilization2D({ category: "环保板材", rows: [row({ size: "150", qty: "1" })], usage: { value: 1, formula: "" } }).ok === false);
    ok("D9 排版用量 0 → 拒绝", solveUtilization2D({ category: "环保板材", rows, usage: { value: 0, formula: "" } }).ok === false);
    /* 不设上限 */
    const big = solveUtilization2D({ category: "环保板材", rows, usage: { value: 0.2, formula: "" } });
    ok("D10 可 >1（不拦）", (big.util ?? 0) > 1, big);
}

/* ══════ E 物料描述 / 分桶键 ══════ */
{
    const p = parseRemarkParams("(1920*920)", "封板");
    eq(
        "E1 板材描述 = v1*v2*名称数字",
        materialDescOf("board", row({ name: "9MM", size: "100×50×9" }), p),
        "1920*920*9",
    );
    eq(
        "E2 海绵描述 = 2000*v1*厚度×10",
        materialDescOf("sponge", row({ size: "100×50×2" }), parseRemarkParams("", "海绵")),
        `2000*1500*20`,
    );
    eq(
        "E3 木方描述 = v1*宽×10*厚×10",
        materialDescOf("wood", row({ size: "83×2×4" }), parseRemarkParams("", "木方")),
        "2000*20*40",
    );
    eq(
        "E4 其余描述 = 备注括号内容",
        materialDescOf("fabric", row({ remark: "(1.42)" }), parseRemarkParams("(1.42)", "布类")),
        "1.42",
    );
    eq("E5 分桶键 = 类别|名称|描述", bucketKeyOf("环保板材", "9MM", "1220*2440*9"), "环保板材|9MM|1220*2440*9");
    ok("E6 不同名称 → 不同桶", bucketKeyOf("环保板材", "9MM", "d") !== bucketKeyOf("环保板材", "12MM", "d"));
    ok("E7 不同描述 → 不同桶", bucketKeyOf("环保板材", "9MM", "d1") !== bucketKeyOf("环保板材", "9MM", "d2"));
}

/* ══════ F 几何 ══════ */
{
    near("F1 矩形面积", polygonAreaMm2([[0, 0], [1000, 0], [1000, 500], [0, 500]]), 500_000);
    eq("F2 少于三点 → 0", polygonAreaMm2([[0, 0], [1, 1]]), 0);
}

/* ══════ G 端到端：二维反推真的能流到变换（用户实测场景）══════
 * 用户 2026-11-11 确认：**核对表也用这些数据（备注/利用率），只是刚才没填**。
 * 所以行就取自核对表（rows 口），这里验两种情况：
 *   ① 核对表填了备注+利用率 → 用真实系数算
 *   ② 核对表没填            → 用类别默认系数、利用率按 1 兜底，仍能算
 */
{
    const COLS = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
    const reviewNode = (rows: string[][]) => ({
        id: "n-review",
        nodeType: "infinite-canvas.review",
        params: {
            business: { role: "review" },
            protocolParams: {
                table: { kind: "table", columns: COLS, rowCards: rows.map((c, i) => ({ rid: "r" + i, c })) },
            },
        },
    }) as never;

    const mkRow = (remark: string, util: string) => {
        const c = new Array<string>(12).fill("");
        c[0] = "环保板材"; c[1] = "9MM"; c[3] = "60×50"; c[4] = "2";
        c[7] = remark; c[8] = util;
        return c;
    };

    const nestNode = {
        id: "n-nest",
        nodeType: "infinite-canvas.nesting",
        params: {
            business: {
                role: "nesting",
                layout: {
                    params: { engine: "sparbow", binWidth: 1220, binLength: 2440 },
                    results: {
                        环保板材: {
                            category: "环保板材",
                            mode: "sheets",
                            sheets: 2,
                            stripWidth: 1220,
                            costproPlateL: 2440,
                            costproPlateW: 1220,
                            costproPlates: [
                                { index: 1, usedMm: 2440, sheetAreaMm2: 2440 * 1220, isLast: false },
                                { index: 2, usedMm: 156, sheetAreaMm2: 2440 * 1220, isLast: true },
                            ],
                            placements: [],
                            at: Date.now(),
                        },
                    },
                },
            },
        },
    } as never;

    const conns = [
        { id: "c1", from: "n-review", to: "n-nest", fromPort: "rows", toPort: "rows", kind: "flow" },
    ];

    const { SOURCE_PRODUCERS } = await import("@/app/editor/business/flow/producers");
    const producer = SOURCE_PRODUCERS.get("nesting");
    ok("G0 排版 producer 已注册", typeof producer === "function");

    const run = (rows: string[][]) => {
        const nodes = [reviewNode(rows), nestNode] as never;
        const list = producer!(nestNode, { nodes, connections: conns, producers: SOURCE_PRODUCERS } as never);
        return list.filter((x) => x.sourceKind === "layoutUtil");
    };
    const pick = (list: { payload?: unknown }[]) =>
        list.find((x) => String((x.payload as { category?: string } | undefined)?.category) === "环保板材");

    /* ① 填了备注(1920*920) + 利用率 0.8 */
    const filled = run([mkRow("(1920*920)", "0.8")]);
    ok("G1 核对表有备注+利用率 → 产出二维利用率", filled.length > 0, filled.length);
    const ent = pick(filled);
    ok("G2 有「环保板材」这一项", !!ent);
    if (ent) {
        const util = Number((ent.payload as { util?: number }).util);
        ok("G3 利用率是正数", util > 0, util);
        /* 手算：净 = 60×50×2/10000 = 0.6㎡；U=0.8
           ★ 2026-11-24 用户定稿：板材系数按**排版板规格**（结果冻结 2440×1220 = 2.9768㎡），不按备注 1920×920，
           分子分母同一把尺子。实际 = 0.6/2.9768/0.8 张；×U 0.8；÷排版用量 (1 整张 + 156/2440) */
        const expect = ((0.6 / 2.9768 / 0.8) * 0.8) / (1 + 156 / 2440);
        near("G4 数值与手算一致（板材按排版板规格 2440×1220，不按备注）", util, expect, 1e-9);
    }

    /* ② 没填利用率 → 不出建议，改出「缺利用率」原因（2026-11-15 口径 + 2026-11-24 原因不静默）*/
    const empty = run([mkRow("", "")]);
    const ent2 = pick(empty);
    ok("G5 核对表没填利用率 → 产出 needsUtilInput 原因、没有利用率", !!ent2 &&
        (ent2.payload as { issue?: { code?: string }; util?: number }).issue?.code === "needsUtilInput" &&
        (ent2.payload as { util?: number }).util === undefined, ent2?.payload);

    /* ③ 备注写不同板规格 → 板材结果相同（板规格以排版卡参数为准，备注只用于分桶描述）*/
    const other = pick(run([mkRow("(1220*2440)", "0.8")]));
    if (ent && other) {
        near(
            "G6 备注 1920×920 与 1220×2440 → 同一个利用率",
            Number((ent.payload as { util?: number }).util),
            Number((other.payload as { util?: number }).util),
            1e-12,
        );
    }
}

console.log(`\n[二维反推利用率] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
