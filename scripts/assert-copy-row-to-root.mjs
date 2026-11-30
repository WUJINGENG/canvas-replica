// scripts/assert-copy-row-to-root.ts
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

// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
function rowKeyOf(nodeId, rowId) {
  return `${nodeId}|${rowId}`;
}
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

// src/app/editor/nodes/table/tableOps.ts
function writeCards(node, columns, cards, patch = {}) {
  const pp = node.params?.protocolParams ?? {};
  const table = pp.table ?? {};
  const { rows: _legacyRows, rowRids: _legacyRids, ...tableRest } = table;
  void _legacyRows;
  void _legacyRids;
  const data = { ...node.data ?? {} };
  delete data.rows;
  delete data.columns;
  return {
    ...node,
    params: {
      ...node.params ?? {},
      protocolParams: {
        ...pp,
        table: { ...tableRest, kind: "table", version: 1, columns, rowCards: cards, ...patch }
      }
    },
    data
  };
}
function setTableShape(node, columns, cards) {
  return writeCards(
    node,
    columns,
    // 整条复制（含 box 等特征）：只换定位、不丢行身上的任何东西
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}
function setRowCards(node, cards) {
  const cfg = tableConfigOf(node);
  return writeCards(
    node,
    cfg.columns,
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}

// src/app/editor/business/table/review-rows-store.ts
function reviewRowsOf(node) {
  return tableConfigOf(node).rowCards.map((card) => ({ ...card, c: card.c.slice() }));
}
function commitReviewRows(node, rows) {
  return setRowCards(
    node,
    // 整条搬：内容之外的 box 等特征原样写回，不许在提交时被裁掉
    rows.map((row) => ({ ...row, c: row.c.slice() }))
  );
}

// src/app/editor/business/table/reviewRowSource.ts
var REVIEW_SUFFIX = ".review";
var reviewRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node) => reviewRowsOf(node),
  commitRows: (node, rows) => commitReviewRows(node, rows),
  role: "review",
  /** 核对表是候选词的主要来源 */
  isVocabSource: (node) => String(node.nodeType || "").endsWith(REVIEW_SUFFIX)
};

// src/app/editor/business/table/sheetRowSource.ts
var SHEET_SUFFIX = ".sheet";
var REVIEW_SUFFIX2 = ".review";
function toCards(rows) {
  return rows.map((row) => ({ ...row, c: row.c.slice() }));
}
function toRows(node) {
  return tableConfigOf(node).rowCards.map((card) => ({
    ...card,
    c: card.c.slice()
  }));
}
var sheetRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node) => toRows(node),
  /**
   * 写回：卡片里多了 origin；并且**保证节点上有列定义**。
   *
   * ★ 2026-11-08 根因修复：
   *   以前只调 setRowCards，它沿用节点现有的 columns；而用料表节点从来没被写入过列定义
   *   （columns=[]），于是 tableConfigOf 按列数规范化单元格时把每行内容裁成 []：
   *     · 卡片里看不到内容
   *     · origin 也被丢 → 派生行被判成人工行 → 连体同步永久失效
   *     · 同步每轮都认为"有变化" → 写回 → 又裁空 → 死循环（实测每秒 1 次保存）
   *   列定义的 owner 就是本数据源的标题表（REVIEW_HEADERS，与核对表同一套 12 列），
   *   写回时补齐它，上面四个症状一起消失。
   */
  commitRows: (node, rows) => {
    const columns = tableConfigOf(node).columns;
    const shape = columns.length ? columns : REVIEW_HEADERS.slice();
    return setTableShape(node, shape, toCards(rows));
  },
  role: "sheet",
  /** 核对表 + 用料表都参与学词（用料表是汇总，词更全） */
  isVocabSource: (node) => {
    const t = String(node.nodeType || "");
    return t.endsWith(SHEET_SUFFIX) || t.endsWith(REVIEW_SUFFIX2);
  }
};

