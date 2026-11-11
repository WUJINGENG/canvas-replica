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
function materialDescOf(kind, row, ph) {
  const seg = splitSize(String(row[COL.size] ?? ""));
  const widCm = num(seg[1]);
  const thickCm = num(seg[2]);
  if (kind === "board") {
    const nameNum = String(row[COL.name] ?? "").match(/\d+(\.\d+)?/);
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

// scripts/assert-bucket-split.ts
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
var eq = (n, a, b) => ok(`${n}\uFF08\u671F\u671B ${JSON.stringify(b)}\uFF0C\u5B9E\u9645 ${JSON.stringify(a)}\uFF09`, JSON.stringify(a) === JSON.stringify(b));
var mkRow = (o) => {
  const c = new Array(12).fill("");
  c[0] = o.cat;
  c[1] = o.name;
  c[2] = o.sub ?? "";
  c[3] = o.size;
  c[4] = o.qty;
  c[7] = o.remark ?? "";
  c[8] = o.util ?? "";
  return c;
};
var bucketOf = (r) => {
  const category = String(r[0] ?? "").trim();
  const name = String(r[1] ?? "").trim();
  const kind = materialKindOf(category);
  const rp = parseRemarkParams(String(r[7] ?? ""), category);
  const desc = materialDescOf(kind, r, rp);
  return { category, name, desc, key: bucketKeyOf(category, name, desc) };
};
{
  const a = bucketOf(mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", size: "400\xD7300\xD79", qty: "1", remark: "(1920*920)" }));
  const b = bucketOf(mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "12MM", size: "400\xD7300\xD712", qty: "1", remark: "(1920*920)" }));
  ok("A1 \u540C\u540D\u7C7B\u522B\u4E0D\u540C\u540D\u79F0 \u2192 \u4E0D\u540C\u6876", a.key !== b.key, { a: a.key, b: b.key });
  const c = bucketOf(mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", size: "400\xD7300\xD79", qty: "1", remark: "(1920*920)" }));
  const d = bucketOf(mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", size: "400\xD7300\xD79", qty: "1", remark: "(1220*2440)" }));
  ok("A2 \u540C\u540D\u4E0D\u540C\u677F\u89C4\u683C \u2192 \u4E0D\u540C\u6876", c.key !== d.key, { c: c.key, d: d.key });
  const e = bucketOf(mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", size: "400\xD7300\xD79", qty: "1", remark: "(1920*920)" }));
  const f = bucketOf(mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", size: "500\xD7200\xD79", qty: "3", remark: "(1920*920)" }));
  eq("A3 \u540C\u7C7B\u522B\u540C\u540D\u79F0\u540C\u89C4\u683C \u2192 \u540C\u6876\uFF08\u5C3A\u5BF8/\u6570\u91CF\u4E0D\u5F71\u54CD\u6876\uFF09", e.key, f.key);
  const g = bucketOf(mkRow({ cat: "\u6D77\u7EF5", name: "9MM", size: "400\xD7300", qty: "1" }));
  ok("A4 \u4E0D\u540C\u7C7B\u522B \u2192 \u4E0D\u540C\u6876", a.key !== g.key);
}
{
  const rows = [
    mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", sub: "\u80CC\u677F", size: "420\xD7350\xD715", qty: "1", remark: "(2400*1220)", util: "0.9" }),
    mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "12MM", sub: "\u5E95\u677F", size: "420\xD7359\xD715", qty: "1", remark: "(2400*1220)", util: "0.9" }),
    mkRow({ cat: "\u73AF\u4FDD\u677F\u6750", name: "9MM", sub: "\u4FA7\u677F", size: "374\xD7350\xD715", qty: "2", remark: "(2400*1220)", util: "0.9" })
  ];
  const buckets = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const k = bucketOf(r).key;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(r);
  }
  eq("B1 \u4E09\u884C\u5206\u6210\u4E24\u4E2A\u6876", buckets.size, 2);
  const nine = [...buckets.entries()].find(([k]) => k.includes("9MM"))?.[1] ?? [];
  eq("B2 9MM \u6876\u53EA\u542B\u81EA\u5DF1\u7684 2 \u884C", nine.length, 2);
  ok("B3 9MM \u6876\u91CC\u6CA1\u6709 12MM \u7684\u884C", nine.every((r) => r[1] === "9MM"));
}
{
  const polygonAreaMm2 = (pts) => {
    let sum = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      sum += p[0] * q[1] - q[0] * p[1];
    }
    return Math.abs(sum / 2);
  };
  const bucketAreas = (result, globalAreas) => {
    const raw = result.costproContainers;
    if (Array.isArray(raw) && raw.length) {
      const list = raw.map((c) => {
        const o = c;
        if (Array.isArray(o?.points)) return polygonAreaMm2(o.points) / 1e6;
        const w = Number(o?.w) || 0;
        const h = Number(o?.h) || 0;
        return w > 0 && h > 0 ? w * h / 1e6 : 0;
      }).filter((v) => v > 0);
      if (list.length) return list;
    }
    return globalAreas;
  };
  const global = [5, 5];
  const ownSmall = bucketAreas({ costproContainers: [{ points: [[0, 0], [1e3, 0], [1e3, 1e3], [0, 1e3]] }] }, global);
  const ownBig = bucketAreas({ costproContainers: [{ w: 3e3, h: 2e3 }] }, global);
  const none = bucketAreas({}, global);
  eq("C1 \u5E26\u5BB9\u5668 \u2192 \u7528\u81EA\u5DF1\u7684\uFF081\u33A1\uFF09", ownSmall, [1]);
  eq("C2 \u5E26\u5C3A\u5BF8\u5BB9\u5668 \u2192 \u7528\u81EA\u5DF1\u7684\uFF086\u33A1\uFF09", ownBig, [6]);
  eq("C3 \u6CA1\u5E26 \u2192 \u9000\u5168\u5C40", none, global);
  ok("C4 \u4E24\u4E2A\u6876\u7684\u5BB9\u5668\u9762\u79EF\u4E0D\u540C\uFF08\u4E0D\u5171\u7528\uFF09", ownSmall[0] !== ownBig[0]);
}
{
  const NUL = String.fromCharCode(0);
  const utilIdentityKey = (cat, name) => `${String(cat ?? "").trim()}${NUL}${String(name ?? "").trim()}`;
  const k1 = utilIdentityKey("\u73AF\u4FDD\u677F\u6750", "9MM");
  const k2 = utilIdentityKey("\u73AF\u4FDD\u677F\u6750", "12MM");
  const k3 = utilIdentityKey("\u73AF\u4FDD\u677F\u6750");
  ok("D1 \u540C\u7C7B\u522B\u4E0D\u540C\u540D\u79F0 \u2192 \u8EAB\u4EFD\u4E0D\u540C", k1 !== k2);
  ok("D2 \u5E26\u540D\u79F0\u4E0E\u4E0D\u5E26\u540D\u79F0 \u2192 \u8EAB\u4EFD\u4E0D\u540C", k1 !== k3);
  eq("D3 \u540C\u8F93\u5165 \u2192 \u540C\u8EAB\u4EFD", utilIdentityKey("\u73AF\u4FDD\u677F\u6750", "9MM"), k1);
}
console.log(`
[\u6BCF\u6876\u72EC\u7ACB\u8BA1\u7B97] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
