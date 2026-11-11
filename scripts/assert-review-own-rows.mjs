// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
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
function setCell(node, rowIndex, colIndex, value) {
  const cfg = tableConfigOf(node);
  return writeCards(
    node,
    cfg.columns,
    cfg.rowCards.map(
      (card, i) => i === rowIndex ? { ...card, c: card.c.map((v, j) => j === colIndex ? value : v) } : card
    )
  );
}

// src/app/editor/business/flow/derive.ts
var DERIVERS = /* @__PURE__ */ new Map();
function registerDeriver(nodeType, derive2) {
  DERIVERS.set(nodeType, derive2);
}

// src/app/editor/business/flow/derivers/review.ts
function sameRows(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x.rid !== y.rid) return false;
    if (x.src?.nodeId !== y.src?.nodeId || x.src?.identity !== y.src?.identity) return false;
    if (x.c.join("") !== y.c.join("")) return false;
    if (!!x.box !== !!y.box) return false;
  }
  return true;
}
var derive = (node, sources, _ctx) => {
  const columns = REVIEW_HEADERS.slice();
  const existing = tableConfigOf(node).rowCards;
  const selfId = node.id;
  const live = /* @__PURE__ */ new Set();
  const seeds = [];
  for (const source of sources) {
    if (source.sourceKind === "rows") {
      live.add(`${source.fromNodeId}|${source.identity}`);
      const payload = source.payload;
      seeds.push({
        rid: String(payload.rid ?? source.identity),
        c: (payload.c ?? []).map((x) => String(x ?? "")),
        fromNodeId: source.fromNodeId,
        rowId: String(payload.rid ?? source.identity),
        ...Array.isArray(payload.box) && payload.box.length === 4 ? { box: [payload.box[0], payload.box[1], payload.box[2], payload.box[3]] } : {}
      });
    } else if (source.sourceKind === "dxf") {
      const payload = source.payload;
      (payload.rows ?? []).forEach((cells, index) => {
        const rowId = `dxf-${index}`;
        live.add(`${source.fromNodeId}|${rowId}`);
        seeds.push({
          rid: ridOfTaskRow(source.identity, index),
          c: Array.isArray(cells) ? cells.map((x) => String(x ?? "")) : [],
          fromNodeId: source.fromNodeId,
          rowId
        });
      });
    }
  }
  const next = [];
  const usedRids = /* @__PURE__ */ new Set();
  for (const card of existing) {
    const src = card.src;
    if (!src) {
      next.push({ ...card, src: { nodeId: selfId, identity: `${selfId}|${card.rid}` } });
      usedRids.add(card.rid);
      continue;
    }
    const isOwn = src.nodeId === selfId;
    if (!isOwn && !live.has(src.identity)) continue;
    next.push(card);
    usedRids.add(card.rid);
  }
  for (const seed of seeds) {
    const src = { nodeId: seed.fromNodeId, identity: `${seed.fromNodeId}|${seed.rowId}` };
    const at = next.findIndex((x) => x.rid === seed.rid);
    if (at >= 0) {
      const cur = next[at];
      const nextCard = {
        ...cur,
        src,
        ...cur.box ? {} : seed.box ? { box: seed.box } : {}
      };
      next[at] = nextCard;
      usedRids.add(seed.rid);
    } else {
      next.push({
        rid: seed.rid,
        c: columns.map((_c, i) => String(seed.c[i] ?? "")),
        src,
        ...seed.box ? { box: seed.box } : {}
      });
    }
    usedRids.add(seed.rid);
  }
  if (sameRows(existing, next) && existing.length === next.length) return { node };
  return { node: setTableShape(node, columns, next) };
};
registerDeriver("review", derive);

