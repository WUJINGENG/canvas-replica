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

// src/app/editor/business/layout/materialRules.ts
var REMARK_DEFAULTS = {
  \u73AF\u4FDD\u677F\u6750: { v1: 1220, v2: 2440 },
  \u5C01\u677F: { v1: 1920, v2: 920 },
  \u5939\u677F: { v1: 1920, v2: 920 },
  \u6728\u65B9: { v1: 2e3 },
  \u5934\u5C42\u725B\u76AE: { v1: 95 },
  \u4EBA\u9020\u9769: { v1: 1.4 },
  \u5E03\u7C7B: { v1: 1.42 },
  \u8F85\u5E03: { v1: 1.55 },
  \u5377\u68C9: { v1: 2.16 },
  \u5305\u88C5\u7EB8: { v1: 2.16 },
  \u4E1D\u68C9: { v1: 2.16 },
  /* ② 内联默认值（materials[] 块内，不是全局表）*/
  \u6D77\u7EF5: { v1: 1500 },
  \u4E73\u80F6: { v1: 1500 },
  \u8BB0\u5FC6\u68C9: { v1: 1500 }
};
var num = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
function parenthesisContent(remark) {
  const s = String(remark ?? "");
  const m = s.match(/[（(]([^（）()]*)[）)]/);
  return m ? m[1] : "";
}
function parseRemarkParams(remark, category) {
  const text = parenthesisContent(remark);
  const nums = text.match(/\d+(\.\d+)?/g) ?? [];
  const d = REMARK_DEFAULTS[String(category ?? "").trim()] ?? {};
  const v1 = nums.length > 0 ? parseFloat(nums[0] ?? "") : 0;
  const v2 = nums.length > 1 ? parseFloat(nums[1] ?? "") : 0;
  return { v1: v1 || d.v1 || 0, v2: v2 || d.v2 || 0, text };
}
function placeholdersOf(v1, v2) {
  return {
    fabricCoeff: (v1 || 1.4) - 0.01,
    boardCoeff: (v1 || 1220) * (v2 || 2440) / 1e6,
    spongeDivisor: 2e3 * (v1 || 1500) / 1e6,
    leatherCoeff: 825 / ((v1 || 95) * 10),
    woodLengthDiv: (v1 || 2e3) / 10
  };
}
function materialKindOf(category) {
  const c = String(category ?? "").trim();
  if (/板材|封板|夹板/.test(c)) return "board";
  if (/海绵|乳胶|记忆棉/.test(c)) return "sponge";
  if (/头层牛皮/.test(c)) return "leather";
  if (/人造革|布类|辅布/.test(c)) return "fabric";
  if (c === "\u6728\u65B9") return "wood";
  return "generic";
}
function splitSize(size) {
  return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}
function netUsageOf(kind, row2, ph) {
  const seg = splitSize(String(row2[COL.size] ?? ""));
  const lenCm = num(seg[0]);
  const widCm = num(seg[1]);
  const qty = num(row2[COL.qty]);
  if (!(qty > 0)) return 0;
  if (kind === "wood") {
    if (!(lenCm > 0) || !(ph.woodLengthDiv > 0)) return 0;
    return lenCm * qty / ph.woodLengthDiv;
  }
  if (kind === "generic") return qty;
  if (!(lenCm > 0) || !(widCm > 0)) return 0;
  return lenCm * widCm * qty / 1e4;
}
function actualUsageOf(kind, row2, ph) {
  const net = netUsageOf(kind, row2, ph);
  if (!(net > 0)) return 0;
  const u = num(row2[COL.utilization]);
  const util = u > 0 ? u : 1;
  switch (kind) {
    case "board":
      return ph.boardCoeff > 0 ? net / ph.boardCoeff / util : 0;
    case "sponge":
      return ph.spongeDivisor > 0 ? net / ph.spongeDivisor / util : 0;
    case "leather":
      return ph.leatherCoeff > 0 ? net * 10.7 / ph.leatherCoeff / util : 0;
    case "fabric":
      return ph.fabricCoeff > 0 ? net / ph.fabricCoeff / util : 0;
    case "wood":
      return net / util;
    default:
      return net / util;
  }
}
function materialDescOf(kind, row2, ph) {
  const seg = splitSize(String(row2[COL.size] ?? ""));
  const widCm = num(seg[1]);
  const thickCm = num(seg[2]);
  if (kind === "board") {
    const nameNum = String(row2[COL.name] ?? "").match(/\d+(\.\d+)?/);
    const thick = nameNum ? nameNum[0] : "";
    return [ph.v1, ph.v2, thick].filter((x) => String(x ?? "") !== "").join("*");
  }
  if (kind === "sponge") return `2000*${ph.v1}*${thickCm * 10}`;
  if (kind === "wood") return `${ph.v1}*${widthOrZero(widCm) * 10}*${thickCm * 10}`;
  return String(ph.text ?? "").trim();
}
function widthOrZero(w) {
  return Number.isFinite(w) ? w : 0;
}
function bucketKeyOf(category, name, desc) {
  return [category, name, desc].map((x) => String(x ?? "").trim()).join("|");
}

