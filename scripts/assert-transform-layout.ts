/**
 * assert-transform-layout.ts —— 排版利用率接入变换的断言
 *
 * 覆盖：
 *   A 源头产出形状（sourceKind / 注册表，源码文本断言，避免拉起 React）
 *   B layoutUtilOpsOf：过滤 0 / 非法 / >=1 / 重复类别
 *   C mergeLayoutUtils：排版重跑只刷新自动；手工同类别优先；顺序稳定
 *   D sameLayoutUtils：一致判定（防渲染期反复写节点）
 *   E 操作键与文案区分"排版给的"与"手工填的"
 */
import { readFileSync } from "node:fs";
import type { FlowSource } from "@/app/editor/business/flow/source";
import {
    layoutUtilOpsOf,
    mergeLayoutUtils,
    sameLayoutUtils,
    isFromLayout,
} from "@/app/editor/business/transform/transformLayoutUtil";
import { opKey, transformLabel } from "@/app/editor/business/transform/transformOps";
import type { TransformOp } from "@/app/editor/business/transform/transformModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

/* ══════ A 源头形状（源码文本）══════ */
const SRC = readFileSync("src/app/editor/business/flow/source.ts", "utf8");
const PRO = readFileSync("src/app/editor/business/flow/producers.ts", "utf8");
const ND = readFileSync("src/app/editor/business/nodes/transformNodes.tsx", "utf8");
const BF = readFileSync("src/app/editor/business/businessFlow.ts", "utf8");