// scripts/assert-review-own-rows.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${n}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var eq = (n, a, b) => ok(`${n}\uFF08\u671F\u671B ${JSON.stringify(b)}\uFF0C\u5B9E\u9645 ${JSON.stringify(a)}\uFF09`, JSON.stringify(a) === JSON.stringify(b));
var SELF = "n-review";
var UP = "n-dxf";
var UP_IDENTITY = UP + "|dxf-0";
var UP_RID = ridOfTaskRow(UP_IDENTITY, 0);
var mkCells = (remark, util) => {
  const c = new Array(12).fill("");
  c[0] = "\u73AF\u4FDD\u677F\u6750";
  c[1] = "9MM";
  c[3] = "60\xD750";
  c[4] = "2";
  c[7] = remark;
  c[8] = util;
  return c;
};
var reviewNode = (cards) => ({
  id: SELF,
  nodeType: "infinite-canvas.review",
  params: {
    business: { role: "review" },
    protocolParams: { table: { kind: "table", columns: REVIEW_HEADERS.slice(), rowCards: cards } }
  }
});
var cardsOf = (n) => n.params?.protocolParams?.table?.rowCards ?? [];
var upstreamSource = (rows) => ({
  fromNodeId: UP,
  fromPort: "rows",
  toPort: "rows",
  sourceKind: "dxf",
  identity: UP_IDENTITY,
  payload: { rows: rows ?? [mkCells("(1220*2440)", "0.50")] }
});
var ctx = { nodes: [], connections: [] };
var projectedCard = (remark, util) => ({
  rid: UP_RID,
  c: mkCells(remark, util),
  src: { nodeId: UP, identity: UP_IDENTITY }
});
{
  const n = reviewNode([projectedCard("", "")]);
  const edited = setCell(n, 0, 7, "(1920*920)");
  const card = cardsOf(edited)[0];
  eq("A1 \u5185\u5BB9\u5DF2\u5199\u5165", card.c[7], "(1920*920)");
  eq("A2 \u5F52\u5C5E\u4ECD\u662F\u4E0A\u6E38\uFF08\u4E0D\u8131\u94A9\uFF09", card.src?.nodeId, UP);
  eq("A3 \u7ED1\u5B9A\u8EAB\u4EFD\u4E0D\u53D8", card.src?.identity, UP_IDENTITY);
  eq("A4 rid \u4E0D\u53D8\uFF08\u7A33\u5B9A\u8EAB\u4EFD\uFF09", card.rid, UP_RID);
}
{
  const n = reviewNode([projectedCard("(1920*920)", "0.8")]);
  const r = derive(n, [upstreamSource()], ctx);
  const card = cardsOf(r.node)[0];
  eq("B1 \u624B\u586B\u5907\u6CE8\u6CA1\u88AB\u4E0A\u6E38\u6253\u56DE", card.c[7], "(1920*920)");
  eq("B2 \u624B\u586B\u5229\u7528\u7387\u6CA1\u88AB\u4E0A\u6E38\u6253\u56DE", card.c[8], "0.8");
  eq("B3 \u5F52\u5C5E\u4ECD\u662F\u4E0A\u6E38", card.src?.nodeId, UP);
  ok("B4 \u65E0\u53D8\u5316 \u2192 \u8FD4\u56DE\u540C\u4E00\u5F15\u7528\uFF08\u4E0D\u89E6\u53D1\u5199\u76D8\uFF09", r.node === n);
}
{
  const n = reviewNode([projectedCard("(1920*920)", "0.8")]);
  const r = derive(n, [], ctx);
  eq("C1 \u65AD\u7EBF\u540E\u8FD9\u4E00\u884C\u6D88\u5931\uFF08\u54EA\u6015\u586B\u8FC7\u5185\u5BB9\uFF09", cardsOf(r.node).length, 0);
}
{
  const n = reviewNode([]);
  const r = derive(n, [upstreamSource()], ctx);
  const card = cardsOf(r.node)[0];
  eq("D1 \u65B0\u884C rid \u6765\u81EA\u4E0A\u6E38\u8EAB\u4EFD", card.rid, UP_RID);
  eq("D2 \u65B0\u884C\u5185\u5BB9\u6765\u81EA\u4E0A\u6E38", card.c[7], "(1220*2440)");
  eq("D3 \u65B0\u884C\u5F52\u5C5E\u4E0A\u6E38", card.src?.nodeId, UP);
}
{
  const own = { rid: "mine", c: mkCells("(1920*920)", "0.8") };
  const n = reviewNode([own]);
  const r1 = derive(n, [upstreamSource()], ctx);
  const cards1 = cardsOf(r1.node);
  ok("E1 \u81EA\u6709\u884C\u4FDD\u7559", cards1.some((c) => c.rid === "mine"));
  ok("E2 \u540C\u65F6\u94FA\u4E0A\u4E0A\u6E38\u7684\u65B0\u884C", cards1.some((c) => c.rid === UP_RID));
  const r2 = derive(n, [], ctx);
  eq("E3 \u65AD\u7EBF\u540E\u81EA\u6709\u884C\u4ECD\u5728", cardsOf(r2.node).map((c) => c.rid), ["mine"]);
  eq("E4 \u81EA\u6709\u884C\u5185\u5BB9\u5B8C\u597D", cardsOf(r2.node)[0].c[7], "(1920*920)");
  const selfOwned = { rid: "mine2", c: mkCells("x", "y"), src: { nodeId: SELF, identity: `${SELF}|mine2` } };
  const r3 = derive(reviewNode([selfOwned]), [], ctx);
  eq("E5 src \u6307\u5411\u81EA\u5DF1\u7684\u884C\u4E5F\u4FDD\u7559", cardsOf(r3.node).map((c) => c.rid), ["mine2"]);
}
{
  const filled = reviewNode([projectedCard("(1920*920)", "0.8")]);
  const afterCut = derive(filled, [], ctx);
  eq("F1 \u65AD\u7EBF\u540E\u884C\u6CA1\u4E86", cardsOf(afterCut.node).length, 0);
  const afterBack = derive(afterCut.node, [upstreamSource()], ctx);
  const card = cardsOf(afterBack.node)[0];
  eq("F2 \u91CD\u8FDE\u540E\u884C\u56DE\u6765\u4E86", card?.rid, UP_RID);
  eq("F3 \u5185\u5BB9\u56DE\u5230\u4E0A\u6E38\u503C\uFF08\u624B\u586B\u4E0D\u6B8B\u7559\uFF09", card?.c[7], "(1220*2440)");
  eq("F4 \u5229\u7528\u7387\u4E5F\u662F\u4E0A\u6E38\u503C", card?.c[8], "0.50");
}
console.log(`
[\u6838\u5BF9\u8868\u53EA\u8BA4\u884C] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
