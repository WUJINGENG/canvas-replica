/**
 * assert-wood1d.ts —— 一维排版算法断言（对照源码行为）
 *
 * 覆盖：
 *   A 分组（按原料规格；截面只从描述解析）
 *   B 装箱（长料优先、刀口、超长件单独占一根）
 *   C 利用率（已排长 ÷ 总原料长）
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
    DEFAULT_STOCK_CM,
    DEFAULT_KERF_MM,
} from "@/app/editor/business/layout/wood1d";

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
    const rows = [
        HEAD,
        mk(["木方", "2000*17*27", "框架", "83*2*4", "2", "", "", "", "1", "5"]),
        mk(["木方", "2000*17*27", "横撑", "83*2*4", "1", "", "", "", "1", "5"]),   // 同规格同长 → 合并
        mk(["木方", "2000*17*27", "立柱", "120*2*4", "1", "", "", "", "1", "5"]),  // 同规格不同长
        mk(["木方", "2500*20*30", "底座", "100*3*4", "1", "", "", "", "1", "5"]),  // 不同规格
        mk(["环保板材", "9MM", "侧板", "95*66", "1", "", "", "", "0.9", "10"]),     // 非木方 → 排除
    ];
    const groups = buildWoodGroups(rows);
    eq("A1 分成 2 组（两个原料规格）", groups.length, 2);

    const g1 = groups.find((g) => g.key === "2000*17*27");
    ok("A2 找到 2000*17*27", !!g1);
    eq("A3 同规格同长的两行合并成 1 个零件", g1?.parts.length, 2);
    eq("A4 零件按长度降序", g1?.parts.map((p) => p.lenCm), [120, 83]);
    eq("A5 83cm 的件数合并 = 2+1", g1?.parts.find((p) => p.lenCm === 83)?.qty, 3);
    eq("A6 原料长 2000mm → 200cm", g1?.stockCm, 200);
    eq("A7 截面 17*27mm", [g1?.widthMm, g1?.heightMm], [17, 27]);
    ok("A8 截面没缺", g1?.sectionMissing === false);

    /* every 返回 true = 所有组的 key 都不是 9MM = 非木方行确实被排除 */
    ok("A9 非木方行被排除", groups.every((g) => g.key !== "9MM"));
    ok("A9b 组里没有环保板材", !groups.some((g) => g.key.includes("MM") && g.key !== "2000*17*27" && g.key !== "2500*20*30"), groups.map((g) => g.key));
}

/* ══════ A' 截面缺失（描述只有一段）══════ */
{
    const rows = [
        HEAD,
        mk(["木方", "2000", "框架", "83*2*4", "1", "", "", "", "1", "5"]),
    ];
    const g = buildWoodGroups(rows)[0];
    ok("A10 描述只有一段 → sectionMissing", g?.sectionMissing === true);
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

/* ══════ C 利用率 ══════ */
{
    /* 一根 200cm 原料，装 2 个 83cm（含刀口 0.3×2）→ used = 166.6，util = 166.6/200 */
    const res = layoutWood(
        [{ key: "k", desc: "2000*17*27", name: "2000*17*27", stockCm: 200, stockFromDefault: false, widthMm: 17, heightMm: 27, sectionMissing: false, maxLenCm: 83, parts: [{ lenCm: 83, qty: 2 }] }],
        1,
        DEFAULT_KERF_MM,
    );
    eq("C1 一根够用", res[0].stockCount, 1);
    near("C2 利用率 = 166.6/200", res[0].utilization, 166.6 / 200);
    ok("C3 利用率在 0~1 之间", res[0].utilization > 0 && res[0].utilization <= 1);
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
        mk(["木方", "2000", "框架", "83*2*4", "1", "", "", "", "1", "5"]),          // 截面缺失
        mk(["木方", "短", "立柱", "300*2*4", "1", "", "", "", "1", "5"]),            // 原料长解析不出
    ];
    const p = prepareWoodLayout(rows);
    ok("F1 有异常提示", p.issues.length >= 1, p.issues.length);
    ok("F2 截面缺失被点名", p.issues.some((i) => i.reason.includes("截面")));
    ok("F3 兜底原料长被点名", p.issues.some((i) => i.reason.includes("兜底")), p.issues);
}

/* ══════ G 等价替换正确性 ══════ */
{
    /* 用料表「尺寸」第一段 = 核算表 COL.LENGTH_CM（calculator.js:219 同一个量）*/
    const rows = [HEAD, mk(["木方", "2000*17*27", "框架", "83.5*2*4", "1", "", "", "", "1", "5"])];
    const g = buildWoodGroups(rows)[0];
    near("G1 长度取尺寸第一段（83.5cm）", g.parts[0].lenCm, 83.5);
    /* 「名称」= 核算表 DESCRIPTION（木方描述就是原料规格）*/
    eq("G2 描述取名称列", g.desc, "2000*17*27");
    /* 原料长 = 描述首段 2000mm ÷ 10 = 200cm（源码同口径）*/
    eq("G3 原料长 mm→cm", g.stockCm, 200);
}

console.log(`\n[一维排版] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
