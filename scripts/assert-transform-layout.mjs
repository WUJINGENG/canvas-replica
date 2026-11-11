// scripts/assert-transform-layout.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/transform/transformLayoutUtil.ts
function itemKey(category, name) {
  return `${category}${String.fromCharCode(0)}${name}`;
}
var MAX_PLAUSIBLE_UTIL = 10;
function isPlausibleUtil(u) {
  return Number.isFinite(u) && u > 0 && u < MAX_PLAUSIBLE_UTIL;
}
function layoutUtilsOf(sources) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const s of sources) {
    if (s.sourceKind !== "layoutUtil") continue;
    const p = s.payload;
    const category = String(p?.category ?? "").trim();
    const name = String(p?.name ?? "").trim();
    const util = Number(p?.util);
    if (!category || !isPlausibleUtil(util)) continue;
    if (util >= 10) continue;
    const k = itemKey(category, name);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ category, name, util });
  }
  return out;
}
function layoutUtilOpsOf(sources) {
  return layoutUtilsOf(sources).map((u) => ({
    type: "setUtil",
    category: u.category,
    ...u.name ? { name: u.name } : {},
    util: u.util,
    fromLayout: true
  }));
}
function isFromLayout(op) {
  return op.type === "setUtil" && op.fromLayout === true;
}
function utilKeyOf(op) {
  return itemKey(op.category, String(op.name ?? "").trim());
}
function mergeLayoutUtils(current, layoutUtils) {
  const manual = current.filter((t) => !isFromLayout(t));
  const manualKeys = new Set(
    manual.filter((t) => t.type === "setUtil").map(utilKeyOf)
  );
  const fresh = [];
  for (const u of layoutUtils) {
    const name = String(u.name ?? "").trim();
    if (!u.category || !isPlausibleUtil(u.util)) continue;
    if (manualKeys.has(itemKey(u.category, name))) continue;
    fresh.push({ type: "setUtil", category: u.category, ...name ? { name } : {}, util: u.util, fromLayout: true });
  }
  return [...manual, ...fresh];
}
function sameLayoutUtils(current, layoutUtils) {
  const auto = current.filter(isFromLayout);
  const manualKeys = new Set(
    current.filter((t) => t.type === "setUtil" && !isFromLayout(t)).map(utilKeyOf)
  );
  const expected = layoutUtils.filter(
    (u) => isPlausibleUtil(u.util) && !manualKeys.has(itemKey(u.category, String(u.name ?? "").trim()))
  );
  if (auto.length !== expected.length) return false;
  for (let i = 0; i < auto.length; i += 1) {
    if (utilKeyOf(auto[i]) !== itemKey(expected[i].category, String(expected[i].name ?? "").trim())) return false;
    if (Math.abs(auto[i].util - expected[i].util) > 1e-9) return false;
  }
  return true;
}

// src/app/editor/business/reviewRows.ts
var REVIEW_COLUMNS = [
  // 列顺序 = **老项目（CostPro-AI）的 12 列口径**（`AIAssistant.jsx:224`）：
  // 类别 名称 子部件名称 尺寸 数量 包板 等份 备注 利用率 单价 拆分 **工艺**
  // 工艺必须放最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改，老项目就是这个）。
  { key: "category", zh: "\u7C7B\u522B", recognized: true },
  { key: "name", zh: "\u540D\u79F0", recognized: true },
  { key: "subPart", zh: "\u5B50\u90E8\u4EF6\u540D\u79F0", recognized: true },
  { key: "size", zh: "\u5C3A\u5BF8", recognized: true },
  { key: "qty", zh: "\u6570\u91CF", recognized: true },
  { key: "board", zh: "\u5305\u677F", recognized: false },
  { key: "portions", zh: "\u7B49\u4EFD", recognized: false },
  { key: "remark", zh: "\u5907\u6CE8", recognized: false },
  { key: "utilization", zh: "\u5229\u7528\u7387", recognized: false },
  { key: "unitPrice", zh: "\u5355\u4EF7", recognized: false },
  { key: "split", zh: "\u62C6\u5206", recognized: false },
  { key: "process", zh: "\u5DE5\u827A", recognized: true }
];
var REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;
var COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index]));
var REVIEW_HEADERS = REVIEW_COLUMNS.map((column) => column.zh);
var FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);

// src/app/editor/business/transform/transformSpec.ts
var SPEC_COL = {
  /** 拆分字段（规格列表所在列）*/
  split: COL.split,
  /** 尺寸 */
  size: COL.size,
  /** 数量 */
  qty: COL.qty,
  /** 包板 */
  board: COL.board,
  /** 等份 */
  portions: COL.portions,
  /** 利用率 */
  utilization: COL.utilization,
  /** 单价 */
  unitPrice: COL.unitPrice,
  /** 类别 */
  category: COL.category,
  /** 名称 */
  name: COL.name,
  /** 子部件名称 */
  subPart: COL.subPart
};

