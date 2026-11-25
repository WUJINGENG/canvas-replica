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

// src/app/editor/business/transform/transformLayoutUtil.ts
var transformLayoutUtil_exports = {};
__export(transformLayoutUtil_exports, {
  layoutSuggestionsOf: () => layoutSuggestionsOf,
  readLayoutUtil: () => readLayoutUtil,
  suggestionToOp: () => suggestionToOp,
  usageText: () => usageText
});
function isPlausibleUtil(u) {
  return Number.isFinite(u) && u > 0 && u < MAX_PLAUSIBLE_UTIL;
}
function readLayoutUtil(sources) {
  const suggestions = [];
  const issues = [];
  const seen = /* @__PURE__ */ new Set();
  for (const s of sources) {
    if (s.sourceKind !== "layoutUtil") continue;
    const p = s.payload;
    const category = String(p?.category ?? "").trim();
    const name = String(p?.name ?? "").trim();
    const desc = String(p?.desc ?? "").trim();
    if (!category) continue;
    const k = s.identity || `${category}\0${name}\0${desc}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const formula = String(p?.usageFormula ?? "").trim();
    if (p?.issue) {
      issues.push({ category, name, desc, code: p.issue.code, reason: String(p.issue.reason ?? "").trim() || "\u7B97\u4E0D\u51FA\u5229\u7528\u7387" });
      continue;
    }
    const util = Number(p?.util);
    if (!isPlausibleUtil(util)) {
      issues.push({
        category,
        name,
        desc,
        code: "outOfRange",
        reason: `\u53CD\u63A8\u51FA ${Number.isFinite(util) ? `${Number((util * 100).toFixed(2))}%` : "\u975E\u6570\u5B57"}\uFF0C\u8D85\u51FA\u5408\u7406\u8303\u56F4\uFF080\u2013${MAX_PLAUSIBLE_UTIL * 100}%\uFF09\uFF0C\u591A\u534A\u662F\u6392\u7248\u7528\u91CF\u548C\u5B9E\u9645\u7528\u91CF\u5355\u4F4D\u5BF9\u4E0D\u4E0A\uFF0C\u6CA1\u4F5C\u4E3A\u5EFA\u8BAE` + (formula ? `\uFF5C\u7528\u91CF\u7B97\u5F0F\uFF1A${formula}` : "")
      });
      continue;
    }
    const usage = Number(p?.usage);
    const mm = p?.specMismatch;
    const rowsText = mm && Array.isArray(mm.rows) ? mm.rows.length <= 6 ? `\u7B2C ${mm.rows.join("\u3001")} \u884C` : `\u7B2C ${mm.rows.slice(0, 6).join("\u3001")} \u884C\u7B49 ${mm.rows.length} \u884C` : "";
    const pct = mm && Number(mm.bomRatio) > 0 ? Math.abs(Number(mm.bomRatio) - 1) * 100 : 0;
    suggestions.push({
      category,
      name,
      desc,
      util,
      usage: Number.isFinite(usage) && usage > 0 ? usage : 0,
      formula,
      specWarning: mm ? `${rowsText}\u5907\u6CE8\u677F\u89C4\u683C ${mm.remark} \u4E0E\u6392\u7248\u677F ${mm.sheet} \u4E0D\u4E00\u81F4\uFF0C\u91C7\u7528\u540E BOM \u4F1A\u4E0E\u6392\u7248\u7528\u91CF\u76F8\u5DEE ${Number(pct.toFixed(2))}%\uFF08${Number(mm.bomRatio) > 1 ? "\u504F\u591A" : "\u504F\u5C11"}\uFF09\u3002\u8BF7\u628A\u5907\u6CE8\u6539\u6210\u6392\u7248\u677F\u89C4\u683C\u540E\u91CD\u65B0\u6392\u7248` : ""
    });
  }
  return { suggestions, issues };
}
function layoutSuggestionsOf(sources) {
  return readLayoutUtil(sources).suggestions;
}
function usageText(value) {
  if (!Number.isFinite(value) || value <= 0) return "";
  const shown = Number(value.toFixed(4)) === 0 ? 0.01 : value;
  return String(Number(shown.toFixed(4)));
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
var MAX_PLAUSIBLE_UTIL;
var init_transformLayoutUtil = __esm({
  "src/app/editor/business/transform/transformLayoutUtil.ts"() {
    "use strict";
    MAX_PLAUSIBLE_UTIL = 10;
  }
});

// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
function rowKeyParse(key) {
  const s = String(key ?? "");
  const bar = s.indexOf("|");
  if (bar <= 0) return null;
  const nodeId = s.slice(0, bar);
  const rowId = s.slice(bar + 1);
  return nodeId && rowId ? { nodeId, rowId } : null;
}
function rowIdOf(src) {
  if (!src) return null;
  if (src.rowId) return src.rowId;
  return rowKeyParse(src.identity)?.rowId ?? null;
}
function taskKeyOf(taskId) {
  const s = String(taskId || "");
  if (!s) return "notask";
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = (h << 5) + h + s.charCodeAt(i) >>> 0;
  }
  return h.toString(36).padStart(7, "0").slice(0, 8);
}
function ridOfTaskRow(taskId, rowIndex) {
  return `r${rowIndex}-p${taskKeyOf(taskId)}x${rowIndex}`;
}
var USER_ROW_PREFIX = "r-1-";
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
      identity: String(srcRaw.identity ?? ""),
      /*
       * ★ 2026-11-15：`rowId` 必须一起带出来。
       *   本函数一直是"挑字段"的写法 —— 上面注释就写着当年丢过 src/box 的教训。
       *   这次加语义字段 rowId 时我又漏了它：读一次就丢，
       *   判据退回比 identity 整串，等于白改（断言抓到）。
       *   规则：**src 加字段，这里必须同步加**，不许漏。
       */
      ...(srcRaw.rowId ?? "") !== "" ? { rowId: String(srcRaw.rowId) } : {}
    } : void 0;
    const originRaw = card.origin;
    const origin = originRaw && typeof originRaw === "object" ? {
      reviewNodeId: String(originRaw.reviewNodeId ?? ""),
      rid: String(originRaw.rid ?? "")
    } : void 0;
    const touchedRaw = card.touched;
    const touched = Array.isArray(touchedRaw) ? touchedRaw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : void 0;
    rowCards.push({
      rid,
      c: normalizeCells(Array.isArray(o.c) ? o.c : []),
      ...box ? { box } : {},
      ...touched && touched.length ? { touched } : {},
      /* ★ 2026-11-24 拆分来源（同上，挑字段写法必须同步加）*/
      ...typeof card.splitOf === "string" && card.splitOf.trim() ? { splitOf: card.splitOf.trim() } : {},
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

// src/app/editor/business/layout/metrics.ts
var NUL = String.fromCharCode(0);
function utilIdentityKey(category, name, desc) {
  return `${String(category ?? "").trim()}${NUL}${String(name ?? "").trim()}${NUL}${String(desc ?? "").trim()}`;
}
function plateHasParts(p) {
  return Number(p.items) > 0 || Number(p.partAreaMm2) > 0;
}
function lastSheetOf(plates) {
  const list = plates ?? [];
  const used = list.map((p, pos) => ({ p, pos })).filter(({ p }) => plateHasParts(p));
  if (!used.length) return { ok: false, reason: "\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u4E86\u4EF6\u7684\u677F" };
  if (used.length === 1) return { ok: true, pos: used[0].pos };
  const flagged = used.filter(({ p }) => p.isLast === true && Number.isFinite(p.nestOrder));
  if (flagged.length === 1) return { ok: true, pos: flagged[0].pos };
  if (flagged.length > 1) return { ok: false, reason: "\u7ED3\u679C\u91CC\u6807\u4E86\u4E0D\u6B62\u4E00\u5F20\u6700\u540E\u4E00\u5F20\uFF0C\u6570\u636E\u5F02\u5E38\uFF0C\u8BF7\u91CD\u6392" };
  return { ok: false, reason: "\u8FD9\u4EFD\u6392\u7248\u7ED3\u679C\u6CA1\u6709 NestFab \u5B9E\u9645\u51FA\u677F\u987A\u5E8F\uFF08\u65E7\u7ED3\u679C\uFF09\uFF0C\u5206\u4E0D\u51FA\u54EA\u5F20\u6CA1\u6392\u6EE1\uFF0C\u8BF7\u91CD\u6392" };
}
function sheetNoOf(p, i = 0) {
  if (p && Number.isFinite(Number(p.nestOrder))) return Number(p.nestOrder);
  if (p && Number.isFinite(Number(p.index))) return Number(p.index);
  return i + 1;
}

// src/app/editor/business/layout/params.ts
function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
var TIME_PRESETS_BY_ENGINE = {
  sparrow: [
    ["fast", "\u5FEB\u901F", 150],
    ["standard", "\u6807\u51C6", 300],
    ["deep", "\u6DF1\u5EA6", 600]
  ],
  nestfab: [
    ["fast", "\u5FEB\u901F", 30],
    ["standard", "\u6807\u51C6", 60],
    ["deep", "\u6DF1\u5EA6", 90]
  ]
};
var TIME_PRESETS = TIME_PRESETS_BY_ENGINE.sparrow;

// src/app/editor/business/layout/usageLedger.ts
function ledgerRowHash(cells) {
  const parts = [];
  for (let i = 0; i < cells.length; i += 1) {
    if (i === COL.utilization) continue;
    parts.push(String(cells[i] ?? ""));
  }
  return hash32(parts.join(""));
}
function ledgerRequestOf(rows, selectedRids) {
  const want = new Set(selectedRids);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const r of rows) {
    if (!want.has(r.rid) || seen.has(r.rid)) continue;
    seen.add(r.rid);
    out.push({ rid: r.rid, c: r.c.slice() });
  }
  return out;
}
function buildLedger(sent, resp) {
  const hashByRid = new Map(sent.map((r) => [r.rid, ledgerRowHash(r.c)]));
  const rows = {};
  for (const e of resp.rows) {
    if (!e.rid || !hashByRid.has(e.rid) || rows[e.rid]) continue;
    rows[e.rid] = { ...e, rowHash: hashByRid.get(e.rid) };
  }
  return { v: 2, sheetSpec: resp.sheetSpec ?? null, rows };
}
function solveFromLedger(ledger, current, usage) {
  if (!ledger || ledger.v !== 2 || !ledger.rows) {
    return { ok: false, code: "noLedger", reason: "\u8FD9\u4EFD\u6392\u7248\u7ED3\u679C\u6CA1\u6709\u7528\u91CF\u8D26\u672C\uFF08\u6539\u9020\u524D\u6392\u7684\uFF09\uFF0C\u8BF7\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D" };
  }
  if (ledger.error) {
    return { ok: false, code: "ledgerError", reason: `\u6392\u7248\u65F6\u6CA1\u53D6\u5230\u7528\u91CF\uFF1A${ledger.error}\u3002\u8BF7\u68C0\u67E5\u767B\u5F55/\u540E\u7AEF\u540E\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D` };
  }
  if (!(usage > 0)) {
    return { ok: false, code: "usage", reason: "\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u62FF\u4E0D\u5230\u5F20\u6570/\u957F\u5EA6/\u9762\u79EF\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  }
  const notCovered = [];
  const changed = [];
  const noUtil = [];
  const failed = [];
  let baseSum = 0;
  let rowCount = 0;
  let specMissingRows = 0;
  current.forEach((r, i) => {
    const n = i + 1;
    const e = ledger.rows[r.rid];
    if (!e) {
      notCovered.push(n);
      return;
    }
    if (e.rowHash !== ledgerRowHash(r.c)) {
      changed.push(n);
      return;
    }
    if (e.skipped) return;
    if (!e.ok) {
      if (e.code === "noUtil") noUtil.push(n);
      else failed.push({ n, reason: e.reason ?? "\u7B97\u4E0D\u51FA\u7528\u91CF" });
      return;
    }
    const u = Number(r.c[COL.utilization]);
    if (!(Number.isFinite(u) && u > 0)) {
      noUtil.push(n);
      return;
    }
    baseSum += Number(e.base) || 0;
    rowCount += 1;
    if (e.specMissing) specMissingRows += 1;
  });
  const where = (ns) => ns.length <= 6 ? `\u7B2C ${ns.join("\u3001")} \u884C` : `\u7B2C ${ns.slice(0, 6).join("\u3001")} \u884C\u7B49 ${ns.length} \u884C`;
  if (notCovered.length) {
    return { ok: false, code: "notCovered", reason: `${where(notCovered)}\u4E0D\u5728\u8FD9\u6B21\u6392\u7248\u7684\u7528\u91CF\u8D26\u672C\u91CC\uFF0C\u8BF7\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D`, rows: notCovered };
  }
  if (changed.length) {
    return { ok: false, code: "changed", reason: `${where(changed)}\u5728\u6392\u7248\u540E\u6539\u8FC7\uFF08\u5C3A\u5BF8/\u6570\u91CF/\u5907\u6CE8\u7B49\uFF09\uFF0C\u7528\u91CF\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D`, rows: changed };
  }
  if (noUtil.length) {
    return { ok: false, code: "needsUtilInput", reason: `${where(noUtil)}\u6CA1\u586B\u300C\u5229\u7528\u7387\u300D\uFF1A\u53CD\u5199\u8981\u5148\u6709\u539F\u5229\u7528\u7387\u4F5C\u4F9D\u636E\uFF0C\u8BF7\u5148\u8865\u9F50`, rows: noUtil };
  }
  if (failed.length) {
    const f = failed[0];
    return { ok: false, code: "rowFailed", reason: `\u7B2C ${f.n} \u884C\u7B97\u4E0D\u51FA\u7528\u91CF\uFF1A${f.reason}`, rows: failed.map((x) => x.n) };
  }
  if (!(rowCount > 0) || !(baseSum > 0)) {
    return { ok: false, code: "empty", reason: "\u8FD9\u6279\u884C\u6CA1\u6709\u53EF\u8BA1\u5165\u7684\u7528\u91CF\uFF08\u90FD\u4E3A\u7A7A\u884C\u6216\u6570\u91CF\u4E3A 0\uFF09" };
  }
  return { ok: true, util: baseSum / usage, baseSum, rowCount, specMissingRows };
}

// src/app/editor/business/types.ts
function businessOf(node) {
  const params = node.params;
  const biz = params?.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  const data = biz;
  return typeof data.role === "string" && data.role ? data : null;
}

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
        /*
         * ★ 2026-11-24 改为**来源自己的口优先**。
         *
         * 原来连线优先（`conn.fromPort || source.fromPort`）：
         *   直连时两者本来就一致，没问题；但**组线**不是 ——
         *   组卡是容器，没有自己的端口语义，用户画一条「组 → 下游」的线时
         *   `fromPort` 可能被标成 image（实测：组里图片产出的 rows 被标成 image，
         *   见 2026-11-24 的 KS1315 画布诊断 `b9d00224@image`）。
         *   于是「这份数据从哪个口出来」这个字段被污染成组线的口。
         *
         * 字段定义就是「从产出者哪个口出来」→ 必须由产出者说了算。
         * 目前没有任何代码读取 FlowSource.fromPort（读 .fromPort 的地方
         * 全是 ConnectionModel / 画线 UI），所以这个修正不改变现有行为，
         * 只是把契约修回自洽，避免以后有人读它时被组线误导。
         */
        fromPort: String(source.fromPort || conn.fromPort || ""),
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
function sourcesOfPorts(sources, portIds) {
  const wanted = new Set(portIds);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const s of sources) {
    if (!wanted.has(String(s.toPort ?? ""))) continue;
    const key = `${s.fromNodeId}|${s.sourceKind}|${s.identity}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}
function sourcesAtPorts(nodes, connections, nodeId, producers, portIds) {
  return sourcesOfPorts(collectInboundSources(nodes, connections, nodeId, producers), portIds);
}
var LAYOUT_ROW_PORTS = ["rows", "sheet"];
function nodeTypeOf(node) {
  return String(node.nodeType || "").split(".").pop() ?? "";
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

// src/app/editor/business/businessFlow.ts
var FUTURE_NODE_TYPES = {
  contour: BUSINESS_NODE_TYPES.contour,
  nesting: BUSINESS_NODE_TYPES.nesting,
  costing: "infinite-canvas.costing",
  bom: "infinite-canvas.bom"
};
var BUSINESS_ROLE_OF_TYPE = {
  [BUSINESS_NODE_TYPES.productImage]: "product",
  [BUSINESS_NODE_TYPES.templateImage]: "template",
  [BUSINESS_NODE_TYPES.dxf]: "dxf",
  [BUSINESS_NODE_TYPES.review]: "review",
  [BUSINESS_NODE_TYPES.sheet]: "sheet",
  [FUTURE_NODE_TYPES.contour]: "contour",
  [FUTURE_NODE_TYPES.nesting]: "nesting",
  /** 变换：改规格/尺寸/单价/利用率，下游只有 BOM（用户 2026-11-10 定稿） */
  [BUSINESS_NODE_TYPES.transform]: "transform",
  /**
   * ★ 2026-11-17 补漏：`BusinessRole` 声明了 `bom`、`BUSINESS_FLOW` 里也有 `Bom → []`，
   *   但这张映射表当初漏了 bom —— 后果是 `businessRoleOfType(bom)` 返回 null，
   *   BOM 卡被判成"非业务节点"：不能打组、不参与业务判定、连线契约也不校验它。
   *   （由「BOM 是终点没有下游，但两张 BOM 打组完全合理」这条口径测出来的。）
   */
  [FUTURE_NODE_TYPES.bom]: "bom"
};
var BUSINESS_FLOW = {
  [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf],
  [BUSINESS_NODE_TYPES.templateImage]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.contour],
  /**
   * DXF 的下游。
   *
   * ★2026-11-14 撤销一次错误改动：这里曾补过 `contour`，**已退回**。
   *   理由见 contourNodes.tsx 的注释 —— DXF 连到轮廓卡在代码链路上不建帧、
   *   不产轮廓、也不影响绑定，给它开路只会多一条"连上但什么都不发生"的死路。
   *   本项目最忌讳的就是这种：用户连了线、界面没报错、数据却没动。
   */
  [BUSINESS_NODE_TYPES.dxf]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-09 用户口径：**核对表也要能直连排版**。
   *   源项目是 Review → [Contour, Sheet]（排版只从用料表来）；
   *   本项目的业务流是「DXF/轮廓 都过核对表，再由核对表把 分类+数量 交给排版」，
   *   所以把 nesting 加进核对表的下游。
   */
  [BUSINESS_NODE_TYPES.review]: [FUTURE_NODE_TYPES.contour, BUSINESS_NODE_TYPES.sheet, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：**用料表不再是排版的上游**。
   *   依据（代码本来就是这样，只是连线没摆对）：queries.ts:273-278
   *     「数据（分类/名称/尺寸/数量/行身份）来自核对表的行；几何来自 DXF 或轮廓」
   *     —— layoutModelOf 根本不读用料表。
   *   用料表的下游只有 BOM（将来加「变换」后是 变换 → BOM）。
   */
  /*
   * 用料表的下游：变换 / BOM / **排版**。
   * ★ 排版是 2026-11-11 补回来的 —— 原先只剩 [transform, bom]：
   *   做「用料表→变换→BOM」那条链时把 nesting 覆盖掉了（不是新增，是替换），
   *   结果从用料表拉线到空白处，菜单里根本不出现「排版」，用户接不上一维排版的数据源。
   *
   * ⚠ 这里只修「菜单给不给建」；「数据进哪个口」由节点声明的 ports 契约管
   *   （见 register.ts 的 BusinessPortSemantics）。
   */
  [BUSINESS_NODE_TYPES.sheet]: [
    BUSINESS_NODE_TYPES.transform,
    FUTURE_NODE_TYPES.bom,
    FUTURE_NODE_TYPES.nesting,
    /**
     * ★ 2026-11-14 补：用料表 → **轮廓**。
     *
     * 用户原话："端口只有核对表，但是连核对表也能实现，语义模糊"。
     * 实际是两处不一致：
     *   · 轮廓卡的 rows 口 accepts 只写 review（拉线吸附时用料表没候选）
     *   · 这里用料表的下游又没有 contour（下拉菜单里根本不给建这条线）
     * 而轮廓卡读行看的是 `sourceKind === "rows"`（contour.ts:60 起），
     * 核对表与用料表产的是**同一套 12 列行** → 数据侧本来就通，只是声明挡住了。
     *
     * 为什么必须允许：用料表 = 多张核对表的汇总，占位规划/矩形轮廓直接从汇总走
     * 才不用一张张核对表去连（用户 2026-11-14 要的"用料表直接自动创建矩形轮廓"）。
     */
    FUTURE_NODE_TYPES.contour
  ],
  /**
   * ★ 2026-11-10 用户定稿：变换 → BOM。
   *   变换的输出是与用料表**同构的 12 列行**（bomNodes.tsx 注释：
   *   「BOM 输入允许来自用料表 或 变换，同一套 12 列行契约，下游不用关心是谁」），
   *   所以 BOM 卡一行都不用改。
   *   用料表仍然可以直连 BOM（保留两条路）。
   */
  [BUSINESS_NODE_TYPES.transform]: [FUTURE_NODE_TYPES.bom],
  /**
   * ⚠ 这一条是**我们新增**，源项目 BUSINESS_FLOW 里没有 Contour 作为 key。
   * 理由（合理但是推断，不是抄）：轮廓的产物是排版/算料的输入。
   * 用户尚未裁定要不要留（已上报）；留着不会造成错误行为（nesting 未注册 → 菜单过滤掉），
   * 但**不能假装它是源项目口径**，所以在这里明写。
   */
  [FUTURE_NODE_TYPES.contour]: [FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：排版 → 变换（**利用率注入链首**）。
   *
   * 这里原本是"排版直连 BOM 的中间状态"，注释写着"等变换节点建好就改成指向变换，
   * 利用率注入的唯一入口是变换节点（甲方案）" —— 变换节点已建好，按定稿落地。
   *
   * 数据怎么走（用户 2026-11-10 第二轮确认「反写利用率属于变换一种」）：
   *   排版产出「每类物料的材料利用率」→（见 flow/producers.ts 的 nestingProducer）
   *   → 变换自动变成 setUtil 操作 → BOM。
   *   不再跨节点改用料表：断线即失效、每一类可单独撤销、上游不被污染。
   */
  [FUTURE_NODE_TYPES.nesting]: [BUSINESS_NODE_TYPES.transform],
  [FUTURE_NODE_TYPES.bom]: []
};

// src/app/editor/business/groupRules.ts
var GROUP_ROW_TOLERANCE = 24;
function groupOrderOf(members) {
  const rest = [...members].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  const out = [];
  while (rest.length) {
    const rowTop = rest[0].y;
    let take = 1;
    while (take < rest.length && rest[take].y - rowTop <= GROUP_ROW_TOLERANCE) take += 1;
    out.push(...rest.splice(0, take).sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id)));
  }
  return out;
}

// src/app/editor/business/layout/wood1d.ts
var DEFAULT_STOCK_CM = 200;
var DEFAULT_KERF_MM = 3;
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
    const row2 = rows[i];
    if (!Array.isArray(row2)) continue;
    if (safeString(row2[SHEET_CATEGORY]) !== "\u6728\u65B9") continue;
    const seg = splitSize(safeString(row2[SHEET_SIZE]));
    const lenCm = num(seg[0]);
    const qty = num(row2[SHEET_QTY]);
    if (!(lenCm > 0) || !(qty > 0)) continue;
    const widthMm = num(seg[1]) * 10;
    const heightMm = num(seg[2]) * 10;
    const stockMm = remarkStockMm(safeString(row2[SHEET_REMARK]));
    const key = `${stockMm}*${widthMm}*${heightMm}`;
    const desc = key;
    if (!map.has(key)) {
      map.set(key, {
        key,
        desc,
        /* 显示名用原始「名称」（落叶松3.7×3.7），用户认这个 */
        name: safeString(row2[SHEET_NAME]),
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
    g.lines.push({ lenCm, qty, util: num(row2[SHEET_UTIL]) });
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
function woodActualWeightedQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num(l.lenCm) * num(l.qty) / stockCm;
    const u = num(l.util) > 0 ? num(l.util) : 1;
    return s + net / u * u;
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
    const layoutQtyPerSet = stocks.length / nSets;
    const actualQtyPerSet = woodActualQtyPerSet(g.lines, g.stockCm);
    const weightedQtyPerSet = woodActualWeightedQtyPerSet(g.lines, g.stockCm);
    const avgUtil = woodAvgUtil(g.lines);
    const solved = solveUtilization(weightedQtyPerSet, layoutQtyPerSet);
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
var num2 = (v) => {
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
function splitSize2(size) {
  return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}
function materialDescOf(kind, row2, ph) {
  const seg = splitSize2(String(row2[COL.size] ?? ""));
  const widCm = num2(seg[1]);
  const thickCm = num2(seg[2]);
  if (kind === "board") {
    const nameStr = String(row2[COL.name] ?? "");
    const withUnit = [...nameStr.matchAll(/(\d+(?:\.\d+)?)\s*(?:mm|毫米|厘(?!米))/gi)];
    const thick = withUnit.length ? parseFloat(withUnit[withUnit.length - 1][1] ?? "0") || 0 : parseFloat(nameStr.match(/\d+(\.\d+)?/)?.[0] ?? "") || 0;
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

// src/app/editor/business/layout/usage.ts
var HIDE_BASE = 825;
var HIDE_VERSION_SCALE = 10;
var M2_TO_SF = 10.76;
var fail = (reason) => ({ ok: false, reason });
function sheetsSpan(input) {
  const L = Number(input.plateL) || 0;
  if (!(L > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u677F\u957F\uFF08costproPlateL\uFF09\uFF0C\u662F\u65E7\u7ED3\u679C\uFF0C\u8BF7\u91CD\u6392";
  const n = Number(input.sheets) || input.plates.length || 0;
  if (!(n > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u7528\u677F\u5F20\u6570\uFF0C\u8BF7\u91CD\u6392";
  const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
  return { n, L, lastUsed };
}
function hideUsage(input) {
  if (input.mode !== "sheets") return fail("\u5934\u5C42\u725B\u76AE\u8981\u6309\u76AE\u5F20\uFF08\u677F\u6750\u6A21\u5F0F\uFF09\u6392\u7248\u624D\u80FD\u7B97 SF \u7528\u91CF\uFF0C\u8FD9\u4EFD\u7ED3\u679C\u662F\u5377\u6750\u6A21\u5F0F");
  const version = Number(input.hideVersion) || 0;
  if (!(version > 0)) return fail("\u5907\u6CE8\u91CC\u62FF\u4E0D\u5230\u725B\u76AE\u7248\u672C\u6570\uFF08\u5982 (95)\uFF09");
  const used = input.plates.filter(plateHasParts);
  if (!used.length) return fail("\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u4E86\u4EF6\u7684\u76AE\uFF08\u7F3A\u9010\u5F20\u6570\u636E costproPlates\uFF09\uFF0C\u8BF7\u91CD\u6392");
  const last = lastSheetOf(input.plates);
  if (!last.ok) return fail(last.reason);
  const lastPlate = input.plates[last.pos];
  const noArea = used.filter((p) => p !== lastPlate && !(Number(p.sheetAreaMm2) > 0));
  if (noArea.length) {
    return fail(`\u7B2C ${noArea.map((p) => sheetNoOf(p)).join("\u3001")} \u5F20\u76AE\u7F3A\u771F\u5B9E\u9762\u79EF\uFF08sheetAreaMm2\uFF09\uFF0C\u662F\u65E7\u7ED3\u679C\uFF0C\u8BF7\u91CD\u6392`);
  }
  const lastFill = Number(lastPlate.fillDensity) || 0;
  const lastPartM2 = (Number(lastPlate.partAreaMm2) || 0) / 1e6;
  if (!(lastFill > 0) || !(lastPartM2 > 0)) {
    return fail(`\u6700\u540E\u4E00\u5F20\uFF08\u7B2C ${sheetNoOf(lastPlate)} \u5F20\uFF09\u7F3A\u96F6\u4EF6\u9762\u79EF\u6216\u586B\u5145\u5BC6\u5EA6\uFF0C\u8BF7\u91CD\u6392`);
  }
  const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
  let sum = 0;
  const parts = [...used].sort((a, b) => sheetNoOf(a) - sheetNoOf(b)).map((p) => {
    if (p === lastPlate) {
      sum += lastPartM2 * M2_TO_SF / full / (lastFill / 100);
      return `#${sheetNoOf(p)} \u96F6\u4EF6${lastPartM2.toFixed(3)}m\xB2\xF7\u5BC6\u5EA6${lastFill.toFixed(1)}%\uFF08\u6CA1\u6392\u6EE1\xB7\u6700\u540E\u4E00\u5F20\uFF09`;
    }
    const areaM22 = Number(p.sheetAreaMm2) / 1e6;
    sum += areaM22 * M2_TO_SF / full;
    return `#${sheetNoOf(p)} \u6574\u5F20${areaM22.toFixed(3)}m\xB2\uFF08\u6EE1\u76AE\uFF09`;
  });
  const skipped = input.plates.length - used.length;
  return {
    ok: true,
    value: sum,
    unit: "SF",
    formula: `\u725B\u76AE\u9010\u5F20\uFF08\u6EE1\u76AE=\u6574\u5F20\u9762\u79EF\uFF0C\u6CA1\u6392\u6EE1=\u96F6\u4EF6\u9762\u79EF\xF7\u586B\u5145\u5BC6\u5EA6\uFF09\uFF1A\u7248\u672C\u6570 ${version}\uFF5C\u6EE1\u76AE\u5F53\u91CF ${full.toFixed(4)}\uFF5C${parts.join(" ")}` + (skipped > 0 ? `\uFF5C\u53E6\u6709 ${skipped} \u5F20\u76AE\u6CA1\u6392\u4EF6\uFF0C\u4E0D\u8BA1` : "")
  };
}
function stripLengthUsage(input) {
  if (input.mode === "strip") {
    const usedMm2 = Number(input.stripUsedMm) || 0;
    if (!(usedMm2 > 0)) return fail("\u5377\u6750\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u7248\u957F\u5EA6\uFF08strip_width\uFF09\uFF0C\u8BF7\u91CD\u6392");
    return {
      ok: true,
      value: usedMm2 / 1e3,
      unit: "\u7C73",
      formula: `${input.category} \u5377\u6750\u6392\u7248\u957F\u5EA6 ${Math.round(usedMm2)} mm \u2192 ${(usedMm2 / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
    };
  }
  const span = sheetsSpan(input);
  if (typeof span === "string") return fail(span);
  const usedMm = (span.n - 1) * span.L + span.lastUsed;
  if (!(usedMm > 0)) return fail("\u677F\u6750\u6A21\u5F0F\u7ED3\u679C\u91CC\u6392\u7248\u957F\u5EA6\u4E3A 0\uFF0C\u8BF7\u91CD\u6392");
  return {
    ok: true,
    value: usedMm / 1e3,
    unit: "\u7C73",
    formula: `${input.category} \u56FA\u5B9A\u677F\u6750 ${span.n} \u5F20 \xD7 \u677F\u957F ${Math.round(span.L)} mm\uFF08\u672B\u5F20\u5B9E\u6392 ${Math.round(span.lastUsed)} mm\uFF09 = ${Math.round(usedMm)} mm \u2192 ${(usedMm / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
  };
}
function sheetCountUsage(input) {
  if (input.mode === "strip") {
    return fail(`\u6309\u5377\u6750\u6A21\u5F0F\u6392\u7684\u7ED3\u679C\u7528\u91CF\u5355\u4F4D\u662F\u7C73\uFF0C\u548C\u300C${input.category}\u300D\u7684\u91C7\u8D2D\u5355\u4F4D\u300C\u5F20\u300D\u5BF9\u4E0D\u4E0A\uFF0C\u4E0D\u80FD\u53CD\u63A8\uFF1B\u8BF7\u6309\u677F\u6750\u6A21\u5F0F\u91CD\u6392`);
  }
  const span = sheetsSpan(input);
  if (typeof span === "string") return fail(span);
  return {
    ok: true,
    value: span.n - 1 + span.lastUsed / span.L,
    unit: "\u5F20",
    formula: `${span.n} \u5F20 = \u524D ${Math.max(0, span.n - 1)} \u5F20\u6574\u5F20 + \u672B\u5F20\u5B9E\u6392 ${Math.round(span.lastUsed)} mm \xF7 \u677F\u957F ${Math.round(span.L)} mm`
  };
}
function layoutUsageOf(input) {
  const n = Number(input.sets) > 0 ? Number(input.sets) : 1;
  const kind = materialKindOf(input.category);
  const u = kind === "leather" ? hideUsage(input) : kind === "fabric" ? stripLengthUsage(input) : kind === "board" || kind === "sponge" ? sheetCountUsage(input) : fail(`\u300C${input.category}\u300D\u4E0D\u662F\u4E8C\u7EF4\u6392\u7248\u7269\u6599\uFF0C\u6CA1\u6709\u6392\u7248\u7528\u91CF\u53E3\u5F84`);
  if (!u.ok) return u;
  if (!(u.value > 0)) return fail("\u6392\u7248\u7528\u91CF\u7B97\u51FA\u6765\u662F 0\uFF0C\u8BF7\u68C0\u67E5\u7ED3\u679C");
  return { ...u, value: u.value / n, formula: `${u.formula}\uFF5C\xF7 \u5957\u6570 ${n}` };
}

// src/app/editor/business/contour/algo/box.ts
var clamp01 = (value) => Math.min(1, Math.max(0, value));
function normalizeBox2(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const nums = raw.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  let [x0, y0, x1, y1] = nums;
  if (x1 < x0 || y1 < y0) {
    x1 = x0 + Math.abs(x1);
    y1 = y0 + Math.abs(y1);
  }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const box = [r4(clamp01(x0)), r4(clamp01(y0)), r4(clamp01(x1)), r4(clamp01(y1))];
  if (box[2] - box[0] <= 0 || box[3] - box[1] <= 0) return null;
  return box;
}

// src/app/editor/business/rowParts.ts
var cell = (row2, col) => String(row2.c?.[col] ?? "").trim();
var sameIdentityCells = (a, b) => cell(a, COL.name) === cell(b, COL.name) && cell(a, COL.subPart) === cell(b, COL.subPart) && cell(a, COL.size) === cell(b, COL.size);
var boxKeyOf = (row2) => {
  const box = normalizeBox2(row2.box);
  return box ? box.join(",") : "";
};
var isUserMadeRow = (row2) => row2.rid.startsWith(USER_ROW_PREFIX) || (rowIdOf(row2.src) ?? "").startsWith(USER_ROW_PREFIX);
function rowPartsOf(rows) {
  const byRid = new Map(rows.map((r) => [r.rid, r]));
  const out = /* @__PURE__ */ new Map();
  const earlier = [];
  for (const row2 of rows) {
    const own = { partKey: row2.rid, inferred: false };
    let info = own;
    const splitOf = String(row2.splitOf ?? "").trim();
    if (splitOf && splitOf !== row2.rid) {
      const root = byRid.get(splitOf);
      if (root) {
        info = sameIdentityCells(row2, root) ? { partKey: out.get(root.rid)?.partKey ?? root.rid, inferred: false } : own;
      } else {
        const sibling = earlier.find((r) => String(r.splitOf ?? "") === splitOf);
        info = !sibling || sameIdentityCells(row2, sibling) ? { partKey: splitOf, inferred: false } : own;
      }
    } else if (!splitOf && isUserMadeRow(row2)) {
      const key = boxKeyOf(row2);
      const twin = key ? earlier.find((r) => boxKeyOf(r) === key && cell(r, COL.subPart) === cell(row2, COL.subPart) && cell(r, COL.size) === cell(row2, COL.size)) : void 0;
      if (twin) info = { partKey: out.get(twin.rid)?.partKey ?? twin.rid, inferred: true };
    }
    out.set(row2.rid, info);
    earlier.push(row2);
  }
  return out;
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
      const row2 = cloneRow(r);
      row2[COL.qty] = String(per);
      row2[COL.split] = s;
      out.push(row2);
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
    const row2 = cloneRow(r);
    const Q = parseFloat(row2[COL.qty]) || 0;
    if (Q > 0 && splits.length > 1) row2[COL.qty] = String(Q * (rest.length / splits.length));
    row2[COL.split] = sortSpecs(rest).join("\uFF0C");
    return row2;
  });
}
function multiplySpec(data, spec, factor, overrideSpecs) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (!splits.includes(spec)) return r;
    const grown = expandSpecList(splits, spec, factor, overrideSpecs);
    if (!grown.matched || !grown.changed) return r;
    const Q = parseFloat(r[COL.qty]) || 0;
    const row2 = cloneRow(r);
    row2[COL.split] = grown.list.join("\uFF0C");
    row2[COL.qty] = String(Q / splits.length * grown.list.length);
    return row2;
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
    const row2 = cloneRow(r);
    const fen = parseFloat(row2[COL.portions]) || 1;
    const unifyLen = parseFloat(bb) || 83;
    const E = -delta;
    const cat = trim(row2[COL.category]);
    const size = String(row2[COL.size] == null ? "" : row2[COL.size]);
    if (PROP_SCALE_CATEGORIES.has(cat)) {
      row2[COL.size] = size.replace(
        /^(\d+(?:\.\d+)?)(#\d+(?:\.\d+)?)?/,
        (_m, cur, marked) => {
          const curLen = parseFloat(cur);
          const srcLen = parseFloat(marked ? marked.slice(1) : cur);
          const newLen = curLen / unifyLen * (unifyLen - E / fen);
          return joinLenBase(newLen, srcLen);
        }
      );
    } else {
      row2[COL.size] = size.replace(/^(\d+(?:\.\d+)?)/, (m) => String(parseFloat(m) + delta / fen));
    }
    return row2;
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
    const row2 = cloneRow(r);
    row2[COL.unitPrice] = String(p);
    return row2;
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
    const row2 = cloneRow(r);
    row2[COL.utilization] = String(u);
    return row2;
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

// src/app/editor/business/transform/transformParams.ts
function transformOpsOf(node) {
  const data = businessOf(node);
  const ops = data?.transform?.ops;
  return Array.isArray(ops) ? ops : [];
}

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
  for (const row2 of transformed) {
    const q = pool.get(fp(row2));
    if (q && q.length) out.push(q.shift());
    else {
      out.push(`t-new-${fresh}`);
      fresh += 1;
    }
  }
  return out;
}
var transformProducer = (node, ctx) => {
  const rowSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows") : [];
  const ops = transformOpsOf(node);
  const upstream = rowsOf(rowSources);
  if (!upstream) return [];
  const HEAD2 = new Array(12).fill("");
  const transformedAll = applyTransforms([HEAD2, ...upstream.table], ops);
  const transformed = transformedAll.slice(1);
  const rids = reattachRids(transformed, upstream);
  return transformed.map((cells, i) => ({
    fromNodeId: node.id,
    /*
     * 真身 = 变换卡自己。
     * 变换会删行/加行/重新贴 rid（reattachRids），产出的行已经不是上游那一份了，
     * 所以归属到变换卡；下游按真身分组时它就是独立一组（没有底图，imagePath 为空）。
     */
    ownerNodeId: node.id,
    fromPort: "rows",
    sourceKind: "rows",
    identity: rids[i],
    payload: { rid: rids[i], c: cells.slice() }
  }));
};

// src/app/editor/business/dxf/use-dxf-parts.ts
import { useEffect, useState } from "react";

// src/app/editor/business/nodeLabels.ts
var LABEL_PRESETS = [
  { id: "canvas_label_preset_pending_check", name: "\u5F85\u6838\u5BF9", color: "#F7A74B", order: 0 },
  { id: "canvas_label_preset_checked", name: "\u5DF2\u6838\u5BF9", color: "#52992E", order: 1 },
  { id: "canvas_label_preset_needs_changes", name: "\u9700\u4FEE\u6539", color: "#F64E4B", order: 2 },
  { id: "canvas_label_preset_final", name: "\u5DF2\u5B9A\u7A3F", color: "#2698FF", order: 3 },
  { id: "canvas_label_preset_focus", name: "\u91CD\u70B9", color: "#9059FF", order: 4 }
];
var LABEL_PALETTE = LABEL_PRESETS.map((p) => p.color);
var PRESET_IDS = new Set(LABEL_PRESETS.map((p) => p.id));

// src/app/editor/business/dxf/use-dxf-parts.ts
var cache = /* @__PURE__ */ new Map();
function cachedDxfParts(path) {
  if (!path) return null;
  return cache.get(path) ?? null;
}

// src/app/editor/business/flow/producers.ts
var WOOD_CATEGORY = "\u6728\u65B9";
var imageProducer = (node) => {
  const biz = businessOf(node);
  const out = [];
  const path = String(biz?.attachment?.path ?? "").trim();
  if (path) {
    out.push({
      fromNodeId: node.id,
      fromPort: "image",
      sourceKind: "image",
      identity: path,
      payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") }
    });
  }
  const bizRows = (biz?.rows ?? []).filter((row2) => String(row2?.rid ?? "").trim());
  const parts = rowPartsOf(bizRows.map((row2) => ({ rid: String(row2.rid).trim(), c: row2.c ?? [], box: row2.box, splitOf: row2.splitOf })));
  for (const row2 of bizRows) {
    const rid = String(row2?.rid ?? "").trim();
    out.push({
      fromNodeId: node.id,
      /* 真身 = 图片自己（核对表/用料表拿到的是投影，见 rowsProducer）*/
      ownerNodeId: node.id,
      fromPort: "rows",
      sourceKind: "rows",
      identity: rid,
      payload: {
        rid,
        c: (row2.c ?? []).map((x) => String(x ?? "")),
        ...Array.isArray(row2.box) && row2.box.length === 4 ? { box: row2.box } : {},
        /* ★ 手改列标记随行流动（行的一部分）：丢了它，核对表重建后手改会被材料补全覆盖 */
        ...Array.isArray(row2.touched) && row2.touched.length ? { touched: row2.touched } : {},
        ...row2.splitOf ? { splitOf: row2.splitOf } : {},
        ...partFieldsOf(rid, parts.get(rid))
      }
    });
  }
  return out;
};
var dxfProducer = (node) => {
  const biz = businessOf(node);
  const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
  if (!sha) return [];
  const out = [];
  (biz?.rows ?? []).forEach((r, index) => {
    const rid = ridOfTaskRow(sha, index);
    out.push({
      fromNodeId: node.id,
      /* 真身 = DXF 卡自己（行由它解析产出）*/
      ownerNodeId: node.id,
      fromPort: "rows",
      sourceKind: "rows",
      identity: rid,
      payload: { rid, c: Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : [] }
    });
  });
  const path = String(biz?.attachment?.path ?? "");
  out.push({
    fromNodeId: node.id,
    fromPort: "parts",
    sourceKind: "dxf",
    identity: sha,
    payload: { sha256: sha, path, parts: path ? cachedDxfParts(path) ?? [] : [] }
  });
  return out;
};
var contourProducer = (node) => {
  const biz = businessOf(node);
  const frames = biz?.contour?.frames ?? [];
  const out = [];
  for (const frame of frames) {
    const path = String(frame?.source?.path ?? "").trim();
    const synthetic = Boolean(frame?.source?.synthetic);
    const contours = frame?.contours;
    if (!path && !synthetic || !Array.isArray(contours) || contours.length === 0) continue;
    out.push({
      fromNodeId: node.id,
      fromPort: "contours",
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
var rowsProducer = (node, ctx) => {
  const cards = tableConfigOf(node).rowCards;
  const parts = rowPartsOf(cards);
  return cards.map((card) => ({
    fromNodeId: node.id,
    /*
     * ★ 2026-11-24 真身 = 沿行卡 src 一路追到的**非表格**节点（图片 / DXF / 变换），
     *   自有行（人工/导入/复制，src 指向自己或没有 src）真身就是本表。
     *   只看一跳不够：用料表的派生行 src 指向的是**核对表**（derivers/sheet.ts:109/122），
     *   图片 → 核对表 → 用料表 → 轮廓 时一跳得到的是核对表，配不上帧。
     *   以前不带真身，下游只能"取第一个来源"猜一行属于哪张图，多图多表必然丢行
     *   （2026-11-24 KS1315：两张核对表 12 行，轮廓卡只拿到 5 行）。
     */
    ownerNodeId: rowOwnerOf(node, card, ctx?.nodes),
    fromPort: "rows",
    sourceKind: "rows",
    identity: String(card.rid ?? ""),
    payload: {
      rid: String(card.rid ?? ""),
      c: card.c.slice(),
      ...card.box ? { box: card.box } : {},
      /* ★ 2026-11-24 拆分来源 + 零件身份（下游：用料表派生换号、轮廓合件配对、排版找几何）*/
      ...card.splitOf ? { splitOf: card.splitOf } : {},
      ...partFieldsOf(card.rid, parts.get(card.rid))
    }
  }));
};
function partFieldsOf(rid, info) {
  if (!info || !info.partKey || info.partKey === rid) return {};
  return { partKey: info.partKey, ...info.inferred ? { partInferred: true } : {} };
}
var ROW_OWNER_MAX_HOPS = 8;
function rowOwnerOf(node, card, nodes) {
  let curId = node.id;
  let cur = card;
  for (let hop = 0; hop < ROW_OWNER_MAX_HOPS && cur; hop++) {
    const src = cur.src;
    if (!src?.nodeId || src.nodeId === curId) return curId;
    const up = nodes?.find((n) => n.id === src.nodeId);
    const upType = up ? nodeTypeOf(up) : "";
    if (!up || upType !== "review" && upType !== "sheet") return src.nodeId;
    const rowId = rowIdOf(src);
    curId = up.id;
    cur = rowId ? tableConfigOf(up).rowCards.find((c) => String(c.rid ?? "") === rowId) : void 0;
  }
  return curId;
}
var nestingProducer = (node, ctx) => {
  if (!ctx) return [];
  const layout = businessOf(node)?.layout;
  const out = [];
  const pushIssue = (category, name, desc, code, reason) => {
    out.push({
      fromNodeId: node.id,
      fromPort: "usage",
      sourceKind: "layoutUtil",
      identity: utilIdentityKey(category, name, desc),
      payload: {
        category,
        ...name ? { name } : {},
        ...desc ? { desc } : {},
        issue: { code, reason }
      }
    });
  };
  const wood = layout?.wood;
  const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
  const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
  const woodRows = sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS).filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
  if (woodRows.length) {
    for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
      const name = String(r.name ?? "").trim();
      if (!(r.utilization > 0)) {
        pushIssue(WOOD_CATEGORY, name, String(r.desc ?? "").trim(), "notComputable", "\u51C0\u7528\u91CF\u6216\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u957F\u3001\u6570\u91CF\u4E3A 0 \u6216\u6CA1\u6392\u51FA\u6599\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387");
        continue;
      }
      out.push({
        fromNodeId: node.id,
        fromPort: "usage",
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
          usageUnit: "\u6761",
          usageFormula: `\u6392\u7248\u7528\u91CF = \u603B\u6839\u6570 ${r.stocks.length} \u6839 \xF7 \u5957\u6570 ${sets} = ${r.layoutQtyPerSet.toFixed(4)} \u6761`
        }
      });
    }
  }
  const results = layout?.results ?? {};
  const bucketKeys = Object.keys(results);
  if (bucketKeys.length) {
    const tableRows = sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS).filter((s) => s.sourceKind === "rows").map((s) => {
      const p = s.payload;
      return { rid: String(p.rid ?? ""), c: (p.c ?? []).slice() };
    });
    for (const rawKey of bucketKeys) {
      const result = results[rawKey];
      if (!result) continue;
      const bCategory = String(result.category ?? rawKey).trim();
      const bName = String(result.name ?? "").trim();
      const bDesc = String(result.desc ?? "").trim();
      const category = bCategory;
      const bucketRows = tableRows.filter((r) => {
        const c = r.c;
        if (String(c[COL.category] ?? "").trim() !== bCategory) return false;
        if (!bName && !bDesc) return true;
        if (bName && String(c[COL.name] ?? "").trim() !== bName) return false;
        if (bDesc) {
          const rp = parseRemarkParams(String(c[COL.remark] ?? ""), bCategory);
          const rowDesc = materialDescOf(materialKindOf(bCategory), c, rp);
          if (rowDesc !== bDesc) return false;
        }
        return true;
      });
      if (!bucketRows.length) {
        pushIssue(category, bName, bDesc, "noRows", "\u6392\u7248\u5361\u300C\u6392\u6837\u6570\u636E\u300D\u53E3\u4E0A\u627E\u4E0D\u5230\u8FD9\u4E2A\u6876\u7684\u884C\uFF08\u6838\u5BF9\u8868\u6CA1\u8FDE\uFF0C\u6216\u884C\u7684\u7C7B\u522B/\u540D\u79F0/\u5907\u6CE8\u6539\u8FC7\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5B9E\u9645\u7528\u91CF");
        continue;
      }
      const covered = Array.isArray(result.selectedRids) ? new Set(result.selectedRids.map(String)) : null;
      const rowsOfBucket = covered ? bucketRows.filter((r) => r.rid && covered.has(r.rid)) : bucketRows;
      if (!rowsOfBucket.length) {
        pushIssue(category, bName, bDesc, "noRows", "\u8FD9\u6B21\u6392\u7248\u9001\u6392\u7684\u884C\u5728\u8868\u91CC\u90FD\u627E\u4E0D\u5230\u4E86\uFF08\u884C\u88AB\u5220\u6216\u91CD\u65B0\u8BC6\u522B\u8FC7\uFF09\uFF0C\u8BF7\u91CD\u6392");
        continue;
      }
      const vers = rowsOfBucket.map((r) => parseRemarkParams(String(r.c[COL.remark] ?? ""), category).v1).filter((v) => v > 0);
      const hideVersion = vers.length ? vers.reduce((a, b) => a + b, 0) / vers.length : 0;
      const bucketPlates = Array.isArray(result.costproPlates) ? result.costproPlates : [];
      const usage = layoutUsageOf({
        category,
        mode: result.mode === "strip" ? "strip" : "sheets",
        stripUsedMm: Number(result.stripWidth) || 0,
        /*
         * ★ 2026-11-15 架构定稿：板长**只读结果自带**的 costproPlateL（后端返回）。
         *   原来写 `materialLengthMm || result.costproPlateL` —— 把界面当前值放第一位，
         *   于是改了板材规格没重排，反写利用率跟着飘
         *   （实测：同一份结果，界面板长 2440→1220，利用率从 69.76% 变 34.88%）。
         *   缺这个字段就是缺，**不回退界面值**（下面用 ok=false 明确拒绝）。
         */
        plateL: Number(result.costproPlateL) || 0,
        sheets: Number(result.sheets) || Number(result.costproSheets) || bucketPlates.length,
        plates: bucketPlates,
        hideVersion,
        /**
         * 套数 —— **只读结果自带**（后端回显的 `sets`），不再读界面 `params.sets`。
         *
         * 为什么必须除套数（用户 2026-11-13 指出的口径）：
         *   · 发请求时件数已乘套数（params.ts `qty * sets`）→ 后端结果是 **N 套总量**
         *   · layoutUsageOf 的约定是"三条最后都 ÷ 生产套数"（usage.ts:21）
         *   · 传 1 就等于没除 → 反推利用率 = 单套净用量 ÷ N套用量 → **偏小 N 倍**
         *
         * 为什么不能读界面值（2026-11-15 定稿）：
         *   读 `params.sets` 就是"用当前状态解释历史结果" —— 改了套数没重排，
         *   反写跟着飘。与板长、容器面积是同一个病根，一起关掉后门。
         *
         * 为什么只能由后端回显、不能反推：
         *   件数已经乘过了，后端看到 `qty=6` 时无法区分「6 件×1 套」与「2 件×3 套」，
         *   信息在请求侧就不可逆 —— 所以请求显式带 sets，结果原样回显。
         *   ⚠ 老结果没这个字段时按 1 处理，但**绝不回读界面值**（宁缺勿假）。
         */
        sets: Math.max(1, Math.trunc(Number(result.sets) || 0) || 1)
      });
      if (!usage.ok) {
        pushIssue(category, bName, bDesc, "usage", usage.reason);
        continue;
      }
      const solved = solveFromLedger(result.usageLedger, rowsOfBucket, usage.value);
      if (!solved.ok) {
        pushIssue(category, bName, bDesc, solved.code === "needsUtilInput" ? "needsUtilInput" : "notComputable", solved.reason);
        continue;
      }
      const ledgerSpec = result.usageLedger?.sheetSpec ?? null;
      const specMismatch = (() => {
        if (!ledgerSpec || materialKindOf(category) !== "board") return void 0;
        const sheet = [ledgerSpec.lengthMm, ledgerSpec.widthMm].sort((a, b) => a - b);
        const bad = [];
        let remarkSpec = null;
        rowsOfBucket.forEach((r, i) => {
          const rp = parseRemarkParams(String(r.c[COL.remark] ?? ""), category);
          const spec = [Number(rp.v1) || 0, Number(rp.v2) || 0].sort((a, b) => a - b);
          if (!(spec[0] > 0 && spec[1] > 0)) return;
          if (Math.abs(spec[0] - sheet[0]) > 0.5 || Math.abs(spec[1] - sheet[1]) > 0.5) {
            bad.push(i + 1);
            remarkSpec ??= [Number(rp.v1), Number(rp.v2)];
          }
        });
        if (!bad.length || !remarkSpec) return void 0;
        const ratio = sheet[0] * sheet[1] / (remarkSpec[0] * remarkSpec[1]);
        return {
          rows: bad,
          remark: `${remarkSpec[0]}\xD7${remarkSpec[1]}`,
          sheet: `${ledgerSpec.lengthMm}\xD7${ledgerSpec.widthMm}`,
          /* 采用后 BOM 用量 ÷ 排版用量（>1 = BOM 偏多）*/
          bomRatio: ratio
        };
      })();
      out.push({
        fromNodeId: node.id,
        fromPort: "usage",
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
           * 利用率就是 solveFromLedger 用它反推的，一起带给下游（用户 2026-11-12）。
           */
          usage: usage.value,
          usageUnit: usage.unit,
          ...specMismatch ? { specMismatch } : {},
          usageFormula: `${usage.formula}\uFF5C\u5206\u5B50 \u03A3base ${solved.baseSum.toFixed(4)}\uFF08${solved.rowCount} \u884C\uFF09` + (solved.specMissingRows ? `\uFF5C\u26A0 ${solved.specMissingRows} \u884C\u5907\u6CE8\u6CA1\u5199\u89C4\u683C\uFF0C\u6309\u7C7B\u522B\u9ED8\u8BA4\u503C\u7B97` : "")
        }
      });
    }
  }
  return out;
};
var groupProducer = (node, ctx) => {
  if (!ctx) return [];
  const members = groupOrderOf(ctx.nodes.filter((n) => n.groupId === node.id && n.kind !== "group"));
  const out = [];
  for (const member of members) {
    const produce = ctx.producers.get(nodeTypeOf(member));
    if (!produce) continue;
    for (const source of produce(member, ctx)) {
      out.push({
        ...source,
        /*
         * fromPort 用成员自己的真实出口（成员 producer 已填）。
         * 这里**不改**它 —— 组线没有自己的端口语义，硬塞一个会覆盖真实口，
         * 造成"折叠时 rows、还原后 table"那种不一致（S3 踩过）。
         */
        viaGroupId: node.id
      });
    }
  }
  return out;
};
var SOURCE_PRODUCERS = /* @__PURE__ */ new Map([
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
  ["transform", transformProducer],
  /* ★ 2026-11-17：组 —— 产出成员源合集（唯一存在组的地方，见 groupProducer 注释）*/
  ["group", groupProducer]
]);

// scripts/assert-netusage.ts
var { netUsageOfRows } = await import("../../CostPro-Backend-V2/src/services/engineNetUsageService.js");
var { postNetUsage } = await import("../../CostPro-Backend-V2/src/controllers/v2/engineNetUsageController.js");
var { createRequire } = await import("node:module");
var ENGINE = createRequire(import.meta.url)("../../CostPro-Backend-V2/dist-engine/engine.cjs");
function coreRowsOf(c) {
  const E = ENGINE;
  const f = { cat: String(c[0]), name: String(c[1]), sub: String(c[2]), size: String(c[3]), qty: parseFloat(c[4]) || 0, board: String(c[5]), eq: String(c[6]), remark: String(c[7]), util: parseFloat(c[8]) || 0, price: parseFloat(c[9]) || 0, split: String(c[10]) };
  const cfg = E.findMaterialConfig(f.cat, f.name);
  const splits = E.parseSplitField(f.split);
  const per = splits.length > 0 ? f.qty / splits.length : f.qty;
  let net = 0, act = 0;
  for (const sp of splits) for (const sz of E.parseSize(f.size)) {
    const q = sz.isHollow ? -per : per;
    const fRow = E.createTable2RowFromConfig(cfg, f.cat, f.name, f.sub, sz, q, f.board, f.eq, f.remark, f.util, sp, 0, 0);
    const v = E.calculateValueRow(fRow, sz, q, f.price, 0, f.board, f.eq, 1, "A", void 0);
    net += parseFloat(v[E.COL.NET_USAGE]) || 0;
    act += parseFloat(v[E.COL.ACTUAL_USAGE]) || 0;
  }
  return { net, act };
}
var pass = 0;
var fail2 = 0;
function ok(name, cond, detail) {
  if (cond) pass += 1;
  else {
    fail2 += 1;
    console.log(`  \u2717 ${name}${detail !== void 0 ? `  ${JSON.stringify(detail)}` : ""}`);
  }
}
var near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
var HEAD = ["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"];
var row = (cat, name, size, qty, remark, util, board = "G") => [cat, name, "\u4EF6", size, qty, board, "", remark, util, "10", "", ""];
async function http(body) {
  let status = 200;
  let json = null;
  const res = { status(c) {
    status = c;
    return res;
  }, json(j) {
    json = j;
    return res;
  } };
  let err = null;
  await postNetUsage({ body }, res, (e) => {
    err = e;
  });
  if (err) throw err;
  return { status, json };
}
{
  const rows = [{ rid: "r1", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "100*50", "2", "\uFF081220*2400\uFF09", "0.8") }];
  const without = await http({ rows });
  const withSpec = await http({ rows, sheetSpec: { lengthMm: 2440, widthMm: 1220 } });
  ok("A1 200 + success", without.status === 200 && without.json?.success === true, without);
  const a0 = without.json.data.rows[0].actualUsage;
  const a1 = withSpec.json.data.rows[0].actualUsage;
  ok("A2 sheetSpec \u7ECF HTTP \u771F\u6B63\u751F\u6548\uFF1A\u6BD4\u503C = 2400/2440", near(a1 / a0, 2400 / 2440), { a0, a1 });
  ok("A3 \u56DE\u663E\u751F\u6548\u7684 sheetSpec", withSpec.json.data.sheetSpec?.lengthMm === 2440 && without.json.data.sheetSpec === null);
  ok("A4 \u6309 rid \u56DE\u663E", withSpec.json.data.rows[0].rid === "r1");
  ok("A5 base = actualUsage \xD7 U", near(withSpec.json.data.rows[0].base, a1 * 0.8));
  ok("A6 base \u4E0E U \u65E0\u5173\uFF08\u540C\u4E00\u884C\u6539\u5229\u7528\u7387\uFF0Cbase \u4E0D\u53D8\uFF09", (() => {
    const r2 = netUsageOfRows([{ rid: "r1", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "100*50", "2", "\uFF081220*2400\uFF09", "0.5") }], { sheetSpec: { lengthMm: 2440, widthMm: 1220 } });
    return near(r2.rows[0].base, withSpec.json.data.rows[0].base);
  })());
  ok("A7 rows \u4E0D\u662F\u6570\u7EC4 \u2192 400", (await http({ rows: "x" })).status === 400);
  ok("A8 \u884C\u4E0D\u662F {rid,c} \u2192 400", (await http({ rows: [["a"]] })).status === 400);
  ok("A9 sheetSpec \u975E\u6CD5 \u2192 400", (await http({ rows, sheetSpec: { lengthMm: 0, widthMm: 1220 } })).status === 400);
  ok("A10 \u8D85\u8FC7\u884C\u6570\u4E0A\u9650 \u2192 400", (await http({ rows: Array.from({ length: 2001 }, (_, i) => ({ rid: "r" + i, c: [] })) })).status === 400);
  const dup = netUsageOfRows([{ rid: "x", c: rows[0].c }, { rid: "x", c: rows[0].c }]);
  ok("A11 rid \u91CD\u590D \u2192 \u7B2C\u4E8C\u6761 ok:false badRid\uFF08\u4E0D\u9759\u9ED8\u5408\u5E76\uFF09", dup.rows[1].ok === false && dup.rows[1].code === "badRid");
  const blank = netUsageOfRows([{ rid: "b", c: row("", "", "", "0", "", "") }]);
  ok("A12 \u7A7A\u884C \u2192 skipped\uFF08\u4E0D\u662F\u5931\u8D25\uFF09", blank.rows[0].skipped === true && blank.rows[0].code === "skipped");
  const noU = netUsageOfRows([{ rid: "u", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "100*50", "2", "\uFF081220*2440\uFF09", "") }]);
  ok("A13 \u5229\u7528\u7387\u7A7A \u2192 ok:false noUtil\uFF08\u4E0D\u518D ok:true + 0\uFF09", noU.rows[0].ok === false && noU.rows[0].code === "noUtil");
}
{
  const cases = [
    ["\u677F\u6750", row("\u73AF\u4FDD\u677F\u6750", "9MM", "100*50", "2", "\uFF081220*2440\uFF09", "0.85")],
    ["\u677F\u6750\u6316\u7A7A", row("\u73AF\u4FDD\u677F\u6750", "9MM", "94*63\u7A7A71*42", "4", "\uFF081220*2440\uFF09", "0.95")],
    ["\u6D77\u7EF5", row("\u6D77\u7EF5", "25D", "100*50*2", "1", "\uFF081500\uFF09", "0.9")],
    ["\u5934\u5C42\u725B\u76AE", row("\u5934\u5C42\u725B\u76AE", "\u9ED1\u8272", "100*80", "1", "\uFF0895\uFF09", "0.8")],
    ["\u5E03\u7C7B", row("\u5E03\u7C7B", "\u7070\u5E03", "100*100", "1", "\uFF081.42\uFF09", "0.85")],
    ["\u6728\u65B9", row("\u6728\u65B9", "\u677E\u6728", "180*2*4", "3", "\uFF082000\uFF09", "0.95")],
    ["\u957F\u5EA6\u5E73\u644A(\u87BA\u4E1D #)", row("\u87BA\u4E1D", "M6", "237.5#250", "8", "", "0.95", "300")]
  ];
  console.log("\n[B] \u51C0\u7528\u91CF\u63A5\u53E3 vs \u6838\u7B97\uFF08\u9010\u884C\uFF09");
  for (const [label, c] of cases) {
    const mine = netUsageOfRows([{ rid: "x", c }]).rows[0];
    const { net, act } = coreRowsOf(c);
    const same = mine.ok && near(mine.netUsage, net, 1e-9) && near(mine.actualUsage, act, 1e-9);
    ok(`B ${label} \u4E00\u81F4`, same, { mine: [mine.netUsage, mine.actualUsage, mine.code], core: [net, act] });
    console.log(`  ${label.padEnd(14)} \u63A5\u53E3 ${mine.netUsage.toFixed(6)}/${mine.actualUsage.toFixed(6)}  \u6838\u7B97 ${net.toFixed(6)}/${act.toFixed(6)}  ${same ? "\u2705" : "\u274C"}`);
  }
}
{
  const bucket = [
    { rid: "a", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "100*50", "2", "\uFF081220*2440\uFF09", "0.8") },
    { rid: "b", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "60*40", "1", "\uFF081220*2440\uFF09", "0.8") },
    { rid: "c", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "30*30", "3", "\uFF081220*2440\uFF09", "0.8") }
  ];
  const sent = ledgerRequestOf(bucket, ["a", "c", "a"]);
  ok("C1 \u53EA\u9001\u52FE\u9009\u884C\u3001\u6309 rid \u53BB\u91CD", JSON.stringify(sent.map((r) => r.rid)) === '["a","c"]');
  const spec = { lengthMm: 2440, widthMm: 1220 };
  const ledger = buildLedger(sent, netUsageOfRows(sent, { sheetSpec: spec }));
  ok("C2 \u8D26\u672C\u6309 rid \u5B58\u3001\u5E26 hash", Object.keys(ledger.rows).join() === "a,c" && ledger.rows.a.rowHash === ledgerRowHash(sent[0].c));
  const covered = bucket.filter((r) => r.rid !== "b");
  const usage = 0.5;
  const s1 = solveFromLedger(ledger, covered, usage);
  const baseSum = ledger.rows.a.base + ledger.rows.c.base;
  ok("C3 U\u2032 = \u03A3base \xF7 \u6392\u7248\u7528\u91CF", s1.ok && near(s1.util, baseSum / usage), s1);
  if (s1.ok) {
    const adopted = covered.map((r) => ({ rid: r.rid, c: r.c.map((v, i) => i === 8 ? String(s1.util) : v) }));
    const back = netUsageOfRows(adopted, { sheetSpec: spec }).rows.reduce((t, r) => t + r.actualUsage, 0);
    ok("C4 \u95ED\u5408\uFF1A\u4EE3\u56DE U\u2032 \u540E \u03A3\u5B9E\u9645\u7528\u91CF = \u6392\u7248\u7528\u91CF", near(back, usage, 1e-9), { back, usage });
  }
  const reorder = solveFromLedger(ledger, [covered[1], covered[0]], usage);
  ok("C5 \u884C\u987A\u5E8F\u53D8\u4E86\u7ED3\u679C\u4E0D\u53D8\uFF08\u6309 rid\uFF09", reorder.ok && s1.ok && near(reorder.util, s1.util));
  const changedU = covered.map((r) => ({ rid: r.rid, c: r.c.map((v, i) => i === 8 ? "0.5" : v) }));
  const s2 = solveFromLedger(ledger, changedU, usage);
  ok("C6 \u6392\u7248\u540E\u53EA\u6539\u5229\u7528\u7387 \u2192 \u7ED3\u679C\u4E0D\u53D8\uFF08base \u4E0D\u542B U\uFF09", s2.ok && s1.ok && near(s2.util, s1.util));
  const changedSize = [{ rid: "a", c: covered[0].c.map((v, i) => i === 3 ? "110*50" : v) }, covered[1]];
  const s3 = solveFromLedger(ledger, changedSize, usage);
  ok("C7 \u6392\u7248\u540E\u6539\u5C3A\u5BF8 \u2192 changed + \u884C\u53F7", !s3.ok && s3.code === "changed" && /第 1 行/.test(s3.reason), s3);
  const s4 = solveFromLedger(ledger, bucket, usage);
  ok("C8 \u6709\u884C\u4E0D\u5728\u8D26\u672C \u2192 notCovered", !s4.ok && s4.code === "notCovered", s4);
  ok("C9 \u6CA1\u8D26\u672C \u2192 noLedger", (() => {
    const r = solveFromLedger(void 0, covered, usage);
    return !r.ok && r.code === "noLedger";
  })());
  ok("C10 \u8001\u7248\u672C\u8D26\u672C \u2192 noLedger", (() => {
    const r = solveFromLedger({ v: 1 }, covered, usage);
    return !r.ok && r.code === "noLedger";
  })());
  const errLedger = { v: 2, sheetSpec: null, rows: {}, error: "\u672A\u767B\u5F55" };
  ok("C11 \u53D6\u8D26\u672C\u5931\u8D25 \u2192 \u663E\u793A\u771F\u5B9E\u539F\u56E0", (() => {
    const r = solveFromLedger(errLedger, covered, usage);
    return !r.ok && r.code === "ledgerError" && /未登录/.test(r.reason);
  })());
  const noUtilNow = [{ rid: "a", c: covered[0].c.map((v, i) => i === 8 ? "" : v) }, covered[1]];
  ok("C12 \u73B0\u5728\u5229\u7528\u7387\u88AB\u6E05\u7A7A \u2192 needsUtilInput", (() => {
    const r = solveFromLedger(ledger, noUtilNow, usage);
    return !r.ok && r.code === "needsUtilInput";
  })());
  ok("C13 \u6392\u7248\u7528\u91CF 0 \u2192 usage", (() => {
    const r = solveFromLedger(ledger, covered, 0);
    return !r.ok && r.code === "usage";
  })());
  const withBlank = [...sent, { rid: "z", c: row("", "", "", "0", "", "") }];
  const ledger2 = buildLedger(withBlank, netUsageOfRows(withBlank, { sheetSpec: spec }));
  ok("C14 \u7A7A\u884C skipped \u4E0D\u62D6\u57AE\u6574\u6876", (() => {
    const r = solveFromLedger(ledger2, [...covered, withBlank[2]], usage);
    return r.ok && s1.ok && near(r.util, s1.util);
  })());
  const big = solveFromLedger(ledger, covered, baseSum / 3);
  ok("C15 \u4E0D\u8BBE\u4E0A\u9650\uFF08>100% \u7167\u51FA\uFF09", big.ok && big.util > 1);
}
{
  const rowsAll = [
    { rid: "a", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "100*50", "2", "\uFF081220*2440\uFF09", "0.8") },
    { rid: "b", c: row("\u73AF\u4FDD\u677F\u6750", "9MM", "60*40", "1", "\uFF081220*2440\uFF09", "0.8") }
  ];
  const review = (rows) => ({
    id: "R",
    nodeType: "infinite-canvas.review",
    params: { business: { role: "review" }, protocolParams: { table: { kind: "table", columns: HEAD, rowCards: rows.map((r) => ({ rid: r.rid, c: r.c })) } } }
  });
  const spec = { lengthMm: 2440, widthMm: 1220 };
  const mkResult = (selected, ledger) => ({
    category: "\u73AF\u4FDD\u677F\u6750",
    name: "9MM",
    desc: "1220*2440*9",
    mode: "sheets",
    sheets: 1,
    sets: 1,
    stripWidth: 1220,
    costproPlateL: 2440,
    costproPlateW: 1220,
    costproPlates: [{ index: 1, usedMm: 1220, sheetAreaMm2: 2440 * 1220, isLast: true, items: 3 }],
    placements: [],
    at: 1,
    selectedRids: selected,
    ...ledger ? { usageLedger: ledger } : {}
  });
  const bucketOf = (c) => {
    const desc = materialDescOf(materialKindOf(c[0]), c, parseRemarkParams(String(c[7] ?? ""), c[0]));
    return { desc, key: bucketKeyOf(c[0], c[1], desc) };
  };
  const nest = (result, c) => ({
    id: "N",
    nodeType: "infinite-canvas.nesting",
    params: { business: { role: "nesting", layout: { params: {}, results: { [bucketOf(c).key]: { ...result, desc: bucketOf(c).desc } } } } }
  });
  const conns = [{ id: "c", from: "R", to: "N", fromPort: "rows", toPort: "rows", kind: "flow" }];
  const run = (rows, result) => {
    const n = nest(result, rows[0].c);
    const nodes = [review(rows), n];
    return SOURCE_PRODUCERS.get("nesting")(n, { nodes, connections: conns, producers: SOURCE_PRODUCERS }).filter((s) => s.sourceKind === "layoutUtil").map((s) => s.payload)[0];
  };
  const sentA = ledgerRequestOf(rowsAll, ["a"]);
  const ledgerA = buildLedger(sentA, netUsageOfRows(sentA, { sheetSpec: spec }));
  const p1 = run(rowsAll, mkResult(["a"], ledgerA));
  ok("D1 \u53D6\u6D88\u52FE\u9009\u4E00\u884C \u2192 \u7167\u6837\u7B97\u51FA\uFF08\u65E7\u5B9E\u73B0\u8FD9\u91CC\u5FC5\u62A5\u884C\u6570\u4E0D\u4E00\u81F4\uFF09", typeof p1?.util === "number" && p1.util > 0, p1);
  ok("D2 \u5206\u5B50\u53EA\u542B\u52FE\u9009\u884C", p1?.util !== void 0 && near(p1.util, ledgerA.rows.a.base / 0.5), p1);
  const p2 = run(rowsAll.map((r) => ({ ...r, c: r.c.map((v, i) => i === 8 ? "0.6" : v) })), mkResult(["a"], ledgerA));
  ok("D3 \u6392\u7248\u540E\u6539\u5229\u7528\u7387 \u2192 \u5EFA\u8BAE\u4E0D\u53D8", p2?.util !== void 0 && p1?.util !== void 0 && near(p2.util, p1.util), p2);
  const p3 = run([{ ...rowsAll[0], c: rowsAll[0].c.map((v, i) => i === 4 ? "5" : v) }, rowsAll[1]], mkResult(["a"], ledgerA));
  ok("D4 \u6392\u7248\u540E\u6539\u6570\u91CF \u2192 issue \u8981\u6C42\u91CD\u6392", p3?.issue?.code === "notComputable" && /重新点「排版」/.test(p3.issue.reason), p3);
  const p4 = run(rowsAll, mkResult(["a"], void 0));
  ok("D5 \u8001\u7ED3\u679C\uFF08\u65E0\u8D26\u672C\uFF09\u2192 issue \u8981\u6C42\u91CD\u6392", /重新点「排版」/.test(p4?.issue?.reason ?? ""), p4);
  const p5 = run(rowsAll, mkResult(["a"], { v: 2, sheetSpec: null, rows: {}, error: "\u540E\u7AEF 502" }));
  ok("D6 \u53D6\u8D26\u672C\u5931\u8D25 \u2192 issue \u5E26\u771F\u5B9E\u539F\u56E0", /后端 502/.test(p5?.issue?.reason ?? ""), p5);
  const pm = p1;
  ok("D7 \u5907\u6CE8 1220*2440 = \u6392\u7248\u677F 2440\xD71220\uFF08\u4E0D\u5206\u957F\u5BBD\u987A\u5E8F\uFF09\u2192 \u65E0\u63D0\u793A", !pm?.specMismatch, pm);
  const rows2400 = rowsAll.map((r) => ({ ...r, c: r.c.map((v, i) => i === 7 ? "(2400*1220\uFF09" : v) }));
  const sent2400 = ledgerRequestOf(rows2400, ["a"]);
  const l2400 = buildLedger(sent2400, netUsageOfRows(sent2400, { sheetSpec: spec }));
  const p7 = run(rows2400, mkResult(["a"], l2400));
  ok("D8 \u5907\u6CE8 2400*1220 \u2260 \u6392\u7248 2440\xD71220 \u2192 specMismatch \u70B9\u540D\u7B2C 1 \u884C", JSON.stringify(p7?.specMismatch?.rows) === "[1]", p7);
  ok("D9 bomRatio = 2440/2400", near(Number(p7?.specMismatch?.bomRatio), 2440 / 2400), p7?.specMismatch);
  const { readLayoutUtil: readLayoutUtil2 } = await Promise.resolve().then(() => (init_transformLayoutUtil(), transformLayoutUtil_exports));
  const warn = readLayoutUtil2([{ fromNodeId: "N", fromPort: "usage", sourceKind: "layoutUtil", identity: "k", payload: p7 }]).suggestions[0]?.specWarning ?? "";
  ok("D10 \u53D8\u6362\u5361\u6587\u6848\uFF1A\u7B2C 1 \u884C / 2400\xD71220 / 1.67% / \u504F\u591A", /第 1 行/.test(warn) && /2400×1220/.test(warn) && /1\.67%/.test(warn) && /偏多/.test(warn), warn);
}
console.log(`
[\u7528\u91CF\u8D26\u672C] \u901A\u8FC7 ${pass} \u6761${fail2 ? `\uFF0C\u274C \u5931\u8D25 ${fail2} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"}`);
if (fail2) process.exit(1);
