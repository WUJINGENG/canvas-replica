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

// src/app/editor/business/layout/usageWriteback.ts
var SHEET_UTILIZATION_COL = COL.utilization;
function numOf(value) {
  const n = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
}
function roundUtil(value) {
  return Math.round(value * 1e4) / 1e4;
}
function applyUtilizationPatches(rows, patches) {
  const valid = patches.filter(
    (p) => p && p.rid && p.util !== void 0 && p.util !== null && Number.isFinite(p.util)
  );
  const byRid = /* @__PURE__ */ new Map();
  for (const p of valid) byRid.set(String(p.rid), p);
  const changed = [];
  const seen = /* @__PURE__ */ new Set();
  const nextRows = (Array.isArray(rows) ? rows : []).map((row2, rowIndex) => {
    const rid = String(row2?.rid ?? "");
    const patch = rid ? byRid.get(rid) : void 0;
    if (!patch) return row2;
    seen.add(rid);
    const cells = row2.c;
    if (!Array.isArray(cells)) return row2;
    const from = numOf(cells[SHEET_UTILIZATION_COL]);
    const to = roundUtil(Number(patch.util));
    if (!Number.isFinite(to) || to === from) return row2;
    changed.push({ rid, rowIndex, from, to });
    const nextCells = [...cells];
    nextCells[SHEET_UTILIZATION_COL] = String(to);
    return { ...row2, c: nextCells };
  });
  const missing = valid.filter((p) => !seen.has(String(p.rid))).map((p) => String(p.rid));
  return { rows: nextRows, changed, missing, unchanged: changed.length === 0 };
}

