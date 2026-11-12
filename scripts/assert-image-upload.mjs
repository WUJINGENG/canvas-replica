var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/app/editor/nodes/table/tableModel.ts
function protocolParamsOf(node) {
  return node.params?.protocolParams ?? {};
}
function normalizeBox(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return void 0;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return void 0;
  const c = (n) => Math.min(Math.max(n, 0), 1);
  const box = [c(nums[0]), c(nums[1]), c(nums[2]), c(nums[3])];
  if (box[2] - box[0] <= 1e-3 || box[3] - box[1] <= 1e-3) return void 0;
  return box;
}
function tableConfigOf(node) {
  const raw = protocolParamsOf(node).table;
  const fromData = node.data;
  const usable = (cand) => !!cand && Array.isArray(cand.columns) && Array.isArray(cand.rowCards);
  const src = usable(raw) ? raw : usable(fromData) ? fromData : { columns: [], rowCards: [] };
  const columns = src.columns.slice(0, TABLE_MAX_COLUMNS).map((c) => String(c ?? "").trim() || "\u672A\u547D\u540D\u5217");
  const normalizeCells = (cells) => columns.map((_x, i) => String(cells[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS));
  const rawCards = Array.isArray(src.rowCards) ? src.rowCards : [];
  const rowCards = [];
  const used = /* @__PURE__ */ new Set();
  for (const card of rawCards.slice(0, TABLE_MAX_ROWS)) {
    const o = card && typeof card === "object" ? card : {};
    const rid = String(o.rid ?? "").trim();
    if (!rid) continue;
    if (used.has(rid)) continue;
    used.add(rid);
    const box = normalizeBox(card.box);
    const srcRaw = card.src;
    const src2 = srcRaw && typeof srcRaw === "object" ? {
      nodeId: String(srcRaw.nodeId ?? ""),
      identity: String(srcRaw.identity ?? "")
    } : void 0;
    const originRaw = card.origin;
    const origin = originRaw && typeof originRaw === "object" ? {
      reviewNodeId: String(originRaw.reviewNodeId ?? ""),
      rid: String(originRaw.rid ?? "")
    } : void 0;
    rowCards.push({
      rid,
      c: normalizeCells(Array.isArray(o.c) ? o.c : []),
      ...box ? { box } : {},
      ...src2 && src2.nodeId && src2.identity ? { src: src2 } : {},
      ...origin && origin.reviewNodeId && origin.rid ? { origin } : {}
    });
  }
  return {
    kind: "table",
    version: 1,
    columns,
    rows: rowCards.map((card) => card.c),
    rowCards,
    columnWidths: src.columnWidths,
    inputColumnWidths: src.inputColumnWidths,
    rowHeights: src.rowHeights,
    selectedRows: Array.isArray(src.selectedRows) ? src.selectedRows : [],
    mergedGroups: Array.isArray(src.mergedGroups) ? src.mergedGroups : []
  };
}
var TABLE_MAX_COLUMNS, TABLE_MAX_ROWS, TABLE_MAX_CELL_CHARS;
var init_tableModel = __esm({
  "src/app/editor/nodes/table/tableModel.ts"() {
    "use strict";
    TABLE_MAX_COLUMNS = 200;
    TABLE_MAX_ROWS = 5e3;
    TABLE_MAX_CELL_CHARS = 2e4;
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

// src/app/editor/business/types.ts
function businessOf(node) {
  const params = node.params;
  const biz = params?.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  const data = biz;
  return typeof data.role === "string" && data.role ? data : null;
}
var init_types = __esm({
  "src/app/editor/business/types.ts"() {
    "use strict";
  }
});

// src/app/editor/business/layout/materialRules.ts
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
function netUsageOf(kind, row, ph) {
  const seg = splitSize(String(row[COL.size] ?? ""));
  const lenCm = num(seg[0]);
  const widCm = num(seg[1]);
  const qty = num(row[COL.qty]);
  if (!(qty > 0)) return 0;
  if (kind === "wood") {
    if (!(lenCm > 0) || !(ph.woodLengthDiv > 0)) return 0;
    return lenCm * qty / ph.woodLengthDiv;
  }
  if (kind === "generic") return qty;
  if (!(lenCm > 0) || !(widCm > 0)) return 0;
  return lenCm * widCm * qty / 1e4;
}
function actualUsageOf(kind, row, ph) {
  const net = netUsageOf(kind, row, ph);
  if (!(net > 0)) return 0;
  const u = num(row[COL.utilization]);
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
var REMARK_DEFAULTS, num;
var init_materialRules = __esm({
  "src/app/editor/business/layout/materialRules.ts"() {
    "use strict";
    init_reviewRows();
    REMARK_DEFAULTS = {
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
    num = (v) => {
      const n = parseFloat(String(v ?? ""));
      return Number.isFinite(n) ? n : 0;
    };
  }
});

// src/app/editor/business/flow/source.ts
function inboundConnections(connections, nodeId) {
  return connections.filter((c) => c.to === nodeId);
}
function collectInboundSources(nodes, connections, nodeId, producers) {
  const ctx = { nodes, connections, producers };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  for (const conn of inboundConnections(connections, nodeId)) {
    const upstream = byId.get(conn.from);
    if (!upstream) continue;
    const produce = producers.get(nodeTypeOf(upstream));
    if (!produce) continue;
    for (const source of produce(upstream, ctx)) {
      out.push({
        ...source,
        // 端口记录**这条线**的端口（同一节点被不同端口连时语义不同）
        fromPort: String(conn.fromPort || source.fromPort || ""),
        // 落在接收方的哪个入口（端口契约据此过滤）
        toPort: String(conn.toPort ?? "")
      });
    }
  }
  return out;
}
function sourcesOfPort(sources, portId) {
  return sources.filter((s) => String(s.toPort ?? "") === portId);
}
function sourcesAtPort(nodes, connections, nodeId, producers, portId) {
  return sourcesOfPort(collectInboundSources(nodes, connections, nodeId, producers), portId);
}
function nodeTypeOf(node) {
  return String(node.nodeType || "").split(".").pop() ?? "";
}
var init_source = __esm({
  "src/app/editor/business/flow/source.ts"() {
    "use strict";
  }
});

// src/app/editor/business/layout/metrics.ts
function utilIdentityKey(category, name, desc) {
  return `${String(category ?? "").trim()}${NUL}${String(name ?? "").trim()}${NUL}${String(desc ?? "").trim()}`;
}
var NUL;
var init_metrics = __esm({
  "src/app/editor/business/layout/metrics.ts"() {
    "use strict";
    NUL = String.fromCharCode(0);
  }
});

// src/app/editor/business/layout/wood1d.ts
function splitSize2(size) {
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
    const seg = splitSize2(safeString(row[SHEET_SIZE]));
    const lenCm = num2(seg[0]);
    const qty = num2(row[SHEET_QTY]);
    if (!(lenCm > 0) || !(qty > 0)) continue;
    const widthMm = num2(seg[1]) * 10;
    const heightMm = num2(seg[2]) * 10;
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
    g.lines.push({ lenCm, qty, util: num2(row[SHEET_UTIL]) });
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
  const n = num2(qty) * (sets > 0 ? sets : 1);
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
  const net = num2(netQty);
  const target = num2(targetQty);
  if (!(net > 0)) return { ok: false, reason: "\u8BE5\u89C4\u683C\u51C0\u7528\u91CF\u4E3A 0\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  if (!(target > 0)) return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
  const util = net / target;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387" };
  return { ok: true, util };
}
function woodActualQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num2(l.lenCm) * num2(l.qty) / stockCm;
    return s + net / (num2(l.util) > 0 ? num2(l.util) : 1);
  }, 0);
}
function woodAvgUtil(lines) {
  let sum = 0;
  let n = 0;
  for (const l of lines) {
    const q = num2(l.qty);
    const u = num2(l.util);
    if (q > 0 && u > 0) {
      sum += u;
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function layoutWood(groups, sets, kerfMm = DEFAULT_KERF_MM) {
  const kerfCm = num2(kerfMm) / 10;
  const nSets = num2(sets) > 0 ? num2(sets) : 1;
  const out = [];
  for (const g of groups) {
    const { stocks, oversizeCount } = packGroup(g.parts, nSets, g.stockCm, kerfCm);
    const totalStockCm = stocks.length * g.stockCm;
    const usedLengthCm = stocks.reduce((n, s) => n + s.used, 0);
    const layoutQtyPerSet = stocks.length / nSets;
    const actualQtyPerSet = woodActualQtyPerSet(g.lines, g.stockCm);
    const avgUtil = woodAvgUtil(g.lines);
    const solved = solveUtilization(actualQtyPerSet * avgUtil, layoutQtyPerSet);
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
      layoutQtyPerSet,
      stocks,
      usedLengthCm,
      oversizeCount
    });
  }
  return out;
}
var DEFAULT_STOCK_CM, DEFAULT_KERF_MM, num2, safeString, SHEET_CATEGORY, SHEET_NAME, SHEET_SIZE, SHEET_QTY, SHEET_REMARK, SHEET_UTIL;
var init_wood1d = __esm({
  "src/app/editor/business/layout/wood1d.ts"() {
    "use strict";
    init_reviewRows();
    DEFAULT_STOCK_CM = 200;
    DEFAULT_KERF_MM = 3;
    num2 = (v) => {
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

// src/app/editor/business/layout/util2d.ts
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
function rowUtil(row) {
  return num3(row[COL.utilization]);
}
function avgUtilOf(rows) {
  let sum = 0;
  let n = 0;
  for (const r of rows) {
    if (num3(r[COL.qty]) > 0 && rowUtil(r) > 0) {
      sum += rowUtil(r);
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function actualUsageSumOf(category, rows) {
  const kind = materialKindOf(category);
  let sum = 0;
  for (const row of rows) {
    const p = parseRemarkParams(String(row[COL.remark] ?? ""), category);
    const ph = placeholdersOf(p.v1, p.v2);
    sum += actualUsageOf(kind, row, ph);
  }
  return sum;
}
function solveUtilization2D(input) {
  const rows = input.rows ?? [];
  const actualSum = actualUsageSumOf(input.category, rows);
  if (!(actualSum > 0)) {
    return { ok: false, reason: "\u8BE5\u6876\u51C0\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u5BBD/\u7F3A\u957F\u6216\u6570\u91CF\u4E3A 0\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387", actualSum };
  }
  const consume = num3(input.usage?.value);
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
var num3;
var init_util2d = __esm({
  "src/app/editor/business/layout/util2d.ts"() {
    "use strict";
    init_reviewRows();
    init_materialRules();
    num3 = (v) => {
      const n = parseFloat(String(v ?? ""));
      return Number.isFinite(n) ? n : 0;
    };
  }
});

// src/app/editor/business/layout/usage.ts
function genericUsage(input) {
  if (input.mode === "strip") {
    const used = Number(input.stripUsedMm) || 0;
    if (!(used > 0)) return null;
    return {
      value: used / 1e3,
      formula: `\u5377\u6750\u6392\u7248\u957F\u5EA6 ${Math.round(used)} mm \u2192 ${(used / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
    };
  }
  const L = Number(input.plateL) || 0;
  if (!(L > 0)) return null;
  const n = Number(input.sheets) || input.plates.length || 0;
  if (n <= 0) return null;
  const last = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
  return {
    value: n - 1 + last / L,
    formula: `${n} \u5F20 = \u524D ${Math.max(0, n - 1)} \u5F20\u6574\u5F20 + \u672B\u5F20\u5B9E\u6392 ${Math.round(last)} mm \xF7 \u677F\u957F ${Math.round(L)} mm`
  };
}
function layoutUsageOf(input) {
  const n = Number(input.sets) > 0 ? Number(input.sets) : 1;
  if (input.category === "\u5934\u5C42\u725B\u76AE" && input.mode === "sheets") {
    const plates = input.plates;
    const areas = input.containersAreaM2;
    const version = Number(input.hideVersion) || 0;
    if (plates.length && areas && areas.length === plates.length && version > 0) {
      const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
      let sum = 0;
      let ok2 = true;
      const flags = [];
      plates.forEach((p, i) => {
        const areaM22 = Number(areas[i]) || 0;
        if (!(areaM22 > 0)) {
          ok2 = false;
          return;
        }
        const last = typeof p.isLast === "boolean" ? p.isLast : i === plates.length - 1;
        const fill = Number(p.fillDensity) || 0;
        const denom = last && fill > 0 ? full / (fill / 100) : full;
        sum += areaM22 * M2_TO_SF / denom;
        flags[i] = last && fill > 0;
      });
      if (ok2 && sum > 0) {
        return {
          value: sum / n,
          formula: `\u725B\u76AE\u9010\u5F20\uFF1A\u7248\u672C\u6570 ${version}\uFF5C\u6EE1\u76AE\u5F53\u91CF ${full.toFixed(4)}\uFF5C` + plates.map(
            (p, i) => `#${i + 1} ${(Number(areas[i]) || 0).toFixed(3)}m\xB2${flags[i] ? `\xD7\u5BC6\u5EA6${Number(p.fillDensity).toFixed(1)}%\uFF08\u5B98\u65B9\u6700\u540E\u4E00\u5F20\uFF09` : "\uFF08\u6EE1\u76AE\uFF09"}`
          ).join(" ")
        };
      }
    }
  }
  if (STRIP_LENGTH_CATEGORIES.includes(input.category)) {
    let usedMm = 0;
    let how = "";
    if (input.mode === "strip") {
      usedMm = Number(input.stripUsedMm) || 0;
      how = "\u5377\u6750\u6392\u7248\u957F\u5EA6";
    } else {
      const L = Number(input.plateL) || 0;
      const sheetN = Number(input.sheets) || input.plates.length || 0;
      if (L > 0 && sheetN > 0) {
        const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
        usedMm = (sheetN - 1) * L + lastUsed;
        how = `\u56FA\u5B9A\u677F\u6750 ${sheetN} \u5F20 \xD7 \u677F\u957F ${Math.round(L)} mm\uFF08\u672B\u5F20\u5B9E\u6392 ${Math.round(lastUsed)} mm\uFF09`;
      }
    }
    if (usedMm > 0) {
      return {
        value: usedMm / 1e3 / n,
        formula: `${input.category} \u6392\u7248\u957F\u5EA6 ${Math.round(usedMm)} mm \u2192 ${(usedMm / 1e3).toFixed(3)} \u7C73\uFF08${how}\uFF1B\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
      };
    }
  }
  const u = genericUsage(input);
  if (!u || !(u.value > 0)) return { value: 0, formula: "" };
  return { value: u.value / n, formula: `${u.formula}\uFF5C\xF7 \u5957\u6570 ${n}` };
}
var STRIP_LENGTH_CATEGORIES, HIDE_BASE, HIDE_VERSION_SCALE, M2_TO_SF;
var init_usage = __esm({
  "src/app/editor/business/layout/usage.ts"() {
    "use strict";
    STRIP_LENGTH_CATEGORIES = ["\u4EBA\u9020\u9769", "\u5E03\u7C7B", "\u8F85\u5E03"];
    HIDE_BASE = 825;
    HIDE_VERSION_SCALE = 10;
    M2_TO_SF = 10.76;
  }
});

// src/app/editor/business/transform/transformSpec.ts
function splitSpecs(splitField) {
  return String(splitField == null ? "" : splitField).split(SPEC_SPLIT_RE).map((s) => s.replace(/\s+/g, "")).filter(Boolean);
}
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
var trim, joinLenBase, SPEC_SPLIT_RE, specRank, rankNoMid, SPEC_COL;
var init_transformSpec = __esm({
  "src/app/editor/business/transform/transformSpec.ts"() {
    "use strict";
    init_reviewRows();
    trim = (s) => String(s == null ? "" : s).trim();
    joinLenBase = (len, base) => Number(base) > 0 ? `${len}#${base}` : String(len);
    SPEC_SPLIT_RE = /\s*[+、,，]\s*/;
    specRank = (s) => /左/.test(s) ? 0 : /中/.test(s) ? 1 : /右/.test(s) ? 2 : -1;
    rankNoMid = (s) => /左/.test(s) ? 0 : /右/.test(s) ? 2 : 3;
    SPEC_COL = {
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
  }
});

// src/app/editor/business/transform/transformModel.ts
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
var PROP_SCALE_CATEGORIES, isPassthroughRow, cloneRow;
var init_transformModel = __esm({
  "src/app/editor/business/transform/transformModel.ts"() {
    "use strict";
    init_reviewRows();
    init_materialRules();
    init_transformSpec();
    PROP_SCALE_CATEGORIES = /* @__PURE__ */ new Set([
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
    isPassthroughRow = (r, i) => i === 0 || !r || r.length < 10;
    cloneRow = (r) => r.slice();
  }
});

// src/app/editor/business/transform/transformParams.ts
function transformOpsOf(node) {
  const data = businessOf(node);
  const ops = data?.transform?.ops;
  return Array.isArray(ops) ? ops : [];
}
var init_transformParams = __esm({
  "src/app/editor/business/transform/transformParams.ts"() {
    "use strict";
    init_types();
  }
});

// src/app/editor/business/flow/transformProducer.ts
function rowsOf(sources) {
  const table = [];
  const rids = [];
  for (const s of sources) {
    if (s.sourceKind !== "rows") continue;
    const payload = s.payload;
    table.push((payload.c ?? []).slice());
    rids.push(String(payload.rid ?? s.identity ?? ""));
  }
  if (!table.length) return null;
  return { table, rids };
}
function reattachRids(transformed, original) {
  const fp = (r) => `${r[0] ?? ""}\0${r[1] ?? ""}\0${r[2] ?? ""}`;
  const pool = /* @__PURE__ */ new Map();
  for (let i = 0; i < original.table.length; i += 1) {
    const k = fp(original.table[i]);
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(original.rids[i] ?? "");
  }
  const out = [];
  let fresh = 0;
  for (const row of transformed) {
    const q = pool.get(fp(row));
    if (q && q.length) out.push(q.shift());
    else {
      out.push(`t-new-${fresh}`);
      fresh += 1;
    }
  }
  return out;
}
var transformProducer;
var init_transformProducer = __esm({
  "src/app/editor/business/flow/transformProducer.ts"() {
    "use strict";
    init_transformModel();
    init_source();
    init_transformParams();
    transformProducer = (node, ctx) => {
      const rowSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows") : [];
      const ops = transformOpsOf(node);
      const upstream = rowsOf(rowSources);
      if (!upstream) return [];
      const HEAD = new Array(12).fill("");
      const transformedAll = applyTransforms([HEAD, ...upstream.table], ops);
      const transformed = transformedAll.slice(1);
      const rids = reattachRids(transformed, upstream);
      return transformed.map((cells, i) => ({
        fromNodeId: node.id,
        fromPort: "",
        sourceKind: "rows",
        identity: rids[i],
        payload: { rid: rids[i], c: cells.slice() }
      }));
    };
  }
});

// node_modules/react/cjs/react.production.js
var require_react_production = __commonJS({
  "node_modules/react/cjs/react.production.js"(exports) {
    "use strict";
    var REACT_ELEMENT_TYPE = /* @__PURE__ */ Symbol.for("react.transitional.element");
    var REACT_PORTAL_TYPE = /* @__PURE__ */ Symbol.for("react.portal");
    var REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment");
    var REACT_STRICT_MODE_TYPE = /* @__PURE__ */ Symbol.for("react.strict_mode");
    var REACT_PROFILER_TYPE = /* @__PURE__ */ Symbol.for("react.profiler");
    var REACT_CONSUMER_TYPE = /* @__PURE__ */ Symbol.for("react.consumer");
    var REACT_CONTEXT_TYPE = /* @__PURE__ */ Symbol.for("react.context");
    var REACT_FORWARD_REF_TYPE = /* @__PURE__ */ Symbol.for("react.forward_ref");
    var REACT_SUSPENSE_TYPE = /* @__PURE__ */ Symbol.for("react.suspense");
    var REACT_MEMO_TYPE = /* @__PURE__ */ Symbol.for("react.memo");
    var REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy");
    var REACT_ACTIVITY_TYPE = /* @__PURE__ */ Symbol.for("react.activity");
    var MAYBE_ITERATOR_SYMBOL = Symbol.iterator;
    function getIteratorFn(maybeIterable) {
      if (null === maybeIterable || "object" !== typeof maybeIterable) return null;
      maybeIterable = MAYBE_ITERATOR_SYMBOL && maybeIterable[MAYBE_ITERATOR_SYMBOL] || maybeIterable["@@iterator"];
      return "function" === typeof maybeIterable ? maybeIterable : null;
    }
    var ReactNoopUpdateQueue = {
      isMounted: function() {
        return false;
      },
      enqueueForceUpdate: function() {
      },
      enqueueReplaceState: function() {
      },
      enqueueSetState: function() {
      }
    };
    var assign = Object.assign;
    var emptyObject = {};
    function Component(props, context, updater) {
      this.props = props;
      this.context = context;
      this.refs = emptyObject;
      this.updater = updater || ReactNoopUpdateQueue;
    }
    Component.prototype.isReactComponent = {};
    Component.prototype.setState = function(partialState, callback) {
      if ("object" !== typeof partialState && "function" !== typeof partialState && null != partialState)
        throw Error(
          "takes an object of state variables to update or a function which returns an object of state variables."
        );
      this.updater.enqueueSetState(this, partialState, callback, "setState");
    };
    Component.prototype.forceUpdate = function(callback) {
      this.updater.enqueueForceUpdate(this, callback, "forceUpdate");
    };
    function ComponentDummy() {
    }
    ComponentDummy.prototype = Component.prototype;
    function PureComponent(props, context, updater) {
      this.props = props;
      this.context = context;
      this.refs = emptyObject;
      this.updater = updater || ReactNoopUpdateQueue;
    }
    var pureComponentPrototype = PureComponent.prototype = new ComponentDummy();
    pureComponentPrototype.constructor = PureComponent;
    assign(pureComponentPrototype, Component.prototype);
    pureComponentPrototype.isPureReactComponent = true;
    var isArrayImpl = Array.isArray;
    function noop() {
    }
    var ReactSharedInternals = { H: null, A: null, T: null, S: null };
    var hasOwnProperty = Object.prototype.hasOwnProperty;
    function ReactElement(type, key, props) {
      var refProp = props.ref;
      return {
        $$typeof: REACT_ELEMENT_TYPE,
        type,
        key,
        ref: void 0 !== refProp ? refProp : null,
        props
      };
    }
    function cloneAndReplaceKey(oldElement, newKey) {
      return ReactElement(oldElement.type, newKey, oldElement.props);
    }
    function isValidElement(object) {
      return "object" === typeof object && null !== object && object.$$typeof === REACT_ELEMENT_TYPE;
    }
    function escape(key) {
      var escaperLookup = { "=": "=0", ":": "=2" };
      return "$" + key.replace(/[=:]/g, function(match) {
        return escaperLookup[match];
      });
    }
    var userProvidedKeyEscapeRegex = /\/+/g;
    function getElementKey(element, index) {
      return "object" === typeof element && null !== element && null != element.key ? escape("" + element.key) : index.toString(36);
    }
    function resolveThenable(thenable) {
      switch (thenable.status) {
        case "fulfilled":
          return thenable.value;
        case "rejected":
          throw thenable.reason;
        default:
          switch ("string" === typeof thenable.status ? thenable.then(noop, noop) : (thenable.status = "pending", thenable.then(
            function(fulfilledValue) {
              "pending" === thenable.status && (thenable.status = "fulfilled", thenable.value = fulfilledValue);
            },
            function(error) {
              "pending" === thenable.status && (thenable.status = "rejected", thenable.reason = error);
            }
          )), thenable.status) {
            case "fulfilled":
              return thenable.value;
            case "rejected":
              throw thenable.reason;
          }
      }
      throw thenable;
    }
    function mapIntoArray(children, array, escapedPrefix, nameSoFar, callback) {
      var type = typeof children;
      if ("undefined" === type || "boolean" === type) children = null;
      var invokeCallback = false;
      if (null === children) invokeCallback = true;
      else
        switch (type) {
          case "bigint":
          case "string":
          case "number":
            invokeCallback = true;
            break;
          case "object":
            switch (children.$$typeof) {
              case REACT_ELEMENT_TYPE:
              case REACT_PORTAL_TYPE:
                invokeCallback = true;
                break;
              case REACT_LAZY_TYPE:
                return invokeCallback = children._init, mapIntoArray(
                  invokeCallback(children._payload),
                  array,
                  escapedPrefix,
                  nameSoFar,
                  callback
                );
            }
        }
      if (invokeCallback)
        return callback = callback(children), invokeCallback = "" === nameSoFar ? "." + getElementKey(children, 0) : nameSoFar, isArrayImpl(callback) ? (escapedPrefix = "", null != invokeCallback && (escapedPrefix = invokeCallback.replace(userProvidedKeyEscapeRegex, "$&/") + "/"), mapIntoArray(callback, array, escapedPrefix, "", function(c) {
          return c;
        })) : null != callback && (isValidElement(callback) && (callback = cloneAndReplaceKey(
          callback,
          escapedPrefix + (null == callback.key || children && children.key === callback.key ? "" : ("" + callback.key).replace(
            userProvidedKeyEscapeRegex,
            "$&/"
          ) + "/") + invokeCallback
        )), array.push(callback)), 1;
      invokeCallback = 0;
      var nextNamePrefix = "" === nameSoFar ? "." : nameSoFar + ":";
      if (isArrayImpl(children))
        for (var i = 0; i < children.length; i++)
          nameSoFar = children[i], type = nextNamePrefix + getElementKey(nameSoFar, i), invokeCallback += mapIntoArray(
            nameSoFar,
            array,
            escapedPrefix,
            type,
            callback
          );
      else if (i = getIteratorFn(children), "function" === typeof i)
        for (children = i.call(children), i = 0; !(nameSoFar = children.next()).done; )
          nameSoFar = nameSoFar.value, type = nextNamePrefix + getElementKey(nameSoFar, i++), invokeCallback += mapIntoArray(
            nameSoFar,
            array,
            escapedPrefix,
            type,
            callback
          );
      else if ("object" === type) {
        if ("function" === typeof children.then)
          return mapIntoArray(
            resolveThenable(children),
            array,
            escapedPrefix,
            nameSoFar,
            callback
          );
        array = String(children);
        throw Error(
          "Objects are not valid as a React child (found: " + ("[object Object]" === array ? "object with keys {" + Object.keys(children).join(", ") + "}" : array) + "). If you meant to render a collection of children, use an array instead."
        );
      }
      return invokeCallback;
    }
    function mapChildren(children, func, context) {
      if (null == children) return children;
      var result = [], count = 0;
      mapIntoArray(children, result, "", "", function(child) {
        return func.call(context, child, count++);
      });
      return result;
    }
    function lazyInitializer(payload) {
      if (-1 === payload._status) {
        var ctor = payload._result;
        ctor = ctor();
        ctor.then(
          function(moduleObject) {
            if (0 === payload._status || -1 === payload._status)
              payload._status = 1, payload._result = moduleObject;
          },
          function(error) {
            if (0 === payload._status || -1 === payload._status)
              payload._status = 2, payload._result = error;
          }
        );
        -1 === payload._status && (payload._status = 0, payload._result = ctor);
      }
      if (1 === payload._status) return payload._result.default;
      throw payload._result;
    }
    var reportGlobalError = "function" === typeof reportError ? reportError : function(error) {
      if ("object" === typeof window && "function" === typeof window.ErrorEvent) {
        var event = new window.ErrorEvent("error", {
          bubbles: true,
          cancelable: true,
          message: "object" === typeof error && null !== error && "string" === typeof error.message ? String(error.message) : String(error),
          error
        });
        if (!window.dispatchEvent(event)) return;
      } else if ("object" === typeof process && "function" === typeof process.emit) {
        process.emit("uncaughtException", error);
        return;
      }
      console.error(error);
    };
    var Children = {
      map: mapChildren,
      forEach: function(children, forEachFunc, forEachContext) {
        mapChildren(
          children,
          function() {
            forEachFunc.apply(this, arguments);
          },
          forEachContext
        );
      },
      count: function(children) {
        var n = 0;
        mapChildren(children, function() {
          n++;
        });
        return n;
      },
      toArray: function(children) {
        return mapChildren(children, function(child) {
          return child;
        }) || [];
      },
      only: function(children) {
        if (!isValidElement(children))
          throw Error(
            "React.Children.only expected to receive a single React element child."
          );
        return children;
      }
    };
    exports.Activity = REACT_ACTIVITY_TYPE;
    exports.Children = Children;
    exports.Component = Component;
    exports.Fragment = REACT_FRAGMENT_TYPE;
    exports.Profiler = REACT_PROFILER_TYPE;
    exports.PureComponent = PureComponent;
    exports.StrictMode = REACT_STRICT_MODE_TYPE;
    exports.Suspense = REACT_SUSPENSE_TYPE;
    exports.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = ReactSharedInternals;
    exports.__COMPILER_RUNTIME = {
      __proto__: null,
      c: function(size) {
        return ReactSharedInternals.H.useMemoCache(size);
      }
    };
    exports.cache = function(fn) {
      return function() {
        return fn.apply(null, arguments);
      };
    };
    exports.cacheSignal = function() {
      return null;
    };
    exports.cloneElement = function(element, config, children) {
      if (null === element || void 0 === element)
        throw Error(
          "The argument must be a React element, but you passed " + element + "."
        );
      var props = assign({}, element.props), key = element.key;
      if (null != config)
        for (propName in void 0 !== config.key && (key = "" + config.key), config)
          !hasOwnProperty.call(config, propName) || "key" === propName || "__self" === propName || "__source" === propName || "ref" === propName && void 0 === config.ref || (props[propName] = config[propName]);
      var propName = arguments.length - 2;
      if (1 === propName) props.children = children;
      else if (1 < propName) {
        for (var childArray = Array(propName), i = 0; i < propName; i++)
          childArray[i] = arguments[i + 2];
        props.children = childArray;
      }
      return ReactElement(element.type, key, props);
    };
    exports.createContext = function(defaultValue) {
      defaultValue = {
        $$typeof: REACT_CONTEXT_TYPE,
        _currentValue: defaultValue,
        _currentValue2: defaultValue,
        _threadCount: 0,
        Provider: null,
        Consumer: null
      };
      defaultValue.Provider = defaultValue;
      defaultValue.Consumer = {
        $$typeof: REACT_CONSUMER_TYPE,
        _context: defaultValue
      };
      return defaultValue;
    };
    exports.createElement = function(type, config, children) {
      var propName, props = {}, key = null;
      if (null != config)
        for (propName in void 0 !== config.key && (key = "" + config.key), config)
          hasOwnProperty.call(config, propName) && "key" !== propName && "__self" !== propName && "__source" !== propName && (props[propName] = config[propName]);
      var childrenLength = arguments.length - 2;
      if (1 === childrenLength) props.children = children;
      else if (1 < childrenLength) {
        for (var childArray = Array(childrenLength), i = 0; i < childrenLength; i++)
          childArray[i] = arguments[i + 2];
        props.children = childArray;
      }
      if (type && type.defaultProps)
        for (propName in childrenLength = type.defaultProps, childrenLength)
          void 0 === props[propName] && (props[propName] = childrenLength[propName]);
      return ReactElement(type, key, props);
    };
    exports.createRef = function() {
      return { current: null };
    };
    exports.forwardRef = function(render) {
      return { $$typeof: REACT_FORWARD_REF_TYPE, render };
    };
    exports.isValidElement = isValidElement;
    exports.lazy = function(ctor) {
      return {
        $$typeof: REACT_LAZY_TYPE,
        _payload: { _status: -1, _result: ctor },
        _init: lazyInitializer
      };
    };
    exports.memo = function(type, compare) {
      return {
        $$typeof: REACT_MEMO_TYPE,
        type,
        compare: void 0 === compare ? null : compare
      };
    };
    exports.startTransition = function(scope) {
      var prevTransition = ReactSharedInternals.T, currentTransition = {};
      ReactSharedInternals.T = currentTransition;
      try {
        var returnValue = scope(), onStartTransitionFinish = ReactSharedInternals.S;
        null !== onStartTransitionFinish && onStartTransitionFinish(currentTransition, returnValue);
        "object" === typeof returnValue && null !== returnValue && "function" === typeof returnValue.then && returnValue.then(noop, reportGlobalError);
      } catch (error) {
        reportGlobalError(error);
      } finally {
        null !== prevTransition && null !== currentTransition.types && (prevTransition.types = currentTransition.types), ReactSharedInternals.T = prevTransition;
      }
    };
    exports.unstable_useCacheRefresh = function() {
      return ReactSharedInternals.H.useCacheRefresh();
    };
    exports.use = function(usable) {
      return ReactSharedInternals.H.use(usable);
    };
    exports.useActionState = function(action, initialState, permalink) {
      return ReactSharedInternals.H.useActionState(action, initialState, permalink);
    };
    exports.useCallback = function(callback, deps) {
      return ReactSharedInternals.H.useCallback(callback, deps);
    };
    exports.useContext = function(Context) {
      return ReactSharedInternals.H.useContext(Context);
    };
    exports.useDebugValue = function() {
    };
    exports.useDeferredValue = function(value, initialValue) {
      return ReactSharedInternals.H.useDeferredValue(value, initialValue);
    };
    exports.useEffect = function(create, deps) {
      return ReactSharedInternals.H.useEffect(create, deps);
    };
    exports.useEffectEvent = function(callback) {
      return ReactSharedInternals.H.useEffectEvent(callback);
    };
    exports.useId = function() {
      return ReactSharedInternals.H.useId();
    };
    exports.useImperativeHandle = function(ref, create, deps) {
      return ReactSharedInternals.H.useImperativeHandle(ref, create, deps);
    };
    exports.useInsertionEffect = function(create, deps) {
      return ReactSharedInternals.H.useInsertionEffect(create, deps);
    };
    exports.useLayoutEffect = function(create, deps) {
      return ReactSharedInternals.H.useLayoutEffect(create, deps);
    };
    exports.useMemo = function(create, deps) {
      return ReactSharedInternals.H.useMemo(create, deps);
    };
    exports.useOptimistic = function(passthrough, reducer) {
      return ReactSharedInternals.H.useOptimistic(passthrough, reducer);
    };
    exports.useReducer = function(reducer, initialArg, init) {
      return ReactSharedInternals.H.useReducer(reducer, initialArg, init);
    };
    exports.useRef = function(initialValue) {
      return ReactSharedInternals.H.useRef(initialValue);
    };
    exports.useState = function(initialState) {
      return ReactSharedInternals.H.useState(initialState);
    };
    exports.useSyncExternalStore = function(subscribe, getSnapshot, getServerSnapshot) {
      return ReactSharedInternals.H.useSyncExternalStore(
        subscribe,
        getSnapshot,
        getServerSnapshot
      );
    };
    exports.useTransition = function() {
      return ReactSharedInternals.H.useTransition();
    };
    exports.version = "19.2.5";
  }
});

// node_modules/react/cjs/react.development.js
var require_react_development = __commonJS({
  "node_modules/react/cjs/react.development.js"(exports, module) {
    "use strict";
    "production" !== process.env.NODE_ENV && (function() {
      function defineDeprecationWarning(methodName, info) {
        Object.defineProperty(Component.prototype, methodName, {
          get: function() {
            console.warn(
              "%s(...) is deprecated in plain JavaScript React classes. %s",
              info[0],
              info[1]
            );
          }
        });
      }
      function getIteratorFn(maybeIterable) {
        if (null === maybeIterable || "object" !== typeof maybeIterable)
          return null;
        maybeIterable = MAYBE_ITERATOR_SYMBOL && maybeIterable[MAYBE_ITERATOR_SYMBOL] || maybeIterable["@@iterator"];
        return "function" === typeof maybeIterable ? maybeIterable : null;
      }
      function warnNoop(publicInstance, callerName) {
        publicInstance = (publicInstance = publicInstance.constructor) && (publicInstance.displayName || publicInstance.name) || "ReactClass";
        var warningKey = publicInstance + "." + callerName;
        didWarnStateUpdateForUnmountedComponent[warningKey] || (console.error(
          "Can't call %s on a component that is not yet mounted. This is a no-op, but it might indicate a bug in your application. Instead, assign to `this.state` directly or define a `state = {};` class property with the desired state in the %s component.",
          callerName,
          publicInstance
        ), didWarnStateUpdateForUnmountedComponent[warningKey] = true);
      }
      function Component(props, context, updater) {
        this.props = props;
        this.context = context;
        this.refs = emptyObject;
        this.updater = updater || ReactNoopUpdateQueue;
      }
      function ComponentDummy() {
      }
      function PureComponent(props, context, updater) {
        this.props = props;
        this.context = context;
        this.refs = emptyObject;
        this.updater = updater || ReactNoopUpdateQueue;
      }
      function noop() {
      }
      function testStringCoercion(value) {
        return "" + value;
      }
      function checkKeyStringCoercion(value) {
        try {
          testStringCoercion(value);
          var JSCompiler_inline_result = false;
        } catch (e) {
          JSCompiler_inline_result = true;
        }
        if (JSCompiler_inline_result) {
          JSCompiler_inline_result = console;
          var JSCompiler_temp_const = JSCompiler_inline_result.error;
          var JSCompiler_inline_result$jscomp$0 = "function" === typeof Symbol && Symbol.toStringTag && value[Symbol.toStringTag] || value.constructor.name || "Object";
          JSCompiler_temp_const.call(
            JSCompiler_inline_result,
            "The provided key is an unsupported type %s. This value must be coerced to a string before using it here.",
            JSCompiler_inline_result$jscomp$0
          );
          return testStringCoercion(value);
        }
      }
      function getComponentNameFromType(type) {
        if (null == type) return null;
        if ("function" === typeof type)
          return type.$$typeof === REACT_CLIENT_REFERENCE ? null : type.displayName || type.name || null;
        if ("string" === typeof type) return type;
        switch (type) {
          case REACT_FRAGMENT_TYPE:
            return "Fragment";
          case REACT_PROFILER_TYPE:
            return "Profiler";
          case REACT_STRICT_MODE_TYPE:
            return "StrictMode";
          case REACT_SUSPENSE_TYPE:
            return "Suspense";
          case REACT_SUSPENSE_LIST_TYPE:
            return "SuspenseList";
          case REACT_ACTIVITY_TYPE:
            return "Activity";
        }
        if ("object" === typeof type)
          switch ("number" === typeof type.tag && console.error(
            "Received an unexpected object in getComponentNameFromType(). This is likely a bug in React. Please file an issue."
          ), type.$$typeof) {
            case REACT_PORTAL_TYPE:
              return "Portal";
            case REACT_CONTEXT_TYPE:
              return type.displayName || "Context";
            case REACT_CONSUMER_TYPE:
              return (type._context.displayName || "Context") + ".Consumer";
            case REACT_FORWARD_REF_TYPE:
              var innerType = type.render;
              type = type.displayName;
              type || (type = innerType.displayName || innerType.name || "", type = "" !== type ? "ForwardRef(" + type + ")" : "ForwardRef");
              return type;
            case REACT_MEMO_TYPE:
              return innerType = type.displayName || null, null !== innerType ? innerType : getComponentNameFromType(type.type) || "Memo";
            case REACT_LAZY_TYPE:
              innerType = type._payload;
              type = type._init;
              try {
                return getComponentNameFromType(type(innerType));
              } catch (x) {
              }
          }
        return null;
      }
      function getTaskName(type) {
        if (type === REACT_FRAGMENT_TYPE) return "<>";
        if ("object" === typeof type && null !== type && type.$$typeof === REACT_LAZY_TYPE)
          return "<...>";
        try {
          var name = getComponentNameFromType(type);
          return name ? "<" + name + ">" : "<...>";
        } catch (x) {
          return "<...>";
        }
      }
      function getOwner() {
        var dispatcher = ReactSharedInternals.A;
        return null === dispatcher ? null : dispatcher.getOwner();
      }
      function UnknownOwner() {
        return Error("react-stack-top-frame");
      }
      function hasValidKey(config) {
        if (hasOwnProperty.call(config, "key")) {
          var getter = Object.getOwnPropertyDescriptor(config, "key").get;
          if (getter && getter.isReactWarning) return false;
        }
        return void 0 !== config.key;
      }
      function defineKeyPropWarningGetter(props, displayName) {
        function warnAboutAccessingKey() {
          specialPropKeyWarningShown || (specialPropKeyWarningShown = true, console.error(
            "%s: `key` is not a prop. Trying to access it will result in `undefined` being returned. If you need to access the same value within the child component, you should pass it as a different prop. (https://react.dev/link/special-props)",
            displayName
          ));
        }
        warnAboutAccessingKey.isReactWarning = true;
        Object.defineProperty(props, "key", {
          get: warnAboutAccessingKey,
          configurable: true
        });
      }
      function elementRefGetterWithDeprecationWarning() {
        var componentName = getComponentNameFromType(this.type);
        didWarnAboutElementRef[componentName] || (didWarnAboutElementRef[componentName] = true, console.error(
          "Accessing element.ref was removed in React 19. ref is now a regular prop. It will be removed from the JSX Element type in a future release."
        ));
        componentName = this.props.ref;
        return void 0 !== componentName ? componentName : null;
      }
      function ReactElement(type, key, props, owner, debugStack, debugTask) {
        var refProp = props.ref;
        type = {
          $$typeof: REACT_ELEMENT_TYPE,
          type,
          key,
          props,
          _owner: owner
        };
        null !== (void 0 !== refProp ? refProp : null) ? Object.defineProperty(type, "ref", {
          enumerable: false,
          get: elementRefGetterWithDeprecationWarning
        }) : Object.defineProperty(type, "ref", { enumerable: false, value: null });
        type._store = {};
        Object.defineProperty(type._store, "validated", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: 0
        });
        Object.defineProperty(type, "_debugInfo", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: null
        });
        Object.defineProperty(type, "_debugStack", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: debugStack
        });
        Object.defineProperty(type, "_debugTask", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: debugTask
        });
        Object.freeze && (Object.freeze(type.props), Object.freeze(type));
        return type;
      }
      function cloneAndReplaceKey(oldElement, newKey) {
        newKey = ReactElement(
          oldElement.type,
          newKey,
          oldElement.props,
          oldElement._owner,
          oldElement._debugStack,
          oldElement._debugTask
        );
        oldElement._store && (newKey._store.validated = oldElement._store.validated);
        return newKey;
      }
      function validateChildKeys(node) {
        isValidElement(node) ? node._store && (node._store.validated = 1) : "object" === typeof node && null !== node && node.$$typeof === REACT_LAZY_TYPE && ("fulfilled" === node._payload.status ? isValidElement(node._payload.value) && node._payload.value._store && (node._payload.value._store.validated = 1) : node._store && (node._store.validated = 1));
      }
      function isValidElement(object) {
        return "object" === typeof object && null !== object && object.$$typeof === REACT_ELEMENT_TYPE;
      }
      function escape(key) {
        var escaperLookup = { "=": "=0", ":": "=2" };
        return "$" + key.replace(/[=:]/g, function(match) {
          return escaperLookup[match];
        });
      }
      function getElementKey(element, index) {
        return "object" === typeof element && null !== element && null != element.key ? (checkKeyStringCoercion(element.key), escape("" + element.key)) : index.toString(36);
      }
      function resolveThenable(thenable) {
        switch (thenable.status) {
          case "fulfilled":
            return thenable.value;
          case "rejected":
            throw thenable.reason;
          default:
            switch ("string" === typeof thenable.status ? thenable.then(noop, noop) : (thenable.status = "pending", thenable.then(
              function(fulfilledValue) {
                "pending" === thenable.status && (thenable.status = "fulfilled", thenable.value = fulfilledValue);
              },
              function(error) {
                "pending" === thenable.status && (thenable.status = "rejected", thenable.reason = error);
              }
            )), thenable.status) {
              case "fulfilled":
                return thenable.value;
              case "rejected":
                throw thenable.reason;
            }
        }
        throw thenable;
      }
      function mapIntoArray(children, array, escapedPrefix, nameSoFar, callback) {
        var type = typeof children;
        if ("undefined" === type || "boolean" === type) children = null;
        var invokeCallback = false;
        if (null === children) invokeCallback = true;
        else
          switch (type) {
            case "bigint":
            case "string":
            case "number":
              invokeCallback = true;
              break;
            case "object":
              switch (children.$$typeof) {
                case REACT_ELEMENT_TYPE:
                case REACT_PORTAL_TYPE:
                  invokeCallback = true;
                  break;
                case REACT_LAZY_TYPE:
                  return invokeCallback = children._init, mapIntoArray(
                    invokeCallback(children._payload),
                    array,
                    escapedPrefix,
                    nameSoFar,
                    callback
                  );
              }
          }
        if (invokeCallback) {
          invokeCallback = children;
          callback = callback(invokeCallback);
          var childKey = "" === nameSoFar ? "." + getElementKey(invokeCallback, 0) : nameSoFar;
          isArrayImpl(callback) ? (escapedPrefix = "", null != childKey && (escapedPrefix = childKey.replace(userProvidedKeyEscapeRegex, "$&/") + "/"), mapIntoArray(callback, array, escapedPrefix, "", function(c) {
            return c;
          })) : null != callback && (isValidElement(callback) && (null != callback.key && (invokeCallback && invokeCallback.key === callback.key || checkKeyStringCoercion(callback.key)), escapedPrefix = cloneAndReplaceKey(
            callback,
            escapedPrefix + (null == callback.key || invokeCallback && invokeCallback.key === callback.key ? "" : ("" + callback.key).replace(
              userProvidedKeyEscapeRegex,
              "$&/"
            ) + "/") + childKey
          ), "" !== nameSoFar && null != invokeCallback && isValidElement(invokeCallback) && null == invokeCallback.key && invokeCallback._store && !invokeCallback._store.validated && (escapedPrefix._store.validated = 2), callback = escapedPrefix), array.push(callback));
          return 1;
        }
        invokeCallback = 0;
        childKey = "" === nameSoFar ? "." : nameSoFar + ":";
        if (isArrayImpl(children))
          for (var i = 0; i < children.length; i++)
            nameSoFar = children[i], type = childKey + getElementKey(nameSoFar, i), invokeCallback += mapIntoArray(
              nameSoFar,
              array,
              escapedPrefix,
              type,
              callback
            );
        else if (i = getIteratorFn(children), "function" === typeof i)
          for (i === children.entries && (didWarnAboutMaps || console.warn(
            "Using Maps as children is not supported. Use an array of keyed ReactElements instead."
          ), didWarnAboutMaps = true), children = i.call(children), i = 0; !(nameSoFar = children.next()).done; )
            nameSoFar = nameSoFar.value, type = childKey + getElementKey(nameSoFar, i++), invokeCallback += mapIntoArray(
              nameSoFar,
              array,
              escapedPrefix,
              type,
              callback
            );
        else if ("object" === type) {
          if ("function" === typeof children.then)
            return mapIntoArray(
              resolveThenable(children),
              array,
              escapedPrefix,
              nameSoFar,
              callback
            );
          array = String(children);
          throw Error(
            "Objects are not valid as a React child (found: " + ("[object Object]" === array ? "object with keys {" + Object.keys(children).join(", ") + "}" : array) + "). If you meant to render a collection of children, use an array instead."
          );
        }
        return invokeCallback;
      }
      function mapChildren(children, func, context) {
        if (null == children) return children;
        var result = [], count = 0;
        mapIntoArray(children, result, "", "", function(child) {
          return func.call(context, child, count++);
        });
        return result;
      }
      function lazyInitializer(payload) {
        if (-1 === payload._status) {
          var ioInfo = payload._ioInfo;
          null != ioInfo && (ioInfo.start = ioInfo.end = performance.now());
          ioInfo = payload._result;
          var thenable = ioInfo();
          thenable.then(
            function(moduleObject) {
              if (0 === payload._status || -1 === payload._status) {
                payload._status = 1;
                payload._result = moduleObject;
                var _ioInfo = payload._ioInfo;
                null != _ioInfo && (_ioInfo.end = performance.now());
                void 0 === thenable.status && (thenable.status = "fulfilled", thenable.value = moduleObject);
              }
            },
            function(error) {
              if (0 === payload._status || -1 === payload._status) {
                payload._status = 2;
                payload._result = error;
                var _ioInfo2 = payload._ioInfo;
                null != _ioInfo2 && (_ioInfo2.end = performance.now());
                void 0 === thenable.status && (thenable.status = "rejected", thenable.reason = error);
              }
            }
          );
          ioInfo = payload._ioInfo;
          if (null != ioInfo) {
            ioInfo.value = thenable;
            var displayName = thenable.displayName;
            "string" === typeof displayName && (ioInfo.name = displayName);
          }
          -1 === payload._status && (payload._status = 0, payload._result = thenable);
        }
        if (1 === payload._status)
          return ioInfo = payload._result, void 0 === ioInfo && console.error(
            "lazy: Expected the result of a dynamic import() call. Instead received: %s\n\nYour code should look like: \n  const MyComponent = lazy(() => import('./MyComponent'))\n\nDid you accidentally put curly braces around the import?",
            ioInfo
          ), "default" in ioInfo || console.error(
            "lazy: Expected the result of a dynamic import() call. Instead received: %s\n\nYour code should look like: \n  const MyComponent = lazy(() => import('./MyComponent'))",
            ioInfo
          ), ioInfo.default;
        throw payload._result;
      }
      function resolveDispatcher() {
        var dispatcher = ReactSharedInternals.H;
        null === dispatcher && console.error(
          "Invalid hook call. Hooks can only be called inside of the body of a function component. This could happen for one of the following reasons:\n1. You might have mismatching versions of React and the renderer (such as React DOM)\n2. You might be breaking the Rules of Hooks\n3. You might have more than one copy of React in the same app\nSee https://react.dev/link/invalid-hook-call for tips about how to debug and fix this problem."
        );
        return dispatcher;
      }
      function releaseAsyncTransition() {
        ReactSharedInternals.asyncTransitions--;
      }
      function enqueueTask(task) {
        if (null === enqueueTaskImpl)
          try {
            var requireString = ("require" + Math.random()).slice(0, 7);
            enqueueTaskImpl = (module && module[requireString]).call(
              module,
              "timers"
            ).setImmediate;
          } catch (_err) {
            enqueueTaskImpl = function(callback) {
              false === didWarnAboutMessageChannel && (didWarnAboutMessageChannel = true, "undefined" === typeof MessageChannel && console.error(
                "This browser does not have a MessageChannel implementation, so enqueuing tasks via await act(async () => ...) will fail. Please file an issue at https://github.com/facebook/react/issues if you encounter this warning."
              ));
              var channel = new MessageChannel();
              channel.port1.onmessage = callback;
              channel.port2.postMessage(void 0);
            };
          }
        return enqueueTaskImpl(task);
      }
      function aggregateErrors(errors) {
        return 1 < errors.length && "function" === typeof AggregateError ? new AggregateError(errors) : errors[0];
      }
      function popActScope(prevActQueue, prevActScopeDepth) {
        prevActScopeDepth !== actScopeDepth - 1 && console.error(
          "You seem to have overlapping act() calls, this is not supported. Be sure to await previous act() calls before making a new one. "
        );
        actScopeDepth = prevActScopeDepth;
      }
      function recursivelyFlushAsyncActWork(returnValue, resolve, reject) {
        var queue = ReactSharedInternals.actQueue;
        if (null !== queue)
          if (0 !== queue.length)
            try {
              flushActQueue(queue);
              enqueueTask(function() {
                return recursivelyFlushAsyncActWork(returnValue, resolve, reject);
              });
              return;
            } catch (error) {
              ReactSharedInternals.thrownErrors.push(error);
            }
          else ReactSharedInternals.actQueue = null;
        0 < ReactSharedInternals.thrownErrors.length ? (queue = aggregateErrors(ReactSharedInternals.thrownErrors), ReactSharedInternals.thrownErrors.length = 0, reject(queue)) : resolve(returnValue);
      }
      function flushActQueue(queue) {
        if (!isFlushing) {
          isFlushing = true;
          var i = 0;
          try {
            for (; i < queue.length; i++) {
              var callback = queue[i];
              do {
                ReactSharedInternals.didUsePromise = false;
                var continuation = callback(false);
                if (null !== continuation) {
                  if (ReactSharedInternals.didUsePromise) {
                    queue[i] = callback;
                    queue.splice(0, i);
                    return;
                  }
                  callback = continuation;
                } else break;
              } while (1);
            }
            queue.length = 0;
          } catch (error) {
            queue.splice(0, i + 1), ReactSharedInternals.thrownErrors.push(error);
          } finally {
            isFlushing = false;
          }
        }
      }
      "undefined" !== typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ && "function" === typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStart && __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStart(Error());
      var REACT_ELEMENT_TYPE = /* @__PURE__ */ Symbol.for("react.transitional.element"), REACT_PORTAL_TYPE = /* @__PURE__ */ Symbol.for("react.portal"), REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment"), REACT_STRICT_MODE_TYPE = /* @__PURE__ */ Symbol.for("react.strict_mode"), REACT_PROFILER_TYPE = /* @__PURE__ */ Symbol.for("react.profiler"), REACT_CONSUMER_TYPE = /* @__PURE__ */ Symbol.for("react.consumer"), REACT_CONTEXT_TYPE = /* @__PURE__ */ Symbol.for("react.context"), REACT_FORWARD_REF_TYPE = /* @__PURE__ */ Symbol.for("react.forward_ref"), REACT_SUSPENSE_TYPE = /* @__PURE__ */ Symbol.for("react.suspense"), REACT_SUSPENSE_LIST_TYPE = /* @__PURE__ */ Symbol.for("react.suspense_list"), REACT_MEMO_TYPE = /* @__PURE__ */ Symbol.for("react.memo"), REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy"), REACT_ACTIVITY_TYPE = /* @__PURE__ */ Symbol.for("react.activity"), MAYBE_ITERATOR_SYMBOL = Symbol.iterator, didWarnStateUpdateForUnmountedComponent = {}, ReactNoopUpdateQueue = {
        isMounted: function() {
          return false;
        },
        enqueueForceUpdate: function(publicInstance) {
          warnNoop(publicInstance, "forceUpdate");
        },
        enqueueReplaceState: function(publicInstance) {
          warnNoop(publicInstance, "replaceState");
        },
        enqueueSetState: function(publicInstance) {
          warnNoop(publicInstance, "setState");
        }
      }, assign = Object.assign, emptyObject = {};
      Object.freeze(emptyObject);
      Component.prototype.isReactComponent = {};
      Component.prototype.setState = function(partialState, callback) {
        if ("object" !== typeof partialState && "function" !== typeof partialState && null != partialState)
          throw Error(
            "takes an object of state variables to update or a function which returns an object of state variables."
          );
        this.updater.enqueueSetState(this, partialState, callback, "setState");
      };
      Component.prototype.forceUpdate = function(callback) {
        this.updater.enqueueForceUpdate(this, callback, "forceUpdate");
      };
      var deprecatedAPIs = {
        isMounted: [
          "isMounted",
          "Instead, make sure to clean up subscriptions and pending requests in componentWillUnmount to prevent memory leaks."
        ],
        replaceState: [
          "replaceState",
          "Refactor your code to use setState instead (see https://github.com/facebook/react/issues/3236)."
        ]
      };
      for (fnName in deprecatedAPIs)
        deprecatedAPIs.hasOwnProperty(fnName) && defineDeprecationWarning(fnName, deprecatedAPIs[fnName]);
      ComponentDummy.prototype = Component.prototype;
      deprecatedAPIs = PureComponent.prototype = new ComponentDummy();
      deprecatedAPIs.constructor = PureComponent;
      assign(deprecatedAPIs, Component.prototype);
      deprecatedAPIs.isPureReactComponent = true;
      var isArrayImpl = Array.isArray, REACT_CLIENT_REFERENCE = /* @__PURE__ */ Symbol.for("react.client.reference"), ReactSharedInternals = {
        H: null,
        A: null,
        T: null,
        S: null,
        actQueue: null,
        asyncTransitions: 0,
        isBatchingLegacy: false,
        didScheduleLegacyUpdate: false,
        didUsePromise: false,
        thrownErrors: [],
        getCurrentStack: null,
        recentlyCreatedOwnerStacks: 0
      }, hasOwnProperty = Object.prototype.hasOwnProperty, createTask = console.createTask ? console.createTask : function() {
        return null;
      };
      deprecatedAPIs = {
        react_stack_bottom_frame: function(callStackForError) {
          return callStackForError();
        }
      };
      var specialPropKeyWarningShown, didWarnAboutOldJSXRuntime;
      var didWarnAboutElementRef = {};
      var unknownOwnerDebugStack = deprecatedAPIs.react_stack_bottom_frame.bind(
        deprecatedAPIs,
        UnknownOwner
      )();
      var unknownOwnerDebugTask = createTask(getTaskName(UnknownOwner));
      var didWarnAboutMaps = false, userProvidedKeyEscapeRegex = /\/+/g, reportGlobalError = "function" === typeof reportError ? reportError : function(error) {
        if ("object" === typeof window && "function" === typeof window.ErrorEvent) {
          var event = new window.ErrorEvent("error", {
            bubbles: true,
            cancelable: true,
            message: "object" === typeof error && null !== error && "string" === typeof error.message ? String(error.message) : String(error),
            error
          });
          if (!window.dispatchEvent(event)) return;
        } else if ("object" === typeof process && "function" === typeof process.emit) {
          process.emit("uncaughtException", error);
          return;
        }
        console.error(error);
      }, didWarnAboutMessageChannel = false, enqueueTaskImpl = null, actScopeDepth = 0, didWarnNoAwaitAct = false, isFlushing = false, queueSeveralMicrotasks = "function" === typeof queueMicrotask ? function(callback) {
        queueMicrotask(function() {
          return queueMicrotask(callback);
        });
      } : enqueueTask;
      deprecatedAPIs = Object.freeze({
        __proto__: null,
        c: function(size) {
          return resolveDispatcher().useMemoCache(size);
        }
      });
      var fnName = {
        map: mapChildren,
        forEach: function(children, forEachFunc, forEachContext) {
          mapChildren(
            children,
            function() {
              forEachFunc.apply(this, arguments);
            },
            forEachContext
          );
        },
        count: function(children) {
          var n = 0;
          mapChildren(children, function() {
            n++;
          });
          return n;
        },
        toArray: function(children) {
          return mapChildren(children, function(child) {
            return child;
          }) || [];
        },
        only: function(children) {
          if (!isValidElement(children))
            throw Error(
              "React.Children.only expected to receive a single React element child."
            );
          return children;
        }
      };
      exports.Activity = REACT_ACTIVITY_TYPE;
      exports.Children = fnName;
      exports.Component = Component;
      exports.Fragment = REACT_FRAGMENT_TYPE;
      exports.Profiler = REACT_PROFILER_TYPE;
      exports.PureComponent = PureComponent;
      exports.StrictMode = REACT_STRICT_MODE_TYPE;
      exports.Suspense = REACT_SUSPENSE_TYPE;
      exports.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = ReactSharedInternals;
      exports.__COMPILER_RUNTIME = deprecatedAPIs;
      exports.act = function(callback) {
        var prevActQueue = ReactSharedInternals.actQueue, prevActScopeDepth = actScopeDepth;
        actScopeDepth++;
        var queue = ReactSharedInternals.actQueue = null !== prevActQueue ? prevActQueue : [], didAwaitActCall = false;
        try {
          var result = callback();
        } catch (error) {
          ReactSharedInternals.thrownErrors.push(error);
        }
        if (0 < ReactSharedInternals.thrownErrors.length)
          throw popActScope(prevActQueue, prevActScopeDepth), callback = aggregateErrors(ReactSharedInternals.thrownErrors), ReactSharedInternals.thrownErrors.length = 0, callback;
        if (null !== result && "object" === typeof result && "function" === typeof result.then) {
          var thenable = result;
          queueSeveralMicrotasks(function() {
            didAwaitActCall || didWarnNoAwaitAct || (didWarnNoAwaitAct = true, console.error(
              "You called act(async () => ...) without await. This could lead to unexpected testing behaviour, interleaving multiple act calls and mixing their scopes. You should - await act(async () => ...);"
            ));
          });
          return {
            then: function(resolve, reject) {
              didAwaitActCall = true;
              thenable.then(
                function(returnValue) {
                  popActScope(prevActQueue, prevActScopeDepth);
                  if (0 === prevActScopeDepth) {
                    try {
                      flushActQueue(queue), enqueueTask(function() {
                        return recursivelyFlushAsyncActWork(
                          returnValue,
                          resolve,
                          reject
                        );
                      });
                    } catch (error$0) {
                      ReactSharedInternals.thrownErrors.push(error$0);
                    }
                    if (0 < ReactSharedInternals.thrownErrors.length) {
                      var _thrownError = aggregateErrors(
                        ReactSharedInternals.thrownErrors
                      );
                      ReactSharedInternals.thrownErrors.length = 0;
                      reject(_thrownError);
                    }
                  } else resolve(returnValue);
                },
                function(error) {
                  popActScope(prevActQueue, prevActScopeDepth);
                  0 < ReactSharedInternals.thrownErrors.length ? (error = aggregateErrors(
                    ReactSharedInternals.thrownErrors
                  ), ReactSharedInternals.thrownErrors.length = 0, reject(error)) : reject(error);
                }
              );
            }
          };
        }
        var returnValue$jscomp$0 = result;
        popActScope(prevActQueue, prevActScopeDepth);
        0 === prevActScopeDepth && (flushActQueue(queue), 0 !== queue.length && queueSeveralMicrotasks(function() {
          didAwaitActCall || didWarnNoAwaitAct || (didWarnNoAwaitAct = true, console.error(
            "A component suspended inside an `act` scope, but the `act` call was not awaited. When testing React components that depend on asynchronous data, you must await the result:\n\nawait act(() => ...)"
          ));
        }), ReactSharedInternals.actQueue = null);
        if (0 < ReactSharedInternals.thrownErrors.length)
          throw callback = aggregateErrors(ReactSharedInternals.thrownErrors), ReactSharedInternals.thrownErrors.length = 0, callback;
        return {
          then: function(resolve, reject) {
            didAwaitActCall = true;
            0 === prevActScopeDepth ? (ReactSharedInternals.actQueue = queue, enqueueTask(function() {
              return recursivelyFlushAsyncActWork(
                returnValue$jscomp$0,
                resolve,
                reject
              );
            })) : resolve(returnValue$jscomp$0);
          }
        };
      };
      exports.cache = function(fn) {
        return function() {
          return fn.apply(null, arguments);
        };
      };
      exports.cacheSignal = function() {
        return null;
      };
      exports.captureOwnerStack = function() {
        var getCurrentStack = ReactSharedInternals.getCurrentStack;
        return null === getCurrentStack ? null : getCurrentStack();
      };
      exports.cloneElement = function(element, config, children) {
        if (null === element || void 0 === element)
          throw Error(
            "The argument must be a React element, but you passed " + element + "."
          );
        var props = assign({}, element.props), key = element.key, owner = element._owner;
        if (null != config) {
          var JSCompiler_inline_result;
          a: {
            if (hasOwnProperty.call(config, "ref") && (JSCompiler_inline_result = Object.getOwnPropertyDescriptor(
              config,
              "ref"
            ).get) && JSCompiler_inline_result.isReactWarning) {
              JSCompiler_inline_result = false;
              break a;
            }
            JSCompiler_inline_result = void 0 !== config.ref;
          }
          JSCompiler_inline_result && (owner = getOwner());
          hasValidKey(config) && (checkKeyStringCoercion(config.key), key = "" + config.key);
          for (propName in config)
            !hasOwnProperty.call(config, propName) || "key" === propName || "__self" === propName || "__source" === propName || "ref" === propName && void 0 === config.ref || (props[propName] = config[propName]);
        }
        var propName = arguments.length - 2;
        if (1 === propName) props.children = children;
        else if (1 < propName) {
          JSCompiler_inline_result = Array(propName);
          for (var i = 0; i < propName; i++)
            JSCompiler_inline_result[i] = arguments[i + 2];
          props.children = JSCompiler_inline_result;
        }
        props = ReactElement(
          element.type,
          key,
          props,
          owner,
          element._debugStack,
          element._debugTask
        );
        for (key = 2; key < arguments.length; key++)
          validateChildKeys(arguments[key]);
        return props;
      };
      exports.createContext = function(defaultValue) {
        defaultValue = {
          $$typeof: REACT_CONTEXT_TYPE,
          _currentValue: defaultValue,
          _currentValue2: defaultValue,
          _threadCount: 0,
          Provider: null,
          Consumer: null
        };
        defaultValue.Provider = defaultValue;
        defaultValue.Consumer = {
          $$typeof: REACT_CONSUMER_TYPE,
          _context: defaultValue
        };
        defaultValue._currentRenderer = null;
        defaultValue._currentRenderer2 = null;
        return defaultValue;
      };
      exports.createElement = function(type, config, children) {
        for (var i = 2; i < arguments.length; i++)
          validateChildKeys(arguments[i]);
        i = {};
        var key = null;
        if (null != config)
          for (propName in didWarnAboutOldJSXRuntime || !("__self" in config) || "key" in config || (didWarnAboutOldJSXRuntime = true, console.warn(
            "Your app (or one of its dependencies) is using an outdated JSX transform. Update to the modern JSX transform for faster performance: https://react.dev/link/new-jsx-transform"
          )), hasValidKey(config) && (checkKeyStringCoercion(config.key), key = "" + config.key), config)
            hasOwnProperty.call(config, propName) && "key" !== propName && "__self" !== propName && "__source" !== propName && (i[propName] = config[propName]);
        var childrenLength = arguments.length - 2;
        if (1 === childrenLength) i.children = children;
        else if (1 < childrenLength) {
          for (var childArray = Array(childrenLength), _i = 0; _i < childrenLength; _i++)
            childArray[_i] = arguments[_i + 2];
          Object.freeze && Object.freeze(childArray);
          i.children = childArray;
        }
        if (type && type.defaultProps)
          for (propName in childrenLength = type.defaultProps, childrenLength)
            void 0 === i[propName] && (i[propName] = childrenLength[propName]);
        key && defineKeyPropWarningGetter(
          i,
          "function" === typeof type ? type.displayName || type.name || "Unknown" : type
        );
        var propName = 1e4 > ReactSharedInternals.recentlyCreatedOwnerStacks++;
        return ReactElement(
          type,
          key,
          i,
          getOwner(),
          propName ? Error("react-stack-top-frame") : unknownOwnerDebugStack,
          propName ? createTask(getTaskName(type)) : unknownOwnerDebugTask
        );
      };
      exports.createRef = function() {
        var refObject = { current: null };
        Object.seal(refObject);
        return refObject;
      };
      exports.forwardRef = function(render) {
        null != render && render.$$typeof === REACT_MEMO_TYPE ? console.error(
          "forwardRef requires a render function but received a `memo` component. Instead of forwardRef(memo(...)), use memo(forwardRef(...))."
        ) : "function" !== typeof render ? console.error(
          "forwardRef requires a render function but was given %s.",
          null === render ? "null" : typeof render
        ) : 0 !== render.length && 2 !== render.length && console.error(
          "forwardRef render functions accept exactly two parameters: props and ref. %s",
          1 === render.length ? "Did you forget to use the ref parameter?" : "Any additional parameter will be undefined."
        );
        null != render && null != render.defaultProps && console.error(
          "forwardRef render functions do not support defaultProps. Did you accidentally pass a React component?"
        );
        var elementType = { $$typeof: REACT_FORWARD_REF_TYPE, render }, ownName;
        Object.defineProperty(elementType, "displayName", {
          enumerable: false,
          configurable: true,
          get: function() {
            return ownName;
          },
          set: function(name) {
            ownName = name;
            render.name || render.displayName || (Object.defineProperty(render, "name", { value: name }), render.displayName = name);
          }
        });
        return elementType;
      };
      exports.isValidElement = isValidElement;
      exports.lazy = function(ctor) {
        ctor = { _status: -1, _result: ctor };
        var lazyType = {
          $$typeof: REACT_LAZY_TYPE,
          _payload: ctor,
          _init: lazyInitializer
        }, ioInfo = {
          name: "lazy",
          start: -1,
          end: -1,
          value: null,
          owner: null,
          debugStack: Error("react-stack-top-frame"),
          debugTask: console.createTask ? console.createTask("lazy()") : null
        };
        ctor._ioInfo = ioInfo;
        lazyType._debugInfo = [{ awaited: ioInfo }];
        return lazyType;
      };
      exports.memo = function(type, compare) {
        null == type && console.error(
          "memo: The first argument must be a component. Instead received: %s",
          null === type ? "null" : typeof type
        );
        compare = {
          $$typeof: REACT_MEMO_TYPE,
          type,
          compare: void 0 === compare ? null : compare
        };
        var ownName;
        Object.defineProperty(compare, "displayName", {
          enumerable: false,
          configurable: true,
          get: function() {
            return ownName;
          },
          set: function(name) {
            ownName = name;
            type.name || type.displayName || (Object.defineProperty(type, "name", { value: name }), type.displayName = name);
          }
        });
        return compare;
      };
      exports.startTransition = function(scope) {
        var prevTransition = ReactSharedInternals.T, currentTransition = {};
        currentTransition._updatedFibers = /* @__PURE__ */ new Set();
        ReactSharedInternals.T = currentTransition;
        try {
          var returnValue = scope(), onStartTransitionFinish = ReactSharedInternals.S;
          null !== onStartTransitionFinish && onStartTransitionFinish(currentTransition, returnValue);
          "object" === typeof returnValue && null !== returnValue && "function" === typeof returnValue.then && (ReactSharedInternals.asyncTransitions++, returnValue.then(releaseAsyncTransition, releaseAsyncTransition), returnValue.then(noop, reportGlobalError));
        } catch (error) {
          reportGlobalError(error);
        } finally {
          null === prevTransition && currentTransition._updatedFibers && (scope = currentTransition._updatedFibers.size, currentTransition._updatedFibers.clear(), 10 < scope && console.warn(
            "Detected a large number of updates inside startTransition. If this is due to a subscription please re-write it to use React provided hooks. Otherwise concurrent mode guarantees are off the table."
          )), null !== prevTransition && null !== currentTransition.types && (null !== prevTransition.types && prevTransition.types !== currentTransition.types && console.error(
            "We expected inner Transitions to have transferred the outer types set and that you cannot add to the outer Transition while inside the inner.This is a bug in React."
          ), prevTransition.types = currentTransition.types), ReactSharedInternals.T = prevTransition;
        }
      };
      exports.unstable_useCacheRefresh = function() {
        return resolveDispatcher().useCacheRefresh();
      };
      exports.use = function(usable) {
        return resolveDispatcher().use(usable);
      };
      exports.useActionState = function(action, initialState, permalink) {
        return resolveDispatcher().useActionState(
          action,
          initialState,
          permalink
        );
      };
      exports.useCallback = function(callback, deps) {
        return resolveDispatcher().useCallback(callback, deps);
      };
      exports.useContext = function(Context) {
        var dispatcher = resolveDispatcher();
        Context.$$typeof === REACT_CONSUMER_TYPE && console.error(
          "Calling useContext(Context.Consumer) is not supported and will cause bugs. Did you mean to call useContext(Context) instead?"
        );
        return dispatcher.useContext(Context);
      };
      exports.useDebugValue = function(value, formatterFn) {
        return resolveDispatcher().useDebugValue(value, formatterFn);
      };
      exports.useDeferredValue = function(value, initialValue) {
        return resolveDispatcher().useDeferredValue(value, initialValue);
      };
      exports.useEffect = function(create, deps) {
        null == create && console.warn(
          "React Hook useEffect requires an effect callback. Did you forget to pass a callback to the hook?"
        );
        return resolveDispatcher().useEffect(create, deps);
      };
      exports.useEffectEvent = function(callback) {
        return resolveDispatcher().useEffectEvent(callback);
      };
      exports.useId = function() {
        return resolveDispatcher().useId();
      };
      exports.useImperativeHandle = function(ref, create, deps) {
        return resolveDispatcher().useImperativeHandle(ref, create, deps);
      };
      exports.useInsertionEffect = function(create, deps) {
        null == create && console.warn(
          "React Hook useInsertionEffect requires an effect callback. Did you forget to pass a callback to the hook?"
        );
        return resolveDispatcher().useInsertionEffect(create, deps);
      };
      exports.useLayoutEffect = function(create, deps) {
        null == create && console.warn(
          "React Hook useLayoutEffect requires an effect callback. Did you forget to pass a callback to the hook?"
        );
        return resolveDispatcher().useLayoutEffect(create, deps);
      };
      exports.useMemo = function(create, deps) {
        return resolveDispatcher().useMemo(create, deps);
      };
      exports.useOptimistic = function(passthrough, reducer) {
        return resolveDispatcher().useOptimistic(passthrough, reducer);
      };
      exports.useReducer = function(reducer, initialArg, init) {
        return resolveDispatcher().useReducer(reducer, initialArg, init);
      };
      exports.useRef = function(initialValue) {
        return resolveDispatcher().useRef(initialValue);
      };
      exports.useState = function(initialState) {
        return resolveDispatcher().useState(initialState);
      };
      exports.useSyncExternalStore = function(subscribe, getSnapshot, getServerSnapshot) {
        return resolveDispatcher().useSyncExternalStore(
          subscribe,
          getSnapshot,
          getServerSnapshot
        );
      };
      exports.useTransition = function() {
        return resolveDispatcher().useTransition();
      };
      exports.version = "19.2.5";
      "undefined" !== typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ && "function" === typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStop && __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStop(Error());
    })();
  }
});

// node_modules/react/index.js
var require_react = __commonJS({
  "node_modules/react/index.js"(exports, module) {
    "use strict";
    if (process.env.NODE_ENV === "production") {
      module.exports = require_react_production();
    } else {
      module.exports = require_react_development();
    }
  }
});

// src/shared/canvasGraphWire.ts
var init_canvasGraphWire = __esm({
  "src/shared/canvasGraphWire.ts"() {
    "use strict";
  }
});

// src/app/editor/state/canvasDocContract.ts
var init_canvasDocContract = __esm({
  "src/app/editor/state/canvasDocContract.ts"() {
    "use strict";
    init_canvasGraphWire();
  }
});

// src/app/platform/backend.ts
var init_backend = __esm({
  "src/app/platform/backend.ts"() {
    "use strict";
    init_canvasDocContract();
    init_reviewRows();
  }
});

// src/app/editor/business/dxf/dxf-parser.js
var init_dxf_parser = __esm({
  "src/app/editor/business/dxf/dxf-parser.js"() {
    "use strict";
  }
});

// src/app/editor/business/dxf/units.js
var init_units = __esm({
  "src/app/editor/business/dxf/units.js"() {
    "use strict";
  }
});

// src/app/editor/business/dxf/piece-id.js
var init_piece_id = __esm({
  "src/app/editor/business/dxf/piece-id.js"() {
    "use strict";
  }
});

// src/app/editor/business/dxf/name-category.js
var init_name_category = __esm({
  "src/app/editor/business/dxf/name-category.js"() {
    "use strict";
  }
});

// src/app/editor/business/dxf/geometry.js
var init_geometry = __esm({
  "src/app/editor/business/dxf/geometry.js"() {
    "use strict";
  }
});

// src/app/editor/business/dxf/parts.js
var init_parts = __esm({
  "src/app/editor/business/dxf/parts.js"() {
    "use strict";
    init_dxf_parser();
    init_units();
    init_piece_id();
    init_name_category();
    init_geometry();
  }
});

// src/app/editor/business/dxf/use-dxf-parts.ts
function cachedDxfParts(path) {
  if (!path) return null;
  return cache.get(path) ?? null;
}
var import_react, cache;
var init_use_dxf_parts = __esm({
  "src/app/editor/business/dxf/use-dxf-parts.ts"() {
    "use strict";
    import_react = __toESM(require_react(), 1);
    init_backend();
    init_parts();
    cache = /* @__PURE__ */ new Map();
  }
});

// src/app/editor/business/flow/producers.ts
var producers_exports = {};
__export(producers_exports, {
  SOURCE_PRODUCERS: () => SOURCE_PRODUCERS,
  isSourceNode: () => isSourceNode
});
function isSourceNode(node) {
  return SOURCE_PRODUCERS.has(nodeTypeOf(node));
}
var WOOD_CATEGORY, imageProducer, dxfProducer, contourProducer, rowsProducer, nestingProducer, SOURCE_PRODUCERS;
var init_producers = __esm({
  "src/app/editor/business/flow/producers.ts"() {
    "use strict";
    init_types();
    init_tableModel();
    init_source();
    init_metrics();
    init_source();
    init_wood1d();
    init_util2d();
    init_materialRules();
    init_usage();
    init_reviewRows();
    init_transformProducer();
    init_use_dxf_parts();
    WOOD_CATEGORY = "\u6728\u65B9";
    imageProducer = (node) => {
      const biz = businessOf(node);
      const out = [];
      const path = String(biz?.attachment?.path ?? "").trim();
      if (path) {
        out.push({
          fromNodeId: node.id,
          fromPort: "",
          sourceKind: "image",
          identity: path,
          payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") }
        });
      }
      for (const row of biz?.rows ?? []) {
        const rid = String(row?.rid ?? "").trim();
        if (!rid) continue;
        out.push({
          fromNodeId: node.id,
          fromPort: "",
          sourceKind: "rows",
          identity: rid,
          payload: {
            rid,
            c: (row.c ?? []).map((x) => String(x ?? "")),
            ...Array.isArray(row.box) && row.box.length === 4 ? { box: row.box } : {}
          }
        });
      }
      return out;
    };
    dxfProducer = (node) => {
      const biz = businessOf(node);
      const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
      if (!sha) return [];
      const rows = (biz?.rows ?? []).map((r) => Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : []);
      const path = String(biz?.attachment?.path ?? "");
      const parts = path ? cachedDxfParts(path) : null;
      return [
        {
          fromNodeId: node.id,
          fromPort: "",
          sourceKind: "dxf",
          identity: sha,
          payload: { sha256: sha, rows, path, parts: parts ?? [] }
        }
      ];
    };
    contourProducer = (node) => {
      const biz = businessOf(node);
      const frames = biz?.contour?.frames ?? [];
      const out = [];
      for (const frame of frames) {
        const path = String(frame?.source?.path ?? "").trim();
        const contours = frame?.contours;
        if (!path || !Array.isArray(contours) || contours.length === 0) continue;
        out.push({
          fromNodeId: node.id,
          fromPort: "",
          sourceKind: "parts",
          identity: String(frame?.id ?? path),
          payload: {
            path,
            imageWidth: Number(frame?.imageWidth) || 0,
            imageHeight: Number(frame?.imageHeight) || 0,
            contours
          }
        });
      }
      return out;
    };
    rowsProducer = (node) => {
      const cards = tableConfigOf(node).rowCards;
      return cards.map((card) => ({
        fromNodeId: node.id,
        fromPort: "",
        sourceKind: "rows",
        identity: String(card.rid ?? ""),
        payload: { rid: String(card.rid ?? ""), c: card.c.slice(), ...card.box ? { box: card.box } : {} }
      }));
    };
    nestingProducer = (node, ctx) => {
      if (!ctx) return [];
      const layout = businessOf(node)?.layout;
      const out = [];
      const wood = layout?.wood;
      const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
      const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
      const woodRows = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "sheet").filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
      if (woodRows.length) {
        for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
          if (!(r.utilization > 0)) continue;
          const name = String(r.name ?? "").trim();
          out.push({
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "layoutUtil",
            /* 身份 = 类别+名称+描述（用户 2026-11-12 定稿，与分桶键同一把尺子）。
               一维的 desc = 组键 = 备注解析出的物料描述（woodGroupKey 同源）。 */
            identity: utilIdentityKey(WOOD_CATEGORY, name, String(r.desc ?? "")),
            payload: {
              category: WOOD_CATEGORY,
              ...name ? { name } : {},
              ...String(r.desc ?? "").trim() ? { desc: String(r.desc).trim() } : {},
              util: r.utilization,
              /*
               * 排版用量（条）= 总根数 ÷ 套数 —— 利用率就是用它反推的（上面那行
               * solveUtilization 的第二个参数），用户 2026-11-12 要求把它一起带出来显示，
               * 这样下游能看到"这个百分比是从多少用量算的"，不只是一个孤立的数。
               */
              usage: r.layoutQtyPerSet,
              usageFormula: `\u6392\u7248\u7528\u91CF = \u603B\u6839\u6570 ${r.stocks.length} \u6839 \xF7 \u5957\u6570 ${sets} = ${r.layoutQtyPerSet.toFixed(4)} \u6761`
            }
          });
        }
      }
      const results = layout?.results ?? {};
      const bucketKeys = Object.keys(results);
      if (bucketKeys.length) {
        const tableRows = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows").filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
        const materialLengthMm = Number(layout?.params?.binLength) || 0;
        const globalContainerAreasM2 = (layout?.containers ?? []).map(
          (c) => polygonAreaMm2(c?.points ?? []) / 1e6
        );
        const containerAreasOfBucket = (result) => {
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
          return globalContainerAreasM2;
        };
        for (const rawKey of bucketKeys) {
          const result = results[rawKey];
          if (!result) continue;
          const bCategory = String(result.category ?? rawKey).trim();
          const bName = String(result.name ?? "").trim();
          const bDesc = String(result.desc ?? "").trim();
          const category = bCategory;
          const rowsOfBucket = tableRows.filter((r) => {
            if (String(r[COL.category] ?? "").trim() !== bCategory) return false;
            if (!bName && !bDesc) return true;
            if (bName && String(r[COL.name] ?? "").trim() !== bName) return false;
            if (bDesc) {
              const rp = parseRemarkParams(String(r[COL.remark] ?? ""), bCategory);
              const rowDesc = materialDescOf(materialKindOf(bCategory), r, rp);
              if (rowDesc !== bDesc) return false;
            }
            return true;
          });
          if (!rowsOfBucket.length) continue;
          const vers = rowsOfBucket.map((r) => parseRemarkParams(String(r[COL.remark] ?? ""), category).v1).filter((v) => v > 0);
          const hideVersion = vers.length ? vers.reduce((a, b) => a + b, 0) / vers.length : 0;
          const bucketContainerAreas = containerAreasOfBucket(result);
          const bucketPlates = Array.isArray(result.costproPlates) ? result.costproPlates : [];
          const usage = layoutUsageOf({
            category,
            mode: result.mode === "strip" ? "strip" : "sheets",
            stripUsedMm: Number(result.stripWidth) || 0,
            plateL: materialLengthMm || Number(result.costproPlateL) || 0,
            sheets: Number(result.sheets) || Number(result.costproSheets) || bucketPlates.length,
            plates: bucketPlates,
            ...bucketContainerAreas.length ? { containersAreaM2: bucketContainerAreas } : {},
            hideVersion,
            sets: 1
          });
          const solved = solveUtilization2D({ category, rows: rowsOfBucket, usage });
          if (!solved.ok || !(solved.util > 0)) continue;
          out.push({
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "layoutUtil",
            /*
             * 身份 = 类别 + 名称 + 描述（用户 2026-11-12 定稿）：
             * 二维一个桶一料，同类别同名称、板规格不同（描述不同）也是不同的桶，
             * 必须分开登记 —— 与分桶键同一把尺子。
             * payload 与身份一致（之前 payload 丢了 name/desc → 下游去重把不同桶顶掉、
             * 胶囊也显示不出是哪种料）。
             */
            identity: utilIdentityKey(category, bName, bDesc),
            payload: {
              category,
              ...bName ? { name: bName } : {},
              ...bDesc ? { desc: bDesc } : {},
              util: solved.util,
              /*
               * 排版用量（采购单位：张 / 米 / SF，随类别口径变）+ 它的算式。
               * 利用率就是 solveUtilization2D 用它反推的，一起带给下游（用户 2026-11-12）。
               */
              usage: usage.value,
              usageFormula: usage.formula
            }
          });
        }
      }
      return out;
    };
    SOURCE_PRODUCERS = /* @__PURE__ */ new Map([
      ["product-image", imageProducer],
      ["template-image", imageProducer],
      ["dxf", dxfProducer],
      ["review", rowsProducer],
      ["sheet", rowsProducer],
      ["contour", contourProducer],
      /* 排版：产出每类物料的利用率（用户 2026-11-10 定稿，接入变换）*/
      ["nesting", nestingProducer],
      /*
       * 变换：产出「变换后的用料表行」（用料表 → 变换 → BOM 的唯一通路）。
       * 用户 2026-11-11 定稿：变换只作用在用料表上，输出仍是用料表 → BOM 调引擎。
       */
      ["transform", transformProducer]
    ]);
  }
});

// src/app/editor/placement.ts
var placement_exports = {};
__export(placement_exports, {
  defaultSize: () => defaultSize,
  isPlacementTool: () => isPlacementTool,
  kindOfTool: () => kindOfTool,
  nextFreePosition: () => nextFreePosition,
  previewClassName: () => previewClassName,
  previewLabel: () => previewLabel,
  previewMetaOf: () => previewMetaOf,
  previewRect: () => previewRect
});
function isPlacementTool(tool) {
  return typeof TOOL_KIND[tool] === "string";
}
function nextFreePosition(nodes) {
  const rightmost = nodes.reduce((m, n) => Math.max(m, n.x + n.w), 0);
  return { x: rightmost ? rightmost + 120 : 120, y: 120 };
}
function kindOfTool(tool) {
  return TOOL_KIND[tool] ?? null;
}
function defaultSize(kind) {
  return SIZES[kind] ?? FALLBACK;
}
function previewRect(point, size, scale) {
  const w = size.w * scale;
  const h = size.h * scale;
  return { left: point.x - w / 2, top: point.y - h / 2, width: w, height: h };
}
function previewLabel(kind) {
  return PREVIEW_LABEL[kind] ?? "\u751F\u6210\u5361\u7247";
}
function previewMetaOf(def, kind) {
  if (def?.defaultSize && def.title) {
    return { label: def.title, size: { w: def.defaultSize.width, h: def.defaultSize.height } };
  }
  return { label: previewLabel(kind), size: defaultSize(kind) };
}
function previewClassName(kind) {
  return `placement-preview preview-${kind}`;
}
var TOOL_KIND, SIZES, FALLBACK, PREVIEW_LABEL;
var init_placement = __esm({
  "src/app/editor/placement.ts"() {
    "use strict";
    TOOL_KIND = {
      prompt: "prompt",
      image: "image",
      "image-compare": "image-compare",
      group: "group",
      junction: "junction",
      sticky: "sticky",
      generator: "generator",
      llm: "llm",
      table: "table"
    };
    SIZES = {
      sticky: { w: 240, h: 220 },
      prompt: { w: 300, h: 180 },
      "image-compare": { w: 520, h: 340 },
      mosaic: { w: 380, h: 300 },
      group: { w: 560, h: 380 },
      junction: { w: 68, h: 42 },
      generator: { w: 300, h: 380 },
      llm: { w: 360, h: 310 },
      table: { w: 520, h: 320 }
    };
    FALLBACK = { w: 300, h: 220 };
    PREVIEW_LABEL = {
      sticky: "\u4FBF\u7B7E",
      prompt: "\u6587\u672C\u8282\u70B9",
      image: "\u4E0A\u4F20",
      "image-compare": "\u56FE\u50CF\u5BF9\u6BD4",
      mosaic: "\u56FE\u7247\u62FC\u63A5",
      group: "\u5206\u7EC4",
      junction: "\u8F6C\u63A5\u70B9",
      llm: "LLM \u8282\u70B9",
      table: "\u591A\u7EF4\u8868\u683C",
      generator: "\u751F\u6210\u5361\u7247"
    };
  }
});

// scripts/assert-image-upload.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/flow/queries.ts
init_reviewRows();
init_types();

// src/app/editor/business/contour/frames.ts
init_types();

// src/app/editor/business/flow/queries.ts
init_materialRules();
init_source();
init_producers();
function imagesNeedingRecognition(nodes, skipNodeIds = /* @__PURE__ */ new Set()) {
  const out = [];
  for (const node of nodes) {
    if (skipNodeIds.has(node.id)) continue;
    if (businessOf(node)?.role === "product") continue;
    const produce = SOURCE_PRODUCERS.get(nodeTypeOf(node));
    if (!produce) continue;
    const sources = produce(node);
    const image = sources.find((s) => s.sourceKind === "image");
    if (!image) continue;
    if (sources.some((s) => s.sourceKind === "rows")) continue;
    out.push({ nodeId: node.id, imagePath: image.identity });
  }
  return out;
}

// src/app/editor/business/plugin.ts
var BUSINESS_PLUGIN_ID = "infinite-canvas";
var BUSINESS_NODE_TYPES = {
  productImage: `${BUSINESS_PLUGIN_ID}.product-image`,
  templateImage: `${BUSINESS_PLUGIN_ID}.template-image`,
  dxf: `${BUSINESS_PLUGIN_ID}.dxf`,
  review: `${BUSINESS_PLUGIN_ID}.review`,
  /** 用料表：多张核对表的汇总（拼接，一行对一行；行带 origin 回指来源） */
  sheet: `${BUSINESS_PLUGIN_ID}.sheet`,
  /**
   * 轮廓（**自动提取专用**）。
   * 用户 2026-11-08 裁定拆成两个节点：
   *   · 轮廓节点 = 机器从图纸提轮廓（本类型）
   *   · 手绘轮廓 = 钢笔工具画（另一个节点类型，本轮不做）
   * 所以本节点**不带任何手绘/挖孔/矩形/布尔能力**。
   */
  contour: `${BUSINESS_PLUGIN_ID}.contour`,
  /**
   * 排版（排样工作台）。
   * 接两条线：核对表（数据：分类/数量/rid）+ DXF 或轮廓（几何）。
   * 一次排一组（按核对表「类别」列分组）；结果可反写利用率到用料表。
   * 连线规则见 businessFlow.ts（dxf/sheet/contour → nesting → costing）。
   */
  nesting: `${BUSINESS_PLUGIN_ID}.nesting`,
  /**
   * 变换（改规格 / 尺寸 / 单价 / 利用率）。
   * 用户 2026-11-10 定稿：独立业务节点，连线 用料表 → 变换 → BOM。
   * 算法逐字移植自 CostPro-AI/src/labor-test/costingTransform.js。
   */
  transform: `${BUSINESS_PLUGIN_ID}.transform`
};

// scripts/assert-image-upload.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var ATT = { path: "uploads/a.png", fileName: "\u4E3B\u56FE.png", mimeType: "image/png", width: 800, height: 600 };
var mk = (nodeType, role, extra = {}) => ({
  id: `n-${role}`,
  nodeType,
  params: { business: { role, attachment: ATT, ...extra } }
});
{
  const product = mk(BUSINESS_NODE_TYPES.productImage, "product");
  ok("A1 \u4EA7\u54C1\u4E3B\u56FE\u4E0D\u53C2\u4E0E\u8BC6\u522B", imagesNeedingRecognition([product]).length === 0);
  const template = mk(BUSINESS_NODE_TYPES.templateImage, "template");
  const need = imagesNeedingRecognition([template]);
  ok("A2 \u56FE\u7EB8\u4ECD\u53C2\u4E0E\u8BC6\u522B", need.length === 1 && need[0].nodeId === template.id, need);
  const done = mk(BUSINESS_NODE_TYPES.templateImage, "template", { rows: [{ rid: "r1", c: ["\u6728\u65B9", "\u843D\u53F6\u677E"] }] });
  ok("A3 \u5DF2\u6709 rows \u7684\u56FE\u7EB8\u4E0D\u518D\u8BC6\u522B", imagesNeedingRecognition([done]).length === 0);
  const bare = { id: "n-bare", nodeType: BUSINESS_NODE_TYPES.templateImage, params: { business: { role: "template" } } };
  ok("A4 \u6CA1\u9644\u4EF6\u4E0D\u8BC6\u522B", imagesNeedingRecognition([bare]).length === 0);
  ok("A5 skip \u96C6\u5408\u4ECD\u751F\u6548", imagesNeedingRecognition([template], /* @__PURE__ */ new Set([template.id])).length === 0);
  const mixed = imagesNeedingRecognition([product, template]).map((x) => x.nodeId);
  ok("A6 \u4E3B\u56FE+\u56FE\u7EB8\u540C\u5C4F \u2192 \u53EA\u8BC6\u522B\u56FE\u7EB8", JSON.stringify(mixed) === JSON.stringify([template.id]), mixed);
  {
    const { SOURCE_PRODUCERS: SOURCE_PRODUCERS2 } = await Promise.resolve().then(() => (init_producers(), producers_exports));
    const produce = SOURCE_PRODUCERS2.get("product-image");
    const sources = produce ? produce(product) : [];
    ok(
      "A7 \u4EA7\u54C1\u4E3B\u56FE\u786E\u5B9E\u80FD\u4EA7\u51FA image \u5F62\u6001\uFF08A1 \u4E0D\u662F\u5047\u901A\u8FC7\uFF09",
      sources.some((s) => s.sourceKind === "image"),
      sources.map((s) => s.sourceKind)
    );
  }
}
{
  const src = readFileSync("src/app/editor/business/nodes/ImageBizNode.tsx", "utf8");
  ok("B1 \u5361\u4F53\u6CA1\u6709 onClick \u4E0A\u4F20", !/className="asset-card-body"[\s\S]{0,200}onClick=\{\(\) => void onPick\(\)\}/.test(src));
  ok("B2 \u5361\u4F53\u4E0D\u518D\u541E pointerdown\uFF08\u5426\u5219\u56FE\u7247\u533A\u62D6\u4E0D\u52A8\u5361\u7247\uFF09", !/className="asset-card-body"\s*\n\s*onPointerDown/.test(src));
  ok("B3 \u4E0A\u4F20\u5165\u53E3\u662F button\uFF08\u6807\u7684\u4E5F\u662F button\uFF09", /className="image-node-empty"[\s\S]{0,400}onClick=/.test(src));
  ok("B3b \u4E0A\u4F20\u6309\u94AE\u7528\u6807\u7684\u7C7B image-node-empty", /className="image-node-empty"/.test(src));
  ok("B4 \u8BE5\u6309\u94AE\u70B9\u51FB\u8C03 onPick", /className="image-node-empty"[\s\S]{0,700}void onPick\(\)/.test(src));
  ok("B4b \u56FE\u6807\u7528\u6807\u7684\u5E38\u91CF pv\uFF08\u9010\u5B57\uFF0C\u542B xmlns\uFF09", /const UPLOAD_ICON =\s*\n?\s*'<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 256 256"/.test(src));
  ok("B5 \u6709\u56FE\u65F6\u6709\u300C\u66F4\u6362\u56FE\u7247\u300D\u89D2\u6807\u6309\u94AE", /className="asset-card-replace"[\s\S]{0,600}void onPick\(\)/.test(src));
  ok("B6 \u4EA7\u54C1\u4E3B\u56FE\u4E0D\u6E32\u67D3\u300C\u91CD\u65B0\u8BC6\u522B\u300D", /attachment\?\.path && !isProduct && doc\.reRecognize/.test(src));
  ok("B8 \u4E0A\u4F20\u53EA\u6709\u4E00\u4E2A\u5165\u53E3\u51FD\u6570 onPick", (src.match(/const onPick = async/g) || []).length === 1);
  ok("B9 \u4E0A\u4F20\u8D70\u516C\u5171\u53E3 upload.ts", /from "\.\.\/upload"/.test(src) && /pickFiles\(/.test(src));
}
{
  const css = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const body = (needle) => {
    const i = css.indexOf(needle);
    if (i < 0) return "";
    const open = css.indexOf("{", i);
    return css.slice(open + 1, css.indexOf("}", open)).replace(/\s+/g, " ");
  };
  ok("C1 \u5361\u4F53\u5149\u6807\u4E0D\u662F\u624B\u578B", !/cursor:\s*pointer/.test(body(".asset-card-body[data-v-11564ed9]")));
  const emptyBtn = body(".image-node-empty[data-v-11564ed9]");
  ok("C2 \u4E0A\u4F20\u6309\u94AE = \u6807\u7684 .image-node-empty \u6837\u5F0F", /width:42px/.test(emptyBtn) && /height:42px/.test(emptyBtn) && /border-radius:11px/.test(emptyBtn), emptyBtn.slice(0, 120));
  ok("C3 \u6309\u94AE\u5E95\u8272/\u6587\u5B57\u8D70 accent \u4EE4\u724C", /var\(--accent\)/.test(emptyBtn));
  ok("C3b \u6309\u94AE hover \u6709\u53CD\u9988\uFF08\u6807\u7684\u539F\u6837 17% + scale\uFF09", /image-node-empty\[data-v-11564ed9\]:hover/.test(css) && /scale\(1\.05\)/.test(css));
  ok("C3c \u81EA\u9020\u7684 .asset-empty-* \u5DF2\u6E05\u5E72\u51C0", !/\.asset-empty-|\.asset-card-empty/.test(css));
  ok("C4 \u89D2\u6807\u6309\u94AE\u5B58\u5728\u4E14\u9ED8\u8BA4\u9690\u85CF\u3001hover \u663E\u5F62", /asset-card-replace\[data-v-11564ed9\] \{[^}]*opacity:\s*0/.test(css) && /asset-card-body\[data-v-11564ed9\]:hover \.asset-card-replace/.test(css));
  ok("C5 \u89D2\u6807\u5E95\u8272\u8D70\u4EE4\u724C\uFF08\u7167 .thumb-x \u7684 strong/strong-text\uFF09", /var\(--strong\)/.test(body(".asset-card-replace[data-v-11564ed9]")));
}
{
  const CARD = readFileSync("src/app/editor/business/nodes/ImageBizNode.tsx", "utf8");
  const AGENT = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
  const STAGE = readFileSync("src/app/editor/EditorStage.tsx", "utf8");
  const SHELL = readFileSync("src/app/editor/EditorShell.tsx", "utf8");
  const UPLOAD = readFileSync("src/app/editor/business/upload.ts", "utf8");
  const CSS = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  ok("D1 \u6CA1\u6709\u7B2C\u4E8C\u4E2A\u4E0A\u4F20\u56FE\u6807\uFF08\u8868\u683C\u56FE\u6807\u5DF2\u64A4\uFF09", !CARD.includes("REPORT_ICON") && !CARD.includes("asset-card-report"));
  ok("D2 CSS \u91CC\u62A5\u544A\u89D2\u6807/\u53CC\u56FE\u6807\u5BB9\u5668\u5DF2\u5220", !CSS.includes(".asset-card-report") && !CSS.includes(".asset-empty-actions"));
  const iconButtons = (CARD.match(/className="image-node-empty"/g) || []).length;
  ok("D3 \u4E0A\u4F20\u6309\u94AE\u53EA\u6709 1 \u4E2A", iconButtons === 1, iconButtons);
  ok("D4 \u5165\u53E3 accept \u540C\u65F6\u542B\u56FE\u7247\u4E0E\u62A5\u544A", /pickFiles\(canReport \? `image\/\*,\$\{REPORT_ACCEPT\}` : "image\/\*"\)/.test(CARD));
  ok("D5 \u5206\u6D41\u7528\u516C\u5171\u53E3\u5224\u5B9A\uFF0C\u5361\u91CC\u4E0D\u91CD\u5199\u89C4\u5219", /kindOfPicked\(file\) === "report"/.test(CARD) && !/xlsx\?\$/.test(CARD));
  ok("D6 \u53EA\u6709\u4EA7\u54C1\u4E3B\u56FE\u5361\u6536\u62A5\u544A", /const canReport = isProduct && Boolean\(doc\.uploadReviewReport\)/.test(CARD));
  ok("D7 \u5224\u5B9A\u5B9E\u73B0\u53EA\u5728 upload.ts", /export function kindOfPicked/.test(UPLOAD) && !/function kindOf\(/.test(AGENT));
  ok("D8 \u843D\u70B9\u89C4\u5219\u53EA\u5728 placement.ts", /export function nextFreePosition/.test(readFileSync("src/app/editor/placement.ts", "utf8")) && !/rightmost \+ 120/.test(AGENT));
  const implFiles = [
    ["business/reviewReport.ts", /export async function applyReviewReport/]
  ];
  ok("D10 \u89E3\u6790\u5B9E\u73B0\u552F\u4E00", implFiles.every(([f, re]) => new RegExp(re.source).test(readFileSync(`src/app/editor/${f}`, "utf8"))));
  ok("D11 \u5361\u7247\u56DE\u8C03\u8D70\u540C\u4E00\u5B9E\u73B0\uFF08EditorStage \u4E0D\u91CD\u5199\u89E3\u6790\uFF09", /await applyReviewReport\(\{/.test(STAGE) && !/uploadReviewReport\(canvasId/.test(STAGE));
  ok("D12 \u753B\u5E03\u7EA7\u540C\u6B65\u4ECD\u6C47\u5230 EditorShell \u90A3\u4E00\u4EFD", /onReportCanvasUpdated=\{handleReportCanvasUpdated\}/.test(SHELL));
}
{
  const { nextFreePosition: nextFreePosition2 } = await Promise.resolve().then(() => (init_placement(), placement_exports));
  const empty = nextFreePosition2([]);
  ok("E1 \u7A7A\u753B\u5E03\u843D\u70B9 (120,120)", JSON.stringify(empty) === JSON.stringify({ x: 120, y: 120 }), empty);
  const busy = nextFreePosition2([{ x: 0, w: 300 }, { x: 500, w: 360 }, { x: 100, w: 200 }]);
  ok("E2 \u843D\u70B9 = \u6700\u53F3\u8FB9\u754C + 120", JSON.stringify(busy) === JSON.stringify({ x: 980, y: 120 }), busy);
}
{
  const ADAPTER = readFileSync("src/app/gallery/projectAdapter.ts", "utf8");
  const CARD = readFileSync("src/app/gallery/ProjectCard.tsx", "utf8");
  const TYPES = readFileSync("src/app/gallery/types.ts", "utf8");
  const PANEL = readFileSync("src/app/editor/view/CanvasHistoryPanel.tsx", "utf8");
  const STAGE = readFileSync("src/app/editor/EditorStage.tsx", "utf8");
  const SHELL = readFileSync("src/app/editor/EditorShell.tsx", "utf8");
  const ROOT = readFileSync("src/app/CanvasAppRoot.tsx", "utf8");
  const CSS = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  ok("F1 \u9002\u914D\u5C42\u628A thumbnailPath \u8F6C\u6210 thumbPath", /thumbPath:\s*p\.thumbnailPath/.test(ADAPTER));
  ok("F2 GalleryProject \u6709 thumbPath \u5B57\u6BB5", /thumbPath\?:\s*string/.test(TYPES));
  ok("F3 \u5361\u7247\u7528 thumbPath \u53D6\u56FE\uFF08\u4E0D\u662F\u53EA\u770B thumbUrl\uFF09", /project\.thumbPath/.test(CARD) && /attachmentPreviewUrl\(/.test(CARD));
  ok("F4 \u5386\u53F2\u5361\u7247\u6709 thumb \u5BB9\u5668 + body \u5BB9\u5668", /canvas-history-thumb/.test(PANEL) && /canvas-history-body/.test(PANEL));
  const ruleOf = (needle) => {
    const i = CSS.indexOf(needle);
    if (i < 0) return "";
    const open = CSS.indexOf("{", i);
    if (open < 0) return "";
    return CSS.slice(open + 1, CSS.indexOf("}", open)).replace(/\s+/g, " ");
  };
  const thumbRule = ruleOf(".canvas-history-thumb");
  const bodyRule = ruleOf(".canvas-history-body");
  ok(
    "F5 \u5386\u53F2\u5361\u7247 CSS \u662F \u4E0A\u56FE\u6BD4\u4F8B + \u4E0B body \u5185\u8FB9\u8DDD",
    /aspect-ratio:\s*251\.9\s*\/\s*157\.43/.test(thumbRule) && /padding:\s*10px 12px/.test(bodyRule),
    { thumbRule: thumbRule.slice(0, 80), bodyRule: bodyRule.slice(0, 80) }
  );
  ok("F6 \u6839\u628A openProject \u4EA4\u7ED9\u58F3", /onOpenCanvas=\{\(id\) => void openProject\(id\)\}/.test(ROOT));
  ok("F7 \u58F3\u58F0\u660E\u5E76\u89E3\u6784 onOpenCanvas", /onOpenCanvas\?: \(canvasId: string\) => void/.test(SHELL) && /^\s*onOpenCanvas,$/m.test(SHELL));
  ok("F8 \u58F3\u628A\u5B83\u4F20\u7ED9\u821E\u53F0", /onOpenCanvas=\{onOpenCanvas\}/.test(SHELL));
  ok("F9 \u821E\u53F0\u6536\u5230\u540E\u4EA4\u7ED9\u9762\u677F\uFF08\u9762\u677F\u70B9\u51FB\u624D\u8C03\uFF09", /onOpenCanvas\?: \(canvasId: string\) => void/.test(STAGE) && /<CanvasHistoryPanel[\s\S]{0,300}onOpen=/.test(STAGE) && /onOpenCanvas\?\.\(id\)/.test(STAGE));
  ok("F10 \u9762\u677F\u70B9\u51FB\u8C03 onOpen(p.id)", /onOpen\(p\.id\)/.test(PANEL) && /disabled=\{here\}/.test(PANEL));
  ok("F11 \u9996\u9875\u5361\u7247\u70B9\u5C01\u9762\u8FDB\u753B\u5E03\uFF08\u6B63\u5E38\u6001\u8D70 onOpen\uFF09", /className="thumb"\s+onClick=\{trash \? undefined : selecting \? onToggleSelect : onOpen\}/.test(CARD));
}
{
  const CTRL = readFileSync("D:/\u5E94\u7528\u76D8/CostPro-Backend-V2/src/controllers/v2/canvasController.js", "utf8");
  const ROUTES = readFileSync("D:/\u5E94\u7528\u76D8/CostPro-Backend-V2/src/routes/api-v2.js", "utf8");
  const SCHEMA = readFileSync("D:/\u5E94\u7528\u76D8/CostPro-Backend-V2/src/config/initSchemaV2.js", "utf8");
  const BE = readFileSync("src/app/platform/backend.ts", "utf8");
  const CARD = readFileSync("src/app/gallery/ProjectCard.tsx", "utf8");
  const VIEW = readFileSync("src/app/gallery/GalleryView.tsx", "utf8");
  const ROOT = readFileSync("src/app/CanvasAppRoot.tsx", "utf8");
  const EXTRA = readFileSync("src/app/gallery/galleryExtraIcons.ts", "utf8");
  const CSS = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  ok("G1 \u8868\u6709 deleted_at\uFF08\u8F6F\u5220\uFF09", /ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ/.test(SCHEMA));
  ok(
    "G2 DELETE \u6539\u8F6F\u5220\uFF08UPDATE \u800C\u975E DELETE FROM\uFF09",
    /UPDATE canvas_documents SET deleted_at = NOW\(\)/.test(CTRL) && !/DELETE FROM canvas_documents WHERE id = \$1 AND user_id = \$2 RETURNING id/.test(CTRL)
  );
  ok("G3 \u4E3B\u5217\u8868\u8FC7\u6EE4\u5DF2\u5220\u753B\u5E03", /WHERE user_id = \$1\s*\n\s*AND deleted_at IS NULL/.test(CTRL));
  ok("G4 \u6709\u56DE\u6536\u7AD9\u5217\u8868\u63A5\u53E3", /export const listTrash/.test(CTRL) && /router\.get\('\/canvas\/trash'/.test(ROUTES));
  ok("G5 \u6709\u6062\u590D\u63A5\u53E3", /export const restoreCanvas/.test(CTRL) && /canvas\/:id\/restore/.test(ROUTES));
  ok(
    "G6 purge \u53EA\u5220\u56DE\u6536\u7AD9\u91CC\u7684\uFF08deleted_at IS NOT NULL\uFF09",
    /export const purgeCanvas/.test(CTRL) && /DELETE FROM canvas_documents[\s\S]{0,120}deleted_at IS NOT NULL/.test(CTRL)
  );
  ok(
    "G7 trash \u8DEF\u7531\u5728 :id \u4E4B\u524D\uFF08\u5426\u5219\u88AB\u5403\u6389\uFF09",
    ROUTES.indexOf("'/canvas/trash'") < ROUTES.indexOf("'/canvas/:id'")
  );
  ok(
    "G8 \u524D\u7AEF\u6709 listTrash/restoreCanvas/purgeCanvas",
    /listTrash\(\): Promise<Project\[\]>/.test(BE) && /restoreCanvas\(canvasId: string\): Promise<void>/.test(BE) && /purgeCanvas\(canvasId: string\): Promise<void>/.test(BE)
  );
  ok("G9 \u5220\u9664\u786E\u8BA4\u8BF4\u53EF\u6062\u590D\uFF08\u4E0D\u662F\u4E0D\u53EF\u6062\u590D\uFF09", /移入回收站？之后仍可恢复/.test(ROOT));
  ok("G9b \u6C38\u4E45\u5220\u9664\u6709\u4E8C\u6B21\u786E\u8BA4\u4E14\u8BF4\u4E0D\u53EF\u6062\u590D", /永久删除「\$\{name\}」/.test(ROOT) && /这一步不可恢复/.test(ROOT));
  ok("G10 \u5361\u7247\u6709 trash \u6A21\u5F0F + project-trash \u7C7B", /trash\?: boolean/.test(CARD) && /"project-trash"/.test(CARD));
  ok("G11 \u7F29\u7565\u56FE\u4E0A\u663E\u793A\u300C\u5DF2\u5220\u9664 \u65F6\u95F4\u300D", /已删除 /.test(CARD) && /project-deleted-at/.test(CARD));
  ok(
    "G12 \u56DE\u6536\u7AD9\u6309\u94AE\u53EA\u6709\u6062\u590D/\u6C38\u4E45\u5220\u9664\uFF08\u56FE\u6807\u8D70\u6807\u7684\u5E38\u91CF\uFF09",
    /title: "恢复项目"/.test(CARD) && /GALLERY_EXTRA_ICONS\.RESTORE/.test(CARD) && /title: "永久删除"/.test(CARD)
  );
  ok("G13 \u6062\u590D\u56FE\u6807\u662F\u6807\u7684 wQ \u539F\u6587", /M224,128a96,96,0,0,1-94\.71,96H128/.test(EXTRA));
  ok("G14 \u56DE\u6536\u7AD9\u91CC\u70B9\u7F29\u7565\u56FE\u4E0D\u6253\u5F00\uFF08trash \u2192 undefined\uFF09", /onClick=\{trash \? undefined :/.test(CARD));
  ok("G15 \u56DE\u6536\u7AD9\u91CC\u6807\u9898\u4E0D\u53EF\u7F16\u8F91", /trash \? "project-title" : "project-title editable"/.test(CARD));
  ok("G16 \u4FA7\u680F trash \u8BA1\u6570\u7528\u771F\u5B9E\u6570\u636E\uFF08\u4E0D\u662F\u5199\u6B7B 0\uFF09", /trash: trashProjects\.length/.test(VIEW));
  ok("G17 \u56DE\u6536\u7AD9\u89C6\u56FE\u7528 trashProjects \u4E14\u6807\u9898\u662F\u300C\u56DE\u6536\u7AD9\u300D", /active === "trash"/.test(VIEW) && /title="回收站"/.test(VIEW) && /projects=\{trashProjects\}/.test(VIEW));
  ok("G18 \u6807\u7684 .project-trash / .restore \u6837\u5F0F\u5728", /\.project-trash/.test(CSS) && /\.project-icon-action\.restore/.test(CSS));
}
console.log(`
[\u56FE\u7247\u5361\u4E0A\u4F20\u4E0E\u8BC6\u522B] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
/*! Bundled license information:

react/cjs/react.production.js:
  (**
   * @license React
   * react.production.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)

react/cjs/react.development.js:
  (**
   * @license React
   * react.development.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)
*/
