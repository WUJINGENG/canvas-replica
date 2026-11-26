/**
 * assert-transform-layout.ts —— 排版利用率「上游建议」的断言
 *
 * ★ 用户 2026-11-12 两条定稿（本文件按它重写）：
 *   ① 上游只把数据传过来展示，变换由用户手动操作 → **不自动生效**
 *   ② 利用率身份 = 类别 + 名称 + 描述（描述=备注解析的物料描述）
 *
 * 覆盖：
 *   A 源码文本：自动合并已删、卡上确有「采用」入口
 *   B layoutSuggestionsOf：过滤非法、允许 >100%、三段身份去重、忽略其它来源
 *   C suggestionToOp：形状正确（name/desc 有则带、空则省）
 *   D 三段键：同类别同名称、描述不同 → 不是同一条（opKey）
 *   E 文案：胶囊把三段都显示出来
 *   F 按描述匹配行：setUtil 带 desc 只改描述相同的行；不带 desc = 不限定（兼容）
 */
import { readFileSync } from "node:fs";
import type { FlowSource } from "@/app/editor/business/flow/source";
import { layoutSuggestionsOf, suggestionToOp } from "@/app/editor/business/transform/transformLayoutUtil";
import { opKey, transformLabel } from "@/app/editor/business/transform/transformOps";
import { applyTransforms, type TransformOp } from "@/app/editor/business/transform/transformModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

/* ══════ A 源码文本（自动合并确实删了、采用入口确实在）══════ */
const SRC = readFileSync("src/app/editor/business/flow/source.ts", "utf8");
const PRO = readFileSync("src/app/editor/business/flow/producers.ts", "utf8");
const NODE = readFileSync("src/app/editor/business/nodes/transformNode.tsx", "utf8");
const PRODUCER = readFileSync("src/app/editor/business/flow/transformProducer.ts", "utf8");
const UTIL = readFileSync("src/app/editor/business/transform/transformLayoutUtil.ts", "utf8");