// src/app/editor/business/transform/transformOps.ts
function opKey(op) {
  switch (op.type) {
    case "deleteSpec":
      return `deleteSpec|${op.spec}`;
    case "multiplySpec":
      return `multiplySpec|${op.spec}`;
    case "filterPart":
      return `filterPart|${op.part}`;
    case "adjustSize":
    case "adjustSizeBySpec":
      return `adjustSize|${op.spec ?? ""}|${op.delta}`;
    case "setPrice":
      return `setPrice|${op.category}|${op.name ?? ""}`;
    /* 自动（排版给的）与手工的 setUtil 是两类，键必须区分 ——
       否则手工那条会被自动的当成"同键已存在"而互相覆盖 */
    case "setUtil":
      return `setUtil|${op.category}|${op.name ?? ""}|${op.fromLayout === true ? "layout" : "manual"}`;
    default:
      return String(op.type ?? "");
  }
}
function transformLabel(t) {
  switch (t.type) {
    case "deleteSpec":
      return `\u5220\u300C${t.spec}\u300D`;
    case "multiplySpec":
      return `\u300C${t.spec}\u300D\xD7${t.factor}`;
    case "filterPart":
      return `\u53EA\u7B97\u300C${t.part}\u300D`;
    case "adjustSize":
    case "adjustSizeBySpec":
      return `\u5C3A\u5BF8 ${t.delta > 0 ? "+" : ""}${t.delta}${t.spec ? `\uFF08${t.spec}\uFF09` : ""}`;
    case "setPrice":
      return `\u4EF7 ${t.category}${t.name ? "/" + t.name : ""} = ${t.price}`;
    case "setUtil":
      return `\u5229\u7528\u7387 ${t.category}${t.name ? " / " + t.name : ""} = ${Math.round((Number(t.util) || 0) * 100)}%${t.fromLayout === true ? "\uFF08\u6392\u7248\uFF09" : ""}`;
    default:
      return String(t.type ?? "");
  }
}

