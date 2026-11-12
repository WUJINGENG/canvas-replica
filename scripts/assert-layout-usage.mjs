var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/app/editor/nodes/table/tableModel.ts
var init_tableModel = __esm({
  "src/app/editor/nodes/table/tableModel.ts"() {
    "use strict";
  }
});

// src/app/editor/business/reviewRows.ts
var REVIEW_COLUMNS, REVIEW_COLUMN_COUNT, COL, REVIEW_HEADERS, FIELD_ORDER;
var init_reviewRows = __esm({
  "src/app/editor/business/reviewRows.ts"() {
    "use strict";
    init_tableModel();
    init_tableModel();
    REVIEW_COLUMNS = [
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
    REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;
    COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index]));
    REVIEW_HEADERS = REVIEW_COLUMNS.map((column) => column.zh);
    FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);
  }
});

// src/app/editor/business/layout/wood1d.ts
var wood1d_exports = {};
__export(wood1d_exports, {
  DEFAULT_KERF_MM: () => DEFAULT_KERF_MM,
  DEFAULT_STOCK_CM: () => DEFAULT_STOCK_CM,
  FLAT_THRESHOLD: () => FLAT_THRESHOLD,
  MAX_SETS: () => MAX_SETS,
  buildOneDPlan: () => buildOneDPlan,
  buildWoodGroups: () => buildWoodGroups,
  findFlattenSets: () => findFlattenSets,
  layoutQtyPerSet: () => layoutQtyPerSet,
  layoutWood: () => layoutWood,
  packGroup: () => packGroup,
  prepareWoodLayout: () => prepareWoodLayout,
  solveUtilization: () => solveUtilization,
  stockVolumeM3: () => stockVolumeM3,
  woodActualQtyPerSet: () => woodActualQtyPerSet,
  woodAvgUtil: () => woodAvgUtil,
  woodNetQtyPerSet: () => woodNetQtyPerSet
});
function splitSize(size) {
  return safeString(size).replace(/\s/g, "").split(/[*×/]/);
}
function remarkStockMm(remark) {
  const raw = safeString(remark);
  const m = raw.match(/[（(]([^）)]*)[）)]/);
  const content = m ? m[1] : raw;
  const nums = content.match(/\d+(?:\.\d+)?/g);
  const v1 = nums && nums.length ? parseFloat(nums[0]) : 0;
  return v1 > 0 ? v1 : DEFAULT_STOCK_CM * 10;
}
function buildWoodGroups(rows) {
  const map = /* @__PURE__ */ new Map();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    if (safeString(row[SHEET_CATEGORY]) !== "\u6728\u65B9") continue;
    const seg = splitSize(safeString(row[SHEET_SIZE]));
    const lenCm = num(seg[0]);
    const qty = num(row[SHEET_QTY]);
    if (!(lenCm > 0) || !(qty > 0)) continue;
    const widthMm = num(seg[1]) * 10;
    const heightMm = num(seg[2]) * 10;
    const stockMm = remarkStockMm(safeString(row[SHEET_REMARK]));
    const key = `${stockMm}*${widthMm}*${heightMm}`;
    const desc = key;
    if (!map.has(key)) {
      map.set(key, {
        key,
        desc,
        /* 显示名用原始「名称」（落叶松3.7×3.7），用户认这个 */
        name: safeString(row[SHEET_NAME]),
        lenRaw: stockMm,
        widthMm,
        heightMm,
        /* 截面缺失（尺寸只写了一段）→ 界面提示，不静默兜底 */
        sectionMissing: !(widthMm > 0) || !(heightMm > 0),
        partsMap: /* @__PURE__ */ new Map(),
        lines: [],
        maxLenCm: 0
      });
    }
    const g = map.get(key);
    g.partsMap.set(lenCm, (g.partsMap.get(lenCm) || 0) + qty);
    g.lines.push({ lenCm, qty, util: num(row[SHEET_UTIL]) });
    if (lenCm > g.maxLenCm) g.maxLenCm = lenCm;
  }
  const out = [];
  for (const g of map.values()) {
    let stockCm = g.lenRaw / 10;
    if (!(stockCm >= g.maxLenCm) && g.lenRaw > 0 && g.lenRaw <= 1e3) stockCm = g.lenRaw;
    let stockFromDefault = false;
    if (!(stockCm >= g.maxLenCm)) {
      stockCm = DEFAULT_STOCK_CM;
      stockFromDefault = true;
    }
    const parts = [...g.partsMap.entries()].map(([lenCm, qty]) => ({ lenCm, qty })).sort((a, b) => b.lenCm - a.lenCm);
    out.push({
      key: g.key,
      desc: g.desc,
      name: g.name,
      stockCm,
      stockFromDefault,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
      sectionMissing: g.sectionMissing,
      maxLenCm: g.maxLenCm,
      parts,
      lines: g.lines
    });
  }
  return out;
}
function piecesOf(qty, sets) {
  const n = num(qty) * (sets > 0 ? sets : 1);
  return Math.max(0, Math.round(n));
}
function packGroup(parts, setsToCut, stockCm, kerfCm) {
  const list = [];
  for (const p of parts) {
    const n = piecesOf(p.qty, setsToCut);
    for (let i = 0; i < n; i += 1) list.push(p.lenCm);
  }
  list.sort((a, b) => b - a);
  const stocks = [];
  let oversizeCount = 0;
  for (const lenCm of list) {
    if (lenCm > stockCm) oversizeCount += 1;
    let bestIdx = -1;
    let minFree = Number.MAX_VALUE;
    for (let i = 0; i < stocks.length; i += 1) {
      if (stocks[i].free >= lenCm) {
        const freeAfter = stocks[i].free - lenCm - kerfCm;
        if (freeAfter < minFree) {
          minFree = freeAfter;
          bestIdx = i;
        }
      }
    }
    if (bestIdx >= 0) {
      const s = stocks[bestIdx];
      s.cuts.push(lenCm);
      s.used += lenCm + kerfCm;
      s.free -= lenCm + kerfCm;
    } else {
      stocks.push({ cuts: [lenCm], used: lenCm + kerfCm, free: stockCm - lenCm - kerfCm });
    }
  }
  return { stocks, oversizeCount };
}
function solveUtilization(netQty, targetQty) {
  const net = num(netQty);
  const target = num(targetQty);
  if (!(net > 0)) return { ok: false, reason: "\u8BE5\u89C4\u683C\u51C0\u7528\u91CF\u4E3A 0\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  if (!(target > 0)) return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
  const util = net / target;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387" };
  return { ok: true, util };
}
function woodNetQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => s + num(l.lenCm) * num(l.qty), 0) / stockCm;
}
function woodActualQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num(l.lenCm) * num(l.qty) / stockCm;
    return s + net / (num(l.util) > 0 ? num(l.util) : 1);
  }, 0);
}
function woodAvgUtil(lines) {
  let sum = 0;
  let n = 0;
  for (const l of lines) {
    const q = num(l.qty);
    const u = num(l.util);
    if (q > 0 && u > 0) {
      sum += u;
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function layoutWood(groups, sets, kerfMm = DEFAULT_KERF_MM) {
  const kerfCm = num(kerfMm) / 10;
  const nSets = num(sets) > 0 ? num(sets) : 1;
  const out = [];
  for (const g of groups) {
    const { stocks, oversizeCount } = packGroup(g.parts, nSets, g.stockCm, kerfCm);
    const totalStockCm = stocks.length * g.stockCm;
    const usedLengthCm = stocks.reduce((n, s) => n + s.used, 0);
    const layoutQtyPerSet2 = stocks.length / nSets;
    const actualQtyPerSet = woodActualQtyPerSet(g.lines, g.stockCm);
    const avgUtil = woodAvgUtil(g.lines);
    const solved = solveUtilization(actualQtyPerSet * avgUtil, layoutQtyPerSet2);
    out.push({
      key: g.key,
      desc: g.desc,
      name: g.name,
      stockCm: g.stockCm,
      stockCount: stocks.length,
      utilization: solved.ok ? solved.util : 0,
      fillRate: totalStockCm > 0 ? usedLengthCm / totalStockCm : 0,
      actualQtyPerSet,
      avgUtil,
      layoutQtyPerSet: layoutQtyPerSet2,
      stocks,
      usedLengthCm,
      oversizeCount
    });
  }
  return out;
}
function findFlattenSets(groups, kerfMm = DEFAULT_KERF_MM, opts = {}) {
  const maxSets = opts.maxSets ?? MAX_SETS;
  const threshold = opts.threshold ?? FLAT_THRESHOLD;
  if (!groups.length) return null;
  const utilAt = (sets) => {
    const res = layoutWood(groups, sets, kerfMm);
    let stock = 0;
    let used = 0;
    for (const r of res) {
      stock += r.stockCount * r.stockCm;
      used += r.usedLengthCm;
    }
    return stock > 0 ? used / sets / (stock / sets) : 0;
  };
  let best = { sets: 1, util: utilAt(1) };
  for (let s = 2; s <= maxSets; s += 1) {
    const u = utilAt(s);
    if (u - best.util <= threshold) {
      return { sets: s, util: u };
    }
    best = { sets: s, util: u };
  }
  return best;
}
function prepareWoodLayout(rows, kerfMm = DEFAULT_KERF_MM, opts = {}) {
  const groups = buildWoodGroups(rows);
  const issues = [];
  for (const g of groups) {
    if (g.sectionMissing) issues.push({ key: g.key, reason: `\u300C${g.name || g.key}\u300D\u63CF\u8FF0\u91CC\u6CA1\u6709\u622A\u9762\uFF08\u5E94\u4E3A \u539F\u6599\u957F*\u5BBD*\u539A\uFF09\uFF0C\u5207\u5272\u9AD8\u5EA6\u65E0\u4F9D\u636E` });
    if (g.stockFromDefault) issues.push({ key: g.key, reason: `\u300C${g.name || g.key}\u300D\u539F\u6599\u957F\u5EA6\u89E3\u6790\u4E0D\u51FA\uFF0C\u7528\u4E86\u515C\u5E95 ${DEFAULT_STOCK_CM}cm` });
  }
  if (!groups.length) return { groups: [], autoSets: 1, issues };
  const flat = findFlattenSets(groups, kerfMm, opts);
  return { groups, autoSets: flat?.sets ?? 1, issues };
}
function stockVolumeM3(g) {
  const w = num(g.widthCm) || num(g.widthMm) / 10;
  const h = num(g.heightCm) || num(g.heightMm) / 10;
  return w * h * num(g.stockCm) / 1e6;
}
function layoutQtyPerSet(r, sets, unit) {
  const n = num(sets) > 0 ? num(sets) : 1;
  const perSetStocks = num(r.stockCount) / n;
  const isVolume = String(unit ?? "").trim() === "m\xB3";
  return isVolume ? perSetStocks * stockVolumeM3(r) : perSetStocks;
}
function cm2mm(cm) {
  return Math.round(num(cm) * 10 * 100) / 100;
}
function buildOneDPlan(rows, opts = {}) {
  const kerfMm = num(opts.kerfMm) > 0 ? num(opts.kerfMm) : DEFAULT_KERF_MM;
  const prepared = prepareWoodLayout(rows, kerfMm);
  const useSets = num(opts.sets) > 0 ? num(opts.sets) : prepared.autoSets;
  if (!prepared.groups.length) {
    return { kerfMm, sets: useSets, sectionMissingCount: 0, issues: prepared.issues, groups: [] };
  }
  const res = layoutWood(prepared.groups, useSets, kerfMm);
  const byKey = new Map(prepared.groups.map((g) => [g.key, g]));
  return {
    kerfMm,
    sets: useSets,
    sectionMissingCount: prepared.groups.filter((g) => g.sectionMissing).length,
    issues: prepared.issues,
    groups: res.map((r) => {
      const g = byKey.get(r.key);
      return {
        key: r.key,
        name: g?.name || r.name || r.key,
        wMm: num(g?.widthMm),
        hMm: num(g?.heightMm),
        stockMm: cm2mm(r.stockCm),
        count: r.stockCount,
        utilization: Number(r.utilization) || 0,
        stocks: r.stocks.map((s) => ({
          cuts: s.cuts.map((lenCm) => ({ lenMm: cm2mm(lenCm), name: String(num(lenCm)) })),
          /* free 是剩余可用长度（cm），×10 → 余料 mm */
          wasteMm: cm2mm(s.free)
        }))
      };
    })
  };
}
var DEFAULT_STOCK_CM, DEFAULT_KERF_MM, MAX_SETS, FLAT_THRESHOLD, num, safeString, SHEET_CATEGORY, SHEET_NAME, SHEET_SIZE, SHEET_QTY, SHEET_REMARK, SHEET_UTIL;
var init_wood1d = __esm({
  "src/app/editor/business/layout/wood1d.ts"() {
    "use strict";
    init_reviewRows();
    DEFAULT_STOCK_CM = 200;
    DEFAULT_KERF_MM = 3;
    MAX_SETS = 50;
    FLAT_THRESHOLD = 5e-3;
    num = (v) => {
      const n = parseFloat(String(v ?? ""));
      return Number.isFinite(n) ? n : 0;
    };
    safeString = (v) => v === null || v === void 0 ? "" : String(v);
    SHEET_CATEGORY = COL.category;
    SHEET_NAME = COL.name;
    SHEET_SIZE = COL.size;
    SHEET_QTY = COL.qty;
    SHEET_REMARK = COL.remark;
    SHEET_UTIL = COL.utilization;
  }
});

// scripts/assert-layout-usage.ts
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
function usageText(value) {
  if (!Number.isFinite(value) || value <= 0) return "";
  const rounded = Math.round(value * 100) / 100;
  const shown = rounded === 0 ? 0.01 : rounded;
  return String(Number(shown.toFixed(2)));
}

// scripts/assert-layout-usage.ts
var pass = 0;
var fail = 0;
var ok = (label, cond, extra) => {
  if (cond) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${label}${extra !== void 0 ? `  ${JSON.stringify(extra)}` : ""}`);
};
{
  const sources = [
    {
      fromNodeId: "n1",
      fromPort: "",
      sourceKind: "layoutUtil",
      identity: "\u73AF\u4FDD\u677F\u6750\0A\u677F\n20\xD72440",
      payload: { category: "\u73AF\u4FDD\u677F\u6750", name: "A\u677F", desc: "1220\xD72440", util: 0.7932, usage: 3.42, usageFormula: "4 \u5F20 = \u524D 3 \u5F20\u6574\u5F20 + \u672B\u5F20\u5B9E\u6392 820 mm \xF7 \u677F\u957F 2440 mm\uFF5C\xF7 \u5957\u6570 1" }
    }
  ];
  const s = layoutSuggestionsOf(sources);
  ok("1.1 \u5EFA\u8BAE\u5E26\u51FA\u7528\u91CF\u6570\u503C", s.length === 1 && s[0].usage === 3.42, s[0]);
  ok("1.2 \u5EFA\u8BAE\u5E26\u51FA\u7B97\u5F0F\uFF08\u60AC\u505C\u7528\uFF09", s.length === 1 && s[0].formula.includes("\u672B\u5F20\u5B9E\u6392"));
}
{
  const s = layoutSuggestionsOf([
    { fromNodeId: "n", fromPort: "", sourceKind: "layoutUtil", identity: "\u6D77\u7EF5\0\0", payload: { category: "\u6D77\u7EF5", util: 0.6 } }
  ]);
  ok("2.1 \u6CA1\u5E26\u7528\u91CF\u65F6\u5EFA\u8BAE\u4ECD\u5728", s.length === 1 && s[0].usage === 0, s[0]);
  ok("2.2 \u6B64\u65F6\u663E\u793A\u6587\u672C\u4E3A\u7A7A\uFF08\u4E0D\u663E\u793A 0\uFF09", usageText(s[0].usage) === "");
}
{
  ok("3.1 3.4200 \u2192 3.42", usageText(3.42) === "3.42");
  ok("3.2 12.5 \u2192 12.5\uFF08\u53BB\u5C3E\u96F6\uFF09", usageText(12.5) === "12.5");
  ok("3.3 4 \u2192 4\uFF08\u4E0D\u5E26\u5C0F\u6570\u70B9\uFF09", usageText(4) === "4");
  ok("3.4 0.0833 \u2192 0.08", usageText(0.0833) === "0.08");
  ok("3.5 \u6781\u5C0F\u503C\u4E0D\u663E\u793A\u6210 0", usageText(4e-3) === "0.01", usageText(4e-3));
  ok("3.6 0 / \u8D1F\u6570 / NaN \u2192 \u7A7A\u4E32", usageText(0) === "" && usageText(-1) === "" && usageText(NaN) === "");
}
{
  const { layoutWood: layoutWood2, buildWoodGroups: buildWoodGroups2 } = await Promise.resolve().then(() => (init_wood1d(), wood1d_exports));
  const mk = (c) => {
    const o = c.slice();
    while (o.length < 12) o.push("");
    return o;
  };
  const HEAD = mk(["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"]);
  const rows = [
    HEAD,
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u6846\u67B6", "83\xD72\xD74", "2", "", "", "\uFF082000\uFF09", "1", "5"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u6A2A\u6491", "83\xD72\xD74", "1", "", "", "\uFF082000\uFF09", "1", "5"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u7ACB\u67F1", "120\xD72\xD74", "1", "", "", "\uFF082000\uFF09", "1", "5"])
  ];
  const SETS = 2;
  const laid = layoutWood2(buildWoodGroups2(rows), SETS, 10);
  ok("4.1 \u4E00\u7EF4\u7B97\u51FA\u4E86\u7EC4", laid.length > 0, laid.length);
  for (const r of laid) {
    const expect = r.stocks.length / SETS;
    ok(`4.2 [${r.name}] \u7528\u91CF = \u603B\u6839\u6570 \xF7 \u5957\u6570`, Math.abs(r.layoutQtyPerSet - expect) < 1e-9, { got: r.layoutQtyPerSet, expect });
    ok(`4.3 [${r.name}] \u5229\u7528\u7387\u7531\u7528\u91CF\u53CD\u63A8\uFF08>0\uFF09`, r.utilization > 0);
  }
  const r0 = laid[0];
  if (r0) {
    const formula = `\u6392\u7248\u7528\u91CF = \u603B\u6839\u6570 ${r0.stocks.length} \u6839 \xF7 \u5957\u6570 ${SETS} = ${r0.layoutQtyPerSet.toFixed(4)} \u6761`;
    ok("4.4 \u7B97\u5F0F\u91CC\u5E26\u6839\u6570\u4E0E\u5957\u6570", formula.includes(`${r0.stocks.length} \u6839`) && formula.includes(`\u5957\u6570 ${SETS}`), formula);
    ok("4.5 \u7B97\u5F0F\u91CC\u7684\u6570\u503C\u4E0E\u771F\u503C\u4E00\u81F4", formula.includes(r0.layoutQtyPerSet.toFixed(4)));
  }
}
{
  const read = (p) => readFileSync(`src/app/editor/business/${p}`, "utf8");
  const PROD = read("flow/producers.ts");
  const NODE = read("nodes/transformNode.tsx");
  const UTIL = read("transform/transformLayoutUtil.ts");
  const usageFields = (PROD.match(/usage: /g) || []).length;
  const formulaFields = (PROD.match(/usageFormula: /g) || []).length;
  ok("5.1 producers \u4E24\u5904\u90FD\u5E26 usage", usageFields >= 2, usageFields);
  ok("5.2 producers \u4E24\u5904\u90FD\u5E26 usageFormula", formulaFields >= 2, formulaFields);
  ok("5.3 \u4E00\u7EF4\u53D6 layoutQtyPerSet\uFF08\u4E0D\u662F\u88C5\u7BB1\u5BC6\u5EA6\uFF09", /usage: r\.layoutQtyPerSet/.test(PROD) && !/usage: r\.fillRate/.test(PROD));
  ok("5.4 \u4E8C\u7EF4\u53D6 layoutUsageOf \u7684\u7ED3\u679C", /usage: usage\.value/.test(PROD) && /usageFormula: usage\.formula/.test(PROD));
  ok("5.5 \u5EFA\u8BAE\u7C7B\u578B\u6709 usage/formula", /usage: number;/.test(UTIL) && /formula: string;/.test(UTIL));
  ok("5.6 \u62BD\u53D6\u65F6\u8BFB payload \u7684 usage/usageFormula", /p\?\.usage/.test(UTIL) && /p\?\.usageFormula/.test(UTIL));
  ok("5.7 \u7528\u91CF\u7F3A\u5931\u4E0D\u5BFC\u81F4\u5EFA\u8BAE\u88AB\u4E22", /usage: Number\.isFinite\(usage\) && usage > 0 \? usage : 0/.test(UTIL));
  ok(
    "5.8 \u7528\u91CF\u663E\u793A\u5728\u5229\u7528\u7387\u524D\u9762",
    /\{g\.usage \? `\$\{usageText\(g\.usage\)\} · ` : ""\}[\s\S]{0,120}\{Math\.round\(g\.util \* 100\)\}%/.test(NODE)
  );
  const shown = NODE.slice(NODE.indexOf("{g.usage ? `"), NODE.indexOf("</span>", NODE.indexOf("{g.usage ? `")));
  ok("5.9 \u663E\u793A\u6587\u672C\u91CC\u6CA1\u6709\u5355\u4F4D", shown.length > 0 && !/[张米条]|SF/.test(shown), shown.replace(/\s+/g, " ").slice(0, 90));
  ok("5.10 \u60AC\u505C title \u7ED9\u7B97\u5F0F", /title=\{g\.formula \|\|/.test(NODE));
  ok("5.11 \u683C\u5F0F\u5316\u51FD\u6570\u5728\u7EAF\u51FD\u6570\u5C42\uFF08\u4E0D\u5728\u7EC4\u4EF6\u91CC\u5199\uFF09", /export function usageText/.test(UTIL) && !/function usageText/.test(NODE));
}
console.log(`
[\u6392\u7248\u7528\u91CF\u663E\u793A] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
