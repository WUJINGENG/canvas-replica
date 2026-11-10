/**
 * assert:bom-export —— BOM 导出数据层的纯函数断言
 *
 * 覆盖：
 *   A. 拍平：块数/行数与画布分组一致（顺序不变）
 *   B. 金额：= 数量 × 单价（保留 6 位），小计 = 块内累加
 *   C. checkBomExportGroups 自检通过；金额篡改能被抓出
 *   D. 文件名：型号编码-BOM-YYYY-MM-DD.xlsx / 无型号 BOM-日期.xlsx / 过滤非法字符
 *   E. 抬头八格：七格有值、面料材质按关键词挑物料、空值走 blank
 */
import { buildBomExportGroups, flattenBomExportItems, checkBomExportGroups, round6 } from "@/app/editor/business/bom/bomExportData";
import { resolveBomHeadFields, buildBomFileName, pickBomItem, FABRIC_RE, isoDateOf } from "@/app/editor/business/bom/bomExportFields";

let pass = 0;
let fail = 0;
const ok = (name, cond, extra) => {
    if (cond) { pass += 1; }
    else { fail += 1; console.log(`  ✗ ${name}${extra ? "  " + extra : ""}`); }
};

/* ── 假数据：两个系统块 ── */
const mkItem = (i, sys, name, cat, qty, price, amount) => ({
    __seq: i,
    system: sys,
    process: "车工",
    category: cat,
    name,
    desc: name + "-规格",
    unit: "米",
    quantity: qty,
    price,
    amount,
});
const groups = [
    {
        sys: "面料系统",
        items: [
            mkItem(1, "面料系统", "头层牛皮", "头层牛皮", 2.5, 100, 250),
            mkItem(2, "面料系统", "辅布", "布类", 1, 30, 30),
        ],
        total: 280,
        pct: 70,
    },
    {
        sys: "框架系统",
        items: [mkItem(3, "框架系统", "木方", "木方", 4, 20, 80)],
        total: 80,
        pct: 20,
    },
];

/* ══════ A 拍平 ══════ */
const out = buildBomExportGroups(groups);
ok("A1 块数一致", out.length === 2, `实际 ${out.length}`);
ok("A2 行数一致", flattenBomExportItems(out).length === 3);
ok("A3 顺序保持", out[0].sys === "面料系统" && out[1].sys === "框架系统");
ok("A4 块内顺序保持", out[0].items[0].name === "头层牛皮" && out[0].items[1].name === "辅布");
ok("A5 system 字段带上", out[0].items[0].system === "面料系统");

/* ══════ B 金额 ══════ */
ok("B1 金额=数量×单价", out[0].items[0].amount === 250, `实际 ${out[0].items[0].amount}`);
ok("B2 小计=块内累加", out[0].total === 280, `实际 ${out[0].total}`);
ok("B3 第二块小计", out[1].total === 80);
ok("B4 round6 收敛浮点", round6(0.1 + 0.2) === 0.3, `实际 ${round6(0.1 + 0.2)}`);

/* 金额缺失时按数量×单价补 */
const noAmount = [{ sys: "S", items: [{ ...mkItem(1, "S", "X", "C", 3, 7, 0) }], total: 0, pct: 100 }];
ok("B5 amount 缺失时补算", buildBomExportGroups(noAmount)[0].items[0].amount === 21);

/* ══════ C 自检函数 ══════ */
ok("C1 正常数据自检通过", checkBomExportGroups(groups, out).length === 0, JSON.stringify(checkBomExportGroups(groups, out)));
{
    const broken = JSON.parse(JSON.stringify(out));
    broken[0].items[0].amount = 999;
    const problems = checkBomExportGroups(groups, broken);
    ok("C2 金额篡改能被抓出", problems.length > 0, JSON.stringify(problems));
}
{
    const broken = JSON.parse(JSON.stringify(out));
    broken.pop();
    ok("C3 缺块能被抓出", checkBomExportGroups(groups, broken).length > 0);
}