// scripts/assert-transform-layout.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });
var SRC = readFileSync("src/app/editor/business/flow/source.ts", "utf8");
var PRO = readFileSync("src/app/editor/business/flow/producers.ts", "utf8");
var ND = readFileSync("src/app/editor/business/nodes/transformNodes.tsx", "utf8");
var BF = readFileSync("src/app/editor/business/businessFlow.ts", "utf8");
ok("A1 sourceKind \u542B layoutUtil", /"layoutUtil"/.test(SRC));
ok("A2 payload \u662F { category, util }", /layoutUtil" → \{ category: string; util: number \}/.test(SRC));
ok("A3 producers \u6CE8\u518C\u4E86 nesting", /\["nesting", nestingProducer\]/.test(PRO));
ok("A4 producer \u53EA\u8BFB\u5199\u56DE\u767B\u8BB0\uFF08\u4E0D\u518D\u81EA\u52A8\u7B97\uFF09", /utilWritten/.test(PRO) && !/utilizationOf\(/.test(PRO));
ok("A4b producer \u6309\u8EAB\u4EFD\u952E\u62C6\u7C7B\u522B+\u89C4\u683C", /utilIdentityKey|utilIdentityParse/.test(PRO));
ok("A4c producer \u4E0D\u62FF 0 \u9876\u66FF\uFF08\u53CD\u63A8\u4E0D\u51FA\u5C31\u4E0D\u4EA7\u51FA\uFF09", /if \(!\(r\.utilization > 0\)\) continue;/.test(PRO));
ok("A6 \u53D8\u6362\u5361\u6709 util \u8F93\u5165\u53E3", /id: "util"/.test(ND));
ok("A7 \u8FDE\u7EBF \u6392\u7248\u2192\u53D8\u6362", /\[FUTURE_NODE_TYPES\.nesting\]: \[BUSINESS_NODE_TYPES\.transform\]/.test(BF));
ok("A8 \u6392\u7248\u4E0D\u518D\u76F4\u8FDE BOM", !/\[FUTURE_NODE_TYPES\.nesting\]: \[FUTURE_NODE_TYPES\.bom\]/.test(BF));
var src = (category, util) => ({
  fromNodeId: "n-layout",
  fromPort: "",
  sourceKind: "layoutUtil",
  identity: category,
  payload: { category, util }
});
{
  const ops = layoutUtilOpsOf([src("\u5934\u5C42\u725B\u76AE", 0.82), src("\u6D77\u7EF5", 0.65)]);
  eq("B1 \u4E24\u6761\u90FD\u8F6C\u6210 setUtil", ops.map((o) => o.type), ["setUtil", "setUtil"]);
  eq("B2 \u7C7B\u522B\u4E0E\u6570\u503C", ops.map((o) => [o.category, o.util]), [["\u5934\u5C42\u725B\u76AE", 0.82], ["\u6D77\u7EF5", 0.65]]);
  ok("B3 \u90FD\u5E26 fromLayout \u6807\u8BB0", ops.every((o) => o.fromLayout === true));
}
{
  const ops = layoutUtilOpsOf([
    src("\u7532", 0),
    src("\u4E59", -0.1),
    src("\u4E19", 1.5),
    src("\u4E01", Number.NaN),
    src("\u620A", 0.7)
  ]);
  eq("B4 \u4E22\u6389\u975E\u6CD5\u503C\uFF0C\u4FDD\u7559 >100% \u7684\u5408\u6CD5\u503C", ops.map((o) => o.category), ["\u4E19", "\u620A"]);
}
{
  const ops = layoutUtilOpsOf([src("\u5DF1", 87), src("\u5E9A", 0.88)]);
  eq("B4b \u767E\u5206\u6570\u5F53\u5C0F\u6570 \u2192 \u4E22\u6389", ops.map((o) => o.category), ["\u5E9A"]);
}
{
  const ops = layoutUtilOpsOf([src("\u7532", 0.5), src("\u7532", 0.9)]);
  eq("B5 \u540C\u7C7B\u53BB\u91CD", ops.map((o) => o.util), [0.5]);
}
{
  const other = { fromNodeId: "x", fromPort: "", sourceKind: "rows", identity: "r1", payload: {} };
  eq("B6 \u5FFD\u7565\u5176\u5B83\u6765\u6E90", layoutUtilOpsOf([other]), []);
}
var manualSize = { type: "adjustSize", delta: -5 };
var manualUtil = { type: "setUtil", category: "\u6D77\u7EF5", util: 0.9 };
{
  const out = mergeLayoutUtils([manualSize], [{ category: "\u5934\u5C42\u725B\u76AE", util: 0.82 }]);
  eq("C1 \u5408\u5E76\u540E\u6761\u6570", out.length, 2);
  eq("C2 \u624B\u5DE5\u4FDD\u6301\u7B2C\u4E00\u6761", out[0], manualSize);
  ok("C3 \u81EA\u52A8\u5728\u672B\u5C3E\u4E14\u5E26\u6807\u8BB0", out[1].type === "setUtil" && out[1].fromLayout === true);
}
{
  const first = mergeLayoutUtils([manualSize], [{ category: "\u5934\u5C42\u725B\u76AE", util: 0.82 }]);
  const second = mergeLayoutUtils(first, [{ category: "\u5934\u5C42\u725B\u76AE", util: 0.7 }]);
  eq("C4 \u5237\u65B0\u540E\u4ECD\u662F 2 \u6761", second.length, 2);
  eq("C5 \u81EA\u52A8\u503C\u88AB\u5237\u65B0", second[1].util, 0.7);
  eq("C6 \u624B\u5DE5\u672A\u88AB\u52A8", second[0], manualSize);
}
{
  const out = mergeLayoutUtils([manualUtil], [{ category: "\u6D77\u7EF5", util: 0.5 }]);
  eq("C7 \u624B\u5DE5\u4F18\u5148\uFF0C\u4E0D\u63D2\u81EA\u52A8", out.length, 1);
  eq("C8 \u4FDD\u7559\u624B\u5DE5\u503C", out[0].util, 0.9);
  ok("C9 \u624B\u5DE5\u90A3\u6761\u4E0D\u5E26 fromLayout", out[0].type === "setUtil" && out[0].fromLayout !== true);
}
{
  const two = mergeLayoutUtils([], [{ category: "\u7532", util: 0.5 }, { category: "\u4E59", util: 0.6 }]);
  const one = mergeLayoutUtils(two, [{ category: "\u7532", util: 0.5 }]);
  eq("C10 \u53EA\u5269\u7532", one.length, 1);
  eq("C11 \u5269\u4E0B\u7684\u662F\u7532", one[0].category, "\u7532");
}
{
  const before = mergeLayoutUtils([manualSize, manualUtil], [{ category: "\u7532", util: 0.5 }]);
  const after = mergeLayoutUtils(before, []);
  eq("C12 \u81EA\u52A8\u6E05\u7A7A\u540E\u53EA\u5269\u624B\u5DE5", after.length, 2);
  ok("C13 \u624B\u5DE5\u90FD\u5728", after.includes(manualSize) && after.includes(manualUtil));
}
{
  const list = mergeLayoutUtils([], [{ category: "\u7532", util: 0.5 }]);
  ok("D1 \u4E00\u81F4\u65F6\u8FD4\u56DE true", sameLayoutUtils(list, [{ category: "\u7532", util: 0.5 }]) === true);
  ok("D2 \u6570\u503C\u4E0D\u540C\u8FD4\u56DE false", sameLayoutUtils(list, [{ category: "\u7532", util: 0.6 }]) === false);
  ok("D3 \u7C7B\u522B\u4E0D\u540C\u8FD4\u56DE false", sameLayoutUtils(list, [{ category: "\u4E59", util: 0.5 }]) === false);
  ok("D4 \u6570\u91CF\u4E0D\u540C\u8FD4\u56DE false", sameLayoutUtils(list, []) === false);
}
{
  const list = mergeLayoutUtils([manualUtil], [{ category: "\u6D77\u7EF5", util: 0.5 }]);
  ok("D5 \u624B\u5DE5\u5360\u4F4D\u540E\u4ECD\u4E00\u81F4", sameLayoutUtils(list, [{ category: "\u6D77\u7EF5", util: 0.5 }]) === true);
}
{
  const auto = { type: "setUtil", category: "\u6D77\u7EF5", util: 0.8, fromLayout: true };
  const manual = { type: "setUtil", category: "\u6D77\u7EF5", util: 0.8 };
  ok("E1 \u81EA\u52A8\u4E0E\u624B\u5DE5\u952E\u4E0D\u540C", opKey(auto) !== opKey(manual));
  ok("E2 \u81EA\u52A8\u952E\u542B layout", /layout$/.test(opKey(auto)));
  ok("E3 \u624B\u5DE5\u952E\u542B manual", /manual$/.test(opKey(manual)));
  ok("E4 \u81EA\u52A8\u6587\u6848\u5E26\uFF08\u6392\u7248\uFF09", transformLabel(auto).includes("\uFF08\u6392\u7248\uFF09"));
  ok("E5 \u624B\u5DE5\u6587\u6848\u4E0D\u5E26", !transformLabel(manual).includes("\uFF08\u6392\u7248\uFF09"));
  ok("E6 isFromLayout", isFromLayout(auto) === true && isFromLayout(manual) === false);
}
{
  const src2 = (category, name, util) => ({
    fromNodeId: "n-layout",
    fromPort: "",
    sourceKind: "layoutUtil",
    identity: category + "\0" + name,
    payload: { category, name, util }
  });
  const ops = layoutUtilOpsOf([src2("\u6728\u65B9", "2000*17*27", 0.62), src2("\u6728\u65B9", "2500*20*30", 0.55)]);
  eq("F1 \u540C\u7C7B\u522B\u4E24\u89C4\u683C \u2192 \u4E24\u6761 op", ops.length, 2);
  eq("F2 op \u5E26\u4E0A\u89C4\u683C\u540D name", ops.map((o) => o.name), ["2000*17*27", "2500*20*30"]);
  const merged = mergeLayoutUtils([], [
    { category: "\u6728\u65B9", name: "2000*17*27", util: 0.62 },
    { category: "\u6728\u65B9", name: "2500*20*30", util: 0.55 }
  ]);
  eq("F3 \u5408\u5E76\u4FDD\u7559\u4E24\u6761\u4E0D\u540C\u89C4\u683C", merged.length, 2);
  const oneManual = mergeLayoutUtils(
    [{ type: "setUtil", category: "\u6728\u65B9", name: "2000*17*27", util: 0.9 }],
    [{ category: "\u6728\u65B9", name: "2000*17*27", util: 0.62 }]
  );
  eq("F4 \u624B\u5DE5\u89C4\u683C\u4F18\u5148\uFF08\u4E0D\u63D2\u540C\u540D\u81EA\u52A8\uFF09", oneManual.length, 1);
  ok("F5 \u624B\u5DE5\u90A3\u6761\u4E0D\u5E26 fromLayout", oneManual[0].type === "setUtil" && oneManual[0].fromLayout !== true);
  const mixed = mergeLayoutUtils(
    [{ type: "setUtil", category: "\u6728\u65B9", name: "2000*17*27", util: 0.9 }],
    [
      { category: "\u6728\u65B9", name: "2000*17*27", util: 0.62 },
      { category: "\u6728\u65B9", name: "2500*20*30", util: 0.55 }
    ]
  );
  eq("F6 \u672A\u624B\u5DE5\u7684\u89C4\u683C\u4ECD\u81EA\u52A8\u63D2\u5165", mixed.length, 2);
  ok("F7 \u7B2C\u4E8C\u6761\u662F\u81EA\u52A8\uFF08\u5E26 fromLayout\uFF09", mixed[1].type === "setUtil" && mixed[1].fromLayout === true);
}
console.log(`
[\u53D8\u6362\xB7\u6392\u7248\u5229\u7528\u7387] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
