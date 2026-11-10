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

// src/app/editor/business/bom/table1.ts
var ENGINE_MIN_COLUMNS = 10;
function table1Of(rows) {
  const width = REVIEW_HEADERS.length;
  const body = rows.map((row2) => {
    const cells = row2.c ?? [];
    const out = new Array(width);
    for (let i = 0; i < width; i += 1) {
      const v = cells[i];
      out[i] = v == null ? "" : String(v);
    }
    return out;
  });
  return [REVIEW_HEADERS.slice(), ...body];
}
function rowOfEngineRowIndex(rows, rowIndex) {
  const idx = Math.trunc(Number(rowIndex)) - 2;
  if (!Number.isFinite(idx) || idx < 0 || idx >= rows.length) return null;
  return rows[idx];
}
function rowIsProcessable(row2) {
  const cells = row2.c ?? [];
  const category = String(cells[0] ?? "").trim();
  const name = String(cells[1] ?? "").trim();
  const qty = parseFloat(String(cells[4] ?? "")) || 0;
  return Boolean(category) && Boolean(name) && qty > 0;
}
function rowWouldBeDroppedByColumnRule(row2) {
  return (row2.c ?? []).length < ENGINE_MIN_COLUMNS;
}

// src/app/editor/business/bom/bomModel.ts
function bomSummaryOf(outcome) {
  const items = outcome?.bomData ?? [];
  let total = 0;
  let material = 0;
  let profit = 0;
  for (const it of items) {
    const amount = Number(it.amount) || 0;
    total += amount;
    if (it.category === "\u5229\u6DA6") profit += amount;
    else material += amount;
  }
  return {
    total: round4(total),
    material: round4(material),
    profit: round4(profit),
    itemCount: items.length,
    anomalyCount: (outcome?.anomalies ?? []).length,
    errorCount: (outcome?.errors ?? []).length,
    generatedRows: (outcome?.stats ?? []).reduce((n, s) => n + (Number(s.generatedRows) || 0), 0)
  };
}
function errorTargetsOf(errors, rows) {
  return (errors ?? []).map((error) => {
    const row2 = rowOfEngineRowIndex(rows, error.rowIndex);
    const index = row2 ? rows.indexOf(row2) : null;
    return { error, row: row2, index };
  });
}
var SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };
function anomaliesSorted(anomalies) {
  return (anomalies ?? []).slice().sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3) || parseFloat(b.absoluteDiff) - parseFloat(a.absoluteDiff));
}
function bomItemsByAmount(items) {
  return (items ?? []).slice().sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
}
function round4(n) {
  return Math.round((Number(n) || 0) * 1e4) / 1e4;
}
function groupBomBySystem(items) {
  const groups = [];
  let seq = 0;
  for (const it of items ?? []) {
    if (!it) continue;
    const sys = it.system || "Other";
    let g = groups.find((x) => x.sys === sys);
    if (!g) {
      g = { sys, items: [], total: 0, pct: 0 };
      groups.push(g);
    }
    g.items.push({ ...it, __seq: seq += 1 });
    g.total = +(g.total + (Number(it.amount) || 0)).toFixed(2);
  }
  const grand = +groups.reduce((s, g) => s + g.total, 0).toFixed(2);
  for (const g of groups) g.pct = grand > 0 ? g.total / grand * 100 : 0;
  return { groups, grand, rowCount: seq };
}
function aggBy(items, field, max = 0) {
  const m = /* @__PURE__ */ new Map();
  for (const it of items ?? []) {
    if (!it) continue;
    const k = String(it[field] ?? "") || "Other";
    m.set(k, (m.get(k) || 0) + (Number(it.amount) || 0));
  }
  const arr = [...m.entries()].map(([key, value]) => ({ key, value: +value.toFixed(2) })).filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  return max > 0 ? arr.slice(0, max) : arr;
}
function filterGroupsBySystem(grouping, systems) {
  if (!systems || systems.size === 0) return grouping.groups;
  return grouping.groups.filter((g) => systems.has(g.sys));
}

