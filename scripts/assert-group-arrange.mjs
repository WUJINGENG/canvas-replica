// scripts/assert-group-arrange.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/groupArrange.ts
var ARRANGE_GAP = 24;
var GRID_MIN_COLS = 1;
function boundsOf(rects) {
  if (!rects.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }
  return { minX, minY, maxX, maxY };
}
function alignDeltas(rects, direction) {
  if (rects.length < 2) return [];
  const t = boundsOf(rects);
  if (!t) return [];
  return rects.map((e) => {
    switch (direction) {
      case "left":
        return { id: e.id, dx: t.minX - e.x, dy: 0 };
      case "center":
        return { id: e.id, dx: (t.minX + t.maxX) / 2 - (e.x + e.w / 2), dy: 0 };
      case "right":
        return { id: e.id, dx: t.maxX - (e.x + e.w), dy: 0 };
      case "top":
        return { id: e.id, dx: 0, dy: t.minY - e.y };
      case "middle":
        return { id: e.id, dx: 0, dy: (t.minY + t.maxY) / 2 - (e.y + e.h / 2) };
      case "bottom":
        return { id: e.id, dx: 0, dy: t.maxY - (e.y + e.h) };
    }
  });
}
function distributeDeltas(rects, axis) {
  if (rects.length < 3) return [];
  const sorted = [...rects].sort((a, b) => axis === "horizontal" ? a.x - b.x : a.y - b.y);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const used = sorted.reduce((sum, r) => sum + (axis === "horizontal" ? r.w : r.h), 0);
  const span = axis === "horizontal" ? last.x + last.w - first.x : last.y + last.h - first.y;
  const gap = (span - used) / (sorted.length - 1);
  const out = [];
  let cursor = axis === "horizontal" ? first.x + first.w + gap : first.y + first.h + gap;
  for (let i = 1; i < sorted.length - 1; i += 1) {
    const r = sorted[i];
    if (axis === "horizontal") {
      out.push({ id: r.id, dx: cursor - r.x, dy: 0 });
      cursor += r.w + gap;
    } else {
      out.push({ id: r.id, dx: 0, dy: cursor - r.y });
      cursor += r.h + gap;
    }
  }
  out.push({ id: first.id, dx: 0, dy: 0 });
  out.push({ id: last.id, dx: 0, dy: 0 });
  return out;
}
function arrangePositions(rects, layout, levels, gap = ARRANGE_GAP) {
  if (rects.length < 2) return [];
  if (layout === "horizontal" || layout === "vertical" || layout === "grid") {
    const b2 = boundsOf(rects);
    const order = [...rects];
    if (layout === "horizontal") {
      let cursor = b2.minX;
      return order.map((r) => {
        const pos = { id: r.id, x: cursor, y: b2.minY };
        cursor += r.w + gap;
        return pos;
      });
    }
    if (layout === "vertical") {
      let cursor = b2.minY;
      return order.map((r) => {
        const pos = { id: r.id, x: b2.minX, y: cursor };
        cursor += r.h + gap;
        return pos;
      });
    }
    const cols = Math.max(GRID_MIN_COLS, Math.ceil(Math.sqrt(order.length)));
    const out2 = [];
    let y2 = b2.minY;
    for (let i = 0; i < order.length; i += cols) {
      const rowItems = order.slice(i, i + cols);
      let x = b2.minX;
      let rowH = 0;
      for (const r of rowItems) {
        out2.push({ id: r.id, x, y: y2 });
        x += r.w + gap;
        if (r.h > rowH) rowH = r.h;
      }
      y2 += rowH + gap;
    }
    return out2;
  }
  const b = boundsOf(rects);
  const byLevel = /* @__PURE__ */ new Map();
  for (const r of rects) {
    const lv = levels?.get(r.id) ?? 0;
    const list = byLevel.get(lv);
    if (list) list.push(r);
    else byLevel.set(lv, [r]);
  }
  const levelKeys = [...byLevel.keys()].sort((a, z) => a - z);
  const out = [];
  if (layout === "horizontal-directed-cluster") {
    let x = b.minX;
    for (const lv of levelKeys) {
      const items = byLevel.get(lv);
      let y2 = b.minY;
      let colW = 0;
      for (const r of items) {
        out.push({ id: r.id, x, y: y2 });
        y2 += r.h + gap;
        if (r.w > colW) colW = r.w;
      }
      x += colW + gap;
    }
    return out;
  }
  let y = b.minY;
  for (const lv of levelKeys) {
    const items = byLevel.get(lv);
    let x = b.minX;
    let rowH = 0;
    for (const r of items) {
      out.push({ id: r.id, x, y });
      x += r.w + gap;
      if (r.h > rowH) rowH = r.h;
    }
    y += rowH + gap;
  }
  return out;
}
var ARRANGE_LAYOUTS = [
  "horizontal",
  "vertical",
  "grid",
  "horizontal-directed-cluster",
  "vertical-directed-cluster"
];
var ARRANGE_LABEL = {
  horizontal: "\u6C34\u5E73\u6392\u5217",
  vertical: "\u5782\u76F4\u6392\u5217",
  grid: "\u5BAB\u683C\u6392\u5217",
  "horizontal-directed-cluster": "\u5DE6\u53F3\u5BFC\u56FE",
  "vertical-directed-cluster": "\u4E0A\u4E0B\u5BFC\u56FE"
};

