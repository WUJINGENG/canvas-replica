// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
function protocolParamsOf(node2) {
  return node2.params?.protocolParams ?? {};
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
function tableConfigOf(node2) {
  const raw = protocolParamsOf(node2).table;
  const fromData = node2.data;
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
function writeCards(node2, columns, cards, patch = {}) {
  const pp = node2.params?.protocolParams ?? {};
  const table = pp.table ?? {};
  const { rows: _legacyRows, rowRids: _legacyRids, ...tableRest } = table;
  void _legacyRows;
  void _legacyRids;
  const data = { ...node2.data ?? {} };
  delete data.rows;
  delete data.columns;
  return {
    ...node2,
    params: {
      ...node2.params ?? {},
      protocolParams: {
        ...pp,
        table: { ...tableRest, kind: "table", version: 1, columns, rowCards: cards, ...patch }
      }
    },
    data
  };
}
function setTableShape(node2, columns, cards) {
  return writeCards(
    node2,
    columns,
    // 整条复制（含 box 等特征）：只换定位、不丢行身上的任何东西
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}
function setRowCards(node2, cards) {
  const cfg = tableConfigOf(node2);
  return writeCards(
    node2,
    cfg.columns,
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}

// src/app/editor/business/table/review-rows-store.ts
function reviewRowsOf(node2) {
  return tableConfigOf(node2).rowCards.map((card) => ({ ...card, c: card.c.slice() }));
}
function commitReviewRows(node2, rows) {
  return setRowCards(
    node2,
    // 整条搬：内容之外的 box 等特征原样写回，不许在提交时被裁掉
    rows.map((row) => ({ ...row, c: row.c.slice() }))
  );
}

// src/app/editor/business/table/reviewRowSource.ts
var REVIEW_SUFFIX = ".review";
var reviewRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node2) => reviewRowsOf(node2),
  commitRows: (node2, rows) => commitReviewRows(node2, rows),
  role: "review",
  /** 核对表是候选词的主要来源 */
  isVocabSource: (node2) => String(node2.nodeType || "").endsWith(REVIEW_SUFFIX)
};

// src/app/editor/business/table/sheetRowSource.ts
var SHEET_SUFFIX = ".sheet";
var REVIEW_SUFFIX2 = ".review";
function toCards(rows) {
  return rows.map((row) => ({
    rid: row.rid,
    c: row.c.slice(),
    ...row.box ? { box: row.box } : {},
    ...row.origin ? { origin: { ...row.origin } } : {}
  }));
}
function toRows(node2) {
  return tableConfigOf(node2).rowCards.map((card) => ({
    ...card,
    c: card.c.slice()
  }));
}
var sheetRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node2) => toRows(node2),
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
  commitRows: (node2, rows) => {
    const columns = tableConfigOf(node2).columns;
    const shape = columns.length ? columns : REVIEW_HEADERS.slice();
    return setTableShape(node2, shape, toCards(rows));
  },
  role: "sheet",
  /** 核对表 + 用料表都参与学词（用料表是汇总，词更全） */
  isVocabSource: (node2) => {
    const t = String(node2.nodeType || "");
    return t.endsWith(SHEET_SUFFIX) || t.endsWith(REVIEW_SUFFIX2);
  }
};

// src/app/editor/business/table/tableRowSource.ts
function tableKindOf(node2) {
  const nodeType = String(node2?.nodeType || "");
  if (nodeType.endsWith(".review")) return "review";
  if (nodeType.endsWith(".sheet")) return "sheet";
  return "plain";
}
function tableRowSourceOf(node2) {
  const kind = tableKindOf(node2);
  if (kind === "review") return reviewRowSource;
  if (kind === "sheet") return sheetRowSource;
  return null;
}

// scripts/assert-table-kind.ts
var pass = 0;
var failures = [];
function eq(name, actual, expected, evidence) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${a}
    \u671F\u671B=${b}
    \u4F9D\u636E=${evidence}`);
}
var node = (nodeType) => ({ nodeType });
eq("review \u8282\u70B9", tableKindOf(node("infinite-canvas.review")), "review", "nodeType \u540E\u7F00 .review");
eq("sheet \u8282\u70B9", tableKindOf(node("infinite-canvas.sheet")), "sheet", "nodeType \u540E\u7F00 .sheet");
eq("\u666E\u901A\u591A\u7EF4\u8868\u683C", tableKindOf(node("table")), "plain", "\u65E0\u4E1A\u52A1\u540E\u7F00");
eq("\u7A7A\u8282\u70B9", tableKindOf(null), "plain", "null \u4E0D\u5D29\u3001\u6309\u666E\u901A\u8868");
eq("review \u6709\u6570\u636E\u6E90", !!tableRowSourceOf(node("infinite-canvas.review")), true, "reviewRowSource");
eq("sheet \u6709\u6570\u636E\u6E90", !!tableRowSourceOf(node("infinite-canvas.sheet")), true, "sheetRowSource");
eq("plain \u65E0\u6570\u636E\u6E90", tableRowSourceOf(node("table")), null, "\u5185\u6838\u4F1A throw \u2192 \u5168\u5C4F\u6539\u7528 TableGrid");
var sheetSrc = tableRowSourceOf(node("infinite-canvas.sheet"));
eq("\u7528\u6599\u8868\u6570\u636E\u6E90\u5217\u6570 = 12", sheetSrc.columns.length, 12, "REVIEW_COLUMNS");
eq("\u7528\u6599\u8868\u89D2\u8272", sheetSrc.role, "sheet", "\u7A7A\u6001\u6587\u6848/\u56DE\u5199\u53E3\u5F84\u90FD\u6309 role \u5206\u652F");
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log(`[\u8868\u683C\u7C7B\u578B] \u901A\u8FC7 ${pass} \u6761`);
console.log("[\u8868\u683C\u7C7B\u578B] \u5168\u90E8\u901A\u8FC7 \u2705");