// src/app/editor/business/layout/util2d.ts
var num2 = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
function polygonAreaMm2(points) {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum / 2);
}
function rowUtil(row2) {
  return num2(row2[COL.utilization]);
}
function avgUtilOf(rows) {
  let sum = 0;
  let n = 0;
  for (const r of rows) {
    if (num2(r[COL.qty]) > 0 && rowUtil(r) > 0) {
      sum += rowUtil(r);
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function actualUsageSumOf(category, rows) {
  const kind = materialKindOf(category);
  let sum = 0;
  for (const row2 of rows) {
    const p = parseRemarkParams(String(row2[COL.remark] ?? ""), category);
    const ph = placeholdersOf(p.v1, p.v2);
    sum += actualUsageOf(kind, row2, ph);
  }
  return sum;
}
function solveUtilization2D(input) {
  const rows = input.rows ?? [];
  const actualSum = actualUsageSumOf(input.category, rows);
  if (!(actualSum > 0)) {
    return { ok: false, reason: "\u8BE5\u6876\u51C0\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u5BBD/\u7F3A\u957F\u6216\u6570\u91CF\u4E3A 0\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387", actualSum };
  }
  const consume = num2(input.usage?.value);
  if (!(consume > 0)) {
    return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u62FF\u4E0D\u5230\u5F20\u6570/\u957F\u5EA6/\u9762\u79EF\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387", actualSum };
  }
  const avgRaw = avgUtilOf(rows);
  const avgFallback = !(avgRaw > 0);
  const avg = avgFallback ? 1 : avgRaw;
  const util = actualSum * avg / consume;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387", actualSum };
  return { ok: true, util, actualSum, ...avgFallback ? { avgFallback } : {} };
}

// scripts/assert-util2d.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${n}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var near = (n, a, b, tol = 1e-9) => ok(`${n}\uFF08\u671F\u671B ${b}\uFF0C\u5B9E\u9645 ${a}\uFF09`, Math.abs(a - b) <= tol, { actual: a, expect: b });
var eq = (n, a, b) => ok(`${n}\uFF08\u671F\u671B ${JSON.stringify(b)}\uFF0C\u5B9E\u9645 ${JSON.stringify(a)}\uFF09`, JSON.stringify(a) === JSON.stringify(b));
var row = (o) => {
  const c = new Array(12).fill("");
  c[0] = o.cat ?? "";
  c[1] = o.name ?? "";
  c[3] = o.size ?? "";
  c[4] = o.qty ?? "";
  c[7] = o.remark ?? "";
  c[8] = o.util ?? "";
  return c;
};
{
  const p = parseRemarkParams("(1920*920)", "\u73AF\u4FDD\u677F\u6750");
  eq("A1 \u5907\u6CE8\u62EC\u53F7\u89E3\u6790\u51FA v1/v2", [p.v1, p.v2], [1920, 920]);
  const d = parseRemarkParams("", "\u73AF\u4FDD\u677F\u6750");
  eq("A2 \u7A7A\u5907\u6CE8 \u2192 \u7C7B\u522B\u9ED8\u8BA4 1220/2440", [d.v1, d.v2], [1220, 2440]);
  const d2 = parseRemarkParams("", "\u5C01\u677F");
  eq("A3 \u5C01\u677F\u9ED8\u8BA4 1920/920", [d2.v1, d2.v2], [1920, 920]);
  const one = parseRemarkParams("(95)", "\u5934\u5C42\u725B\u76AE");
  eq("A4 \u53EA\u5199\u4E00\u4E2A\u6570 \u2192 v2 \u53D6\u9ED8\u8BA4", [one.v1, one.v2], [95, 0]);
  eq("A5 \u5168\u89D2\u62EC\u53F7\u4E5F\u8BA4", parseRemarkParams("\uFF082000\uFF09", "\u6728\u65B9").v1, 2e3);
  ok("A6 \u5907\u6CE8\u65E0\u62EC\u53F7 \u2192 v1=\u9ED8\u8BA4", parseRemarkParams("\u6CE8\u610F\uFF1A\u522B\u641E\u9519", "\u5E03\u7C7B").v1 === 1.42);
}
{
  near("B1 boardCoeff(1220\xD72440)=2.9768", placeholdersOf(1220, 2440).boardCoeff, 1220 * 2440 / 1e6);
  near("B2 boardCoeff(1920\xD7920)=1.7664", placeholdersOf(1920, 920).boardCoeff, 1920 * 920 / 1e6);
  near("B3 fabricCoeff = v1-0.01", placeholdersOf(1.4, 0).fabricCoeff, 1.39);
  near("B4 spongeDivisor(1500)", placeholdersOf(1500, 0).spongeDivisor, 2e3 * 1500 / 1e6);
  near("B5 leatherCoeff(95)", placeholdersOf(95, 0).leatherCoeff, 825 / (95 * 10));
  near("B6 woodLengthDiv(2000)", placeholdersOf(2e3, 0).woodLengthDiv, 200);
  eq("B7 \u73AF\u4FDD\u677F\u6750\u2192board", materialKindOf("\u73AF\u4FDD\u677F\u6750"), "board");
  eq("B8 \u5C01\u677F\u2192board", materialKindOf("\u5C01\u677F"), "board");
  eq("B9 \u6D77\u7EF5\u2192sponge", materialKindOf("\u6D77\u7EF5"), "sponge");
  eq("B10 \u8BB0\u5FC6\u68C9\u2192sponge", materialKindOf("\u8BB0\u5FC6\u68C9"), "sponge");
  eq("B11 \u5934\u5C42\u725B\u76AE\u2192leather", materialKindOf("\u5934\u5C42\u725B\u76AE"), "leather");
  eq("B12 \u4EBA\u9020\u9769\u2192fabric", materialKindOf("\u4EBA\u9020\u9769"), "fabric");
  eq("B13 \u5E03\u7C7B\u2192fabric", materialKindOf("\u5E03\u7C7B"), "fabric");
  eq("B14 \u6728\u65B9\u2192wood", materialKindOf("\u6728\u65B9"), "wood");
  eq("B15 \u5176\u5B83\u2192generic", materialKindOf("\u87BA\u4E1D"), "generic");
  const phBoard = placeholdersOf(1220, 2440);
  near(
    "B16 \u677F\u6750\u51C0\u7528\u91CF =(J*K*N)/10000",
    netUsageOf("board", row({ size: "95.5\xD766", qty: "1" }), phBoard),
    95.5 * 66 * 1 / 1e4
  );
  near(
    "B17 \u6728\u65B9\u51C0\u7528\u91CF =J*N/woodLengthDiv",
    netUsageOf("wood", row({ size: "83\xD72\xD74", qty: "2" }), placeholdersOf(2e3, 0)),
    83 * 2 / 200
  );
  eq("B18 \u7F3A\u5BBD \u2192 0", netUsageOf("board", row({ size: "95.5", qty: "1" }), phBoard), 0);
  const ph = placeholdersOf(1920, 920);
  near(
    "B19 \u677F\u6750\u5B9E\u9645\u7528\u91CF = \u51C0/boardCoeff/U\uFF08\u5F20\uFF09",
    actualUsageOf("board", row({ size: "150\xD7100", qty: "1", util: "0.8" }), ph),
    150 * 100 / 1e4 / (1920 * 920 / 1e6) / 0.8
  );
  near(
    "B20 \u725B\u76AE\u5B9E\u9645\u7528\u91CF\u542B \xD710.7\uFF08SF\uFF09",
    actualUsageOf("leather", row({ size: "100\xD7100", qty: "1", util: "0.9" }), placeholdersOf(95, 0)),
    100 * 100 / 1e4 * 10.7 / (825 / (95 * 10)) / 0.9
  );
  near(
    "B21 \u9769\u5E03\u5B9E\u9645\u7528\u91CF = \u51C0/fabricCoeff/U\uFF08\u7C73\uFF09",
    actualUsageOf("fabric", row({ size: "100\xD7100", qty: "1", util: "1" }), placeholdersOf(1.42, 0)),
    100 * 100 / 1e4 / 1.41
  );
  near(
    "B22 \u5229\u7528\u7387\u7A7A \u2192 \u6309 1\uFF08\u4E0D\u9664\u96F6\uFF09",
    actualUsageOf("board", row({ size: "150\xD7100", qty: "1", util: "" }), ph),
    150 * 100 / 1e4 / (1920 * 920 / 1e6)
  );
  const a1 = actualUsageOf("board", row({ size: "150\xD7100", qty: "1", util: "0.8", remark: "(1220*2440)" }), placeholdersOf(...(() => {
    const p = parseRemarkParams("(1220*2440)", "\u73AF\u4FDD\u677F\u6750");
    return [p.v1, p.v2];
  })()));
  const a2 = actualUsageOf("board", row({ size: "150\xD7100", qty: "1", util: "0.8", remark: "(1920*920)" }), placeholdersOf(...(() => {
    const p = parseRemarkParams("(1920*920)", "\u73AF\u4FDD\u677F\u6750");
    return [p.v1, p.v2];
  })()));
  ok("B23 \u5907\u6CE8\u677F\u89C4\u683C\u4E0D\u540C \u2192 \u5B9E\u9645\u7528\u91CF\u4E0D\u540C", Math.abs(a1 - a2) > 1e-9, { a1, a2 });
}
{
  near("C1 \u4E24\u884C\u540C U", avgUtilOf([row({ qty: "1", util: "0.93" }), row({ qty: "2", util: "0.93" })]), 0.93);
  near("C2 \u7B97\u672F\u5E73\u5747", avgUtilOf([row({ qty: "1", util: "0.9" }), row({ qty: "1", util: "0.5" })]), 0.7);
  near("C3 \u7A7A U \u4E0D\u8BA1\u5165", avgUtilOf([row({ qty: "1", util: "0.9" }), row({ qty: "1", util: "" })]), 0.9);
  near("C4 \u6570\u91CF 0 \u4E0D\u8BA1\u5165", avgUtilOf([row({ qty: "1", util: "0.9" }), row({ qty: "0", util: "0.2" })]), 0.9);
  eq("C5 \u5168\u7A7A \u2192 0", avgUtilOf([row({ qty: "1", util: "" })]), 0);
  near("C6 rowUtil \u53D6\u7B2C 8 \u5217", rowUtil(row({ util: "0.88" })), 0.88);
}
{
  const rows = [
    row({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", size: "60\xD750", qty: "2", remark: "(1920*920)", util: "0.8" }),
    row({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", size: "40\xD730", qty: "1", remark: "(1920*920)", util: "0.8" })
  ];
  const ph = placeholdersOf(1920, 920);
  const actual = 60 * 50 * 2 / 1e4 / ph.boardCoeff / 0.8 + 40 * 30 * 1 / 1e4 / ph.boardCoeff / 0.8;
  near("D1 \u03A3\u5B9E\u9645\u7528\u91CF\uFF08\u5F20\uFF09", actualUsageSumOf("\u73AF\u4FDD\u677F\u6750", rows), actual);
  const usage = { value: 1 + 156 / 2440, formula: "test" };
  const solved = solveUtilization2D({ category: "\u73AF\u4FDD\u677F\u6750", rows, usage });
  ok("D2 \u80FD\u7B97\u51FA", solved.ok === true, solved);
  near("D3 \u5229\u7528\u7387 = \u03A3\u5B9E\u9645\xD7\u5E73\u5747U \xF7 \u6392\u7248\u7528\u91CF", solved.util ?? 0, actual * 0.8 / usage.value);
  ok("D4 \u6709\u5229\u7528\u7387\u65F6\u4E0D\u6807\u8BB0\u515C\u5E95", solved.avgFallback === void 0);
  ok("D5 \u7ED3\u679C\u5728 (0,1] \u533A\u95F4\u5185", (solved.util ?? 0) > 0 && (solved.util ?? 0) <= 1, solved.util);
  const noU = solveUtilization2D({
    category: "\u73AF\u4FDD\u677F\u6750",
    rows: [row({ cat: "\u73AF\u4FDD\u677F\u6750", size: "150\xD7100", qty: "1", remark: "(1920*920)", util: "" })],
    usage: { value: 1, formula: "t" }
  });
  ok("D6 \u5229\u7528\u7387\u5168\u7A7A \u2192 \u4ECD\u80FD\u7B97", noU.ok === true, noU);
  ok("D7 \u5E76\u6807\u8BB0\u515C\u5E95", noU.avgFallback === true);
  ok("D8 \u51C0\u7528\u91CF 0 \u2192 \u62D2\u7EDD", solveUtilization2D({ category: "\u73AF\u4FDD\u677F\u6750", rows: [row({ size: "150", qty: "1" })], usage: { value: 1, formula: "" } }).ok === false);
  ok("D9 \u6392\u7248\u7528\u91CF 0 \u2192 \u62D2\u7EDD", solveUtilization2D({ category: "\u73AF\u4FDD\u677F\u6750", rows, usage: { value: 0, formula: "" } }).ok === false);
  const big = solveUtilization2D({ category: "\u73AF\u4FDD\u677F\u6750", rows, usage: { value: 0.2, formula: "" } });
  ok("D10 \u53EF >1\uFF08\u4E0D\u62E6\uFF09", (big.util ?? 0) > 1, big);
}
{
  const p = parseRemarkParams("(1920*920)", "\u5C01\u677F");
  eq(
    "E1 \u677F\u6750\u63CF\u8FF0 = v1*v2*\u540D\u79F0\u6570\u5B57",
    materialDescOf("board", row({ name: "9MM", size: "100\xD750\xD79" }), p),
    "1920*920*9"
  );
  eq(
    "E2 \u6D77\u7EF5\u63CF\u8FF0 = 2000*v1*\u539A\u5EA6\xD710",
    materialDescOf("sponge", row({ size: "100\xD750\xD72" }), parseRemarkParams("", "\u6D77\u7EF5")),
    `2000*1500*20`
  );
  eq(
    "E3 \u6728\u65B9\u63CF\u8FF0 = v1*\u5BBD\xD710*\u539A\xD710",
    materialDescOf("wood", row({ size: "83\xD72\xD74" }), parseRemarkParams("", "\u6728\u65B9")),
    "2000*20*40"
  );
  eq(
    "E4 \u5176\u4F59\u63CF\u8FF0 = \u5907\u6CE8\u62EC\u53F7\u5185\u5BB9",
    materialDescOf("fabric", row({ remark: "(1.42)" }), parseRemarkParams("(1.42)", "\u5E03\u7C7B")),
    "1.42"
  );
  eq("E5 \u5206\u6876\u952E = \u7C7B\u522B|\u540D\u79F0|\u63CF\u8FF0", bucketKeyOf("\u73AF\u4FDD\u677F\u6750", "9MM", "1220*2440*9"), "\u73AF\u4FDD\u677F\u6750|9MM|1220*2440*9");
  ok("E6 \u4E0D\u540C\u540D\u79F0 \u2192 \u4E0D\u540C\u6876", bucketKeyOf("\u73AF\u4FDD\u677F\u6750", "9MM", "d") !== bucketKeyOf("\u73AF\u4FDD\u677F\u6750", "12MM", "d"));
  ok("E7 \u4E0D\u540C\u63CF\u8FF0 \u2192 \u4E0D\u540C\u6876", bucketKeyOf("\u73AF\u4FDD\u677F\u6750", "9MM", "d1") !== bucketKeyOf("\u73AF\u4FDD\u677F\u6750", "9MM", "d2"));
}
{
  near("F1 \u77E9\u5F62\u9762\u79EF", polygonAreaMm2([[0, 0], [1e3, 0], [1e3, 500], [0, 500]]), 5e5);
  eq("F2 \u5C11\u4E8E\u4E09\u70B9 \u2192 0", polygonAreaMm2([[0, 0], [1, 1]]), 0);
}
console.log(`
[\u4E8C\u7EF4\u53CD\u63A8\u5229\u7528\u7387] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