// scripts/assert-group-arrange.ts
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
var strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
var rect = (id, x, y, w = 100, h = 50) => ({ id, x, y, w, h });
{
  const stage = strip(read("src/app/editor/EditorStage.tsx"));
  const body = (() => {
    const i = stage.indexOf("const runOrganize =");
    if (i < 0) return "";
    const rest = stage.slice(i + 10);
    const j = rest.indexOf("\n    const arrangeGroupContents");
    return j > 0 ? rest.slice(0, j) : rest.slice(0, 4e3);
  })();
  ok("A0 \u627E\u5230 runOrganize", body.length > 200);
  ok("A1 \u2605\u6574\u7406\u8DEF\u5F84\u8C03\u4E86 groupBoundsOf\uFF08\u7EC4\u6846\u91CD\u7B97\uFF09", /groupBoundsOf\(/.test(body), "\u6F0F\u4E86\u5C31\u662F\u300C\u6210\u5458\u98D8\u51FA\u7EC4\u6846\u300D");
  ok("A2 \u2605\u7528 groupBoundsChanged \u5224\u662F\u5426\u9700\u8981\u5199\u56DE", /groupBoundsChanged\(/.test(body));
  ok("A3 \u53EA\u6709\u6210\u5458\u88AB\u79FB\u52A8\u7684\u7EC4\u624D\u91CD\u7B97\uFF08\u4E0D\u78B0\u65E0\u5173\u7EC4\uFF09", /movedGroups/.test(body));
  ok("A4 \u6CBF groupId \u9012\u5F52\u5230\u7956\u5148\u7EC4\uFF08\u5D4C\u5957\uFF09", /g\.groupId/.test(body) && /queue\.push/.test(body));
  ok("A5 \u6709\u9632\u73AF\uFF08seen\uFF09", /seen\.has\(gid\)/.test(body));
  ok("A6 \u2605\u4E0D\u81EA\u5DF1\u624B\u7B97 min/max\uFF08\u5FC5\u987B\u590D\u7528 groupBoundsOf\uFF09", !/Math\.min\(\.\.\.(kids|members)\.map/.test(body));
}
{
  const rects = [rect("a", 0, 0, 100, 50), rect("b", 50, 100, 60, 40), rect("c", 200, 200, 80, 30)];
  const byId = (arr, id) => arr.find((d) => d.id === id);
  const left = alignDeltas(rects, "left");
  ok("B1 \u5DE6\u5BF9\u9F50 \u2192 \u5168\u90E8 x \u79FB\u5230 minX(0)", byId(left, "b").dx === -50 && byId(left, "c").dx === -200, left);
  ok("B2 \u5DE6\u5BF9\u9F50\u4E0D\u52A8 y", left.every((d) => d.dy === 0));
  const right = alignDeltas(rects, "right");
  ok("B3 \u53F3\u5BF9\u9F50 \u2192 \u53F3\u8FB9\u5BF9\u9F50 maxX(280)", byId(right, "a").dx === 180 && byId(right, "b").dx === 170 && byId(right, "c").dx === 0, right);
  const center = alignDeltas(rects, "center");
  ok("B4 \u6C34\u5E73\u5C45\u4E2D \u2192 \u4E2D\u5FC3\u5BF9\u9F50 140", byId(center, "a").dx === 90, byId(center, "a"));
  const top = alignDeltas(rects, "top");
  ok("B5 \u9876\u5BF9\u9F50 \u2192 \u5168\u90E8 y \u79FB\u5230 minY(0)", byId(top, "b").dy === -100 && byId(top, "c").dy === -200, top);
  const bottom = alignDeltas(rects, "bottom");
  ok("B6 \u5E95\u5BF9\u9F50 \u2192 \u5E95\u8FB9\u5BF9\u9F50 maxY(230)", byId(bottom, "a").dy === 180 && byId(bottom, "c").dy === 0, bottom);
  const middle = alignDeltas(rects, "middle");
  ok("B7 \u5782\u76F4\u5C45\u4E2D \u2192 \u4E2D\u7EBF\u5BF9\u9F50 115", byId(middle, "a").dy === 90, byId(middle, "a"));
  ok("B8 \u5BF9\u9F50\u4E0D\u52A8\u53E6\u4E00\u8F74", left.every((d) => d.dy === 0) && top.every((d) => d.dx === 0));
}
{
  const rects = [rect("a", 0, 0), rect("b", 200, 0), rect("c", 400, 0)];
  const deltas = distributeDeltas(rects, "horizontal");
  const byId = (id) => deltas.find((d) => d.id === id);
  ok("C1 \u9996\u5C3E\u4E0D\u52A8", byId("a").dx === 0 && byId("c").dx === 0, deltas);
  ok("C2 \u4E2D\u95F4\u9879\u6309\u7B49\u5206\u653E\u7F6E", byId("b").dx === 0, byId("b"));
  const r2 = [rect("a", 0, 0), rect("b", 120, 0), rect("c", 400, 0)];
  const d2 = distributeDeltas(r2, "horizontal");
  const g2 = (id) => d2.find((d) => d.id === id);
  ok("C3 \u2605\u4E0D\u6574\u9F50\u65F6\u4E2D\u95F4\u9879\u88AB\u632A\u5230\u7B49\u5206\u4F4D", g2("b").dx === 80, g2("b"));
  const rv = [rect("a", 0, 0, 50, 100), rect("b", 0, 200, 50, 100), rect("c", 0, 400, 50, 100)];
  const dv = distributeDeltas(rv, "vertical");
  ok("C4 \u7AD6\u5411\uFF1A\u4FDD\u6301 y \u8F74\u4F5C\u7528", dv.every((d) => d.dx === 0));
  ok("C5 \u5C11\u4E8E 3 \u5F20\u4E0D\u505A\uFF08\u4E0E\u6807\u7684 if(n<3)return \u4E00\u81F4\uFF09", distributeDeltas([rect("a", 0, 0), rect("b", 100, 0)], "horizontal").length === 0);
}
{
  const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 100, 50), rect("c", 0, 200, 100, 50), rect("d", 0, 300, 100, 50)];
  for (const layout of ARRANGE_LAYOUTS) {
    const pos = arrangePositions(rects, layout);
    ok(`D-${layout} \u6709\u8F93\u51FA`, pos.length === rects.length, pos.length);
    let overlap = false;
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = i + 1; j < pos.length; j += 1) {
        const A = pos[i];
        const B = pos[j];
        const ra = rects.find((r) => r.id === A.id);
        const rb = rects.find((r) => r.id === B.id);
        if (A.x < B.x + rb.w && A.x + ra.w > B.x && A.y < B.y + rb.h && A.y + ra.h > B.y) overlap = true;
      }
    }
    ok(`D-${layout} \u4E0D\u91CD\u53E0`, !overlap);
  }
  const h = arrangePositions(rects, "horizontal");
  ok("D1 \u6C34\u5E73\u6392\u5217 \u2192 \u540C\u4E00 y", new Set(h.map((p) => p.y)).size === 1, h.map((p) => p.y));
  ok("D2 \u6C34\u5E73\u6392\u5217 \u2192 \u95F4\u8DDD = ARRANGE_GAP", h[1].x - h[0].x === 100 + ARRANGE_GAP, h[1].x - h[0].x);
  const v = arrangePositions(rects, "vertical");
  ok("D3 \u5782\u76F4\u6392\u5217 \u2192 \u540C\u4E00 x", new Set(v.map((p) => p.x)).size === 1);
  ok("D4 \u5782\u76F4\u6392\u5217 \u2192 \u95F4\u8DDD = ARRANGE_GAP", v[1].y - v[0].y === 50 + ARRANGE_GAP);
  const g = arrangePositions(rects, "grid");
  ok("D5 \u5BAB\u683C 4 \u5F20 \u2192 2 \u884C", new Set(g.map((p) => p.y)).size === 2, g.map((p) => p.y));
  const b = { minX: 0, minY: 0 };
  for (const layout of ARRANGE_LAYOUTS) {
    const pos = arrangePositions(rects, layout);
    const minX = Math.min(...pos.map((p) => p.x));
    const minY = Math.min(...pos.map((p) => p.y));
    ok(`D-${layout} \u8D77\u70B9\u4FDD\u6301\u5305\u56F4\u76D2\u5DE6\u4E0A`, minX === b.minX && minY === b.minY, { minX, minY });
  }
  const levels = /* @__PURE__ */ new Map([
    ["a", 0],
    ["b", 0],
    ["c", 1],
    ["d", 1]
  ]);
  const dc = arrangePositions(rects, "horizontal-directed-cluster", levels);
  const xOf = (id) => dc.find((p) => p.id === id).x;
  ok("D6 \u2605\u5DE6\u53F3\u5BFC\u56FE\uFF1A\u7B2C 1 \u5C42\u5728\u7B2C 0 \u5C42\u53F3\u4FA7", xOf("c") > xOf("a"), { a: xOf("a"), c: xOf("c") });
  ok("D7 \u5DE6\u53F3\u5BFC\u56FE\uFF1A\u540C\u5C42\u540C\u4E00 x", xOf("a") === xOf("b") && xOf("c") === xOf("d"));
  const dv2 = arrangePositions(rects, "vertical-directed-cluster", levels);
  const yOf = (id) => dv2.find((p) => p.id === id).y;
  ok("D8 \u2605\u4E0A\u4E0B\u5BFC\u56FE\uFF1A\u7B2C 1 \u5C42\u5728\u7B2C 0 \u5C42\u4E0B\u65B9", yOf("c") > yOf("a"), { a: yOf("a"), c: yOf("c") });
  ok("D9 \u4E0A\u4E0B\u5BFC\u56FE\uFF1A\u540C\u5C42\u540C\u4E00 y", yOf("a") === yOf("b"));
}
{
  ok("E1 \u7A7A\u6570\u7EC4 \u2192 \u7A7A\u7ED3\u679C", arrangePositions([], "grid").length === 0 && alignDeltas([], "left").length === 0);
  ok("E2 \u5355\u5F20 \u2192 \u5BF9\u9F50\u8FD4\u56DE\u7A7A\uFF08<2\uFF09", alignDeltas([rect("a", 0, 0)], "left").length === 0);
  ok("E3 \u5355\u5F20 \u2192 \u6392\u5217\u8FD4\u56DE\u7A7A\uFF08<2\uFF09", arrangePositions([rect("a", 0, 0)], "grid").length === 0);
  const nl = arrangePositions([rect("a", 0, 0), rect("b", 0, 0)], "horizontal-directed-cluster");
  ok("E4 \u5BFC\u56FE\u65E0\u5C42\u7EA7\u4E0D\u5D29\u3001\u4ECD\u4E0D\u91CD\u53E0", nl.length === 2, nl);
  ok("E5 \u6BCF\u79CD\u7B56\u7565\u90FD\u6709\u4E2D\u6587\u540D", ARRANGE_LAYOUTS.every((l) => !!ARRANGE_LABEL[l]));
}
console.log(`[\u7EC4\u6846\u91CD\u7B97+\u6392\u5217] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
