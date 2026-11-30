// scripts/assert-delete-row.ts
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
function deleteRowsFromRoot(rootNodeId, rids) {
  const doomed = new Set(rids.map((r) => String(r ?? "")).filter(Boolean));
  return (node) => {
    if (node.id !== rootNodeId || !doomed.size) return node;
    const biz = businessOf(node);
    const current = Array.isArray(biz?.rows) ? biz.rows : [];
    const kept = current.filter((row) => !doomed.has(String(row?.rid ?? "")));
    if (kept.length === current.length) return node;
    return withBusiness(node, { rows: kept });
  };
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

// scripts/assert-delete-row.ts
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
var IMG = "IMG-1";
var rowOf = (rid, first) => ({ rid, c: [first, ...E().slice(1)] });
function imageNode(rows) {
  return {
    id: IMG,
    kind: "image",
    nodeType: "infinite-canvas.template-image",
    x: 0,
    y: 0,
    w: 340,
    h: 240,
    title: "img",
    params: { business: { role: "template", rows } }
  };
}
function reviewNode(id, rids) {
  return {
    id,
    kind: "table",
    nodeType: "infinite-canvas.review",
    x: 0,
    y: 0,
    w: 1e3,
    h: 560,
    title: id,
    params: {
      protocolParams: {
        table: {
          columns: COLS,
          rows: rids.map(() => E()),
          rowCards: rids.map((r) => ({
            rid: r,
            c: [r, ...E().slice(1)],
            src: { nodeId: IMG, rowId: r, identity: `${IMG}|${r}` }
          }))
        }
      },
      business: { role: "review" }
    }
  };
}
var rootRids = (n) => (n.params?.business?.rows ?? []).map(
  (r) => String(r.rid)
);
var cardsOf = (n) => n.params.protocolParams.table.rowCards ?? [];
{
  const R = ["r0-A", "r0-B", "r0-C"];
  const img = imageNode([rowOf("r0-A", "\u7532"), rowOf("r0-B", "\u4E59"), rowOf("r0-C", "\u4E19")]);
  const A = reviewNode("A", ["r0-A", "r0-B"]);
  const B = reviewNode("B", R);
  const after = commitTableRows([img, A, B], "A", cardsOf(A), {});
  const rids = rootRids(after.find((n) => n.id === IMG));
  ok("A1 \u2605\u8868A \u63D0\u4EA4\u540E\uFF0Cr0-C \u4ECD\u5728\u771F\u8EAB\uFF08\u4E0D\u8BEF\u5220\u5144\u5F1F\u8868\u7684\u6570\u636E\uFF09", rids.includes("r0-C"), rids);
  ok("A2 \u4E09\u884C\u90FD\u5728", rids.length === 3, rids);
  ok("A3 \u8868B \u7684\u6295\u5F71\u4E0D\u53D7\u5F71\u54CD", cardsOf(B).length === 3);
}
{
  const img = imageNode([rowOf("r0-A", "\u7532"), rowOf("r0-B", "\u4E59"), rowOf("r0-C", "\u4E19")]);
  const removed = deleteRowsFromRoot(IMG, ["r0-B"])(img);
  const rids = rootRids(removed);
  ok("B1 \u2605\u663E\u5F0F\u5220\u9664 \u2192 \u771F\u8EAB\u91CC\u8BE5\u884C\u6CA1\u4E86", !rids.includes("r0-B"), rids);
  ok("B2 \u5176\u5B83\u884C\u4FDD\u7559", rids.includes("r0-A") && rids.includes("r0-C"), rids);
  ok("B3 rid \u539F\u6837\uFF08\u4E0D\u6F02\u79FB\uFF09", JSON.stringify(rids) === JSON.stringify(["r0-A", "r0-C"]), rids);
  const same = deleteRowsFromRoot(IMG, ["not-exist"])(img);
  ok("B4 \u5220\u4E0D\u5B58\u5728\u7684\u884C \u2192 \u539F\u5BF9\u8C61\u8FD4\u56DE", same === img);
  const other = deleteRowsFromRoot("OTHER", ["r0-A"])(img);
  ok("B5 \u6307\u5B9A\u522B\u7684\u8282\u70B9 id \u2192 \u4E0D\u52A8", other === img);
}
{
  const imgAfter = deleteRowsFromRoot(IMG, ["r0-C"])(imageNode([rowOf("r0-A", "\u7532"), rowOf("r0-C", "\u4E19")]));
  const B = reviewNode("B", ["r0-A", "r0-C"]);
  const sources = rootRids(imgAfter).filter(Boolean).map((rid) => ({
    fromNodeId: IMG,
    fromPort: "rows",
    sourceKind: "rows",
    identity: rid,
    payload: { rid, c: [rid, ...E().slice(1)] }
  }));
  const rebuilt = derive(B, sources, { nodes: [imgAfter] });
  const ids = cardsOf(rebuilt.node).map((x) => x.rid);
  ok("C1 \u2605\u771F\u8EAB\u5220\u4E86 \u2192 \u5144\u5F1F\u8868\u8BE5\u884C\u6D88\u5931\uFF08\u6570\u636E\u8DDF\u968F\u771F\u8EAB\uFF0C\u6B63\u786E\uFF09", !ids.includes("r0-C"), ids);
  ok("C2 \u672A\u5220\u7684\u884C\u8FD8\u5728", ids.includes("r0-A"), ids);
}
{
  const img = imageNode([rowOf("r0-A", "\u7532")]);
  const A = reviewNode("A", ["r0-A"]);
  const cards = [...cardsOf(A), { rid: "r-1-copy", c: ["\u590D\u5236", ...E().slice(1)] }];
  const after = commitTableRows([img, A], "A", cards, {});
  ok("D1 \u590D\u5236\u884C\u4ECD\u4F1A\u8FFD\u52A0\u8FDB\u771F\u8EAB", rootRids(after.find((n) => n.id === IMG)).includes("r-1-copy"), rootRids(after.find((n) => n.id === IMG)));
}
{
  const cm = read("src/app/editor/business/flow/commit.ts");
  ok("E1 \u63D0\u4EA4\u8DEF\u5F84\u53EA\u6709 appendRowsIntoRoot\uFF08\u4E0D\u5220\uFF09", /appendRowsIntoRoot/.test(cm) && !/syncRowsIntoRoot/.test(cm));
  ok("E2 \u5220\u9664\u662F\u72EC\u7ACB\u5BFC\u51FA", /export function deleteRowsFromRoot/.test(cm));
  ok("E3 \u6CE8\u91CA\u5199\u660E\u300E\u63D0\u4EA4\u53EA\u589E\u53EA\u6539\u3001\u7EDD\u4E0D\u5220\u300F", /只追加、只覆盖内容，绝不删除|绝不删除/.test(cm));
  ok("E4 \u6CE8\u91CA\u5199\u660E\u8BEF\u5220\u5144\u5F1F\u8868\u7684\u6559\u8BAD", /兄弟表/.test(cm));
  const te = read("src/app/editor/business/table/TableEditorCore.tsx");
  ok("E5 \u8868\u683C\u5185\u6838\u5220\u9664\u8D70 deleteRows\uFF08\u540C\u65F6\u5220\u771F\u8EAB\uFF09", /const deleteRows = useCallback/.test(te));
  ok("E6 \u5355\u884C\u5220\u9664\u8D70 deleteRows", /deleteRows\(\[target\.rid\]\)/.test(te));
  ok("E7 \u53F3\u952E\u6279\u91CF\u5220\u9664\u8D70 deleteRows", /deleteRows\(targets\)/.test(te));
  ok("E8 \u65E7\u7684\u76F4\u63A5 commitWithHistory \u5220\u884C\u5DF2\u6E05", !/commitWithHistory\(rows\.filter\(\(row\) => !targets\.has/.test(te));
}
console.log(`[\u5220\u884C=\u7269\u7406\u5220\u771F\u8EAB] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
