// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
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

// src/app/editor/business/flow/canvasChange.ts
var BIG_ARRAY = 40;
function stableReplacer(_key, value) {
  if (Array.isArray(value) && value.length > BIG_ARRAY) {
    return `#len:${value.length}`;
  }
  return value;
}
function contentSignatureOf(node) {
  const parts = [];
  parts.push(String(node.nodeType ?? ""));
  parts.push(String(node.kind ?? ""));
  const cards = tableConfigOf(node).rowCards;
  if (cards.length) {
    parts.push(`rows:${cards.map((c) => `${c.rid}${c.c.join("")}`).join("")}`);
  }
  try {
    parts.push(`p:${JSON.stringify(node.params ?? null, stableReplacer)}`);
  } catch {
    parts.push("p:?");
  }
  try {
    parts.push(`i:${JSON.stringify(node.inputs ?? null, stableReplacer)}`);
  } catch {
    parts.push("i:?");
  }
  return parts.join("");
}
function diffContent(prev, nodes) {
  const next = /* @__PURE__ */ new Map();
  const changed = [];
  const first = prev.size === 0;
  for (const node of nodes) {
    const sig = contentSignatureOf(node);
    next.set(node.id, sig);
    if (!first && prev.get(node.id) !== sig) changed.push(node.id);
  }
  return { changed, next, first };
}

// scripts/assert-canvas-change.ts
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
var COLS = ["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"];
var mkTable = (rows, extra) => ({
  id: "t1",
  nodeType: "infinite-canvas.review",
  kind: "table",
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  params: {
    business: { role: "review" },
    protocolParams: { table: { kind: "table", columns: COLS, rowCards: rows.map((c, i) => ({ rid: "r" + i, c })) } }
  },
  ...extra
});
var row = (name, remark) => {
  const c = new Array(12).fill("");
  c[0] = "\u73AF\u4FDD\u677F\u6750";
  c[1] = name;
  c[3] = "60\xD750";
  c[4] = "1";
  c[7] = remark;
  return c;
};
{
  const before = mkTable([row("9MM", "")]);
  const after = mkTable([row("9MM", "(1920*920)")]);
  ok("A1 \u6539\u4E00\u4E2A\u683C\u5B50 \u2192 \u7B7E\u540D\u4E0D\u540C", contentSignatureOf(before) !== contentSignatureOf(after));
  const first = diffContent(/* @__PURE__ */ new Map(), [before]);
  ok("A2 \u9996\u5E27\u6807\u8BB0 first", first.first === true);
  eq("A3 \u9996\u5E27\u4E0D\u4EA7\u751F changed", first.changed, []);
  const second = diffContent(first.next, [after]);
  eq("A4 \u9996\u5E27\u4E4B\u540E\u518D\u6539 \u2192 \u8BE5\u8282\u70B9\u8FDB changed", second.changed, ["t1"]);
  const other = { ...after, id: "t2" };
  const add = diffContent(second.next, [after, other]);
  eq("A5 \u65B0\u589E\u8282\u70B9 \u2192 \u8FDB changed", add.changed, ["t2"]);
  const img1 = { id: "i1", nodeType: "infinite-canvas.dxf", params: { business: { role: "dxf" } } };
  const img2 = { id: "i1", nodeType: "infinite-canvas.dxf", params: { business: { role: "dxf", parsedAt: 1 } } };
  ok("A6 \u6539 params \u2192 \u7B7E\u540D\u4E0D\u540C", contentSignatureOf(img1) !== contentSignatureOf(img2));
}
{
  const a = mkTable([row("9MM", "")], { x: 0, y: 0 });
  const b = mkTable([row("9MM", "")], { x: 500, y: 300 });
  eq("B1 \u62D6\u4F4D\u7F6E \u2192 \u7B7E\u540D\u76F8\u540C", contentSignatureOf(a), contentSignatureOf(b));
  const c1 = mkTable([row("9MM", "")], { w: 100, h: 100 });
  const c2 = mkTable([row("9MM", "")], { w: 999, h: 777 });
  eq("B2 \u6539\u5C3A\u5BF8 \u2192 \u7B7E\u540D\u76F8\u540C", contentSignatureOf(c1), contentSignatureOf(c2));
  const s1 = mkTable([row("9MM", "")], { selected: true });
  const s2 = mkTable([row("9MM", "")], { selected: false });
  eq("B3 \u9009\u4E2D\u53D8\u5316 \u2192 \u7B7E\u540D\u76F8\u540C", contentSignatureOf(s1), contentSignatureOf(s2));
  const r1 = mkTable([row("9MM", "")], { run: { status: "running" } });
  const r2 = mkTable([row("9MM", "")], { run: { status: "idle" } });
  eq("B4 \u5F02\u6B65\u4EFB\u52A1\u8FDB\u5EA6\u53D8\u5316 \u2192 \u7B7E\u540D\u76F8\u540C", contentSignatureOf(r1), contentSignatureOf(r2));
  const base = diffContent(/* @__PURE__ */ new Map(), [a]);
  const same = diffContent(base.next, [b, c2, s2, r2]);
  eq("B5 \u4F4D\u7F6E/\u5C3A\u5BF8/\u9009\u4E2D/\u8FD0\u884C\u6001\u5168\u53D8\u4F46\u5185\u5BB9\u6CA1\u53D8 \u2192 \u4E0D\u89E6\u53D1", same.changed, []);
}
{
  const x = mkTable([row("9MM", "(1920*920)")]);
  const y = mkTable([row("9MM", "(1920*920)")]);
  eq("C1 \u540C\u5185\u5BB9 \u2192 \u540C\u7B7E\u540D", contentSignatureOf(x), contentSignatureOf(y));
  const p = mkTable([row("A", ""), row("B", "")]);
  const q = mkTable([row("B", ""), row("A", "")]);
  ok("C2 \u6362\u884C\u5E8F \u2192 \u7B7E\u540D\u4E0D\u540C\uFF08\u987A\u5E8F\u4E5F\u7B97\u6570\u636E\uFF09", contentSignatureOf(p) !== contentSignatureOf(q));
}
console.log(`
[\u6570\u636E\u53D8\u66F4\u5224\u5B9A] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
