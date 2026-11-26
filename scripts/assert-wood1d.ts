/**
 * assert-wood1d.ts —— 一维排版算法断言（对照源码行为）
 *
 * 覆盖：
 *   A 分组（按原料规格；截面只从描述解析）
 *   B 装箱（长料优先、刀口、超长件单独占一根）
 *   C 两个量分开验：装箱密度 fillRate（含刀口）vs 反推利用率 utilization（净÷排版）+ solveUtilization
 *   D 拐点扫描
 *   E 用量换算（按条 / 按立方）
 *   F 异常提示（截面缺失、原料长度兜底）
 *   G 等价替换正确性（用料表 12 列取列 = 源码核算表的同一量）
 */
import {
    buildWoodGroups,
    packGroup,
    layoutWood,
    prepareWoodLayout,
    layoutQtyPerSet,
    solveUtilization,
    woodAvgUtil,
    woodActualQtyPerSet,
    DEFAULT_STOCK_CM,
    DEFAULT_KERF_MM,
} from "@/app/editor/business/layout/wood1d";
import { bucketRowsOf, woodBucketsOf, woodPlanRowsOf } from "@/app/editor/business/layout/bucketing";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });
const near = (n: string, a: number, b: number, eps = 1e-9) => ok(n, Math.abs(a - b) <= eps, { actual: a, expect: b });

/* 用料表 12 列：0类别 1名称 2子部件 3尺寸 4数量 5包板 6等份 7备注 8利用率 9单价 10拆分 11工艺 */
const mk = (c: string[]): string[] => { const o = c.slice(); while (o.length < 12) o.push(""); return o; };
const HEAD = mk(["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"]);

/* ══════ A 分组 ══════ */
{
    /*
     * 数据按**真实口径**写（KS1267用料表原样）：
     *   名称 = 树种+毛料标称（落叶松2×4，不参与分组）
     *   尺寸 = 长×宽×厚（cm，全角 ×）
     *   备注 = （原料长 mm）
     * 组键 = 原料长mm*宽mm*厚mm（源码 woodGroupKey 的产物）
     */
    const rows = [
        HEAD,
        mk(["木方", "落叶松2×4", "框架", "83×2×4", "2", "", "", "（2000）", "1", "5"]),
        mk(["木方", "落叶松2×4", "横撑", "83×2×4", "1", "", "", "（2000）", "1", "5"]),   // 同规格同长 → 合并
        mk(["木方", "落叶松2×4", "立柱", "120×2×4", "1", "", "", "（2000）", "1", "5"]),  // 同规格不同长
        mk(["木方", "桉木3×4", "底座", "100×3×4", "1", "", "", "（2500）", "1", "5"]),    // 不同规格（原料长+截面都不同）
        mk(["环保板材", "9MM", "侧板", "95×66", "1", "", "", "", "0.9", "10"]),           // 非木方 → 分桶时就走二维
    ];
    /* GB-16 P3：一维/二维路由只在 layout/bucketing 做一次；buildWoodGroups 只吃路由好的一维行 */
    const routed = bucketRowsOf(rows.slice(1).map((c, i) => ({ rid: `r${i}`, c })));
    const groups = buildWoodGroups(woodPlanRowsOf(woodBucketsOf(routed.wood)));
    eq("A1 分成 2 组（两个原料规格）", groups.length, 2, groups.map((g) => g.key));

    const g1 = groups.find((g) => g.key === "2000*20*40");
    ok("A2 找到组键 2000*20*40（原料长2000mm × 宽20mm × 厚40mm）", !!g1, groups.map((g) => g.key));
    eq("A3 同规格同长的两行合并成 1 个零件", g1?.parts.length, 2);
    eq("A4 零件按长度降序", g1?.parts.map((p) => p.lenCm), [120, 83]);
    eq("A5 83cm 的件数合并 = 2+1", g1?.parts.find((p) => p.lenCm === 83)?.qty, 3);
    eq("A6 原料长 2000mm → 200cm", g1?.stockCm, 200);
    eq("A7 截面取尺寸后两段 2cm/4cm → 20/40mm", [g1?.widthMm, g1?.heightMm], [20, 40]);
    ok("A8 截面没缺", g1?.sectionMissing === false);

    /* every 返回 true = 所有组的 key 都不是 9MM = 非木方行确实被排除 */
    ok("A9 非木方行被排除（分桶路由到二维）", groups.every((g) => g.key !== "9MM") && routed.nest2d.some((b) => b.category === "环保板材"));
    ok("A9b 组里没有环保板材", !/(MM)/.test(groups.map((g) => g.key).join(",")), groups.map((g) => g.key));
}

