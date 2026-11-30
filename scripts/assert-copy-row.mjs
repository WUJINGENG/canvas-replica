// scripts/assert-copy-row.ts
import { readFileSync } from "node:fs";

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

// src/app/editor/business/dxf/rowId.ts
function dxfRowIdOf(sha256, index) {
  return ridOfTaskRow(String(sha256 ?? ""), index);
}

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

// src/app/editor/business/flow/derive.ts
var DERIVERS = /* @__PURE__ */ new Map();
function registerDeriver(nodeType, derive2) {
  DERIVERS.set(nodeType, derive2);
}

// src/app/editor/business/types.ts
function businessOf(node) {
  const params = node.params;
  const biz = params?.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  const data = biz;
  return typeof data.role === "string" && data.role ? data : null;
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

// scripts/assert-copy-row.ts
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
var EMPTY = new Array(12).fill("");
function reviewNode(cards) {
  return {
    id: "REVIEW1",
    kind: "table",
    nodeType: "infinite-canvas.review",
    x: 0,
    y: 0,
    w: 1e3,
    h: 560,
    title: "\u6838\u5BF9\u8868",
    params: {
      protocolParams: {
        table: {
          columns: COLS,
          rows: cards.map((c) => c.c),
          rowCards: cards
        }
      },
      business: { role: "review" }
    }
  };
}
function cardsOf(result) {
  const node = result?.node;
  const t = node?.params?.protocolParams?.table ?? {};
  return t.rowCards ?? [];
}
{
  const IMG = "IMAGE1";
  const c = ["\u7532", "\u4E59", "\u4E19", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const projected = {
    rid: "src-row",
    c: [...c],
    src: { nodeId: IMG, rowId: "src-row", identity: `${IMG}|src-row` }
  };
  const copyOwn = { rid: "copy-own", c: [...c], touched: [4], box: [0.1, 0.2, 0.3, 0.4] };
  const sources = [
    {
      fromNodeId: IMG,
      fromPort: "rows",
      sourceKind: "rows",
      identity: "src-row",
      payload: { rid: "src-row", c: [...c] }
    }
  ];
  const ctx = { nodes: [{ id: IMG, kind: "image", x: 0, y: 0, w: 100, h: 100, params: {} }] };
  const out1 = cardsOf(derive(reviewNode([projected, copyOwn]), sources, ctx));
  ok("A1 \u6295\u5F71\u884C\u8FD8\u5728\uFF08\u4E0A\u6E38\u5728\uFF09", out1.some((x) => x.rid === "src-row"), out1.map((x) => x.rid));
  ok("A2 \u2605\u590D\u5236\u884C\uFF08\u65E0 src\uFF09\u91CD\u5EFA\u540E\u7559\u4E0B", out1.some((x) => x.rid === "copy-own"), out1.map((x) => x.rid));
  const kept = out1.find((x) => x.rid === "copy-own");
  ok("A3 \u590D\u5236\u884C\u7684 touched \u4FDD\u7559", JSON.stringify(kept?.touched) === JSON.stringify([4]), kept?.touched);
  ok("A4 \u590D\u5236\u884C\u7684 box \u4FDD\u7559", JSON.stringify(kept?.box) === JSON.stringify([0.1, 0.2, 0.3, 0.4]), kept?.box);
  ok("A5 \u590D\u5236\u884C src \u6307\u5411\u81EA\u5DF1\uFF08\u81EA\u6709\u884C\uFF09", kept?.src?.nodeId === "REVIEW1", kept?.src);
  const copyBad = {
    rid: "copy-bad",
    c: [...c],
    src: { nodeId: IMG, rowId: "copy-bad", identity: `${IMG}|copy-bad` }
  };
  const out2 = cardsOf(derive(reviewNode([projected, copyBad]), sources, ctx));
  ok("B1 \u2605\u53CD\u8BC1\uFF1A\u7EE7\u627F src \u7684\u590D\u5236\u884C\u4F1A\u88AB\u5220\uFF08\u8FD9\u5C31\u662F\u7528\u6237\u62A5\u7684\u73B0\u8C61\uFF09", !out2.some((x) => x.rid === "copy-bad"), out2.map((x) => x.rid));
  const out3 = cardsOf(derive(reviewNode([projected, copyOwn]), [], ctx));
  ok("A6 \u4E0A\u6E38\u65AD\u7EBF \u2192 \u6295\u5F71\u884C\u6D88\u5931", !out3.some((x) => x.rid === "src-row"), out3.map((x) => x.rid));
  ok("A7 \u2605\u4E0A\u6E38\u65AD\u7EBF \u2192 \u590D\u5236\u884C\u4ECD\u5728\uFF08\u81EA\u6709\u884C\u4E0D\u968F\u4E0A\u6E38\u6B7B\uFF09", out3.some((x) => x.rid === "copy-own"), out3.map((x) => x.rid));
}
{
  const te = read("src/app/editor/business/table/TableEditorCore.tsx");
  const rp = read("src/app/editor/business/rowParts.ts");
  ok("C1 \u6784\u9020\u6574\u6761\u62F7\u8D1D", /\{\s*\.\.\.source,\s*rid,\s*c:\s*\[\.\.\.source\.c\]/.test(rp));
  ok("C2 \u2605\u6784\u9020\u5220\u6389 src", /delete copy\.src;/.test(rp));
  ok("C3 duplicateRow \u8D70\u5171\u7528\u6784\u9020", /splitCopyOf\(source, rows, ridOfUserRow\(used\)\)/.test(te));
  ok("C4 \u2605\u53F3\u952E\u590D\u5236\u884C\u4E5F\u8D70\u5171\u7528\u6784\u9020", /splitCopyOf\(next\[i\], rows, rid\)/.test(te));
}
{
  const tm = read("src/app/editor/nodes/table/tableModel.ts");
  ok("D1 \u2605tableConfigOf \u642C touched\uFF08\u8BFB\u76D8\u4E0D\u4E22\uFF09", /touchedRaw[\s\S]{0,400}?\.\.\.\(touched && touched\.length \? \{ touched \}/.test(tm));
  ok(
    "D2 tableConfigOf \u6CE8\u91CA\u5199\u660E\u300E\u884C\u4E0A\u52A0\u5B57\u6BB5\u8FD9\u91CC\u5FC5\u987B\u540C\u6B65\u300F",
    /行上加字段，这里必须同步加|字段加到行上/.test(tm)
  );
  const ops = read("src/app/editor/nodes/table/tableOps.ts");
  ok("D3 setTableShape / setRowCards \u6574\u6761\u62F7\u8D1D\uFF08\u5929\u7136\u5E26 touched\uFF09", /\.\.\.card, c: card\.c\.slice\(\)/.test(ops));
  const node = {
    id: "RV",
    kind: "table",
    nodeType: "infinite-canvas.review",
    x: 0,
    y: 0,
    w: 1e3,
    h: 560,
    title: "t",
    params: {
      protocolParams: {
        table: {
          columns: COLS,
          rows: [[...EMPTY]],
          rowCards: [{ rid: "r1", c: [...EMPTY], touched: [3, 4] }]
        }
      },
      business: { role: "review" }
    }
  };
  const written = setRowCards(node, [{ rid: "r1", c: [...EMPTY], touched: [3, 4] }]);
  const back = written.params.protocolParams.table.rowCards;
  ok("D4 \u2605\u5199\u76D8\u2192\u8BFB\u56DE touched \u4ECD\u5728\uFF08\u95ED\u73AF\uFF09", JSON.stringify(back[0]?.touched) === JSON.stringify([3, 4]), back[0]?.touched);
}
console.log(`[\u590D\u5236\u884C=\u81EA\u6709\u884C] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