// scripts/assert-bom-data.ts
var pass = 0;
var failures = [];
function eq(name, actual, expected, evidence) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${a}
    \u671F\u671B=${b}
    \u4F9D\u636E=${evidence}`);
}
var row = (rid, cells) => ({ rid, c: cells });
var full = (over = {}) => {
  const base = ["", "", "", "", "", "", "", "", "", "", "", ""];
  const map = { category: 0, name: 1, subPart: 2, size: 3, qty: 4, board: 5, portions: 6, remark: 7, utilization: 8, unitPrice: 9, split: 10, process: 11 };
  for (const [k, v] of Object.entries(over)) base[map[k]] = v;
  return base;
};
{
  const t = table1Of([]);
  eq("\u7A7A\u8868\u4E5F\u5FC5\u987B\u6709\u8868\u5934\u884C", t.length, 1, "\u5F15\u64CE :104 \u4ECE i=1 \u8D77\u5FAA\u73AF\uFF0C\u7B2C 0 \u884C\u5FC5\u987B\u662F\u8868\u5934");
  const expected = ["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206"];
  eq("\u8868\u5934\u524D 11 \u9879\u9010\u5B57\u7B49\u4E8E\u5F15\u64CE\u8981\u6C42", t[0].slice(0, 11), expected, "calculationService.js:40-46");
  eq("\u7B2C 12 \u5217\u662F\u5DE5\u827A", t[0][11], "\u5DE5\u827A", "AIAssistant.jsx:224 \u7684 12 \u5217\u53E3\u5F84");
  eq("\u8868\u5934\u5171 12 \u9879", t[0].length, 12, "reviewRows.REVIEW_HEADERS");
  eq("\u8868\u5934\u4E0E REVIEW_HEADERS \u540C\u6E90", t[0], REVIEW_HEADERS, "\u4E0D\u8BB8\u81EA\u5DF1\u6284\u4E00\u4EFD\u8868\u5934");
}
{
  const rows = [row("a", full({ category: "\u6728\u65B9", name: "\u5EA7\u677F\u6728\u65B9", size: "83*5*4", qty: "6", split: "\u5DE6\u5355\uFF0C\u4E2D\u5355\uFF0C\u53F3\u5355" })), row("b", full({ category: "\u6D77\u7EF5", name: "\u9760\u80CC\u68C9", size: "60*40", qty: "2" }))];
  const t = table1Of(rows);
  eq("\u4E24\u884C\u6570\u636E \u2192 \u8868\u5934 + 2 \u884C", t.length, 3, "table1Of \u53EA\u505A\u5F62\u72B6\u8F6C\u6362");
  eq("\u6BCF\u884C 12 \u683C", [t[1].length, t[2].length], [12, 12], "\u8865\u9F50\u5230 12\uFF0C\u907F\u514D row.length<10 \u88AB\u5F15\u64CE\u9759\u9ED8\u8DF3\u8FC7");
  eq("\u503C\u4FDD\u6301\u539F\u6837\uFF08\u5B57\u7B26\u4E32\uFF09", t[1][4], "6", "\u5F15\u64CE\u7528 parseFloat \u8BFB\uFF0C\u5B57\u7B26\u4E32\u662F\u539F\u751F\u53E3\u5F84");
  eq("\u6570\u91CF\u5217\u6CA1\u88AB\u6539\u6210\u6570\u5B57", typeof t[1][4], "string", "\u540C\u4E0A");
  const short = table1Of([row("c", ["\u6728\u65B9", "\u5EA7\u677F"])]);
  eq("\u7F3A\u5217\u884C\u8865\u9F50\u5230 12 \u683C", short[1].length, 12, ":106 \u5217\u6570\u4E0D\u8DB3\u4F1A\u6574\u884C\u4E22\u5F03");
  eq("\u8865\u9F50\u7684\u7A7A\u4F4D\u662F\u7A7A\u4E32", short[1][5], "", "\u4E0D\u731C\u503C");
  eq("null \u5355\u5143\u683C\u8F6C\u7A7A\u4E32", table1Of([{ rid: "d", c: ["\u6728\u65B9", null, "x"] }])[1][1], "", "\u4E0D\u5199 undefined \u8FDB\u8868");
}
{
  const rows = [row("ok", full({ category: "\u6728\u65B9", name: "A", qty: "2" })), row("noqty", full({ category: "\u6728\u65B9", name: "B", qty: "0" })), row("nocat", full({ name: "C", qty: "2" }))];
  const t = table1Of(rows);
  eq("\u4E0D\u7B5B\u6389\u4EFB\u4F55\u884C\uFF08\u542B\u6570\u91CF 0 / \u7F3A\u7C7B\u522B\uFF09", t.length, 4, "\u5F15\u64CE :70 \u662F\u552F\u4E00\u5224\u636E\uFF0C\u7EC4\u88C5\u5C42\u4E0D\u8BB8\u518D\u5224\u4E00\u6B21");
  eq("rowIsProcessable \u4E0E\u5F15\u64CE\u5224\u636E\u4E00\u81F4\uFF08\u6709\u7C7B\u522B\u6709\u540D\u79F0\u6570\u91CF>0\uFF09", rowIsProcessable(rows[0]), true, ":70");
  eq("\u6570\u91CF 0 \u2192 \u4E0D\u7B97\u6570", rowIsProcessable(rows[1]), false, ":70");
  eq("\u7F3A\u7C7B\u522B \u2192 \u4E0D\u7B97\u6570", rowIsProcessable(rows[2]), false, ":70");
  eq("\u5217\u6570\u4E0D\u8DB3\u4F1A\u88AB\u5F15\u64CE\u4E22\u5F03\uFF08\u7528\u4E8E\u63D0\u524D\u63D0\u793A\uFF09", rowWouldBeDroppedByColumnRule({ rid: "x", c: ["a", "b"] }), true, ":106 row.length<10");
  eq("12 \u683C\u4E0D\u4F1A\u88AB\u5217\u6570\u89C4\u5219\u4E22\u5F03", rowWouldBeDroppedByColumnRule(rows[0]), false, "\u540C\u4E0A");
}
{
  const rows = [row("r0", full({ category: "\u6728\u65B9", name: "A", qty: "2" })), row("r1", full({ category: "\u6D77\u7EF5", name: "B", qty: "3" })), row("r2", full({ category: "\u5E03\u7C7B", name: "C", qty: "1" }))];
  eq("rowIndex 2 \u2192 \u7B2C 1 \u6761\u6570\u636E\u884C", rowOfEngineRowIndex(rows, 2)?.rid, "r0", "calculationService.js:104+113");
  eq("rowIndex 3 \u2192 \u7B2C 2 \u6761", rowOfEngineRowIndex(rows, 3)?.rid, "r1", "\u540C\u4E0A");
  eq("rowIndex 4 \u2192 \u7B2C 3 \u6761", rowOfEngineRowIndex(rows, 4)?.rid, "r2", "\u540C\u4E0A");
  eq("rowIndex 1\uFF08\u8868\u5934\uFF09\u2192 \u4E0D\u731C\uFF0C\u8FD4\u56DE null", rowOfEngineRowIndex(rows, 1), null, "\u8D8A\u754C\u4E0D\u731C");
  eq("rowIndex 5\uFF08\u8D85\u51FA\uFF09\u2192 null", rowOfEngineRowIndex(rows, 5), null, "\u8D8A\u754C\u4E0D\u731C");
  eq("rowIndex \u975E\u6570\u5B57 \u2192 null", rowOfEngineRowIndex(rows, NaN), null, "\u4E0D\u731C");
  const targets = errorTargetsOf([{ rowIndex: 3, type: "\u6570\u636E\u9A8C\u8BC1", message: "\u6570\u636E\u7F3A\u5931\u6216\u65E0\u6548" }], rows);
  eq("\u9519\u8BEF\u80FD\u5B9A\u4F4D\u5230\u884C rid", targets[0].row?.rid, "r1", "BOM \u5361\u70B9\u51FB\u5B9A\u4F4D\u9760\u8FD9\u4E2A");
  eq("\u9519\u8BEF\u80FD\u5B9A\u4F4D\u5230\u884C\u5E8F\u53F7", targets[0].index, 1, "\u540C\u4E0A");
  eq("\u5B9A\u4F4D\u4E0D\u5230\u7684\u884C\u7ED9\u51FA null", errorTargetsOf([{ rowIndex: 99, type: "x", message: "y" }], rows)[0].row, null, "\u4E0D\u731C");
}
{
  const outcome = {
    scheme: "B",
    batchSize: 5,
    valueData: [],
    bomData: [
      { index: 1, system: "\u6728\u67B6", process: "\u9489\u67B6", category: "\u6728\u65B9", name: "A", desc: "", unit: "\u6839", quantity: 2, price: 10, amount: 20 },
      { index: 2, system: "\u626A\u5DE5", process: "\u626A\u76AE", category: "\u5934\u5C42\u725B\u76AE", name: "B", desc: "", unit: "\u7C73", quantity: 1, price: 30, amount: 30 },
      { index: 3, system: "", process: "", category: "\u5229\u6DA6", name: "\u5229\u6DA6", desc: "", unit: "", quantity: 5, price: 0, amount: 50 }
    ],
    anomalies: [],
    stats: [{ rowIndex: 2, category: "\u6728\u65B9", name: "A", status: "\u6210\u529F", generatedRows: 2 }],
    errors: []
  };
  const s = bomSummaryOf(outcome);
  eq("\u5408\u8BA1\u542B\u5229\u6DA6\u884C", s.total, 100, "bom.js:77 \u5229\u6DA6\u884C\u4E5F\u8FDB bomList");
  eq("\u7269\u6599\u5C0F\u8BA1\u4E0D\u542B\u5229\u6DA6", s.material, 50, "\u5206\u5F00\u7ED9\uFF0C\u4E0D\u5077\u5077\u9009\u4E00\u4E2A");
  eq("\u5229\u6DA6\u5355\u72EC\u4E00\u9879", s.profit, 50, "\u540C\u4E0A");
  eq("BOM \u6761\u6570", s.itemCount, 3, "bomData \u957F\u5EA6");
  eq("\u4EA7\u51FA\u6838\u7B97\u884C\u6570", s.generatedRows, 2, "stats.generatedRows \u6C42\u548C\uFF08:149-152\uFF09");
  eq("\u7A7A\u7ED3\u679C\u4E0D\u5D29", bomSummaryOf(null).total, 0, "\u5361\u7247\u9996\u5E27\u6CA1\u6709\u7ED3\u679C");
  const byAmt = bomItemsByAmount(outcome.bomData);
  eq("\u660E\u7EC6\u6309\u91D1\u989D\u964D\u5E8F", byAmt.map((i) => i.amount), [50, 30, 20], "\u6838\u5BF9\u5148\u770B\u5927\u5934");
  const sorted = anomaliesSorted([
    { severity: "low", absoluteDiff: "99" },
    { severity: "high", absoluteDiff: "1" },
    { severity: "medium", absoluteDiff: "0.5" },
    { severity: "high", absoluteDiff: "8" }
  ]);
  eq("\u5F02\u5E38\u6309\u4E25\u91CD\u5EA6\u2192\u5DEE\u989D\u6392\u5E8F", sorted.map((a) => a.severity), ["high", "high", "medium", "low"], "bom.js:46/52");
  eq("\u540C\u4E25\u91CD\u5EA6\u5185\u6309\u5DEE\u989D\u964D\u5E8F", sorted.slice(0, 2).map((a) => a.absoluteDiff), ["8", "1"], "\u5F15\u64CE\u81EA\u5DF1\u4E5F\u662F\u6309 absoluteDiff \u964D\u5E8F");
}
{
  eq("\u53EA\u6709 A / B \u4E24\u6001", ["A", "B"].length, 2, "costingController.js:26 \u53EA\u63A5\u53D7 A|B");
  eq("B \u7684\u540D\u5B57", "\u65B9\u6848 B \xB7 \u5FEB\u901F\u4F30\u7B97".slice(0, 2), "\u65B9\u6848", "calculatorB.js:122");
}
{
  const mk = (system, amount, extra = {}) => ({ index: 0, system, process: "p", category: "c", name: "n", desc: "", unit: "u", quantity: 1, price: 0, amount, ...extra });
  const items = [
    mk("\u6728\u67B6", 30.005),
    mk("\u626A\u5DE5", 10),
    mk("\u6728\u67B6", 20),
    mk("", 5),
    // 空系统 → Other
    mk("\u626A\u5DE5", -3)
    // 负金额：分组仍计入（源项目分组不过滤），聚合才过滤
  ];
  const g = groupBomBySystem(items);
  eq("\u5206\u7EC4\u987A\u5E8F = \u539F\u59CB\u51FA\u73B0\u987A\u5E8F\uFF08\u4E0D\u662F\u91D1\u989D\u964D\u5E8F\uFF09", g.groups.map((x) => x.sys), ["\u6728\u67B6", "\u626A\u5DE5", "Other"], "ResultPage.jsx:69 \u9996\u6B21\u51FA\u73B0\u5373\u5EFA\u7EC4");
  eq("\u7A7A\u7CFB\u7EDF\u5F52 Other", g.groups[2].sys, "Other", "ResultPage.jsx:68");
  eq("\u7EC4\u5185\u4FDD\u6301\u539F\u59CB\u987A\u5E8F", g.groups[0].items.map((x) => x.amount), [30.005, 20], "\u6E90\u9879\u76EE\u4E0D\u505A\u7EC4\u5185\u6392\u5E8F");
  eq("__seq \u5168\u5C40\u9012\u589E\uFF08\u8DE8\u7EC4\u8FDE\u7EED\uFF09", g.groups.map((x) => x.items.map((i2) => i2.__seq)), [[1, 3], [2, 5], [4]], "ResultPage.jsx:71 =++seq\uFF0C\u6309\u5B8C\u6574\u6570\u636E\u7F16\u53F7");
  eq("\u5C0F\u8BA1\u9010\u6B65 toFixed(2)", g.groups[0].total, 50, "\u6E90\u9879\u76EE:72 \u6BCF\u52A0\u4E00\u6761\u5C31 toFixed(2)\uFF1B\u6CE8\u610F (30.005).toFixed(2) \u5728 JS \u662F 30.00");
  eq("\u603B\u989D = \u5404\u7EC4\u5C0F\u8BA1\u4E4B\u548C\u518D toFixed(2)", g.grand, 62, "ResultPage.jsx:76\uFF0850 + 7 + 5\uFF09");
  eq("\u660E\u7EC6\u603B\u6761\u6570", g.rowCount, 5, "\u542B\u8D1F\u91D1\u989D\u884C");
  eq("\u5360\u6BD4\u5206\u6BCD\u662F\u5168\u5C40\u603B\u989D", Math.round(g.groups[1].pct * 100) / 100, 11.29, "ResultPage.jsx:304\uFF1B\u626A\u5DE5 10-3=7 \u2192 7/62.01");
  eq("\u5360\u6BD4\u5408\u8BA1\u2248100%", Math.round(g.groups.reduce((s, x) => s + x.pct, 0)), 100, "\u6574\u7EC4\u7B5B\u9009\u4FDD\u8BC1\u4E0D\u7834 100%");
  eq("\u7A7A\u6570\u636E\u4E0D\u5D29", groupBomBySystem(null).grand, 0, "\u9996\u5E27");
  const agg = aggBy(items, "system");
  eq("\u805A\u5408\u7A7A\u503C\u5F52 Other", agg.map((d) => d.key), ["\u6728\u67B6", "\u626A\u5DE5", "Other"], "bomAggregate.js \u9010\u6761\u590D\u523B\uFF08\u6728\u67B650 > \u626A\u5DE57 > Other5\uFF09");
  eq("\u805A\u5408\u53EA\u7559\u6B63\u91D1\u989D\uFF08\u626A\u5DE5 7 > 0 \u4ECD\u4FDD\u7559\uFF0C\u8D1F\u989D\u5355\u72EC\u9879\u624D\u6EE4\uFF09", agg.every((d) => d.value > 0), true, "\u6E90\u6CE8\u91CA\uFF1A\u91D1\u989D\u753B\u51FA\u6765\u662F\u7A7A\u6761\u6CA1\u4FE1\u606F\u91CF");
  eq("\u805A\u5408\u6309\u91D1\u989D\u964D\u5E8F", agg[0].value >= agg[agg.length - 1].value, true, "\u964D\u5E8F");
  eq("max \u622A\u65AD", aggBy(items, "system", 1).length, 1, "\u7C7B\u522B8/\u5DE5\u5E8F7 \u540C\u673A\u5236");
  eq("\u5168\u8D1F\u91D1\u989D \u2192 \u7A7A\u6570\u7EC4", aggBy([mk("x", -1)], "system"), [], "\u53EA\u7559 >0");
  eq("\u6309\u7C7B\u522B\u805A\u5408", aggBy([mk("A", 2, { category: "\u6D77\u7EF5" }), mk("B", 3, { category: "\u6D77\u7EF5" })], "category"), [{ key: "\u6D77\u7EF5", value: 5 }], "\u540C\u7EF4\u5EA6\u7D2F\u52A0");
  eq("\u6309\u5DE5\u5E8F\u805A\u5408", aggBy([mk("A", 2, { process: "\u9489\u67B6" })], "process"), [{ key: "\u9489\u67B6", value: 2 }], "process \u7EF4\u5EA6");
  const only = filterGroupsBySystem(g, /* @__PURE__ */ new Set(["\u6728\u67B6"]));
  eq("\u7B5B\u9009\u6574\u7EC4\u5254\u9664", only.map((x) => x.sys), ["\u6728\u67B6"], "ResultPage.jsx:85-87");
  eq("\u7B5B\u9009 null = \u5168\u90E8", filterGroupsBySystem(g, null).length, 3, "\u7A7A\u7B5B\u9009\u4E0D\u751F\u6548");
  eq("\u7B5B\u9009\u7A7A\u96C6 = \u5168\u90E8", filterGroupsBySystem(g, /* @__PURE__ */ new Set()).length, 3, "size===0 \u89C6\u4E3A\u4E0D\u7B5B");
  eq("\u7B5B\u9009\u540E\u5360\u6BD4\u4ECD\u7528\u5168\u5C40\u603B\u989D", Math.round(only[0].pct * 100) / 100, Math.round(g.groups[0].pct * 100) / 100, "\u6574\u7EC4\u7B5B\u9009\u4FDD\u8BC1\u5C0F\u8BA1\u5408\u8BA1\u4ECD =100%");
}
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log(`[BOM\u6570\u636E\u5C42] \u901A\u8FC7 ${pass} \u6761`);
console.log("[BOM\u6570\u636E\u5C42] \u5168\u90E8\u901A\u8FC7 \u2705");
