// scripts/assert-transform-layout.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/transform/transformLayoutUtil.ts
var MAX_PLAUSIBLE_UTIL = 10;
function isPlausibleUtil(u) {
  return Number.isFinite(u) && u > 0 && u < MAX_PLAUSIBLE_UTIL;
}
function layoutSuggestionsOf(sources) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const s of sources) {
    if (s.sourceKind !== "layoutUtil") continue;
    const p = s.payload;
    const category = String(p?.category ?? "").trim();
    const name = String(p?.name ?? "").trim();
    const desc = String(p?.desc ?? "").trim();
    const util = Number(p?.util);
    if (!category || !isPlausibleUtil(util)) continue;
    const k = s.identity || `${category}\0${name}\0${desc}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const usage = Number(p?.usage);
    out.push({
      category,
      name,
      desc,
      util,
      usage: Number.isFinite(usage) && usage > 0 ? usage : 0,
      formula: String(p?.usageFormula ?? "").trim()
    });
  }
  return out;
}
function suggestionToOp(s) {
  return {
    type: "setUtil",
    category: s.category,
    ...s.name ? { name: s.name } : {},
    ...s.desc ? { desc: s.desc } : {},
    util: s.util
  };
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
var trim = (s) => String(s == null ? "" : s).trim();
var joinLenBase = (len, base) => Number(base) > 0 ? `${len}#${base}` : String(len);
var SPEC_SPLIT_RE = /\s*[+、,，]\s*/;
function splitSpecs(splitField) {
  return String(splitField == null ? "" : splitField).split(SPEC_SPLIT_RE).map((s) => s.replace(/\s+/g, "")).filter(Boolean);
}
var specRank = (s) => /左/.test(s) ? 0 : /中/.test(s) ? 1 : /右/.test(s) ? 2 : -1;
var rankNoMid = (s) => /左/.test(s) ? 0 : /右/.test(s) ? 2 : 3;
function sortLeftRight(list) {
  const slots = [];
  const keyed = [];
  list.forEach((s, i) => {
    if (rankNoMid(s) <= 2) {
      slots.push(i);
      keyed.push(s);
    }
  });
  if (keyed.length < 2) return list.slice();
  const sorted = keyed.slice().sort((a, b) => rankNoMid(a) - rankNoMid(b));
  const out = list.slice();
  slots.forEach((pos, i) => {
    out[pos] = sorted[i];
  });
  return out;
}
function sortSpecs(list) {
  const src2 = Array.isArray(list) ? list : [];
  if (src2.length < 2) return src2.slice();
  const mids = src2.filter((s) => specRank(s) === 1);
  if (mids.length) {
    const others = sortLeftRight(src2.filter((s) => specRank(s) !== 1));
    const p = Math.floor(others.length / 2);
    return [...others.slice(0, p), ...mids, ...others.slice(p)];
  }
  return sortLeftRight(src2);
}
function expandSpecList(list, spec, factor, overrideSpecs) {
  const src2 = Array.isArray(list) ? list.slice() : [];
  const idx = src2.indexOf(spec);
  if (idx < 0) return { list: src2, matched: false, changed: false };
  const before = src2.join("");
  const f = Number.isFinite(Number(factor)) && Number(factor) > 1 ? Math.floor(Number(factor)) : 1;
  let insertion;
  if (Array.isArray(overrideSpecs) && overrideSpecs.length) {
    insertion = overrideSpecs.slice();
  } else if (f <= 1) {
    insertion = [spec];
  } else if (/左|右/.test(spec)) {
    const partner = /左/.test(spec) ? spec.replace("\u5DE6", "\u53F3") : spec.replace("\u53F3", "\u5DE6");
    insertion = f === 2 ? /左/.test(spec) ? [spec, partner] : [partner, spec] : Array(f).fill(spec);
  } else {
    insertion = Array(f).fill(spec);
  }
  const rest = src2.filter((_, i) => i !== idx);
  const merged = [...rest.slice(0, idx), ...insertion, ...rest.slice(idx)];
  const next = sortSpecs(merged);
  return { list: next, matched: true, changed: next.join("") !== before };
}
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
      return `setUtil|${op.category}|${op.name ?? ""}|${op.desc ?? ""}`;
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
      return `\u5229\u7528\u7387 ${t.category}${t.name ? " / " + t.name : ""}${t.desc ? " / " + t.desc : ""} = ${Math.round((Number(t.util) || 0) * 100)}%`;
    default:
      return String(t.type ?? "");
  }
}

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