/* ══════ A' 截面缺失（描述只有一段）══════ */
{
    const rows = [
        HEAD,
        mk(["木方", "松木方", "框架", "83", "1", "", "", "（2000）", "1", "5"]),
    ];
    const g = buildWoodGroups(rows)[0];
    ok("A10 尺寸只写一段（无宽厚）→ sectionMissing", g?.sectionMissing === true);
    eq("A11 宽厚为 0", [g?.widthMm, g?.heightMm], [0, 0]);
}

/* ══════ B 装箱 ══════ */
{
    /* 原料 200cm，刀口 3mm=0.3cm；三个 83cm 的件 → 83+0.3 三次 = 249.9 > 200 → 要 2 根 */
    const { stocks, oversizeCount } = packGroup([{ lenCm: 83, qty: 3 }], 1, 200, 0.3);
    eq("B1 3 个 83cm 需要 2 根", stocks.length, 2);
    eq("B2 第一根装 2 个", stocks[0].cuts.length, 2);
    eq("B3 第二根装 1 个", stocks[1].cuts.length, 1);
    eq("B4 无超长件", oversizeCount, 0);

    /* 超长件：250cm > 200cm 原料 → 单独占一根且计数 */
    const r2 = packGroup([{ lenCm: 250, qty: 1 }], 1, 200, 0.3);
    eq("B5 超长件单独占一根", r2.stocks.length, 1);
    eq("B6 超长件被计数（不静默丢）", r2.oversizeCount, 1);

    /* 套数：qty=1、套数=3 → 3 件 */
    const r3 = packGroup([{ lenCm: 83, qty: 1 }], 3, 200, 0.3);
    eq("B7 套数 3 → 排 3 个件", r3.stocks.reduce((n, s) => n + s.cuts.length, 0), 3);
}

/* ══════ C 反推利用率：分子 = Σ实际用量 × 平均原利用率（源码 WoodPage.jsx:814）══════ */
{
    /*
     * 单行用例：83×2×4 数量2 原利用率0.9，原料 200cm
     *   净 = 83×2÷200 = 0.83 ；实际 = 0.83÷0.9 = 0.92222 ；avgUtil = 0.9
     *   分子 = 0.92222×0.9 = 0.83（单行时实际×avg 恰好回到净用量 —— 这是巧合，见下一条）
     *   装箱：83.3×2 = 166.6 ≤ 200 → 1 根；排版用量 = 1÷1 = 1
     */
    const one = buildWoodGroups([HEAD, mk(["木方", "松木方", "框架", "83×2×4", "2", "", "", "（2000）", "0.9", "5"])]);
    const r = layoutWood(one, 1, DEFAULT_KERF_MM)[0];
    eq("C1 一根够用", r.stockCount, 1);
    /* 装箱密度（含刀口）——只给画布看，不写回 */
    near("C2 fillRate = 166.6÷200", r.fillRate, 166.6 / 200);
    near("C3 实际用量 = 净0.83÷0.9", r.actualQtyPerSet, 0.83 / 0.9);
    near("C4 平均原利用率 = 0.9", r.avgUtil, 0.9);
    near("C5 排版用量 = 1根÷1套", r.layoutQtyPerSet, 1);
    near("C6 utilization = (0.92222×0.9)÷1 = 0.83", r.utilization, (0.83 / 0.9) * 0.9 / 1);
    ok("C7 反推利用率 ≠ 装箱密度", Math.abs(r.utilization - r.fillRate) > 1e-6, { util: r.utilization, fill: r.fillRate });

    /*
     * ★ 多行不同利用率：证明分子是「Σ实际 × avgUtil」而**不是**「Σ净」
     *   行A 83×2×4 数量2 util0.9 → 净 0.83      实际 0.92222
     *   行B 50×2×4 数量1 util0.5 → 净 0.25      实际 0.5
     *   Σ净 = 1.08 ；Σ实际 = 1.42222 ；avgUtil = (0.9+0.5)/2 = 0.7
     *   分子 = 1.42222 × 0.7 = 0.995556 ；排版 2 根 → 排版用量 2
     *   正确 util = 0.497778 ；错用 Σ净 会得 0.54 —— 差 0.042，这条断言就是拦住这个错
     */
    const two = buildWoodGroups([
        HEAD,
        mk(["木方", "松木方", "框架", "83×2×4", "2", "", "", "（2000）", "0.9", "5"]),
        mk(["木方", "松木方", "横撑", "50×2×4", "1", "", "", "（2000）", "0.5", "5"]),
    ]);
    const m = layoutWood(two, 1, DEFAULT_KERF_MM)[0];
    near("C8 Σ实际 = 0.83/0.9 + 0.25/0.5", m.actualQtyPerSet, 0.83 / 0.9 + 0.25 / 0.5);
    near("C9 avgUtil = (0.9+0.5)/2", m.avgUtil, 0.7);
    eq("C10 排成 2 根（166.6+50.3 > 200 装不进一根）", m.stockCount, 2);
    near("C11 util = (Σ实际×avgUtil)÷排版用量", m.utilization, ((0.83 / 0.9 + 0.5) * 0.7) / 2);
    /* ★ 明确否掉"用净用量当分子"的错法 */
    const wrongNetBased = (0.83 + 0.25) / 2;
    ok("C12 util ≠ Σ净÷排版（钉死口径）", Math.abs(m.utilization - wrongNetBased) > 1e-3, {
        util: m.utilization, wrongNetBased,
    });
}

