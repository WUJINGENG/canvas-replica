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
var round2 = (n) => Math.round(n * 100) / 100;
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
  const src = Array.isArray(list) ? list : [];
  if (src.length < 2) return src.slice();
  const mids = src.filter((s) => specRank(s) === 1);
  if (mids.length) {
    const others = sortLeftRight(src.filter((s) => specRank(s) !== 1));
    const p = Math.floor(others.length / 2);
    return [...others.slice(0, p), ...mids, ...others.slice(p)];
  }
  return sortLeftRight(src);
}
function expandSpecList(list, spec, factor, overrideSpecs) {
  const src = Array.isArray(list) ? list.slice() : [];
  const idx = src.indexOf(spec);
  if (idx < 0) return { list: src, matched: false, changed: false };
  const before = src.join("");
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
  const rest = src.filter((_, i) => i !== idx);
  const merged = [...rest.slice(0, idx), ...insertion, ...rest.slice(idx)];
  const next = sortSpecs(merged);
  return { list: next, matched: true, changed: next.join("") !== before };
}
function removeSpecFrom(list, spec) {
  const src = Array.isArray(list) ? list : [];
  const next = src.filter((s) => s !== spec);
  return { list: sortSpecs(next), matched: next.length !== src.length };
}
function estimateSegmentLength(productSize, specCount) {
  const m = String(productSize || "").match(/(\d+(?:\.\d+)?)/);
  if (!m) return "";
  const total = parseFloat(m[1]);
  const n = Number(specCount) > 0 ? Number(specCount) : 1;
  return round2(total / n);
}
function buildSpecLabel(productSize, productSpec) {
  const sizeText = String(productSize || "").trim();
  const specText = String(productSpec || "").trim();
  let meters = "";
  const mm = sizeText.match(/([0-9]+(?:[.][0-9]+)?)/);
  if (mm) {
    const n = parseFloat(mm[0]);
    const val = n >= 100 ? n / 100 : n;
    meters = `${Math.round(val * 100) / 100}\u7C73`;
  }
  if (!meters) return specText;
  return specText && specText !== "\u5168\u5957" ? `${meters}(${specText})` : meters;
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
function applyReviewTransforms(reviewData, transforms) {
  if (!reviewData) return reviewData;
  const out = { ...reviewData };
  let specList = splitSpecs(reviewData.productSpec);
  let deltaTotal = 0;
  for (const t of transforms ?? []) {
    if (!t) continue;
    if (t.type === "deleteSpec" && t.spec) {
      const r = removeSpecFrom(specList, t.spec);
      if (!r.matched) continue;
      specList = r.list;
      const seg = Number(t.segmentLength);
      if (Number.isFinite(seg) && seg) deltaTotal -= seg;
    } else if (t.type === "multiplySpec" && t.spec) {
      const r = expandSpecList(specList, t.spec, t.factor, t.overrideSpecs);
      if (!r.matched || !r.changed) continue;
      specList = r.list;
      const seg = Number(t.segmentLength);
      if (Number.isFinite(seg) && seg) deltaTotal += seg;
    } else if ((t.type === "adjustSize" || t.type === "adjustSizeBySpec") && t.delta) {
      const n = t.spec ? 1 : specList.length || 1;
      deltaTotal += t.delta * n;
    }
  }
  out.productSpec = specList.join("+");
  const sizeText = String(reviewData.productSize || "").trim();
  const sizeMatch = sizeText.match(/(\d+(?:\.\d+)?)/);
  if (sizeMatch && deltaTotal !== 0) {
    const newLen = parseFloat(sizeMatch[1]) + deltaTotal;
    out.productSize = sizeText.replace(sizeMatch[1], String(round2(Math.max(0, newLen))));
  }
  return out;
}

// scripts/assert-transform.ts
var pass = 0;
var fail = 0;
var ok = (name, cond, extra) => {
  if (cond) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${name}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var eq = (name, actual, expect) => {
  ok(name, JSON.stringify(actual) === JSON.stringify(expect), { actual, expect });
};
var mkRow = (o) => {
  const r = new Array(REVIEW_HEADERS.length).fill("");
  r[COL.category] = o.category ?? "";
  r[COL.name] = o.name ?? "";
  r[COL.subPart] = o.subPart ?? "";
  r[COL.size] = o.size ?? "";
  r[COL.qty] = o.qty ?? "";
  r[COL.board] = o.board ?? "";
  r[COL.portions] = o.portions ?? "";
  r[COL.remark] = o.remark ?? "";
  r[COL.utilization] = o.utilization ?? "";
  r[COL.unitPrice] = o.unitPrice ?? "";
  r[COL.split] = o.split ?? "";
  r[COL.process] = o.process ?? "";
  return r;
};
var table1 = (rows) => [REVIEW_HEADERS.slice(), ...rows];
var body = (t) => t.slice(1);
eq("A1 \u9017\u53F7\u5207\u5206", splitSpecs("\u5DE6\u5355\uFF0C\u53F3\u53CC"), ["\u5DE6\u5355", "\u53F3\u53CC"]);
eq("A2 \u52A0\u53F7\u5207\u5206", splitSpecs("\u5DE6\u5355+\u53F3\u53CC"), ["\u5DE6\u5355", "\u53F3\u53CC"]);
eq("A3 \u987F\u53F7\u5207\u5206", splitSpecs("\u5DE6\u5355\u3001\u53F3\u53CC"), ["\u5DE6\u5355", "\u53F3\u53CC"]);
eq("A4 \u534A\u89D2\u9017\u53F7", splitSpecs("\u5DE6\u5355,\u53F3\u53CC"), ["\u5DE6\u5355", "\u53F3\u53CC"]);
eq("A5 \u4E0D\u53BB\u91CD", splitSpecs("\u4E2D\u5355\uFF0C\u4E2D\u5355"), ["\u4E2D\u5355", "\u4E2D\u5355"]);
eq("A6 \u53BB\u5185\u90E8\u7A7A\u683C", splitSpecs("\u5DE6 \u5355"), ["\u5DE6\u5355"]);
eq("A7 \u7A7A\u503C", splitSpecs(""), []);
eq("A8 \u5DE6\u4E2D\u53F3\u6392\u5E8F", sortSpecs(["\u53F3\u53CC", "\u4E2D\u5355", "\u5DE6\u5355"]), ["\u5DE6\u5355", "\u4E2D\u5355", "\u53F3\u53CC"]);
eq("A9 \u4E2D\u5C45\u4E2D\uFF082 \u5176\u4F59\uFF09", sortSpecs(["\u53F3\u53CC", "\u4E2D\u5355", "\u5DE6\u5355"]), ["\u5DE6\u5355", "\u4E2D\u5355", "\u53F3\u53CC"]);
eq("A10 \u65E0\u4E2D\u53EA\u6362\u5DE6\u53F3\uFF08\u5927\u5EA7\u539F\u4F4D\uFF09", sortSpecs(["\u5927\u5EA7", "\u53F3\u53CC", "\u5DE6\u5355"]), ["\u5927\u5EA7", "\u5DE6\u5355", "\u53F3\u53CC"]);
eq("A11 \u5355\u4E2A\u4E0D\u53D8", sortSpecs(["\u5DE6\u5355"]), ["\u5DE6\u5355"]);
{
  const r = expandSpecList(["\u53F3\u53CC"], "\u53F3\u53CC", 2);
  eq("B1 \u53F3\u53CC \xD72 \u2192 \u5DE6\u53CC+\u53F3\u53CC\uFF08\u5DE6\u5728\u524D\uFF09", r.list, ["\u5DE6\u53CC", "\u53F3\u53CC"]);
  ok("B2 changed=true", r.changed && r.matched);
}
{
  const r = expandSpecList(["\u5DE6\u5355"], "\u5DE6\u5355", 2);
  eq("B3 \u5DE6\u5355 \xD72 \u2192 \u5DE6\u5355+\u53F3\u5355", r.list, ["\u5DE6\u5355", "\u53F3\u5355"]);
}
{
  const r = expandSpecList(["\u4E2D\u5355"], "\u4E2D\u5355", 3);
  eq("B4 \u4E2D\u5355 \xD73 \u2192 \u91CD\u590D\u4E09\u6B21", r.list, ["\u4E2D\u5355", "\u4E2D\u5355", "\u4E2D\u5355"]);
}
{
  const r = expandSpecList(["\u5DE6\u5355"], "\u53F3\u5355", 2);
  ok("B5 \u89C4\u683C\u4E0D\u5728\u5217\u8868 \u2192 matched=false", r.matched === false && r.changed === false);
}
{
  const r = expandSpecList(["\u5DE6\u5355"], "\u5DE6\u5355", 1);
  ok("B6 factor=1 \u2192 changed=false", r.matched === true && r.changed === false);
}
{
  const r = expandSpecList(["\u53F3\u53CC"], "\u53F3\u53CC", 2, ["\u5DE6\u53CC", "\u53F3\u53CC", "\u5927\u5EA7"]);
  eq("B7 overrideSpecs \u9879\u6570\u8BF4\u4E86\u7B97", r.list.length, 3);
}
{
  const r = removeSpecFrom(["\u5DE6\u5355", "\u4E2D\u5355", "\u53F3\u5355"], "\u4E2D\u5355");
  eq("C1 \u5220\u4E2D\u5355", r.list, ["\u5DE6\u5355", "\u53F3\u5355"]);
  ok("C2 matched", r.matched);
}
{
  const r = removeSpecFrom(["\u4E2D\u5355", "\u4E2D\u5355"], "\u4E2D\u5355");
  eq("C3 \u91CD\u590D\u9879\u5168\u5220", r.list, []);
}
{
  const r = removeSpecFrom(["\u5DE6\u5355"], "\u53F3\u5355");
  ok("C4 \u4E0D\u5B58\u5728 \u2192 matched=false", r.matched === false);
}
eq("D1 315 \xF7 3 = 105", estimateSegmentLength("315*104*87", 3), 105);
eq("D2 \u65E0\u6570\u5B57 \u2192 \u7A7A\u4E32", estimateSegmentLength("\u65E0\u5C3A\u5BF8", 3), "");
eq("D3 \u89C4\u683C\u6570 0 \u5F53 1", estimateSegmentLength("300", 0), 300);
eq("E1 316 \u2192 3.16\u7C73(\u5EA7\u578B)", buildSpecLabel("316*104*87", "\u5DE6\u5355+\u53F3\u5355"), "3.16\u7C73(\u5DE6\u5355+\u53F3\u5355)");
eq("E2 \u5DF2\u662F\u7C73\u6570", buildSpecLabel("3.2*1.04", "\u5DE6\u5355"), "3.2\u7C73(\u5DE6\u5355)");
eq("E3 \u5168\u5957\u4E0D\u5199\u51FA", buildSpecLabel("316", "\u5168\u5957"), "3.16\u7C73");
eq("E4 \u65E0\u5C3A\u5BF8\u53EA\u56DE\u89C4\u683C", buildSpecLabel("", "\u5DE6\u5355"), "\u5DE6\u5355");
eq("E5 joinLenBase \u6709\u57FA\u51C6", joinLenBase(237.5, 250), "237.5#250");
eq("E6 joinLenBase \u65E0\u57FA\u51C6", joinLenBase(237.5, 0), "237.5");
{
  const t = table1([
    mkRow({ category: "\u5939\u677F", qty: "3", split: "\u5DE6\u5355\uFF0C\u53F3\u53CC" })
  ]);
  const out = body(applyTransforms(t, [{ type: "deleteSpec", spec: "\u5DE6\u5355" }]));
  eq("F1 \u5220\u89C4\u683C\u540E\u62C6\u5206", out[0][COL.split], "\u53F3\u53CC");
  eq("F2 \u5220\u89C4\u683C\u540E\u6570\u91CF = 3\xD71/2 = 1.5", out[0][COL.qty], "1.5");
}
{
  const t = table1([mkRow({ category: "\u5939\u677F", qty: "1", split: "\u5DE6\u5355" })]);
  const out = applyTransforms(t, [{ type: "deleteSpec", spec: "\u5DE6\u5355" }]);
  eq("F3 \u65E0\u5269\u4F59\u89C4\u683C \u2192 \u5220\u884C", out.length, 1);
}
{
  const t = table1([mkRow({ category: "\u5939\u677F", qty: "1.5", split: "\u53F3\u53CC" })]);
  const out = body(applyTransforms(t, [{ type: "multiplySpec", spec: "\u53F3\u53CC", factor: 2 }]));
  eq("F4 \xD72 \u540E\u62C6\u5206", out[0][COL.split], "\u5DE6\u53CC\uFF0C\u53F3\u53CC");
  eq("F5 \xD72 \u540E\u6570\u91CF = 1.5\xF71\xD72 = 3", out[0][COL.qty], "3");
}
{
  const t = table1([
    mkRow({ category: "\u5939\u677F", subPart: "\u5EA7\u67B6", qty: "1", split: "\u5DE6\u5355" }),
    mkRow({ category: "\u5939\u677F", subPart: "\u624B\u67B6", qty: "1", split: "\u5DE6\u5355" }),
    mkRow({ category: "\u87BA\u4E1D", subPart: "\u624B\u67B6", qty: "1", split: "\u5168\u5957" })
  ]);
  const out = body(applyTransforms(t, [{ type: "filterPart", part: "\u5EA7\u67B6" }]));
  eq("F6 \u53EA\u5269\u5EA7\u67B6 + \u5168\u5957\u884C", out.length, 2);
  ok("F7 \u5168\u5957\u884C\u4FDD\u7559", out.some((r) => r[COL.split] === "\u5168\u5957"));
  eq("F8 \u90E8\u4EF6\u5206\u7C7B", classifyPart("\u53F3\u6276\u624B"), "\u624B\u67B6");
  eq("F9 \u90E8\u4EF6\u5206\u7C7B \u5E8A\u5934", classifyPart("\u5E8A\u5934\u5C4F"), "\u5C4F\u67B6");
}
{
  const t = table1([
    mkRow({ category: "\u5145\u5305\u68C9", size: "2.1", qty: "1", board: "83", portions: "2", split: "\u5DE6\u5355" })
  ]);
  const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
  const m = String(out[0][COL.size]).match(/^([\d.]+)#([\d.]+)$/);
  ok("F10 \u5145\u5305\u68C9\u6BD4\u4F8B\u7F29\u653E 2.1\xF783\xD7(83\u22125)\u22481.973", !!m && Math.abs(parseFloat(m[1]) - 1.973) < 1e-3, out[0][COL.size]);
  ok("F10b \u57FA\u51C6\u957F = \u539F\u957F 2.1", !!m && m[2] === "2.1", out[0][COL.size]);
}
{
  const t = table1([
    mkRow({ category: "\u9489\u67B6\u67AA\u9489", size: "250", qty: "1", board: "200", portions: "1", split: "\u5DE6\u5355" })
  ]);
  const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
  eq("F11 \u9489\u67B6\u67AA\u9489 250\xF7200\xD7190=237.5", out[0][COL.size], "237.5#250");
}
{
  const t = table1([
    mkRow({ category: "\u5939\u677F", size: "300*104", qty: "1", board: "200", portions: "1", split: "\u5DE6\u5355" })
  ]);
  const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
  eq("F12 \u5939\u677F\u7EBF\u6027 300\u221210=290", out[0][COL.size], "290*104");
}
{
  const t = table1([
    mkRow({ category: "\u5939\u677F", size: "300", qty: "1", board: "G", split: "\u5DE6\u5355" }),
    mkRow({ category: "\u5939\u677F", size: "300", qty: "1", board: "", split: "\u5DE6\u5355" })
  ]);
  const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
  eq("F13 \u5305\u677F G \u4E0D\u6539", out[0][COL.size], "300");
  eq("F14 \u5305\u677F\u7A7A\u4E0D\u6539", out[1][COL.size], "300");
}
{
  const t = table1([
    mkRow({ category: "\u9489\u67B6\u67AA\u9489", size: "250", qty: "1", board: "200", portions: "1", split: "\u5DE6\u5355" })
  ]);
  const out = body(applyTransforms(t, [
    { type: "adjustSize", delta: -10 },
    { type: "adjustSize", delta: -10 }
  ]));
  eq("F15 \u4E8C\u6B21\u53D8\u6362 = 225.625#250", out[0][COL.size], "225.625#250");
}
{
  const t = table1([
    mkRow({ category: "\u5939\u677F", name: "A", unitPrice: "10", split: "\u5DE6\u5355" }),
    mkRow({ category: "\u5939\u677F", name: "B", unitPrice: "20", split: "\u5DE6\u5355" }),
    mkRow({ category: "\u6728\u65B9", name: "C", unitPrice: "30", split: "\u5DE6\u5355" })
  ]);
  const out1 = body(applyTransforms(t, [{ type: "setPrice", category: "\u5939\u677F", price: 5 }]));
  eq("F16 \u7C7B\u522B\u5339\u914D\u5168\u6539", [out1[0][COL.unitPrice], out1[1][COL.unitPrice], out1[2][COL.unitPrice]], ["5", "5", "30"]);
  const out2 = body(applyTransforms(t, [{ type: "setPrice", category: "\u5939\u677F", name: "B", price: 7 }]));
  eq("F17 \u540D\u79F0\u9650\u5B9A\u53EA\u6539 B", [out2[0][COL.unitPrice], out2[1][COL.unitPrice]], ["10", "7"]);
}
{
  const t = table1([
    mkRow({ category: "\u6D77\u7EF5", utilization: "0.8", split: "\u5DE6\u5355" }),
    mkRow({ category: "\u5939\u677F", utilization: "0.9", split: "\u5DE6\u5355" })
  ]);
  const out = body(applyTransforms(t, [{ type: "setUtil", category: "\u6D77\u7EF5", util: 0.85 }]));
  eq("F18 \u5229\u7528\u7387\u6539 0.85", out[0][COL.utilization], "0.85");
  eq("F19 \u5176\u4ED6\u7C7B\u522B\u4E0D\u52A8", out[1][COL.utilization], "0.9");
}
{
  const t = table1([mkRow({ category: "\u5939\u677F", unitPrice: "10", split: "\u5DE6\u5355" })]);
  const out = applyTransforms(t, [{ type: "setPrice", category: "", price: 5 }]);
  ok("F20 \u7C7B\u522B\u7A7A \u2192 \u539F\u6837", JSON.stringify(out) === JSON.stringify(t));
}
{
  const short = ["\u5939\u677F", "A"];
  const t = [REVIEW_HEADERS.slice(), short];
  const out = applyTransforms(t, [{ type: "adjustSize", delta: -10 }]);
  eq("F21 \u5217\u6570<10 \u7684\u884C\u539F\u6837\u4FDD\u7559", out, t);
}
{
  const r = applyReviewTransforms({ productSpec: "\u5DE6\u5355+\u4E2D\u5355+\u53F3\u5355", productSize: "315*104*87" }, [
    { type: "deleteSpec", spec: "\u4E2D\u5355", segmentLength: 105 }
  ]);
  eq("G1 \u5220\u89C4\u683C\u540E productSpec", r?.productSpec, "\u5DE6\u5355+\u53F3\u5355");
  eq("G2 \u5C3A\u5BF8\u51CF\u4E00\u6BB5 315\u2212105=210", r?.productSize, "210*104*87");
}
{
  const r = applyReviewTransforms({ productSpec: "\u5DE6\u5355", productSize: "300" }, [
    { type: "adjustSize", delta: 10 }
  ]);
  eq("G3 \u5168\u90E8\u89C4\u683C\u52A0 10\uFF081 \u4E2A\u89C4\u683C \u2192 +10\uFF09", r?.productSize, "310");
}
{
  const r = applyReviewTransforms({ productSpec: "\u5DE6\u5355+\u53F3\u5355", productSize: "300" }, [
    { type: "adjustSize", delta: 10 }
  ]);
  eq("G4 \u4E24\u4E2A\u89C4\u683C\u5404\u52A0 10 \u2192 +20", r?.productSize, "320");
}
{
  const r = applyReviewTransforms({ productSpec: "\u5DE6\u5355", productSize: "300" }, [
    { type: "adjustSize", delta: 10, spec: "\u5DE6\u5355" }
  ]);
  eq("G5 \u6307\u5B9A\u89C4\u683C \u2192 \u53EA +10", r?.productSize, "310");
}
{
  const r = applyReviewTransforms({ productSpec: "\u5DE6\u5355", productSize: "300" }, [
    { type: "multiplySpec", spec: "\u5DE6\u5355", factor: 2, segmentLength: 150 }
  ]);
  eq("G6 \xD7N \u52A0\u4E00\u6BB5\u957F", r?.productSize, "450");
}
{
  const r = applyReviewTransforms({ productSpec: "\u5DE6\u5355", productSize: "W300*D100" }, [
    { type: "adjustSize", delta: -50 }
  ]);
  eq("G7 \u6570\u5B57\u4E0D\u5728\u5F00\u5934\u4E5F\u80FD\u7B97", r?.productSize, "W250*D100");
}
{
  const r = applyReviewTransforms({ productSpec: "\u5DE6\u5355", productSize: "300" }, [
    { type: "adjustSize", delta: -500 }
  ]);
  eq("G8 \u94B3\u5236\u4E0D\u5C0F\u4E8E 0", r?.productSize, "0");
}
{
  const r1 = applyReviewTransforms({ productSpec: "\u5DE6\u5355+\u53F3\u5355", productSize: "300" }, [
    { type: "adjustSize", delta: 10 },
    { type: "deleteSpec", spec: "\u53F3\u5355" }
  ]);
  const r2 = applyReviewTransforms({ productSpec: "\u5DE6\u5355+\u53F3\u5355", productSize: "300" }, [
    { type: "deleteSpec", spec: "\u53F3\u5355" },
    { type: "adjustSize", delta: 10 }
  ]);
  eq("H1 \u5148\u52A0\u51CF\u540E\u5220 \u2192 320", r1?.productSize, "320");
  eq("H2 \u5148\u5220\u540E\u52A0\u51CF \u2192 310", r2?.productSize, "310");
  ok("H3 \u4E24\u79CD\u987A\u5E8F\u7ED3\u679C\u4E0D\u540C\uFF08\u8BC1\u660E\u6309\u987A\u5E8F\u6267\u884C\uFF09", r1?.productSize !== r2?.productSize);
}
ok("I1 \u6BD4\u4F8B\u7F29\u653E\u540D\u5355 10 \u7C7B", PROP_SCALE_CATEGORIES.size === 10, PROP_SCALE_CATEGORIES.size);
ok("I2 \u542B\u5F39\u7C27", PROP_SCALE_CATEGORIES.has("\u5F39\u7C27"));
ok("I3 \u4E0D\u542B\u5939\u677F", !PROP_SCALE_CATEGORIES.has("\u5939\u677F"));
console.log(`
[\u53D8\u6362\u7B97\u6CD5\u5C42] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