/* ══════ D 文件名 ══════ */
const d = new Date(2026, 10, 10); // 2026-11-10（本地时区）
ok("D1 有型号", buildBomFileName("KS1311", d) === "KS1311-BOM-2026-11-10.xlsx", buildBomFileName("KS1311", d));
ok("D2 无型号", buildBomFileName("", d) === "BOM-2026-11-10.xlsx", buildBomFileName("", d));
ok("D3 过滤非法字符", buildBomFileName("KS/13:11*", d) === "KS1311-BOM-2026-11-10.xlsx", buildBomFileName("KS/13:11*", d));
ok("D4 保留型号后缀 '-'", buildBomFileName("KS1267-B", d) === "KS1267-B-BOM-2026-11-10.xlsx", buildBomFileName("KS1267-B", d));
ok("D5 去尾部扩展名", buildBomFileName("KS1311.xlsx", d) === "KS1311-BOM-2026-11-10.xlsx", buildBomFileName("KS1311.xlsx", d));
ok("D6 isoDateOf 本地时区", isoDateOf(d) === "2026-11-10", isoDateOf(d));

/* ══════ E 抬头八格 ══════ */
const ctx = {
    modelNumber: "KS1311",
    supplier: "某供应商",
    productSpec: "3.2米 左功能+右扶三",
    productSize: "3200×950×900",
    category: "功能沙发",
    items: flattenBomExportItems(out),
    groupCount: 2,
    itemCount: 3,
    exportDate: d,
};
const fields = resolveBomHeadFields(ctx);
ok("E1 四行", fields.length === 4);
ok("E2 每行四格", fields.every((r) => r.length === 4));
const flat = fields.flat();
ok("E3 标签原文", flat[0] === "产品型号" && flat[2] === "产品名称" && flat[4] === "面料材质");
ok("E4 型号有值", fields[0][1] === "KS1311");
ok("E5 产品名称=类别", fields[0][3] === "功能沙发");
ok("E6 规格有值", fields[1][3] === "3.2米 左功能+右扶三");
ok("E7 尺寸有值", fields[2][1] === "3200×950×900");
ok("E8 系统构成文案", fields[2][3] === "2大系统 / 3项物料", fields[2][3]);
ok("E9 核算日期", fields[3][1] === "2026-11-10");
ok("E10 有效期至=+1年", fields[3][3] === "2027-11-10", fields[3][3]);
ok("E11 面料材质按关键词挑", fields[1][1] === "头层牛皮（头层牛皮）", fields[1][1]);

/* pickBomItem 细节：useCat 语义 + 无命中返回空 */
ok("E12 无命中返回空", pickBomItem([], FABRIC_RE, true) === "");
ok(
    "E13 命中 category（名称）式",
    pickBomItem([{ name: "SG304真皮", category: "头层牛皮", desc: "x" }], FABRIC_RE, true) === "头层牛皮（SG304真皮）",
    pickBomItem([{ name: "SG304真皮", category: "头层牛皮", desc: "x" }], FABRIC_RE, true),
);
ok(
    "E14 useCat=false 走 名称（描述）",
    pickBomItem([{ name: "头层牛皮", category: "头层牛皮", desc: "厚1.2" }], FABRIC_RE, false) === "头层牛皮（厚1.2）",
);
/* 关键词真命中的验证：木方不该被当面料 */
ok("E15 非面料物料不命中", pickBomItem([{ name: "木方", category: "木方", desc: "" }], FABRIC_RE, true) === "");

/* 空上下文 → 全空（走 blank 策略，不抛错） */
const emptyFields = resolveBomHeadFields({
    modelNumber: "", supplier: "", productSpec: "", productSize: "", category: "",
    items: [], groupCount: 0, itemCount: 0, exportDate: d,
});
ok("E16 空数据不抛错", emptyFields.length === 4);
/* 前 6 个是依赖画布身份/明细的业务字段（型号/名称/面料/规格/尺寸/系统构成）；
   最后 2 个是核算日期与有效期至 —— 它们基于导出时刻，恒有值，不算空。 */
const valueCells = emptyFields.flat().filter((_, i) => i % 2 === 1);
ok("E17 空数据下业务字段全空", valueCells.slice(0, 6).every((v) => v === ""), JSON.stringify(valueCells));
ok("E18 系统构成 0 组时为空", emptyFields[2][3] === "");
ok("E19 日期两格恒有值", valueCells[6] !== "" && valueCells[7] !== "", JSON.stringify(valueCells.slice(6)));

console.log(`\n[BOM 导出数据层] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