/* ══════ C' avgUtil 只数「数量>0 且利用率>0」的行（源码 materialUsage.js:137）══════ */
{
    const g = buildWoodGroups([
        HEAD,
        mk(["木方", "松木方", "A", "83×2×4", "2", "", "", "（2000）", "0.9", "5"]),
        mk(["木方", "松木方", "B", "50×2×4", "1", "", "", "（2000）", "", "5"]),   // 利用率空 → 不进平均
    ]);
    near("C13 空利用率行不进平均", woodAvgUtil(g[0].lines), 0.9);
    /* 空利用率那行按 1 兜底算实际用量（引擎口径：空/0 当 1，board.js:52）*/
    near("C14 空利用率行按 1 折实际", woodActualQtyPerSet(g[0].lines, g[0].stockCm), 0.83 / 0.9 + 0.25);
}

/* ══════ C'' solveUtilization：源码 materialUsage.js:201 逐行等价 ══════ */
{
    ok("C15 分子 0 → 拒绝", solveUtilization(0, 5).ok === false);
    ok("C16 排版用量 0 → 拒绝", solveUtilization(3, 0).ok === false);
    ok("C17 负数 → 拒绝", solveUtilization(-1, 2).ok === false);
    near("C18 3.935÷5 = 0.787", solveUtilization(3.935, 5).util ?? 0, 0.787, 1e-9);
    /* ★ 源码 208 行：故意不设上限（牛皮按填充密度折算会 >100%，拦了就写不回）*/
    near("C19 利用率可 >1（不拦）", solveUtilization(6, 5).util ?? 0, 1.2);
    ok("C20 >1 时仍 ok", solveUtilization(6, 5).ok === true);
}

/* ══════ D 拐点扫描 ══════ */
{
    const rows = [HEAD, mk(["木方", "2000*17*27", "框架", "83*2*4", "3", "", "", "", "1", "5"])];
    const p = prepareWoodLayout(rows, DEFAULT_KERF_MM, { maxSets: 10 });
    eq("D1 有 1 组", p.groups.length, 1);
    ok("D2 建议套数 ≥ 1", p.autoSets >= 1, p.autoSets);
    ok("D3 建议套数 ≤ 10", p.autoSets <= 10, p.autoSets);
    eq("D4 无异常", p.issues.length, 0);
}

/* ══════ E 用量换算 ══════ */
{
    const r = { key: "k", desc: "", name: "", stockCm: 200, stockCount: 4, utilization: 0.8, stocks: [], usedLengthCm: 0, oversizeCount: 0, widthMm: 17, heightMm: 27 };
    near("E1 按条：4 根 ÷ 2 套 = 2", layoutQtyPerSet(r, 2, "条"), 2);
    near("E2 按根同口径", layoutQtyPerSet(r, 2, "根"), 2);
    /* 按立方：4/2 = 2 根 × (1.7×2.7×200/1e6) m³ */
    const vol = 1.7 * 2.7 * 200 / 1000000;
    near("E3 按立方 = 根数 × 单根体积", layoutQtyPerSet(r, 2, "m³"), 2 * vol);
}

/* ══════ F 异常提示 ══════ */
{
    const rows = [
        HEAD,
        mk(["木方", "松木方", "框架", "83", "1", "", "", "（2000）", "1", "5"]),      // 截面缺失（尺寸只有一段）
        mk(["木方", "松木方", "立柱", "300×2×4", "1", "", "", "", "1", "5"]),         // 备注空 → 兜底 200cm，但零件 300cm 比原料还长
    ];
    const p = prepareWoodLayout(rows);
    ok("F1 有异常提示", p.issues.length >= 1, p.issues.length);
    ok("F2 截面缺失被点名", p.issues.some((i) => i.reason.includes("截面")));
    ok("F3 零件比兜底原料还长被点名", p.issues.some((i) => i.reason.includes("兜底")), p.issues);
}