// src/app/editor/business/table/tableRowSource.ts
function tableKindOf(node) {
  const nodeType = String(node?.nodeType || "");
  if (nodeType.endsWith(".review")) return "review";
  if (nodeType.endsWith(".sheet")) return "sheet";
  return "plain";
}
function tableRowSourceOf(node) {
  const kind = tableKindOf(node);
  if (kind === "review") return reviewRowSource;
  if (kind === "sheet") return sheetRowSource;
  return null;
}

// src/app/editor/business/flow/commit.ts
function splitIdentity(identity) {
  return rowKeyParse(identity);
}
function rowSourceOfNode(node) {
  return tableRowSourceOf(node);
}
function resolveTrueOwner(nodes, start) {
  let cur = start;
  for (let depth = 0; depth < 5; depth += 1) {
    const node = nodes.find((n) => n.id === cur.nodeId);
    if (!node) return cur;
    const source = rowSourceOfNode(node);
    if (!source) return cur;
    const card = tableConfigOf(node).rowCards.find((r) => r.rid === cur.rowId);
    if (!card) return cur;
    if (!card.src || card.src.nodeId === node.id) return { nodeId: node.id, rowId: card.rid };
    const up = splitIdentity(card.src.identity);
    if (!up) return { nodeId: node.id, rowId: card.rid };
    cur = up;
  }
  return cur;
}
function withCellsInOwner(node, rowId, cells) {
  const source = rowSourceOfNode(node);
  if (source) {
    const rows2 = source.rowsOf(node);
    const at = rows2.findIndex((r) => r.rid === rowId);
    if (at < 0) return node;
    const next = rows2.slice();
    next[at] = { ...next[at], c: cells.map((x) => String(x ?? "")) };
    return source.commitRows(node, next);
  }
  const rows = businessOf(node)?.rows;
  if (!Array.isArray(rows)) return node;
  let changed = false;
  const nextRows = rows.map((row) => {
    if (String(row?.rid ?? "") !== rowId) return row;
    changed = true;
    return { ...row, c: cells.map((x) => String(x ?? "")) };
  });
  return changed ? withBusiness(node, { rows: nextRows }) : node;
}
function commitTableRows(nodes, nodeId, rows, patch = {}) {
  const target = nodes.find((n) => n.id === nodeId);
  const source = target ? rowSourceOfNode(target) : null;
  if (!target || !source) return nodes;
  let selfNode = source.commitRows(target, rows);
  const role = businessOf(selfNode)?.role;
  if (Object.keys(patch).length || !role) {
    selfNode = withBusiness(selfNode, { ...patch, role: role ?? source.role });
  }
  const updates = /* @__PURE__ */ new Map([[nodeId, selfNode]]);
  const snapshot = nodes.map((n) => updates.get(n.id) ?? n);
  for (const row of rows) {
    const src = row.src;
    if (!src) continue;
    if (src.nodeId === nodeId) continue;
    const split = splitIdentity(src.identity);
    if (!split) continue;
    const owner = resolveTrueOwner(snapshot, split);
    if (owner.nodeId === nodeId) continue;
    const ownerNode = updates.get(owner.nodeId) ?? snapshot.find((n) => n.id === owner.nodeId);
    if (!ownerNode) continue;
    const nextOwner = withCellsInOwner(ownerNode, owner.rowId, row.c);
    if (nextOwner !== ownerNode) updates.set(owner.nodeId, nextOwner);
  }
  const rootOwner = findRootOwnerNode(snapshot, nodeId);
  if (rootOwner) {
    const rootRows = rows.map((row) => row.splitOf ? { ...row, splitOf: rootRowIdOf(snapshot, nodeId, row.splitOf) } : row);
    const nextRoot = appendRowsIntoRoot(rootOwner, rootRows);
    if (nextRoot !== rootOwner) updates.set(rootOwner.id, nextRoot);
  }
  return nodes.map((n) => updates.get(n.id) ?? n);
}
function rootRowIdOf(nodes, tableId, rid) {
  const table = nodes.find((n) => n.id === tableId);
  const card = table ? tableConfigOf(table).rowCards.find((c) => c.rid === rid) : void 0;
  if (!card?.src || card.src.nodeId === tableId) return rid;
  const up = splitIdentity(card.src.identity);
  return up ? resolveTrueOwner(nodes, up).rowId : rid;
}
function findRootOwnerNode(nodes, tableId) {
  const table = nodes.find((n) => n.id === tableId);
  if (!table) return null;
  const cards = tableConfigOf(table).rowCards;
  for (const card of cards) {
    if (!card.src?.nodeId) continue;
    const owner = resolveTrueOwner(nodes, { nodeId: card.src.nodeId, rowId: card.src.rowId ?? card.rid });
    const node = nodes.find((n) => n.id === owner.nodeId);
    if (node && !rowSourceOfNode(node)) return node;
  }
  return null;
}
function appendRowsIntoRoot(root, rows) {
  const biz = businessOf(root);
  const current = Array.isArray(biz?.rows) ? biz.rows : [];
  const byRid = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const rid = String(row.rid ?? "");
    if (!rid) continue;
    byRid.set(rid, {
      rid,
      c: (row.c ?? []).map((x) => String(x ?? "")),
      ...row.box ? { box: row.box } : {},
      ...row.touched && row.touched.length ? { touched: row.touched } : {},
      ...row.splitOf ? { splitOf: row.splitOf } : {}
    });
  }
  const merged = [];
  const handled = /* @__PURE__ */ new Set();
  for (const row of current) {
    const rid = String(row?.rid ?? "");
    if (!rid) continue;
    const next = byRid.get(rid);
    if (!next) {
      merged.push(row);
      continue;
    }
    handled.add(rid);
    merged.push({
      ...row,
      c: next.c,
      ...next.box ? { box: next.box } : {},
      ...next.touched ? { touched: next.touched } : {},
      ...next.splitOf ? { splitOf: next.splitOf } : {}
    });
  }
  for (const [rid, row] of byRid) {
    if (handled.has(rid)) continue;
    merged.push(row);
  }
  if (merged.length === current.length && merged.every((row, i) => JSON.stringify(row) === JSON.stringify(current[i]))) {
    return root;
  }
  return withBusiness(root, { rows: merged });
}