ok("A1 sourceKind 含 layoutUtil", /"layoutUtil"/.test(SRC));
ok("A2 payload 是 { category, util }", /layoutUtil" → \{ category: string; util: number \}/.test(SRC));
ok("A3 producers 注册了 nesting", /\["nesting", nestingProducer\]/.test(PRO));
/* 修复后 producer 不再自己判断官方值，改为调用 utilizationOf（利用率唯一 owner）。
   这条断言同步改成验证"调的是唯一 owner"，而不是验证某段实现细节。*/
ok("A4 producer 调 utilizationOf（唯一 owner）", /utilizationOf\(/.test(PRO));
ok("A4b producer 仍不拿 0 顶替", /if \(!\(util > 0\)\) continue;/.test(PRO));
ok("A5 producer 不拿 0 顶替", /if \(!\(util > 0\)\) continue;/.test(PRO));
ok("A6 变换卡有 util 输入口", /id: "util"/.test(ND));
ok("A7 连线 排版→变换", /\[FUTURE_NODE_TYPES\.nesting\]: \[BUSINESS_NODE_TYPES\.transform\]/.test(BF));
ok("A8 排版不再直连 BOM", !/\[FUTURE_NODE_TYPES\.nesting\]: \[FUTURE_NODE_TYPES\.bom\]/.test(BF));

/* ══════ 造源 ══════ */
const src = (category: string, util: number): FlowSource => ({
    fromNodeId: "n-layout",
    fromPort: "",
    sourceKind: "layoutUtil",
    identity: category,
    payload: { category, util },
});

/* ══════ B layoutUtilOpsOf ══════ */
{
    const ops = layoutUtilOpsOf([src("头层牛皮", 0.82), src("海绵", 0.65)]);
    eq("B1 两条都转成 setUtil", ops.map((o) => o.type), ["setUtil", "setUtil"]);
    eq("B2 类别与数值", ops.map((o) => [o.category, o.util]), [["头层牛皮", 0.82], ["海绵", 0.65]]);
    ok("B3 都带 fromLayout 标记", ops.every((o) => o.fromLayout === true));
}
{
    /* 0 / 负数 / >1 / 非法 → 一律不收 */
    const ops = layoutUtilOpsOf([
        src("甲", 0),
        src("乙", -0.1),
        src("丙", 1.5),
        src("丁", Number.NaN),
        src("戊", 0.7),
    ]);
    eq("B4 只留下合法的那一条", ops.map((o) => o.category), ["戊"]);
}
{
    /* 重复类别只认第一份 */
    const ops = layoutUtilOpsOf([src("甲", 0.5), src("甲", 0.9)]);
    eq("B5 同类去重", ops.map((o) => o.util), [0.5]);
}
{
    /* 非 layoutUtil 的源不参与 */
    const other: FlowSource = { fromNodeId: "x", fromPort: "", sourceKind: "rows", identity: "r1", payload: {} };
    eq("B6 忽略其它来源", layoutUtilOpsOf([other]), []);
}

/* ══════ C mergeLayoutUtils ══════ */
const manualSize: TransformOp = { type: "adjustSize", delta: -5 };
const manualUtil: TransformOp = { type: "setUtil", category: "海绵", util: 0.9 };

/* C1 首次合并：手工在前、自动追加 */
{
    const out = mergeLayoutUtils([manualSize], [{ category: "头层牛皮", util: 0.82 }]);
    eq("C1 合并后条数", out.length, 2);
    eq("C2 手工保持第一条", out[0], manualSize);
    ok("C3 自动在末尾且带标记", out[1].type === "setUtil" && (out[1] as { fromLayout?: boolean }).fromLayout === true);
}
/* C4 排版重跑：只刷新自动那几条，手工一根不动 */
{
    const first = mergeLayoutUtils([manualSize], [{ category: "头层牛皮", util: 0.82 }]);
    const second = mergeLayoutUtils(first, [{ category: "头层牛皮", util: 0.70 }]);
    eq("C4 刷新后仍是 2 条", second.length, 2);
    eq("C5 自动值被刷新", (second[1] as { util: number }).util, 0.70);
    eq("C6 手工未被动", second[0], manualSize);
}
/* C7 手工设过同一类别 → 自动那条不插入 */
{
    const out = mergeLayoutUtils([manualUtil], [{ category: "海绵", util: 0.5 }]);
    eq("C7 手工优先，不插自动", out.length, 1);
    eq("C8 保留手工值", (out[0] as { util: number }).util, 0.9);
    ok("C9 手工那条不带 fromLayout", out[0].type === "setUtil" && (out[0] as { fromLayout?: boolean }).fromLayout !== true);
}
/* C10 排版类别减少 → 旧的自动操作被清掉 */
{
    const two = mergeLayoutUtils([], [{ category: "甲", util: 0.5 }, { category: "乙", util: 0.6 }]);
    const one = mergeLayoutUtils(two, [{ category: "甲", util: 0.5 }]);
    eq("C10 只剩甲", one.length, 1);
    eq("C11 剩下的是甲", (one[0] as { category: string }).category, "甲");
}
/* C12 排版结果为空 → 自动全清、手工全留 */
{
    const before = mergeLayoutUtils([manualSize, manualUtil], [{ category: "甲", util: 0.5 }]);
    const after = mergeLayoutUtils(before, []);
    eq("C12 自动清空后只剩手工", after.length, 2);
    ok("C13 手工都在", after.includes(manualSize) && after.includes(manualUtil));
}

/* ══════ D sameLayoutUtils（防渲染期反复写节点）══════ */
{
    const list = mergeLayoutUtils([], [{ category: "甲", util: 0.5 }]);
    ok("D1 一致时返回 true", sameLayoutUtils(list, [{ category: "甲", util: 0.5 }]) === true);
    ok("D2 数值不同返回 false", sameLayoutUtils(list, [{ category: "甲", util: 0.6 }]) === false);
    ok("D3 类别不同返回 false", sameLayoutUtils(list, [{ category: "乙", util: 0.5 }]) === false);
    ok("D4 数量不同返回 false", sameLayoutUtils(list, []) === false);
}
{
    /* 手工占位时，期望集里不含该类别 */
    const list = mergeLayoutUtils([manualUtil], [{ category: "海绵", util: 0.5 }]);
    ok("D5 手工占位后仍一致", sameLayoutUtils(list, [{ category: "海绵", util: 0.5 }]) === true);
}

/* ══════ E 键与文案 ══════ */
{
    const auto: TransformOp = { type: "setUtil", category: "海绵", util: 0.8, fromLayout: true };
    const manual: TransformOp = { type: "setUtil", category: "海绵", util: 0.8 };
    ok("E1 自动与手工键不同", opKey(auto) !== opKey(manual));
    ok("E2 自动键含 layout", /layout$/.test(opKey(auto)));
    ok("E3 手工键含 manual", /manual$/.test(opKey(manual)));
    ok("E4 自动文案带（排版）", transformLabel(auto).includes("（排版）"));
    ok("E5 手工文案不带", !transformLabel(manual).includes("（排版）"));
    ok("E6 isFromLayout", isFromLayout(auto) === true && isFromLayout(manual) === false);
}

console.log(`\n[变换·排版利用率] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