// src/app/editor/business/transform/transformModel.ts
var PROP_SCALE_CATEGORIES = /* @__PURE__ */ new Set([
  "\u5145\u5305\u68C9",
  "\u8BB0\u53F7\u7B14",
  "\u8F66\u7F1D\u7EBF",
  "\u8017\u6750",
  "\u9489\u67B6\u67AA\u9489",
  "\u6253\u5E95\u67AA\u9489",
  "\u626A\u5DE5\u67AA\u9489",
  "\u80F6\u6C34",
  "\u87BA\u4E1D",
  "\u5F39\u7C27"
]);
var isPassthroughRow = (r, i) => i === 0 || !r || r.length < 10;
function mapDataRows(data, fn) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r = data[i];
    if (isPassthroughRow(r, i)) {
      out.push(r);
      continue;
    }
    const next = fn(r);
    if (next) out.push(next);
  }
  return out;
}
var cloneRow = (r) => r.slice();
function expandSpecRows(data) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r = data[i];
    if (isPassthroughRow(r, i)) {
      out.push(r);
      continue;
    }
    const splits = splitSpecs(r[COL.split]);
    if (splits.length <= 1) {
      out.push(r);
      continue;
    }
    const Q = parseFloat(r[COL.qty]) || 0;
    const per = Q / splits.length;
    for (const s of splits) {
      const row = cloneRow(r);
      row[COL.qty] = String(per);
      row[COL.split] = s;
      out.push(row);
    }
  }
  return out;
}
function classifyPart(subPartName) {
  const sub = trim(subPartName);
  if (sub.includes("\u5C4F") || sub.includes("\u62FC") || sub.includes("\u5E76") || sub.includes("\u5934\u6795") || sub.includes("\u5E8A\u5934")) return "\u5C4F\u67B6";
  if (sub.includes("\u5EA7") || sub.includes("\u5750") || sub.includes("\u5E95\u67B6")) return "\u5EA7\u67B6";
  if (sub.includes("\u624B") || sub.includes("\u6276")) return "\u624B\u67B6";
  return "";
}
function deleteSpec(data, spec) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (splits.length === 0 || !splits.includes(spec)) return r;
    const rest = splits.filter((s) => s !== spec);
    if (rest.length === 0) return null;
    const row = cloneRow(r);
    const Q = parseFloat(row[COL.qty]) || 0;
    if (Q > 0 && splits.length > 1) row[COL.qty] = String(Q * (rest.length / splits.length));
    row[COL.split] = sortSpecs(rest).join("\uFF0C");
    return row;
  });
}
function multiplySpec(data, spec, factor, overrideSpecs) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (!splits.includes(spec)) return r;
    const grown = expandSpecList(splits, spec, factor, overrideSpecs);
    if (!grown.matched || !grown.changed) return r;
    const Q = parseFloat(r[COL.qty]) || 0;
    const row = cloneRow(r);
    row[COL.split] = grown.list.join("\uFF0C");
    row[COL.qty] = String(Q / splits.length * grown.list.length);
    return row;
  });
}
function filterPart(data, part) {
  if (!part) return data;
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (splits.includes("\u5168\u5957")) return r;
    if (classifyPart(r[COL.subPart]) === part) return r;
    return null;
  });
}
function adjustSize(data, delta, spec) {
  if (!delta) return data;
  const source = spec ? expandSpecRows(data) : data;
  return mapDataRows(source, (r) => {
    if (spec && !splitSpecs(r[COL.split]).includes(spec)) return r;
    const bb = trim(r[COL.board]);
    if (bb === "G" || !bb) return r;
    const row = cloneRow(r);
    const fen = parseFloat(row[COL.portions]) || 1;
    const unifyLen = parseFloat(bb) || 83;
    const E = -delta;
    const cat = trim(row[COL.category]);
    const size = String(row[COL.size] == null ? "" : row[COL.size]);
    if (PROP_SCALE_CATEGORIES.has(cat)) {
      row[COL.size] = size.replace(
        /^(\d+(?:\.\d+)?)(#\d+(?:\.\d+)?)?/,
        (_m, cur, marked) => {
          const curLen = parseFloat(cur);
          const srcLen = parseFloat(marked ? marked.slice(1) : cur);
          const newLen = curLen / unifyLen * (unifyLen - E / fen);
          return joinLenBase(newLen, srcLen);
        }
      );
    } else {
      row[COL.size] = size.replace(/^(\d+(?:\.\d+)?)/, (m) => String(parseFloat(m) + delta / fen));
    }
    return row;
  });
}
function setPrice(data, category, name, price) {
  const cat = trim(category);
  const nm = trim(name);
  const p = parseFloat(String(price));
  if (!cat || !Number.isFinite(p)) return data;
  return mapDataRows(data, (r) => {
    if (trim(r[COL.category]) !== cat) return r;
    if (nm && trim(r[COL.name]) !== nm) return r;
    const row = cloneRow(r);
    row[COL.unitPrice] = String(p);
    return row;
  });
}
function setUtilization(data, category, util, name, desc) {
  const cat = trim(category);
  const nm = trim(name ?? "");
  const ds = trim(desc ?? "");
  const u = parseFloat(String(util));
  if (!cat || !Number.isFinite(u)) return data;
  return mapDataRows(data, (r) => {
    if (trim(r[COL.category]) !== cat) return r;
    if (nm && trim(r[COL.name]) !== nm) return r;
    if (ds) {
      const rp = parseRemarkParams(String(r[COL.remark] ?? ""), cat);
      if (materialDescOf(materialKindOf(cat), r, rp) !== ds) return r;
    }
    const row = cloneRow(r);
    row[COL.utilization] = String(u);
    return row;
  });
}
function applyTransforms(table1Data, transforms) {
  let data = table1Data;
  for (const t of transforms ?? []) {
    if (!t) continue;
    if (t.type === "deleteSpec" && t.spec) data = deleteSpec(data, t.spec);
    else if (t.type === "multiplySpec" && t.spec) data = multiplySpec(data, t.spec, t.factor, t.overrideSpecs);
    else if (t.type === "filterPart" && t.part) data = filterPart(data, t.part);
    else if (t.type === "adjustSize" && t.delta) data = adjustSize(data, t.delta, t.spec);
    else if (t.type === "adjustSizeBySpec" && t.delta) data = adjustSize(data, t.delta, t.spec);
    else if (t.type === "setPrice" && t.category) data = setPrice(data, t.category, t.name, t.price);
    else if (t.type === "setUtil" && t.category) data = setUtilization(data, t.category, t.util, t.name, t.desc);
  }
  return data;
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
var NODE = readFileSync("src/app/editor/business/nodes/transformNode.tsx", "utf8");
var PRODUCER = readFileSync("src/app/editor/business/flow/transformProducer.ts", "utf8");
var UTIL = readFileSync("src/app/editor/business/transform/transformLayoutUtil.ts", "utf8");
ok("A1 sourceKind \u542B layoutUtil", /"layoutUtil"/.test(SRC));
ok("A2 payload \u6CE8\u91CA\u542B \u540D\u79F0/\u63CF\u8FF0\uFF08\u4E09\u6BB5\u5951\u7EA6\uFF09", /"layoutUtil" → \{[^}]*desc/.test(SRC));
ok("A3 producers \u6CE8\u518C\u4E86 nesting", /\["nesting", nestingProducer\]/.test(PRO));
ok("A4 \u4E8C\u7EF4\u8EAB\u4EFD\u5E26\u63CF\u8FF0\uFF08utilIdentityKey(..., bDesc)\uFF09", /utilIdentityKey\(category, bName, bDesc\)/.test(PRO));
ok("A5 \u4E00\u7EF4\u8EAB\u4EFD\u5E26\u63CF\u8FF0", /utilIdentityKey\(WOOD_CATEGORY, name, String\(r\.desc/.test(PRO));
ok(
  "A6 \u81EA\u52A8\u5408\u5E76\u51FD\u6570\u5DF2\u5220\u9664\uFF08\u6A21\u5757\u91CC\u6CA1\u6709\u5B9A\u4E49 mergeLayoutUtils/sameLayoutUtils/layoutUtilOpsOf\uFF09",
  !/export\s+function\s+(mergeLayoutUtils|sameLayoutUtils|layoutUtilOpsOf)\b/.test(UTIL) && !/\b(function|const)\s+(mergeLayoutUtils|sameLayoutUtils|layoutUtilOpsOf)\b/.test(UTIL)
);
ok("A7 transformProducer \u4E0D\u518D\u5408\u5E76\u5EFA\u8BAE", !/mergeLayoutUtils|layoutUtilOpsOf/.test(PRODUCER));
ok("A8 \u53D8\u6362\u5361\u5C55\u793A\u5EFA\u8BAE + \u91C7\u7528\u5165\u53E3", /layoutSuggestionsOf/.test(NODE) && /suggestionToOp/.test(NODE) && /采用/.test(NODE));
ok("A9 ops \u53EA\u6765\u81EA\u8282\u70B9\uFF08\u4E0D\u518D\u5408\u5E76\uFF09", /transformOpsOf\(node\)/.test(NODE));
var NUL = String.fromCharCode(0);
var src = (category, name, desc, util) => ({
  fromNodeId: "n-layout",
  fromPort: "",
  sourceKind: "layoutUtil",
  identity: `${category}${NUL}${name}${NUL}${desc}`,
  payload: { category, ...name ? { name } : {}, ...desc ? { desc } : {}, util }
});
{
  const out = layoutSuggestionsOf([
    src("\u73AF\u4FDD\u677F\u6750", "9MM", "1220*2440*9", 0.49),
    src("\u6728\u65B9", "\u843D\u53F6\u677E3.7\xD73.7", "2000*37*37", 0.79)
  ]);
  eq("B1 \u4E24\u6761\u5EFA\u8BAE\u90FD\u62BD\u51FA\u6765", out.length, 2);
  eq("B2 \u4E09\u6BB5\u90FD\u5E26\u51FA\u6765", out.map((u) => [u.category, u.name, u.desc]), [
    ["\u73AF\u4FDD\u677F\u6750", "9MM", "1220*2440*9"],
    ["\u6728\u65B9", "\u843D\u53F6\u677E3.7\xD73.7", "2000*37*37"]
  ]);
}
{
  const out = layoutSuggestionsOf([
    src("\u7532", "", "", 0),
    src("\u4E59", "", "", -0.1),
    src("\u4E19", "", "", 1.5),
    src("\u4E01", "", "", Number.NaN),
    src("\u620A", "", "", 0.7),
    src("\u5DF1", "", "", 87)
  ]);
  eq("B3 \u4E22\u6389 0/\u8D1F/NaN/87\uFF0C\u4FDD\u7559 >100% \u7684 1.5", out.map((u) => u.category), ["\u4E19", "\u620A"]);
}
{
  const out = layoutSuggestionsOf([src("\u7532", "n", "d", 0.5), src("\u7532", "n", "d", 0.9)]);
  eq("B4 \u540C\u4E09\u6BB5\u8EAB\u4EFD\u53EA\u8BA4\u7B2C\u4E00\u4EFD", out.map((u) => u.util), [0.5]);
}
{
  const out = layoutSuggestionsOf([
    src("\u73AF\u4FDD\u677F\u6750", "9MM", "1220*2440*9", 0.49),
    src("\u73AF\u4FDD\u677F\u6750", "9MM", "1920*920*9", 0.61)
  ]);
  eq("B5 \u540C\u7C7B\u522B\u540C\u540D\u79F0\u3001\u63CF\u8FF0\u4E0D\u540C \u2192 \u4E24\u6761\u90FD\u7559", out.map((u) => u.desc), ["1220*2440*9", "1920*920*9"]);
}
{
  const other = { fromNodeId: "x", fromPort: "", sourceKind: "rows", identity: "r1", payload: {} };
  eq("B6 \u5FFD\u7565\u5176\u5B83\u6765\u6E90", layoutSuggestionsOf([other]), []);
}
{
  const op = suggestionToOp({ category: "\u73AF\u4FDD\u677F\u6750", name: "9MM", desc: "1220*2440*9", util: 0.49 });
  eq("C1 \u91C7\u7528\u540E\u662F\u666E\u901A setUtil", op.type, "setUtil");
  eq("C2 \u4E09\u6BB5\u9F50\u5168", [op.category, op.name, op.desc], ["\u73AF\u4FDD\u677F\u6750", "9MM", "1220*2440*9"]);
  ok("C3 \u6570\u503C\u4FDD\u7559", Math.abs(op.util - 0.49) < 1e-9);
  ok("C4 \u6CA1\u6709 fromLayout \u6807\u8BB0\uFF08\u4E0D\u518D\u6709\u81EA\u52A8\u6761\u76EE\uFF09", !("fromLayout" in op));
}
{
  const op = suggestionToOp({ category: "\u73AF\u4FDD\u677F\u6750", name: "", desc: "", util: 0.49 });
  ok("C5 \u7A7A\u540D\u79F0/\u7A7A\u63CF\u8FF0\u4E0D\u843D\u5B57\u6BB5", op.name === void 0 && op.desc === void 0, op);
}
{
  const a = { type: "setUtil", category: "\u73AF\u4FDD\u677F\u6750", name: "9MM", desc: "1220*2440*9", util: 0.49 };
  const b = { type: "setUtil", category: "\u73AF\u4FDD\u677F\u6750", name: "9MM", desc: "1920*920*9", util: 0.61 };
  const c = { type: "setUtil", category: "\u73AF\u4FDD\u677F\u6750", name: "9MM", desc: "1220*2440*9", util: 0.55 };
  ok("D1 \u63CF\u8FF0\u4E0D\u540C \u2192 \u952E\u4E0D\u540C\uFF08\u4E24\u4E2A\u6876\u4E92\u4E0D\u8986\u76D6\uFF09", opKey(a) !== opKey(b));
  ok("D2 \u4E09\u6BB5\u76F8\u540C \u2192 \u952E\u76F8\u540C\uFF08\u53EF\u539F\u4F4D\u8986\u76D6\uFF09", opKey(a) === opKey(c));
}
{
  const op = { type: "setUtil", category: "\u73AF\u4FDD\u677F\u6750", name: "9MM", desc: "1220*2440*9", util: 0.49 };
  const label = transformLabel(op);
  ok("E1 \u80F6\u56CA\u663E\u793A\u7C7B\u522B", label.includes("\u73AF\u4FDD\u677F\u6750"), label);
  ok("E2 \u80F6\u56CA\u663E\u793A\u540D\u79F0", label.includes("9MM"), label);
  ok("E3 \u80F6\u56CA\u663E\u793A\u63CF\u8FF0", label.includes("1220*2440*9"), label);
  ok("E4 \u80F6\u56CA\u5E26\u767E\u5206\u6BD4", label.includes("49%"), label);
}
{
  const HEAD = ["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"];
  const mk = (c) => {
    const o = c.slice();
    while (o.length < 12) o.push("");
    return o;
  };
  const table = [
    HEAD,
    mk(["\u73AF\u4FDD\u677F\u6750", "9MM", "\u4FA7\u677F", "95*66", "1", "", "", "(1220*2440)", "0.92", "10"]),
    mk(["\u73AF\u4FDD\u677F\u6750", "9MM", "\u5E95\u677F", "80*50", "1", "", "", "(1920*920)", "0.92", "10"])
  ];
  const withDesc = applyTransforms(table, [
    { type: "setUtil", category: "\u73AF\u4FDD\u677F\u6750", name: "9MM", desc: "1220*2440*9", util: 0.5 }
  ]);
  eq("F1 \u53EA\u6539\u63CF\u8FF0\u5BF9\u5F97\u4E0A\u7684\u90A3\u4E00\u884C", withDesc[1][8], "0.5");
  eq("F2 \u53E6\u4E00\u6876\u4E0D\u52A8", withDesc[2][8], "0.92");
  const withoutDesc = applyTransforms(table, [{ type: "setUtil", category: "\u73AF\u4FDD\u677F\u6750", name: "9MM", util: 0.7 }]);
  eq("F3 \u4E0D\u5E26\u63CF\u8FF0 = \u4E0D\u9650\u5B9A\uFF08\u4E24\u884C\u90FD\u6539\uFF0C\u517C\u5BB9\u624B\u5DE5\u6574\u7C7B\u522B\uFF09", [withoutDesc[1][8], withoutDesc[2][8]], ["0.7", "0.7"]);
}
console.log(`
[\u53D8\u6362\xB7\u6392\u7248\u5229\u7528\u7387] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