ok("A1 sourceKind 含 layoutUtil", /"layoutUtil"/.test(SRC));
ok("A2 payload 注释含 名称/描述（三段契约）", /"layoutUtil" → \{[^}]*desc/.test(SRC));
ok("A3 producers 注册了 nesting", /\["nesting", nestingProducer\]/.test(PRO));
/* 三段身份：二维产出用 bDesc、一维产出用 r.desc */
ok("A4 二维身份带描述（utilIdentityKey(..., bDesc)）", /utilIdentityKey\(category, bName, bDesc\)/.test(PRO));
/* GB-16 P3：一维按桶自己的类别（指定为木方的类别也走一维），不再写死「木方」*/
ok("A5 一维身份带描述", /utilIdentityKey\(woodCategory, name, String\(r\.desc/.test(PRO));
/* 只查"函数定义/导出"，不把注释里"旧版已删除"的字样算进来 */
ok(
    "A6 自动合并函数已删除（模块里没有定义 mergeLayoutUtils/sameLayoutUtils/layoutUtilOpsOf）",
    !/export\s+function\s+(mergeLayoutUtils|sameLayoutUtils|layoutUtilOpsOf)\b/.test(UTIL) &&
        !/\b(function|const)\s+(mergeLayoutUtils|sameLayoutUtils|layoutUtilOpsOf)\b/.test(UTIL),
);
ok("A7 transformProducer 不再合并建议", !/mergeLayoutUtils|layoutUtilOpsOf/.test(PRODUCER));
ok("A8 变换卡展示建议 + 采用入口", /readLayoutUtil/.test(NODE) && /suggestionToOp/.test(NODE) && /采用/.test(NODE));
ok("A9 ops 只来自节点（不再合并）", /transformOpsOf\(node\)/.test(NODE));

/* ══════ 造源 ══════ */
const NUL = String.fromCharCode(0);
const src = (category: string, name: string, desc: string, util: number): FlowSource => ({
    fromNodeId: "n-layout",
    fromPort: "",
    sourceKind: "layoutUtil",
    identity: `${category}${NUL}${name}${NUL}${desc}`,
    payload: { category, ...(name ? { name } : {}), ...(desc ? { desc } : {}), util },
});

/* ══════ B layoutSuggestionsOf ══════ */
{
    const out = layoutSuggestionsOf([
        src("环保板材", "9MM", "1220*2440*9", 0.49),
        src("木方", "落叶松3.7×3.7", "2000*37*37", 0.79),
    ]);
    eq("B1 两条建议都抽出来", out.length, 2);
    eq("B2 三段都带出来", out.map((u) => [u.category, u.name, u.desc]), [
        ["环保板材", "9MM", "1220*2440*9"],
        ["木方", "落叶松3.7×3.7", "2000*37*37"],
    ]);
}
{
    const out = layoutSuggestionsOf([
        src("甲", "", "", 0),
        src("乙", "", "", -0.1),
        src("丙", "", "", 1.5),
        src("丁", "", "", Number.NaN),
        src("戊", "", "", 0.7),
        src("己", "", "", 87),
    ]);
    eq("B3 丢掉 0/负/NaN/87，保留 >100% 的 1.5", out.map((u) => u.category), ["丙", "戊"]);
}
{
    const out = layoutSuggestionsOf([src("甲", "n", "d", 0.5), src("甲", "n", "d", 0.9)]);
    eq("B4 同三段身份只认第一份", out.map((u) => u.util), [0.5]);
}
{
    /* ★ 定稿②的核心：同类别同名称、描述不同 = 两个桶，不能互相顶掉 */
    const out = layoutSuggestionsOf([
        src("环保板材", "9MM", "1220*2440*9", 0.49),
        src("环保板材", "9MM", "1920*920*9", 0.61),
    ]);
    eq("B5 同类别同名称、描述不同 → 两条都留", out.map((u) => u.desc), ["1220*2440*9", "1920*920*9"]);
}
{
    const other: FlowSource = { fromNodeId: "x", fromPort: "", sourceKind: "rows", identity: "r1", payload: {} };
    eq("B6 忽略其它来源", layoutSuggestionsOf([other]), []);
}

/* ══════ C suggestionToOp ══════ */
{
    const op = suggestionToOp({ category: "环保板材", name: "9MM", desc: "1220*2440*9", util: 0.49 });
    eq("C1 采用后是普通 setUtil", op.type, "setUtil");
    eq("C2 三段齐全", [op.category, op.name, op.desc], ["环保板材", "9MM", "1220*2440*9"]);
    ok("C3 数值保留", Math.abs(op.util - 0.49) < 1e-9);
    ok("C4 没有 fromLayout 标记（不再有自动条目）", !("fromLayout" in op));
}
{
    const op = suggestionToOp({ category: "环保板材", name: "", desc: "", util: 0.49 });
    ok("C5 空名称/空描述不落字段", op.name === undefined && op.desc === undefined, op);
}

/* ══════ D 三段键 ══════ */
{
    const a: TransformOp = { type: "setUtil", category: "环保板材", name: "9MM", desc: "1220*2440*9", util: 0.49 };
    const b: TransformOp = { type: "setUtil", category: "环保板材", name: "9MM", desc: "1920*920*9", util: 0.61 };
    const c: TransformOp = { type: "setUtil", category: "环保板材", name: "9MM", desc: "1220*2440*9", util: 0.55 };
    ok("D1 描述不同 → 键不同（两个桶互不覆盖）", opKey(a) !== opKey(b));
    ok("D2 三段相同 → 键相同（可原位覆盖）", opKey(a) === opKey(c));
}

/* ══════ E 文案 ══════ */
{
    const op: TransformOp = { type: "setUtil", category: "环保板材", name: "9MM", desc: "1220*2440*9", util: 0.49 };
    const label = transformLabel(op);
    ok("E1 胶囊显示类别", label.includes("环保板材"), label);
    ok("E2 胶囊显示名称", label.includes("9MM"), label);
    ok("E3 胶囊显示描述", label.includes("1220*2440*9"), label);
    ok("E4 胶囊带百分比", label.includes("49%"), label);
}

/* ══════ F 按描述匹配行（定稿②落地）══════ */
{
    const HEAD = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
    const mk = (c: string[]) => {
        const o = c.slice();
        while (o.length < 12) o.push("");
        return o;
    };
    /* 同类别同名称、备注不同 → 描述不同 = 两个桶 */
    const table = [
        HEAD,
        mk(["环保板材", "9MM", "侧板", "95*66", "1", "", "", "(1220*2440)", "0.92", "10"]),
        mk(["环保板材", "9MM", "底板", "80*50", "1", "", "", "(1920*920)", "0.92", "10"]),
    ];
    const withDesc = applyTransforms(table, [
        { type: "setUtil", category: "环保板材", name: "9MM", desc: "1220*2440*9", util: 0.5 },
    ]);
    eq("F1 只改描述对得上的那一行", withDesc[1][8], "0.5");
    eq("F2 另一桶不动", withDesc[2][8], "0.92");

    const withoutDesc = applyTransforms(table, [{ type: "setUtil", category: "环保板材", name: "9MM", util: 0.7 }]);
    eq("F3 不带描述 = 不限定（两行都改，兼容手工整类别）", [withoutDesc[1][8], withoutDesc[2][8]], ["0.7", "0.7"]);
}

console.log(`\n[变换·排版利用率] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