// src/app/editor/business/dxf/rowId.ts
function dxfRowIdOf(sha256, index) {
  return ridOfTaskRow(String(sha256 ?? ""), index);
}

// src/app/editor/business/flow/derive.ts
var DERIVERS = /* @__PURE__ */ new Map();
function registerDeriver(nodeType, derive2) {
  DERIVERS.set(nodeType, derive2);
}

// src/app/editor/business/flow/derivers/review.ts
function rowIdOfSrc(src, nodes) {
  if (src.rowId) return src.rowId;
  const ident = String(src.identity ?? "");
  const tail = ident.startsWith(`${src.nodeId}|`) ? ident.slice(src.nodeId.length + 1) : ident;
  const legacy = /^dxf-(\d+)$/.exec(tail);
  if (!legacy) return tail;
  const sha = String(businessOf(nodes.find((n) => n.id === src.nodeId) ?? {})?.dxf?.sourceSha256 ?? "").trim();
  if (!sha) return tail;
  return dxfRowIdOf(sha, Number(legacy[1]));
}
function sameRows(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x.rid !== y.rid) return false;
    if (x.src?.nodeId !== y.src?.nodeId || rowIdOf(x.src) !== rowIdOf(y.src)) return false;
    if (x.c.join("") !== y.c.join("")) return false;
    if (!!x.box !== !!y.box) return false;
    if ((x.splitOf ?? "") !== (y.splitOf ?? "")) return false;
  }
  return true;
}
var derive = (node, sources, ctx) => {
  const columns = REVIEW_HEADERS.slice();
  const existing = tableConfigOf(node).rowCards;
  const selfId = node.id;
  const live = /* @__PURE__ */ new Set();
  const seeds = [];
  for (const source of sources) {
    if (source.sourceKind === "rows") {
      live.add(rowKeyOf(source.fromNodeId, source.identity));
      const payload = source.payload;
      seeds.push({
        rid: String(payload.rid ?? source.identity),
        c: (payload.c ?? []).map((x) => String(x ?? "")),
        fromNodeId: source.fromNodeId,
        rowId: String(payload.rid ?? source.identity),
        ...Array.isArray(payload.box) && payload.box.length === 4 ? { box: [payload.box[0], payload.box[1], payload.box[2], payload.box[3]] } : {},
        /* ★ 手改列标记随行流动：丢了它，核对表重建后手改会被材料补全覆盖 */
        ...Array.isArray(payload.touched) && payload.touched.length ? { touched: payload.touched.map((n) => Number(n)).filter((n) => Number.isFinite(n)) } : {},
        /* ★ 2026-11-24 拆分来源随行流动（核对表与真身同一个 rid 空间，原样带）*/
        ...payload.splitOf ? { splitOf: String(payload.splitOf) } : {}
      });
    }
  }
  const next = [];
  const usedRids = /* @__PURE__ */ new Set();
  for (const card of existing) {
    const src = card.src;
    if (!src) {
      next.push({ ...card, src: { nodeId: selfId, rowId: card.rid, identity: rowKeyOf(selfId, card.rid) } });
      usedRids.add(card.rid);
      continue;
    }
    const isOwn = src.nodeId === selfId;
    const rowId = isOwn ? src.rowId ?? card.rid : rowIdOfSrc(src, ctx.nodes);
    if (!isOwn && !live.has(rowKeyOf(src.nodeId, rowId))) continue;
    next.push({ ...card, src: { ...src, rowId, identity: rowKeyOf(src.nodeId, rowId) } });
    usedRids.add(card.rid);
  }
  for (const seed of seeds) {
    const src = { nodeId: seed.fromNodeId, rowId: seed.rowId, identity: rowKeyOf(seed.fromNodeId, seed.rowId) };
    const at = next.findIndex((x) => x.rid === seed.rid);
    if (at >= 0) {
      const cur = next[at];
      const nextCard = {
        ...cur,
        src,
        ...cur.box ? {} : seed.box ? { box: seed.box } : {},
        /* 拆分来源与 box 同属"绑定关系"：本行还没有时从真身补上 */
        ...cur.splitOf ? {} : seed.splitOf ? { splitOf: seed.splitOf } : {}
      };
      next[at] = nextCard;
      usedRids.add(seed.rid);
    } else {
      next.push({
        rid: seed.rid,
        c: columns.map((_c, i) => String(seed.c[i] ?? "")),
        src,
        ...seed.box ? { box: seed.box } : {},
        /* ★ 手改列标记来自真身（图片/图纸节点），新表第一次铺行时一并带到行上 */
        ...seed.touched && seed.touched.length ? { touched: seed.touched } : {},
        ...seed.splitOf ? { splitOf: seed.splitOf } : {}
      });
    }
    usedRids.add(seed.rid);
  }
  if (sameRows(existing, next) && existing.length === next.length) return { node };
  return { node: setTableShape(node, columns, next) };
};
registerDeriver("review", derive);