// scripts/assert-layout-writeback.ts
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
function row(rid, category, name, util = "") {
  const c = ["", "", "", "", "", "", "", "", "", "", "", ""];
  c[COL.category] = category;
  c[COL.name] = name;
  c[COL.utilization] = util;
  return { rid, c };
}
eq("\u5229\u7528\u7387\u5217 = COL.utilization", SHEET_UTILIZATION_COL, COL.utilization, "reviewRows.ts:69/80 \u5217\u5B9A\u4E49\u6D3E\u751F");
eq("\u5229\u7528\u7387\u5217\u5B9E\u9645\u4E0B\u6807", SHEET_UTILIZATION_COL, 8, "REVIEW_COLUMNS \u7B2C 9 \u9879\uFF080 \u57FA 8\uFF09");
{
  const rows = [row("r1", "\u73AF\u4FDD\u677F\u6750", "\u5939\u677F", "0.5"), row("r2", "\u73AF\u4FDD\u677F\u6750", "\u5939\u677F", "0.6")];
  const out = applyUtilizationPatches(rows, [{ rid: "r1", util: 0.885 }]);
  eq("\u53EA\u6539\u547D\u4E2D\u884C", out.rows[0].c[COL.utilization], "0.885", "laborWriteBack.js:248-252 \u6309 rid \u843D\u884C");
  eq("\u540C\u540D\u53E6\u4E00\u884C\u4E0D\u52A8", out.rows[1].c[COL.utilization], "0.6", "rid \u8EAB\u4EFD\u7CBE\u786E\uFF08\u540C\u540D\u79F0\u591A\u884C\u4E0D\u4F1A\u88AB\u8FDE\u5750\uFF09");
  eq("changed \u56DE\u62A5", out.changed, [{ rid: "r1", rowIndex: 0, from: 0.5, to: 0.885 }], "laborWriteBack.js:251");
  eq("unchanged=false", out.unchanged, false, "\u6709\u6539\u52A8");
  eq("missing \u7A7A", out.missing, [], "\u5168\u90E8\u547D\u4E2D");
}
{
  const rows = [row("r1", "\u6D77\u7EF5", "A", "0.885")];
  const out = applyUtilizationPatches(rows, [{ rid: "r1", util: 0.885 }]);
  eq("\u503C\u76F8\u540C\u4E0D\u5199", out.unchanged, true, "laborWriteBack.js:250 `to === from` \u4E0D\u7B97\u6539\u52A8");
  eq("\u884C\u5F15\u7528\u4E0D\u53D8", out.rows[0] === rows[0], true, "\u672A\u547D\u4E2D\u4E5F\u8FD4\u56DE\u539F\u5F15\u7528");
}
{
  const rows = [row("r1", "\u6D77\u7EF5", "A")];
  const out = applyUtilizationPatches(rows, [{ rid: "nope", util: 0.9 }]);
  eq("missing \u62A5\u51FA", out.missing, ["nope"], "laborWriteBack.js:254 \u6570\u636E\u5F02\u5E38\u8981\u63D0\u793A");
  eq("\u6CA1\u6539\u52A8", out.unchanged, true, "\u6CA1\u547D\u4E2D\u81EA\u7136\u6CA1\u6539");
}
{
  const r = {
    rid: "r1",
    c: ["\u73AF\u4FDD\u677F\u6750", "\u5939\u677F", "\u5B50\u4EF6", "2000*1000", "3", "", "", "\u5907\u6CE8X", "0.5", "12", "", "\u5DE5\u827AY"],
    src: { nodeId: "nodeA", identity: "nodeA|r9" },
    box: [0.1, 0.2, 0.3, 0.4],
    edited: true,
    locked: true
  };
  const out = applyUtilizationPatches([r], [{ rid: "r1", util: 0.75 }]);
  const next = out.rows[0];
  eq("\u4EC5\u7B2C9\u5217\u53D8", next.c[COL.utilization], "0.75", "\u53EA\u8986\u76D6\u76EE\u6807\u5217");
  eq(
    "\u5176\u4F59\u5217\u9010\u5B57\u4E0D\u52A8",
    next.c.filter((_, i) => i !== COL.utilization),
    r.c.filter((_, i) => i !== COL.utilization),
    "laborWriteBack.js:14-16 \u884C\u5176\u4F59\u5B57\u6BB5\u5FC5\u987B\u539F\u6837\u5E26\u8D70"
  );
  eq("rid \u4FDD\u7559", next.rid, "r1", "\u884C\u8EAB\u4EFD\u4E0D\u52A8");
  eq("src \u4FDD\u7559", next.src, r.src, "\u6765\u6E90\u6307\u9488\u4E0D\u52A8\uFF08\u56DE\u5199\u6838\u5BF9\u8868\u8981\u9760\u5B83\uFF09");
  eq("box \u4FDD\u7559", next.box, r.box, "\u6587\u5B57\u5B9A\u4F4D\u6846\u4E0D\u52A8");
  eq("edited/locked \u4FDD\u7559", [next.edited, next.locked], [true, true], "\u6807\u8BB0\u4E0D\u52A8");
}
{
  eq("roundUtil 4 \u4F4D", roundUtil(0.8854166666), 0.8854, "Math.round(*10000)/10000");
  const rows = [row("r1", "\u5E03\u7C7B", "B")];
  const out = applyUtilizationPatches(rows, [{ rid: "r1", util: 0.8854166666 }]);
  eq("\u843D\u8868\u503C 4 \u4F4D", out.rows[0].c[COL.utilization], "0.8854", "\u540C\u4E0A");
}
{
  const rows = [row("r1", "\u5E03\u7C7B", "B", "0.3")];
  const out = applyUtilizationPatches(rows, [
    { rid: "", util: 0.9 },
    { rid: "r1", util: Number.NaN }
  ]);
  eq("\u65E0\u6548\u8865\u4E01\u5168\u8FC7\u6EE4", out.unchanged, true, "laborWriteBack.js:234-235 \u8FC7\u6EE4");
}
{
  eq("\u7A7A\u8865\u4E01", applyUtilizationPatches([row("r1", "\u5E03\u7C7B", "B")], []).unchanged, true, "\u65E0\u8865\u4E01\u4E0D\u6539");
  eq("\u7A7A\u8868", applyUtilizationPatches([], [{ rid: "r1", util: 0.5 }]).missing, ["r1"], "\u7A7A\u8868 \u2192 \u5168\u90E8 missing");
}
console.log(`
[\u5229\u7528\u7387\u843D\u884C] \u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log("[\u5229\u7528\u7387\u843D\u884C] \u5168\u90E8\u901A\u8FC7 \u2705");
