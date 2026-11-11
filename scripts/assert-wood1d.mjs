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

// src/app/editor/business/layout/wood1d.ts
var DEFAULT_STOCK_CM = 200;
var DEFAULT_KERF_MM = 3;
var MAX_SETS = 50;
var FLAT_THRESHOLD = 5e-3;
var num = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
var safeString = (v) => v === null || v === void 0 ? "" : String(v);
var SHEET_CATEGORY = COL.category;
var SHEET_NAME = COL.name;
var SHEET_SIZE = COL.size;
var SHEET_QTY = COL.qty;
var SHEET_REMARK = COL.remark;
var SHEET_UTIL = COL.utilization;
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

// scripts/assert-wood1d.ts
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
var near = (n, a, b, eps = 1e-9) => ok(n, Math.abs(a - b) <= eps, { actual: a, expect: b });
var mk = (c) => {
  const o = c.slice();
  while (o.length < 12) o.push("");
  return o;
};
var HEAD = mk(["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"]);
{
  const rows = [
    HEAD,
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u6846\u67B6", "83\xD72\xD74", "2", "", "", "\uFF082000\uFF09", "1", "5"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u6A2A\u6491", "83\xD72\xD74", "1", "", "", "\uFF082000\uFF09", "1", "5"]),
    // 同规格同长 → 合并
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u7ACB\u67F1", "120\xD72\xD74", "1", "", "", "\uFF082000\uFF09", "1", "5"]),
    // 同规格不同长
    mk(["\u6728\u65B9", "\u6849\u67283\xD74", "\u5E95\u5EA7", "100\xD73\xD74", "1", "", "", "\uFF082500\uFF09", "1", "5"]),
    // 不同规格（原料长+截面都不同）
    mk(["\u73AF\u4FDD\u677F\u6750", "9MM", "\u4FA7\u677F", "95\xD766", "1", "", "", "", "0.9", "10"])
    // 非木方 → 排除
  ];
  const groups = buildWoodGroups(rows);
  eq("A1 \u5206\u6210 2 \u7EC4\uFF08\u4E24\u4E2A\u539F\u6599\u89C4\u683C\uFF09", groups.length, 2, groups.map((g) => g.key));
  const g1 = groups.find((g) => g.key === "2000*20*40");
  ok("A2 \u627E\u5230\u7EC4\u952E 2000*20*40\uFF08\u539F\u6599\u957F2000mm \xD7 \u5BBD20mm \xD7 \u539A40mm\uFF09", !!g1, groups.map((g) => g.key));
  eq("A3 \u540C\u89C4\u683C\u540C\u957F\u7684\u4E24\u884C\u5408\u5E76\u6210 1 \u4E2A\u96F6\u4EF6", g1?.parts.length, 2);
  eq("A4 \u96F6\u4EF6\u6309\u957F\u5EA6\u964D\u5E8F", g1?.parts.map((p) => p.lenCm), [120, 83]);
  eq("A5 83cm \u7684\u4EF6\u6570\u5408\u5E76 = 2+1", g1?.parts.find((p) => p.lenCm === 83)?.qty, 3);
  eq("A6 \u539F\u6599\u957F 2000mm \u2192 200cm", g1?.stockCm, 200);
  eq("A7 \u622A\u9762\u53D6\u5C3A\u5BF8\u540E\u4E24\u6BB5 2cm/4cm \u2192 20/40mm", [g1?.widthMm, g1?.heightMm], [20, 40]);
  ok("A8 \u622A\u9762\u6CA1\u7F3A", g1?.sectionMissing === false);
  ok("A9 \u975E\u6728\u65B9\u884C\u88AB\u6392\u9664", groups.every((g) => g.key !== "9MM"));
  ok("A9b \u7EC4\u91CC\u6CA1\u6709\u73AF\u4FDD\u677F\u6750", !/(MM)/.test(groups.map((g) => g.key).join(",")), groups.map((g) => g.key));
}
{
  const rows = [
    HEAD,
    mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "\u6846\u67B6", "83", "1", "", "", "\uFF082000\uFF09", "1", "5"])
  ];
  const g = buildWoodGroups(rows)[0];
  ok("A10 \u5C3A\u5BF8\u53EA\u5199\u4E00\u6BB5\uFF08\u65E0\u5BBD\u539A\uFF09\u2192 sectionMissing", g?.sectionMissing === true);
  eq("A11 \u5BBD\u539A\u4E3A 0", [g?.widthMm, g?.heightMm], [0, 0]);
}
{
  const { stocks, oversizeCount } = packGroup([{ lenCm: 83, qty: 3 }], 1, 200, 0.3);
  eq("B1 3 \u4E2A 83cm \u9700\u8981 2 \u6839", stocks.length, 2);
  eq("B2 \u7B2C\u4E00\u6839\u88C5 2 \u4E2A", stocks[0].cuts.length, 2);
  eq("B3 \u7B2C\u4E8C\u6839\u88C5 1 \u4E2A", stocks[1].cuts.length, 1);
  eq("B4 \u65E0\u8D85\u957F\u4EF6", oversizeCount, 0);
  const r2 = packGroup([{ lenCm: 250, qty: 1 }], 1, 200, 0.3);
  eq("B5 \u8D85\u957F\u4EF6\u5355\u72EC\u5360\u4E00\u6839", r2.stocks.length, 1);
  eq("B6 \u8D85\u957F\u4EF6\u88AB\u8BA1\u6570\uFF08\u4E0D\u9759\u9ED8\u4E22\uFF09", r2.oversizeCount, 1);
  const r3 = packGroup([{ lenCm: 83, qty: 1 }], 3, 200, 0.3);
  eq("B7 \u5957\u6570 3 \u2192 \u6392 3 \u4E2A\u4EF6", r3.stocks.reduce((n, s) => n + s.cuts.length, 0), 3);
}
{
  const one = buildWoodGroups([HEAD, mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "\u6846\u67B6", "83\xD72\xD74", "2", "", "", "\uFF082000\uFF09", "0.9", "5"])]);
  const r = layoutWood(one, 1, DEFAULT_KERF_MM)[0];
  eq("C1 \u4E00\u6839\u591F\u7528", r.stockCount, 1);
  near("C2 fillRate = 166.6\xF7200", r.fillRate, 166.6 / 200);
  near("C3 \u5B9E\u9645\u7528\u91CF = \u51C00.83\xF70.9", r.actualQtyPerSet, 0.83 / 0.9);
  near("C4 \u5E73\u5747\u539F\u5229\u7528\u7387 = 0.9", r.avgUtil, 0.9);
  near("C5 \u6392\u7248\u7528\u91CF = 1\u6839\xF71\u5957", r.layoutQtyPerSet, 1);
  near("C6 utilization = (0.92222\xD70.9)\xF71 = 0.83", r.utilization, 0.83 / 0.9 * 0.9 / 1);
  ok("C7 \u53CD\u63A8\u5229\u7528\u7387 \u2260 \u88C5\u7BB1\u5BC6\u5EA6", Math.abs(r.utilization - r.fillRate) > 1e-6, { util: r.utilization, fill: r.fillRate });
  const two = buildWoodGroups([
    HEAD,
    mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "\u6846\u67B6", "83\xD72\xD74", "2", "", "", "\uFF082000\uFF09", "0.9", "5"]),
    mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "\u6A2A\u6491", "50\xD72\xD74", "1", "", "", "\uFF082000\uFF09", "0.5", "5"])
  ]);
  const m = layoutWood(two, 1, DEFAULT_KERF_MM)[0];
  near("C8 \u03A3\u5B9E\u9645 = 0.83/0.9 + 0.25/0.5", m.actualQtyPerSet, 0.83 / 0.9 + 0.25 / 0.5);
  near("C9 avgUtil = (0.9+0.5)/2", m.avgUtil, 0.7);
  eq("C10 \u6392\u6210 2 \u6839\uFF08166.6+50.3 > 200 \u88C5\u4E0D\u8FDB\u4E00\u6839\uFF09", m.stockCount, 2);
  near("C11 util = (\u03A3\u5B9E\u9645\xD7avgUtil)\xF7\u6392\u7248\u7528\u91CF", m.utilization, (0.83 / 0.9 + 0.5) * 0.7 / 2);
  const wrongNetBased = (0.83 + 0.25) / 2;
  ok("C12 util \u2260 \u03A3\u51C0\xF7\u6392\u7248\uFF08\u9489\u6B7B\u53E3\u5F84\uFF09", Math.abs(m.utilization - wrongNetBased) > 1e-3, {
    util: m.utilization,
    wrongNetBased
  });
}
{
  const g = buildWoodGroups([
    HEAD,
    mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "A", "83\xD72\xD74", "2", "", "", "\uFF082000\uFF09", "0.9", "5"]),
    mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "B", "50\xD72\xD74", "1", "", "", "\uFF082000\uFF09", "", "5"])
    // 利用率空 → 不进平均
  ]);
  near("C13 \u7A7A\u5229\u7528\u7387\u884C\u4E0D\u8FDB\u5E73\u5747", woodAvgUtil(g[0].lines), 0.9);
  near("C14 \u7A7A\u5229\u7528\u7387\u884C\u6309 1 \u6298\u5B9E\u9645", woodActualQtyPerSet(g[0].lines, g[0].stockCm), 0.83 / 0.9 + 0.25);
}
{
  ok("C15 \u5206\u5B50 0 \u2192 \u62D2\u7EDD", solveUtilization(0, 5).ok === false);
  ok("C16 \u6392\u7248\u7528\u91CF 0 \u2192 \u62D2\u7EDD", solveUtilization(3, 0).ok === false);
  ok("C17 \u8D1F\u6570 \u2192 \u62D2\u7EDD", solveUtilization(-1, 2).ok === false);
  near("C18 3.935\xF75 = 0.787", solveUtilization(3.935, 5).util ?? 0, 0.787, 1e-9);
  near("C19 \u5229\u7528\u7387\u53EF >1\uFF08\u4E0D\u62E6\uFF09", solveUtilization(6, 5).util ?? 0, 1.2);
  ok("C20 >1 \u65F6\u4ECD ok", solveUtilization(6, 5).ok === true);
}
{
  const rows = [HEAD, mk(["\u6728\u65B9", "2000*17*27", "\u6846\u67B6", "83*2*4", "3", "", "", "", "1", "5"])];
  const p = prepareWoodLayout(rows, DEFAULT_KERF_MM, { maxSets: 10 });
  eq("D1 \u6709 1 \u7EC4", p.groups.length, 1);
  ok("D2 \u5EFA\u8BAE\u5957\u6570 \u2265 1", p.autoSets >= 1, p.autoSets);
  ok("D3 \u5EFA\u8BAE\u5957\u6570 \u2264 10", p.autoSets <= 10, p.autoSets);
  eq("D4 \u65E0\u5F02\u5E38", p.issues.length, 0);
}
{
  const r = { key: "k", desc: "", name: "", stockCm: 200, stockCount: 4, utilization: 0.8, stocks: [], usedLengthCm: 0, oversizeCount: 0, widthMm: 17, heightMm: 27 };
  near("E1 \u6309\u6761\uFF1A4 \u6839 \xF7 2 \u5957 = 2", layoutQtyPerSet(r, 2, "\u6761"), 2);
  near("E2 \u6309\u6839\u540C\u53E3\u5F84", layoutQtyPerSet(r, 2, "\u6839"), 2);
  const vol = 1.7 * 2.7 * 200 / 1e6;
  near("E3 \u6309\u7ACB\u65B9 = \u6839\u6570 \xD7 \u5355\u6839\u4F53\u79EF", layoutQtyPerSet(r, 2, "m\xB3"), 2 * vol);
}
{
  const rows = [
    HEAD,
    mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "\u6846\u67B6", "83", "1", "", "", "\uFF082000\uFF09", "1", "5"]),
    // 截面缺失（尺寸只有一段）
    mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "\u7ACB\u67F1", "300\xD72\xD74", "1", "", "", "", "1", "5"])
    // 备注空 → 兜底 200cm，但零件 300cm 比原料还长
  ];
  const p = prepareWoodLayout(rows);
  ok("F1 \u6709\u5F02\u5E38\u63D0\u793A", p.issues.length >= 1, p.issues.length);
  ok("F2 \u622A\u9762\u7F3A\u5931\u88AB\u70B9\u540D", p.issues.some((i) => i.reason.includes("\u622A\u9762")));
  ok("F3 \u96F6\u4EF6\u6BD4\u515C\u5E95\u539F\u6599\u8FD8\u957F\u88AB\u70B9\u540D", p.issues.some((i) => i.reason.includes("\u515C\u5E95")), p.issues);
}
{
  const rows = [HEAD, mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u6846\u67B6", "83.5\xD72\xD74", "1", "", "", "\uFF082000\uFF09", "1", "5"])];
  const g = buildWoodGroups(rows)[0];
  near("G1 \u957F\u5EA6\u53D6\u5C3A\u5BF8\u7B2C\u4E00\u6BB5\uFF0883.5cm\uFF09", g.parts[0].lenCm, 83.5);
  eq("G2 \u63CF\u8FF0 = \u7EC4\u952E 2000*20*40\uFF08\u4E0D\u662F\u540D\u79F0\u5217\uFF09", g.desc, "2000*20*40");
  eq("G3 \u539F\u6599\u957F mm\u2192cm", g.stockCm, 200);
}
{
  const real = [
    HEAD,
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E3.7\xD73.7", "\u5EA7\u67B6\u524D\u540E-\u4E0A", "150.5\xD73.7\xD73.7", "4", "152", "1", "\uFF082000\uFF09", "0.93", "2350", "\u5DE6\u53CC\uFF0C\u53F3\u53CC"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u5EA7\u67B6\u524D\u540E-\u4E0B", "150.5\xD71.7\xD73.7", "4", "152", "1", "\uFF082000\uFF09", "0.93", "2350", "\u5DE6\u53CC\uFF0C\u53F3\u53CC"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u5EA7\u67B6\u4E0A\u8FB9\u65B9", "53\xD71.7\xD73.7", "4", "G", "", "\uFF082000\uFF09", "0.93", "2350", "\u5DE6\u53CC\uFF0C\u53F3\u53CC"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD74", "\u5EA7\u67B6\u4E0B\u8FB9\u65B9", "89\xD71.7\xD73.7", "4", "G", "", "\uFF082000\uFF09", "0.93", "2350", "\u5DE6\u53CC\uFF0C\u53F3\u53CC"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E3.7\xD73.7", "\u5EA7\u67B6\u4E2D\u6491\u65B9", "92.5\xD73.7\xD73.7", "2", "G", "", "\uFF082000\uFF09", "0.93", "2350", "\u5DE6\u53CC\uFF0C\u53F3\u53CC"]),
    mk(["\u6728\u65B9", "\u843D\u53F6\u677E2\xD77", "\u5EA7\u67B6\u4E0B\u5F62\u8C61\u57AB\u65B9", "89\xD71.7\xD76.7", "2", "G", "", "\uFF082000\uFF09", "0.93", "2350", "\u5DE6\u53CC\uFF0C\u53F3\u53CC"])
  ];
  const groups = buildWoodGroups(real);
  eq("H1 \u6309\u622A\u9762\u5206\u6210 3 \u7EC4\uFF0837\xD737 / 17\xD737 / 17\xD767\uFF09", groups.length, 3);
  const keys = groups.map((g) => g.key).sort();
  eq("H2 \u7EC4\u952E = \u6E90\u7801 woodGroupKey \u53E3\u5F84\uFF08\u539F\u6599\u957Fmm*\u5BBDmm*\u539Amm\uFF09", keys, ["2000*17*37", "2000*17*67", "2000*37*37"]);
  const g37 = groups.find((g) => g.key === "2000*37*37");
  eq("H3 37\xD737 \u7EC4\u6709\u4E24\u4E2A\u96F6\u4EF6\u957F\u5EA6", g37?.parts.map((p) => p.lenCm), [150.5, 92.5]);
  eq("H4 \u539F\u6599\u957F 2000mm \u2192 200cm", g37?.stockCm, 200);
  ok("H5 \u65E0\u622A\u9762\u7F3A\u5931\u63D0\u793A", g37?.sectionMissing === false);
  ok("H6 \u539F\u6599\u957F\u4E0D\u662F\u515C\u5E95\u503C", g37?.stockFromDefault === false);
  const g17 = groups.find((g) => g.key === "2000*17*37");
  eq("H7 17\xD737 \u7EC4\u4E09\u4E2A\u96F6\u4EF6\u957F\u5EA6", g17?.parts.map((p) => p.lenCm), [150.5, 89, 53]);
  eq("H8 \u540C\u957F\u5EA6 53/89/150.5 \u5404\u81EA\u6210\u4EF6", g17?.parts.map((p) => p.qty), [4, 4, 4]);
  const g67 = groups.find((g) => g.key === "2000*17*67");
  eq("H9 17\xD767 \u7EC4\u4E00\u4E2A\u96F6\u4EF6", g67?.parts.map((p) => p.lenCm), [89]);
  ok("H10 \u5168\u89D2 \xD7 \u80FD\u62C6\u51FA\u5BBD\u539A\uFF08\u4E0D\u662F 0\uFF09", (g37?.widthMm ?? 0) === 37 && (g37?.heightMm ?? 0) === 37, {
    w: g37?.widthMm,
    h: g37?.heightMm
  });
  const res = layoutWood(groups, 1, DEFAULT_KERF_MM);
  eq("H11 3 \u7EC4\u90FD\u6392\u51FA\u4E86\u7ED3\u679C", res.length, 3);
  ok("H12 \u6BCF\u7EC4\u90FD\u6709\u6839\u6570", res.every((r) => r.stockCount > 0));
  ok("H13 \u5229\u7528\u7387\u5728 (0,1]", res.every((r) => r.utilization > 0 && r.utilization <= 1), res.map((r) => +(r.utilization * 100).toFixed(2)));
  ok("H14 \u65E0\u8D85\u957F\u4EF6\uFF08\u6700\u957F 150.5 < \u539F\u6599 200\uFF09", res.every((r) => r.oversizeCount === 0));
  const noRemark = buildWoodGroups([HEAD, mk(["\u6728\u65B9", "\u677E\u6728\u65B9", "x", "100\xD73\xD73", "1"])]);
  eq("H15 \u5907\u6CE8\u7A7A \u2192 \u539F\u6599\u957F\u515C\u5E95 200cm", noRemark[0]?.stockCm, 200);
}
console.log(`
[\u4E00\u7EF4\u6392\u7248] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