/* ══════ G 等价替换正确性 ══════ */
{
    /* 用料表「尺寸」第一段 = 核算表 COL.LENGTH_CM（calculator.js:219 同一个量）*/
    const rows = [HEAD, mk(["木方", "落叶松2×4", "框架", "83.5×2×4", "1", "", "", "（2000）", "1", "5"])];
    const g = buildWoodGroups(rows)[0];
    near("G1 长度取尺寸第一段（83.5cm）", g.parts[0].lenCm, 83.5);
    /* 描述 = 源码 woodGroupKey 算出来的组键（核算表「物料描述」那一列就是这个）*/
    eq("G2 描述 = 组键 2000*20*40（不是名称列）", g.desc, "2000*20*40");
    /* 原料长 = 描述首段 2000mm ÷ 10 = 200cm（源码同口径）*/
    eq("G3 原料长 mm→cm", g.stockCm, 200);
}

/* ══════ H 真实数据：KS1267-沙发-森卡/KS1267用料表.xlsx（Sheet1 木方行原样）══════
   为什么加这段：之前的假数据是 "2000*17*27" 这种理想写法，
   真实表里「名称」是「落叶松3.7×3.7」、原料长在「备注（2000）」、分隔符是全角 ×、
   且名称的 2×4 与尺寸的 1.7×3.7 并不相等（毛料标称 vs 净料实际）。
   只按假数据写断言，真实表一跑全废 —— 这段锁住真实口径。 */
{
    const real = [
        HEAD,
        mk(["木方", "落叶松3.7×3.7", "座架前后-上", "150.5×3.7×3.7", "4", "152", "1", "（2000）", "0.93", "2350", "左双，右双"]),
        mk(["木方", "落叶松2×4", "座架前后-下", "150.5×1.7×3.7", "4", "152", "1", "（2000）", "0.93", "2350", "左双，右双"]),
        mk(["木方", "落叶松2×4", "座架上边方", "53×1.7×3.7", "4", "G", "", "（2000）", "0.93", "2350", "左双，右双"]),
        mk(["木方", "落叶松2×4", "座架下边方", "89×1.7×3.7", "4", "G", "", "（2000）", "0.93", "2350", "左双，右双"]),
        mk(["木方", "落叶松3.7×3.7", "座架中撑方", "92.5×3.7×3.7", "2", "G", "", "（2000）", "0.93", "2350", "左双，右双"]),
        mk(["木方", "落叶松2×7", "座架下形象垫方", "89×1.7×6.7", "2", "G", "", "（2000）", "0.93", "2350", "左双，右双"]),
    ];
    const groups = buildWoodGroups(real);

    eq("H1 按截面分成 3 组（37×37 / 17×37 / 17×67）", groups.length, 3);
    const keys = groups.map((g) => g.key).sort();
    eq("H2 组键 = 源码 woodGroupKey 口径（原料长mm*宽mm*厚mm）", keys, ["2000*17*37", "2000*17*67", "2000*37*37"]);

    const g37 = groups.find((g) => g.key === "2000*37*37");
    eq("H3 37×37 组有两个零件长度", g37?.parts.map((p) => p.lenCm), [150.5, 92.5]);
    eq("H4 原料长 2000mm → 200cm", g37?.stockCm, 200);
    ok("H5 无截面缺失提示", g37?.sectionMissing === false);
    ok("H6 原料长不是兜底值", g37?.stockFromDefault === false);

    const g17 = groups.find((g) => g.key === "2000*17*37");
    eq("H7 17×37 组三个零件长度", g17?.parts.map((p) => p.lenCm), [150.5, 89, 53]);
    eq("H8 同长度 53/89/150.5 各自成件", g17?.parts.map((p) => p.qty), [4, 4, 4]);

    const g67 = groups.find((g) => g.key === "2000*17*67");
    eq("H9 17×67 组一个零件", g67?.parts.map((p) => p.lenCm), [89]);

    /* 全角 × 必须拆得开（这是真实表的分隔符）*/
    ok("H10 全角 × 能拆出宽厚（不是 0）", (g37?.widthMm ?? 0) === 37 && (g37?.heightMm ?? 0) === 37, {
        w: g37?.widthMm, h: g37?.heightMm,
    });

    /* 端到端：真实数据能排出根数与利用率 */
    const res = layoutWood(groups, 1, DEFAULT_KERF_MM);
    eq("H11 3 组都排出了结果", res.length, 3);
    ok("H12 每组都有根数", res.every((r) => r.stockCount > 0));
    ok("H13 利用率在 (0,1]", res.every((r) => r.utilization > 0 && r.utilization <= 1), res.map((r) => +(r.utilization * 100).toFixed(2)));
    ok("H14 无超长件（最长 150.5 < 原料 200）", res.every((r) => r.oversizeCount === 0));

    /* 备注为空时兜底 2000mm（源码 remarkDefaults.木方.v1）*/
    const noRemark = buildWoodGroups([HEAD, mk(["木方", "松木方", "x", "100×3×3", "1"])]);
    eq("H15 备注空 → 原料长兜底 200cm", noRemark[0]?.stockCm, 200);
}

console.log(`\n[一维排版] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
