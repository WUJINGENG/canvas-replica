/**
 * assert-util2d.ts —— 二维反推利用率：物料身份规则 + producer 端到端（走用量账本）
 *
 *   A 备注解析（分桶描述的来源）
 *   B 类别 → 口径
 *   E 物料描述与分桶键
 *   G 端到端：核对表行 → 排版结果（带用量账本）→ layoutUtil
 *
 * 用量公式（净用量/系数/实际用量）的断言在 check:netusage（直接对拍后端引擎），这里不重复。
 */
import { parseRemarkParams, materialKindOf, materialDescOf, bucketKeyOf } from "@/app/editor/business/layout/materialRules";
import { buildLedger, ledgerRequestOf } from "@/app/editor/business/layout/usageLedger";
import { stampFingerprints } from "./lib/stampFingerprint";

const { netUsageOfRows } = await import("../../CostPro-Backend-V2/src/services/engineNetUsageService.js");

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

/* ══════ B 类别 → 口径 ══════ */
{
    eq("B7 环保板材→board", materialKindOf("环保板材"), "board");
    eq("B8 封板→board", materialKindOf("封板"), "board");
    eq("B9 海绵→sponge", materialKindOf("海绵"), "sponge");
    eq("B10 记忆棉→sponge", materialKindOf("记忆棉"), "sponge");
    eq("B11 头层牛皮→leather", materialKindOf("头层牛皮"), "leather");
    eq("B12 人造革→fabric", materialKindOf("人造革"), "fabric");
    eq("B13 布类→fabric", materialKindOf("布类"), "fabric");
    eq("B14 木方→wood", materialKindOf("木方"), "wood");
    eq("B15 其它→generic", materialKindOf("螺丝"), "generic");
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

/* ══════ G 端到端：二维反推真的能流到变换（用户实测场景）══════
 * 用户 2026-11-11 确认：**核对表也用这些数据（备注/利用率），只是刚才没填**。
 * 所以行就取自核对表（rows 口）。结果里的用量账本按 EditorStage.startNesting 同样的方式构造
 * （送排的行 + 本次板规格 → 后端引擎），这里验三种情况：
 *   ① 核对表填了备注+利用率 → 算出
 *   ② 核对表没填利用率      → 不出建议，给 needsUtilInput 原因
 *   ③ 备注板规格不同        → 板材按排版板规格，结果相同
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
                            /* GB-16 P3：结果按落库的 selectedRids 取行（EditorStage 每次排版都写）；
                               只按类别做键、又没有 selectedRids 的老形状不再按类别重新匹配 */
                            selectedRids: ["r0"],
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
        /* 与 EditorStage 同构：送排的行 = 本桶全部行（未勾选裁剪），板规格 = 本次请求 2440×1220 */
        const sent = ledgerRequestOf(rows.map((c, i) => ({ rid: "r" + i, c })), rows.map((_, i) => "r" + i));
        const n = JSON.parse(JSON.stringify(nestNode));
        /* 结果按**桶键**存（EditorStage.persistOutcome 同一口径；键由行实际的物料描述决定）*/
        const c0 = rows[0];
        const key = bucketKeyOf(c0[0], c0[1], materialDescOf(materialKindOf(c0[0]), c0, parseRemarkParams(String(c0[7] ?? ""), c0[0])));
        const result = n.params.business.layout.results["环保板材"];
        result.usageLedger = buildLedger(sent, netUsageOfRows(sent, { sheetSpec: { lengthMm: 2440, widthMm: 1220 } }));
        n.params.business.layout.results = { [key]: result };
        const nodes = [reviewNode(rows), n] as never;
        /* ★ GB-16 P4：按「刚排完」盖输入指纹（没有 = 老结果 = 过期，不反写）*/
        stampFingerprints(nodes, conns as never);
        const list = producer!(n, { nodes, connections: conns, producers: SOURCE_PRODUCERS } as never);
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
        /* 手算：净 = 60×50×2/10000 = 0.6㎡；base = 净 ÷ 板面积（排版板 2440×1220 = 2.9768㎡，不按备注 1920×920）；
           U′ = base ÷ 排版用量 (1 整张 + 156/2440) */
        const expect = (0.6 / 2.9768) / (1 + 156 / 2440);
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