// scripts/assert-copy-row-to-root.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var read = (p) => readFileSync(p, "utf8");
var COLS = ["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"];
var E = () => new Array(12).fill("");
var IMG = "IMG-ROOT-1";
var RV = "REVIEW-1";
function imageNode(rows) {
  return {
    id: IMG,
    kind: "image",
    nodeType: "infinite-canvas.template-image",
    x: 0,
    y: 0,
    w: 340,
    h: 240,
    title: "\u56FE.png",
    params: { business: { role: "template", rows } }
  };
}
function reviewNode(cards) {
  return {
    id: RV,
    kind: "table",
    nodeType: "infinite-canvas.review",
    x: 0,
    y: 0,
    w: 1e3,
    h: 560,
    title: "\u6838\u5BF9\u8868",
    params: {
      protocolParams: { table: { columns: COLS, rows: cards.map((c) => c.c), rowCards: cards } },
      business: { role: "review" }
    }
  };
}
var rootRowsOf = (n) => n.params?.business?.rows ?? [];
var cardsOf = (n) => n.params.protocolParams.table.rowCards ?? [];
{
  const SRC_RID = "r0-pABCx0";
  const COPY_RID = "r-1-abc12";
  const img = imageNode([{ rid: SRC_RID, c: ["\u7532", "\u4E59", ...E().slice(2)] }]);
  const rev = reviewNode([
    { rid: SRC_RID, c: ["\u7532", "\u4E59", ...E().slice(2)], src: { nodeId: IMG, rowId: SRC_RID, identity: `${IMG}|${SRC_RID}` } },
    /* 复制行：新 rid + 寄生 src（这就是真实形态）*/
    { rid: COPY_RID, c: ["\u4E19", "\u4E01", ...E().slice(2)], src: { nodeId: IMG, rowId: COPY_RID, identity: `${IMG}|${COPY_RID}` }, touched: [1] }
  ]);
  const after = commitTableRows([img, rev], RV, cardsOf(rev), {});
  const imgAfter = after.find((n) => n.id === IMG);
  const rids = rootRowsOf(imgAfter).map((x) => String(x.rid));
  ok("A1 \u2605\u590D\u5236\u884C\u7684 rid \u51FA\u73B0\u5728\u56FE\u7247\u771F\u8EAB\u91CC", rids.includes(COPY_RID), rids);
  ok("A2 \u539F\u6709\u8BC6\u522B\u884C\u4ECD\u5728", rids.includes(SRC_RID), rids);
  ok("A3 \u590D\u5236\u884C\u7684\u5185\u5BB9\u6B63\u786E", JSON.stringify(rootRowsOf(imgAfter).find((x) => x.rid === COPY_RID)?.c?.slice(0, 2)) === JSON.stringify(["\u4E19", "\u4E01"]));
  ok("A4 \u590D\u5236\u884C\u7684 touched \u4E00\u5E76\u843D\u76D8", JSON.stringify(rootRowsOf(imgAfter).find((x) => x.rid === COPY_RID)?.touched) === JSON.stringify([1]));
}
{
  const R1 = "r0-pABCx0";
  const R2 = "r0-pABCx1";
  const img = imageNode([
    { rid: R1, c: ["\u7532", ...E().slice(1)] },
    { rid: R2, c: ["\u4E59", ...E().slice(1)] }
  ]);
  const rev = reviewNode([
    { rid: R1, c: ["\u7532", ...E().slice(1)], src: { nodeId: IMG, rowId: R1, identity: `${IMG}|${R1}` } }
  ]);
  const after = commitTableRows([img, rev], RV, cardsOf(rev), {});
  const rids = rootRowsOf(after.find((n) => n.id === IMG)).map((x) => String(x.rid));
  ok("B1 \u2605\u63D0\u4EA4\u4E0D\u5220\uFF1A\u672C\u8868\u6CA1\u663E\u793A\u7684\u884C\u4ECD\u7559\u771F\u8EAB\uFF08\u9632\u8BEF\u5220\u5144\u5F1F\u8868\u6570\u636E\uFF09", rids.includes(R2), rids);
  ok("B2 \u672C\u8868\u5728\u7684\u884C\u5F53\u7136\u4E5F\u5728", rids.includes(R1), rids);
}
{
  const RID = "r0-pABCx0";
  const img = imageNode([{ rid: RID, c: ["\u7532", ...E().slice(1)] }]);
  const rev = reviewNode([{ rid: RID, c: ["\u6539\u8FC7", ...E().slice(1)], src: { nodeId: IMG, rowId: RID, identity: `${IMG}|${RID}` } }]);
  const after = commitTableRows([img, rev], RV, cardsOf(rev), {});
  const root = rootRowsOf(after.find((n) => n.id === IMG));
  ok("C1 \u2605rid \u539F\u6837\u4FDD\u7559\uFF08\u540E\u7AEF\u552F\u4E00\u8EAB\u4EFD\u4E0D\u6F02\u79FB\uFF09", root[0]?.rid === RID, root[0]?.rid);
  ok("C2 \u5185\u5BB9\u4EE5\u8868\u4E3A\u51C6\uFF08\u7528\u6237\u6539\u5F97\u5230\uFF09", String(root[0]?.c?.[0]) === "\u6539\u8FC7", root[0]?.c?.[0]);
}
{
  const RID = "r0-pXx0";
  const img = imageNode([{ rid: RID, c: ["\u7532", ...E().slice(1)] }]);
  const rev = reviewNode([{ rid: RID, c: ["\u7532", ...E().slice(1)], src: { nodeId: IMG, rowId: RID, identity: `${IMG}|${RID}` } }]);
  const after = commitTableRows([img, rev], RV, cardsOf(rev), {});
  const bizOnTable = after.find((n) => n.id === RV)?.params?.business?.rows;
  ok("D1 \u8868\u683C\u5361\u4E0D\u4EA7\u751F business.rows\uFF08\u771F\u8EAB\u53EA\u6709\u56FE\u7247\uFF09", bizOnTable === void 0, bizOnTable);
}
{
  const SRC = "r0-pABCx0";
  const COPY = "r-1-zzz99";
  const img = imageNode([
    { rid: SRC, c: ["\u7532", ...E().slice(1)] },
    { rid: COPY, c: ["\u590D\u5236\u884C", ...E().slice(1)] }
  ]);
  const rev = reviewNode([
    { rid: SRC, c: ["\u7532", ...E().slice(1)], src: { nodeId: IMG, rowId: SRC, identity: `${IMG}|${SRC}` } },
    { rid: COPY, c: ["\u590D\u5236\u884C", ...E().slice(1)], src: { nodeId: IMG, rowId: COPY, identity: `${IMG}|${COPY}` } }
  ]);
  const sources = rootRowsOf(img).filter((r) => r.rid).map((r) => ({
    fromNodeId: IMG,
    fromPort: "rows",
    sourceKind: "rows",
    identity: String(r.rid),
    payload: { rid: String(r.rid), c: (r.c ?? []).map(String) }
  }));
  const ctx = { nodes: [img] };
  const rebuilt = derive(rev, sources, ctx);
  const ids = cardsOf(rebuilt.node).map((x) => x.rid);
  ok("E1 \u2605\u91CD\u5EFA\u540E\u590D\u5236\u884C\u4ECD\u5728\uFF08bug \u4FEE\u597D\u7684\u95ED\u73AF\uFF09", ids.includes(COPY), ids);
  ok("E2 \u8BC6\u522B\u884C\u4E5F\u5728", ids.includes(SRC), ids);
}
{
  const cm = read("src/app/editor/business/flow/commit.ts");
  ok("F1 \u6709\u6E90\u5934\u540C\u6B65\u5165\u53E3\uFF08\u53EA\u8FFD\u52A0\uFF09", /findRootOwnerNode/.test(cm) && /appendRowsIntoRoot/.test(cm));
  ok("F2 \u6CE8\u91CA\u5199\u660E rid \u7EDD\u4E0D\u91CD\u53D1\u53F7", /绝不重发号|绝不漂移/.test(cm));
  ok("F3 \u5220\u9664\u662F\u72EC\u7ACB\u663E\u5F0F\u52A8\u4F5C\uFF08\u4E0D\u5728\u63D0\u4EA4\u91CC\u63A8\u65AD\uFF09", /export function deleteRowsFromRoot/.test(cm));
}
console.log(`[\u590D\u5236\u884C\u5199\u56DE\u771F\u8EAB] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
