// scripts/assert-transform-controls.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/types.ts
function businessOf(node) {
  const params = node.params;
  const biz = params?.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  const data = biz;
  return typeof data.role === "string" && data.role ? data : null;
}
function withBusiness(node, patch) {
  const params = node.params ?? {};
  assertNoLegacyBusinessKeys(params, "withBusiness");
  const prev = businessOf(node) ?? {};
  const next = { ...prev, ...patch };
  const cleanParams = { ...params, business: next };
  for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];
  return {
    ...node,
    params: cleanParams,
    updatedAt: Date.now()
  };
}
var LEGACY_BUSINESS_KEYS = ["businessRole", "businessAttachment", "businessDxf", "businessReviewRows"];
function assertNoLegacyBusinessKeys(params, where) {
  if (!params) return;
  for (const k of LEGACY_BUSINESS_KEYS) {
    if (k in params) {
      throw new Error(
        `[\u4E1A\u52A1\u5951\u7EA6] ${where} \u5F80 params \u4E0A\u5199\u4E86\u65E7\u5B57\u6BB5 "${k}"\u3002\u4E1A\u52A1\u6570\u636E\u5FC5\u987B\u5199\u5728 params.business \u91CC\uFF08\u7528 withBusiness\uFF09\uFF0C\u65E7\u5B57\u6BB5\u4E0D\u4F1A\u88AB\u4EFB\u4F55\u8BFB\u53D6\u65B9\u8BFB\u5230\u3002`
      );
    }
  }
}

// src/app/editor/business/transform/transformParams.ts
var TRANSFORM_ROLE = "transform";
function withTransform(node, patch) {
  return withBusiness(node, { role: TRANSFORM_ROLE, ...patch });
}
function transformOpsOf(node) {
  const data = businessOf(node);
  const ops = data?.transform?.ops;
  return Array.isArray(ops) ? ops : [];
}
function setTransformOps(node, ops) {
  return withTransform(node, {
    transform: { ops: ops.slice(), at: Date.now() }
  });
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

// scripts/assert-transform-controls.ts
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
{
  const src = readFileSync("src/app/editor/business/transform/transformControls.tsx", "utf8");
  ok("A1 \u5BFC\u51FA TransformControls", /export function TransformControls/.test(src));
  const count = (re) => (src.match(re) ?? []).length;
  ok("A2 \u6709 danger \u8BED\u4E49\u6309\u94AE\uFF08\u5220\u89C4\u683C / \u2212\u5C3A\u5BF8\uFF09", count(/transform-btn danger/g) >= 2, count(/transform-btn danger/g));
  ok("A3 \u6709 accent \u8BED\u4E49\u6309\u94AE\uFF08\xD7N / +\u5C3A\u5BF8\uFF09", count(/transform-btn accent/g) >= 2, count(/transform-btn accent/g));
  ok("A4 \u6709 warn \u8BED\u4E49\u6309\u94AE\uFF08\u53EA\u7559\u90E8\u4EF6\uFF09", count(/transform-btn warn/g) >= 1, count(/transform-btn warn/g));
  ok("A5 \u5C3A\u5BF8 \xB1 \u662F\u65B9\u5F62\u6210\u5BF9\u6309\u94AE", count(/transform-btn (danger|accent) sq/g) === 2, count(/transform-btn (danger|accent) sq/g));
  ok("A6 \u516D\u7EC4\u6309\u94AE\u6587\u6848\u9F50\u5168", ["\u5220\u89C4\u683C", "\xD7{factor}", "\u53EA\u7559", "\u6539\u4EF7", "\u6539\u7387"].every((t) => src.includes(t)));
  ok("A7 \u6539\u4EF7/\u6539\u7387\u662F\u8F93\u5165\u6846\u5F62\u5F0F", /placeholder="单价"/.test(src) && /placeholder="利用率%"/.test(src));
  ok("A8 \u63A7\u4EF6\u4EE3\u7801\u65E0\u786C\u7F16\u7801\u8272\u503C", !/#[0-9a-fA-F]{6}\b/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")));
}
var mk = () => ({ id: "n1", nodeType: "infinite-canvas.transform", params: { business: { role: "transform" } } });
var OPS = [
  { type: "deleteSpec", spec: "\u53F3\u5355" },
  { type: "multiplySpec", spec: "\u5DE6\u5355", factor: 2 },
  { type: "filterPart", part: "\u624B\u67B6" },
  { type: "adjustSize", delta: -10 },
  { type: "setPrice", category: "\u6728\u65B9", price: 8.5 },
  { type: "setUtil", category: "\u6D77\u7EF5", util: 0.85 }
];
{
  for (const op of OPS) {
    const n = setTransformOps(mk(), [op]);
    eq(`B ${op.type} \u80FD\u5B58\u80FD\u8BFB`, transformOpsOf(n), [op]);
  }
}
{
  const n = setTransformOps(mk(), OPS);
  eq("C1 6 \u6761\u5168\u5B58\u4E0B", transformOpsOf(n).length, 6);
  eq("C2 \u987A\u5E8F\u4FDD\u6301", transformOpsOf(n).map((o) => o.type), OPS.map((o) => o.type));
}
{
  const HEAD = ["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"];
  const mkRow = (c) => {
    const o = c.slice();
    while (o.length < 12) o.push("");
    return o;
  };
  const table = [
    HEAD,
    mkRow(["\u73AF\u4FDD\u677F\u6750", "9MM", "\u624B\u67B6\u4FA7\u677F", "100*50", "1", "", "", "", "0.92", "10", "\u5DE6\u5355\uFF0C\u53F3\u5355"]),
    mkRow(["\u6D77\u7EF5", "25D", "\u5750\u57AB", "50*50", "1", "", "", "", "0.85", "30", ""])
  ];
  const n = setTransformOps(mk(), [
    { type: "setPrice", category: "\u6D77\u7EF5", price: 99 },
    { type: "setUtil", category: "\u73AF\u4FDD\u677F\u6750", util: 0.5 }
  ]);
  const out = applyTransforms(table, transformOpsOf(n));
  eq("D1 setPrice \u751F\u6548", out.find((r) => r[0] === "\u6D77\u7EF5")?.[9], "99");
  eq("D2 setUtil \u751F\u6548", out.find((r) => r[0] === "\u73AF\u4FDD\u677F\u6750")?.[8], "0.5");
  eq("D3 \u884C\u6570\u4E0D\u53D8", out.length, 3);
}
{
  const n = setTransformOps(mk(), OPS);
  const list = [...transformOpsOf(n)];
  list.splice(1, 1);
  const after = setTransformOps(n, list);
  eq("E1 \u5220\u4E00\u6761\u540E\u5269 5 \u6761", transformOpsOf(after).length, 5);
  eq("E2 \u5220\u6389\u7684\u662F\u7B2C 2 \u6761\uFF08multiplySpec\uFF09", transformOpsOf(after).map((o) => o.type), [
    "deleteSpec",
    "filterPart",
    "adjustSize",
    "setPrice",
    "setUtil"
  ]);
}
{
  const src = readFileSync("src/app/editor/business/transform/transformControls.tsx", "utf8");
  const CSS = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const ruleBody = (needle) => {
    const i = CSS.indexOf(needle);
    if (i < 0) return "";
    const open = CSS.indexOf("{", i);
    const close = CSS.indexOf("}", open);
    return CSS.slice(open + 1, close).replace(/\s+/g, " ");
  };
  ok(
    "F1 \u5C3A\u5BF8\u7EC4\u6709\u6B65\u957F\u8F93\u5165\u6846",
    /const \[sizeStep, setSizeStep\] = useState\("10"\)/.test(src) && /value=\{sizeStep\}/.test(src)
  );
  ok(
    "F2 \u2212 / + \u7528\u6B65\u957F\u53D8\u91CF\uFF0C\u4E0D\u518D\u5199\u6B7B 10",
    /delta: -sizeStepNum/.test(src) && /delta: sizeStepNum/.test(src) && !/delta: -10 \}/.test(src) && !/delta: 10 \}/.test(src)
  );
  ok(
    "F3 \u6B65\u957F\u53D6\u7EDD\u5BF9\u503C\u5E76\u8D70 round2 \u5355\u70B9\u5B9E\u73B0",
    /round2\(Math\.abs\(Number\(sizeStep\)\)\)/.test(src) && /import \{ splitSpecs, round2 \}/.test(src)
  );
  ok(
    "F4 \u6B65\u957F\u65E0\u6548\u65F6\u4E24\u4E2A\u6309\u94AE\u90FD\u7981\u7528",
    (src.match(/disabled=\{disabled \|\| !sizeStepOk\}/g) || []).length === 2
  );
  const wrong = [];
  for (const k of ["accent", "danger", "warn"]) {
    const b = ruleBody(`.transform-btn.${k}:hover:not(:disabled)`);
    if (!b.includes(`var(--${k})`) || !b.includes("color-mix") || b.includes("param-hover")) wrong.push(k);
  }
  ok("F5 \u8BED\u4E49\u6309\u94AE hover = \u8BED\u4E49\u4EE4\u724C\u6DE1\u5E95\uFF08\u9879\u76EE\u5199\u6CD5\uFF09", wrong.length === 0, wrong);
  const decOp = { type: "adjustSize", delta: 7.5 };
  const n = setTransformOps(mk(), [decOp]);
  eq("F6 \u5C0F\u6570\u6B65\u957F\u80FD\u5B58\u80FD\u8BFB", transformOpsOf(n), [decOp]);
}
console.log(`
[\u53D8\u6362\u63A7\u4EF6] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
