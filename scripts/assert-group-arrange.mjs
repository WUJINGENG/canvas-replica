// scripts/assert-group-arrange.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/groupArrange.ts
var GAP_F_SIMPLE = 40;
var GAP_L_GRID_H = 120;
var GAP_L_GRID_V = 80;
var GAP_F_DC_HORIZONTAL = { horizontalGap: 240, verticalGap: 96 };
var GAP_F_DC_VERTICAL = { horizontalGap: 48, verticalGap: 480 };
var RELAX_NODE_GAP = 40;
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
var ALIGN_LABEL = {
  left: "\u5DE6\u5BF9\u9F50",
  center: "\u6C34\u5E73\u5C45\u4E2D",
  right: "\u53F3\u5BF9\u9F50",
  top: "\u9876\u5BF9\u9F50",
  middle: "\u5782\u76F4\u5C45\u4E2D",
  bottom: "\u5E95\u5BF9\u9F50"
};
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
function byX(a, b) {
  return a.x - b.x || a.y - b.y || a.id.localeCompare(b.id);
}
function byY(a, b) {
  return a.y - b.y || a.x - b.x || a.id.localeCompare(b.id);
}
function arrangeSimple(rects, layout, options) {
  const a = [...rects];
  if (a.length < 2) return [];
  const startX = Math.min(...a.map((e) => e.x));
  const startY = Math.min(...a.map((e) => e.y));
  const hGap = options?.horizontalGap ?? GAP_F_SIMPLE;
  const vGap = options?.verticalGap ?? GAP_F_SIMPLE;
  if (layout === "horizontal") {
    const sorted2 = a.sort(byX);
    let x = startX;
    return sorted2.map((e) => {
      const pos = { id: e.id, x, y: startY };
      x += e.w + hGap;
      return pos;
    });
  }
  if (layout === "vertical") {
    const sorted2 = a.sort(byY);
    let y = startY;
    return sorted2.map((e) => {
      const pos = { id: e.id, x: startX, y };
      y += e.h + vGap;
      return pos;
    });
  }
  const maxW = Math.max(...a.map((e) => e.w));
  const maxH = Math.max(...a.map((e) => e.h));
  const cols = Math.max(1, options?.gridColumns ?? Math.ceil(Math.sqrt(a.length)));
  const stepX = maxW + hGap;
  const stepY = maxH + vGap;
  const sorted = a.sort(byX);
  return sorted.map((e, i) => ({
    id: e.id,
    x: startX + i % cols * stepX,
    y: startY + Math.floor(i / cols) * stepY
  }));
}
function arrangeGridLayout(rects, options) {
  if (rects.length < 2) return [];
  const b = boundsOf(rects);
  const startX = b.minX;
  const startY = b.minY;
  const hGap = options?.horizontalGap ?? GAP_L_GRID_H;
  const vGap = options?.verticalGap ?? GAP_L_GRID_V;
  const cols = Math.max(1, options?.gridColumns ?? Math.ceil(Math.sqrt(rects.length)));
  const maxW = Math.max(...rects.map((e) => e.w), 0);
  const maxH = Math.max(...rects.map((e) => e.h), 0);
  const stepX = maxW + hGap;
  const stepY = maxH + vGap;
  return rects.map((e, i) => ({
    id: e.id,
    x: startX + i % cols * stepX,
    y: startY + Math.floor(i / cols) * stepY
  }));
}
function arrangeDirectedCluster(rects, layout, options) {
  if (rects.length < 2) return [];
  const horizontal = layout === "horizontal-directed-cluster";
  const defaults = horizontal ? GAP_F_DC_HORIZONTAL : GAP_F_DC_VERTICAL;
  const mainGap = horizontal ? options?.horizontalGap ?? defaults.horizontalGap : options?.verticalGap ?? defaults.verticalGap;
  const crossGap = horizontal ? options?.verticalGap ?? defaults.verticalGap : options?.horizontalGap ?? defaults.horizontalGap;
  const b = boundsOf(rects);
  const levels = options?.levels;
  const byLevel = /* @__PURE__ */ new Map();
  for (const r of rects) {
    const lv = levels?.get(r.id) ?? 0;
    const list = byLevel.get(lv);
    if (list) list.push(r);
    else byLevel.set(lv, [r]);
  }
  const levelKeys = [...byLevel.keys()].sort((a, z) => a - z);
  const out = [];
  if (horizontal) {
    let x = b.minX;
    for (const lv of levelKeys) {
      const items = byLevel.get(lv).sort(byY);
      let y = b.minY;
      let colW = 0;
      for (const r of items) {
        out.push({ id: r.id, x, y });
        y += r.h + crossGap;
        if (r.w > colW) colW = r.w;
      }
      x += colW + mainGap;
    }
  } else {
    let y = b.minY;
    for (const lv of levelKeys) {
      const items = byLevel.get(lv).sort(byX);
      let x = b.minX;
      let rowH = 0;
      for (const r of items) {
        out.push({ id: r.id, x, y });
        x += r.w + crossGap;
        if (r.h > rowH) rowH = r.h;
      }
      y += rowH + mainGap;
    }
  }
  return relaxOverlaps(
    out.map((p) => {
      const src = rects.find((r) => r.id === p.id);
      return { id: p.id, x: p.x, y: p.y, w: src.w, h: src.h };
    }),
    options?.nodeGap ?? RELAX_NODE_GAP
  ).map((p) => ({ id: p.id, x: p.x, y: p.y }));
}
function relaxOverlaps(rects, gap = RELAX_NODE_GAP) {
  const out = rects.map((r) => ({ ...r }));
  if (out.length < 2) return out;
  const maxIter = Math.max(24, 16 * out.length);
  for (let iter = 0; iter < maxIter; iter += 1) {
    let moved = false;
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        const e = out[i];
        const t = out[j];
        const dx = t.y + t.h / 2 - (e.y + e.h / 2);
        const dy = t.x + t.w / 2 - (e.x + e.w / 2);
        const overlapX = (e.w + t.w) / 2 + gap - Math.abs(dy);
        const overlapY = (e.h + t.h) / 2 + gap - Math.abs(dx);
        if (overlapX <= 0 || overlapY <= 0) continue;
        if (overlapX <= overlapY) {
          const dir = dy === 0 ? 1 : Math.sign(dy);
          const move = overlapX / 2 * dir;
          e.x -= move;
          t.x += move;
        } else {
          const dir = dx === 0 ? 1 : Math.sign(dx);
          const move = overlapY / 2 * dir;
          e.y -= move;
          t.y += move;
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}
function arrangePositions(rects, layout, options) {
  if (rects.length < 2) return [];
  if (layout === "horizontal" || layout === "vertical" || layout === "grid") {
    return arrangeSimple(rects, layout, options);
  }
  return arrangeDirectedCluster(rects, layout, options);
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
  const sorted = [...rects].sort(axis === "horizontal" ? byX : byY);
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
var posOf = (arr, id) => arr.find((p) => p.id === id);
var dOf = (arr, id) => arr.find((p) => p.id === id);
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
  ok("A1 \u2605\u753B\u5E03\u7EA7\u6574\u7406\u8C03 canvasAutoLayout\uFF08\u5C0F\u4E91\u96C0\u7B97\u6CD5\uFF0C\u552F\u4E00\u6A21\u5F0F\uFF09", /canvasAutoLayout\(/.test(body));
  ok("A2 \u2605\u7EC4\u5361\u4F4D\u79FB\u5EFA\u6210 groupDelta \u8868\uFF08\u5E03\u5C40\u7ED3\u679C vs \u5F53\u524D\u4F4D\u7F6E\uFF09", /groupDelta\.set\(id, \{ dx: p\.x - n\.x, dy: p\.y - n\.y \}\)/.test(body));
  ok("A3 \u2605\u6210\u5458\u6309\u6240\u5C5E\u7EC4\u4F4D\u79FB\u5E73\u79FB\uFF08\u4E0D\u518D\u4F9D\u8D56\u7EC4\u6846\u91CD\u7B97\uFF09", /n\.x \+ dx/.test(body) && /n\.y \+ dy/.test(body));
  ok("A4 \u2605\u6CBF groupId \u4E0A\u6EAF\u7D2F\u52A0\u4F4D\u79FB\uFF08\u652F\u6301\u5D4C\u5957\u7EC4\uFF09", /while \(gid && !seen\.has\(gid\)\)/.test(body));
  ok("A5 \u6709\u9632\u73AF\uFF08seen\uFF09", /seen\.has\(gid\)/.test(body));
  ok("A6 \u2605\u4E0D\u518D\u624B\u7B97\u7EC4\u6846 min/max\uFF08\u6210\u5458\u8DDF\u968F\u5373\u53EF\uFF0C\u65E0\u9700\u91CD\u7B97\uFF09", !/Math\.min\(\.\.\.(kids|members)\.map/.test(body));
}
{
  ok("B1.1 f() \u7B80\u5355\u884C\u5217\u9ED8\u8BA4 gap = 40\uFF08\u6807\u7684 `i?.horizontalGap ?? 40`\uFF09", GAP_F_SIMPLE === 40);
  ok("B1.2 L() \u7F51\u683C\u9ED8\u8BA4 hGap = 120\uFF08\u6807\u7684 `t?.horizontalGap ?? 120`\uFF09", GAP_L_GRID_H === 120);
  ok("B1.3 L() \u7F51\u683C\u9ED8\u8BA4 vGap = 80\uFF08\u6807\u7684 `t?.verticalGap ?? 80`\uFF09", GAP_L_GRID_V === 80);
  ok(
    "B1.4 \u5BFC\u56FE\u6A2A\u5411 gap 240/96\uFF08\u6807\u7684 F()\uFF09",
    GAP_F_DC_HORIZONTAL.horizontalGap === 240 && GAP_F_DC_HORIZONTAL.verticalGap === 96
  );
  ok(
    "B1.5 \u5BFC\u56FE\u7EB5\u5411 gap 48/480\uFF08\u6807\u7684 F()\uFF09",
    GAP_F_DC_VERTICAL.horizontalGap === 48 && GAP_F_DC_VERTICAL.verticalGap === 480
  );
  ok("B1.6 \u677E\u5F1B\u9ED8\u8BA4 nodeGap = 40", RELAX_NODE_GAP === 40);
}
{
  const rects = [rect("a", 0, 0, 100, 50), rect("b", 50, 100, 60, 40), rect("c", 200, 200, 80, 30)];
  const left = alignDeltas(rects, "left");
  ok("B2.1 left: dx = minX - x\uFF0Cdy=0", dOf(left, "b").dx === -50 && dOf(left, "c").dx === -200);
  ok("B2.2 left \u4E0D\u52A8 y", left.every((d) => d.dy === 0));
  const center = alignDeltas(rects, "center");
  ok("B2.3 center: \u5BF9\u9F50\u5230\u5305\u56F4\u76D2\u4E2D\u5FC3\u7EBF", dOf(center, "a").dx === 90);
  const right = alignDeltas(rects, "right");
  ok("B2.4 right: dx = maxX - (x+w)", dOf(right, "a").dx === 180 && dOf(right, "c").dx === 0);
  const top = alignDeltas(rects, "top");
  ok("B2.5 top: dy = minY - y\uFF0Cdx=0", dOf(top, "b").dy === -100 && top.every((d) => d.dx === 0));
  const middle = alignDeltas(rects, "middle");
  ok("B2.6 middle: \u5BF9\u9F50\u5230\u5305\u56F4\u76D2\u4E2D\u7EBF", dOf(middle, "a").dy === 90);
  const bottom = alignDeltas(rects, "bottom");
  ok("B2.7 bottom: dy = maxY - (y+h)", dOf(bottom, "a").dy === 180 && dOf(bottom, "c").dy === 0);
}
{
  const aligned = distributeDeltas([rect("a", 0, 0), rect("b", 200, 0), rect("c", 400, 0)], "horizontal");
  ok("B3.1 \u9996\u5C3E\u4E0D\u52A8", dOf(aligned, "a").dx === 0 && dOf(aligned, "c").dx === 0);
  ok("B3.2 \u5DF2aligned\u65F6\u4E2D\u95F4\u9879\u4E0D\u52A8", dOf(aligned, "b").dx === 0);
  const misaligned = distributeDeltas([rect("a", 0, 0), rect("b", 120, 0), rect("c", 400, 0)], "horizontal");
  ok("B3.3 \u2605misaligned\u65F6\u4E2D\u95F4\u9879\u88AB\u632A\u5230\u7B49\u5206\u4F4D", dOf(misaligned, "b").dx === 80, dOf(misaligned, "b"));
  const vert = distributeDeltas([rect("a", 0, 0, 50, 100), rect("b", 0, 200, 50, 100), rect("c", 0, 400, 50, 100)], "vertical");
  ok("B3.4 vert\u5411\u53EA\u52A8 y", vert.every((d) => d.dx === 0));
  ok(
    "B3.5 \u5C11\u4E8E 3 \u5F20\u4E0D\u505A\uFF08\u6807\u7684 `if(n<3)return`\uFF09",
    distributeDeltas([rect("a", 0, 0), rect("b", 100, 0)], "horizontal").length === 0
  );
}
{
  const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 80, 60), rect("c", 0, 200, 120, 40), rect("d", 0, 300, 90, 70)];
  const h = arrangeSimple(rects, "horizontal");
  ok("B4.1 horizontal \u540C\u4E00 y", new Set(h.map((p) => p.y)).size === 1);
  ok("B4.2 horizontal \u95F4\u8DDD = \u5404\u81EA w + 40", (() => {
    const sorted2 = [...h].sort((x, y) => x.x - y.x);
    const first = rects.find((r) => r.id === sorted2[0].id);
    return sorted2[1].x - sorted2[0].x === first.w + GAP_F_SIMPLE;
  })(), h);
  const v = arrangeSimple(rects, "vertical");
  ok("B4.3 vertical \u540C\u4E00 x", new Set(v.map((p) => p.x)).size === 1);
  const g = arrangeSimple(rects, "grid");
  const maxW = Math.max(...rects.map((r) => r.w));
  const maxH = Math.max(...rects.map((r) => r.h));
  const sorted = [...g].sort((x, y) => x.y - y.y || x.x - y.x);
  const colStep = (() => {
    const row1 = sorted.filter((p) => p.y === sorted[0].y);
    return row1.length > 1 ? row1[1].x - row1[0].x : 0;
  })();
  ok("B4.4 \u2605grid \u5217\u6B65\u8FDB = \u6700\u5927\u5BBD + gap\uFF08\u4E0D\u662F\u5404\u81EA\u5BBD\uFF09", colStep === maxW + GAP_F_SIMPLE, { colStep, maxW });
  const rowStep = (() => {
    const ys = [...new Set(g.map((p) => p.y))].sort((a, b2) => a - b2);
    return ys.length > 1 ? ys[1] - ys[0] : 0;
  })();
  ok("B4.5 \u2605grid \u884C\u6B65\u8FDB = \u6700\u5927\u9AD8 + gap", rowStep === maxH + GAP_F_SIMPLE, { rowStep, maxH });
  const cols = new Set(g.map((p) => p.y)).size;
  ok("B4.6 grid 4 \u5F20 \u2192 2 \u884C", cols === 2, cols);
  const b = { minX: Math.min(...rects.map((r) => r.x)), minY: Math.min(...rects.map((r) => r.y)) };
  ok("B4.7 \u8D77\u70B9\u4FDD\u6301\u5305\u56F4\u76D2\u5DE6\u4E0A", Math.min(...g.map((p) => p.x)) === b.minX && Math.min(...g.map((p) => p.y)) === b.minY);
}
{
  const rects = [rect("a", 10, 20, 100, 50), rect("b", 0, 0, 100, 50), rect("c", 0, 0, 100, 50), rect("d", 0, 0, 100, 50)];
  const g = arrangeGridLayout(rects);
  const row1 = g.filter((p) => p.y === g[0].y).sort((x, y) => x.x - y.x);
  const maxW = Math.max(...rects.map((r) => r.w));
  ok("B5.1 L() \u5217\u6B65\u8FDB = \u6700\u5927\u5BBD + 120", row1.length >= 2 && row1[1].x - row1[0].x === maxW + GAP_L_GRID_H, {
    step: row1.length >= 2 ? row1[1].x - row1[0].x : -1,
    cols: row1.length
  });
  ok("B5.2 L() \u8D77\u70B9 = \u5305\u56F4\u76D2 minX", Math.min(...g.map((p) => p.x)) === 0);
}
{
  const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 100, 50), rect("c", 0, 200, 100, 50), rect("d", 0, 300, 100, 50)];
  const levels = /* @__PURE__ */ new Map([["a", 0], ["b", 0], ["c", 1], ["d", 1]]);
  const h = arrangeDirectedCluster(rects, "horizontal-directed-cluster", { levels });
  const xOf = (id) => posOf(h, id).x;
  ok("B6.1 \u2605\u5DE6\u53F3\u5BFC\u56FE\uFF1A\u7B2C 1 \u5C42\u5728\u7B2C 0 \u5C42\u53F3\u4FA7", xOf("c") > xOf("a"), { a: xOf("a"), c: xOf("c") });
  ok("B6.2 \u5DE6\u53F3\u5BFC\u56FE\uFF1A\u540C\u5C42\u540C\u4E00 x", xOf("a") === xOf("b") && xOf("c") === xOf("d"));
  ok("B6.3 \u5DE6\u53F3\u5BFC\u56FE\uFF1A\u5C42\u95F4\u8DDD = 240\uFF08\u4E3B\u65B9\u5411 gap\uFF09", (() => {
    const d = xOf("c") - xOf("a");
    return Math.abs(d - (100 + GAP_F_DC_HORIZONTAL.horizontalGap)) < 60;
  })(), { gap: xOf("c") - xOf("a") });
  const v = arrangeDirectedCluster(rects, "vertical-directed-cluster", { levels });
  const yOf = (id) => posOf(v, id).y;
  ok("B6.4 \u2605\u4E0A\u4E0B\u5BFC\u56FE\uFF1A\u7B2C 1 \u5C42\u5728\u7B2C 0 \u5C42\u4E0B\u65B9", yOf("c") > yOf("a"), { a: yOf("a"), c: yOf("c") });
  ok("B6.5 \u4E0A\u4E0B\u5BFC\u56FE\uFF1A\u540C\u5C42\u540C\u4E00 y", yOf("a") === yOf("b"));
  const noLevel = arrangeDirectedCluster([rect("a", 0, 0), rect("b", 0, 0)], "horizontal-directed-cluster");
  ok("B6.6 \u65E0\u5C42\u7EA7\u4E0D\u5D29", noLevel.length === 2);
  ok("B6.7 \u65E0\u5C42\u7EA7\u4E0D\u91CD\u53E0", (() => {
    const a = posOf(noLevel, "a"), b = posOf(noLevel, "b");
    return !(Math.abs(a.x - b.x) < 100 && Math.abs(a.y - b.y) < 50);
  })());
}
{
  const overlapped = relaxOverlaps([rect("a", 0, 0, 100, 50), rect("b", 0, 0, 100, 50)], 40);
  const a = overlapped.find((r) => r.id === "a");
  const b = overlapped.find((r) => r.id === "b");
  const stillOverlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  ok("B7.1 \u2605\u5B8C\u5168\u91CD\u53E0\u7684\u4E24\u5F20\u88AB\u63A8\u5F00", !stillOverlap, { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });
  const apart = relaxOverlaps([rect("a", 0, 0, 100, 50), rect("b", 500, 0, 100, 50)], 40);
  ok("B7.2 \u5DF2\u5206\u5F00\u7684\u4E0D\u52A8", apart[0].x === 0 && apart[1].x === 500);
  ok("B7.3 \u5355\u5F20\u4E0D\u5D29", relaxOverlaps([rect("a", 0, 0)], 40).length === 1);
  ok("B7.4 \u7A7A\u6570\u7EC4\u4E0D\u5D29", relaxOverlaps([], 40).length === 0);
}
{
  const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 100, 50), rect("c", 0, 200, 100, 50), rect("d", 0, 300, 100, 50)];
  for (const layout of ARRANGE_LAYOUTS) {
    const pos = arrangePositions(rects, layout);
    ok(`B8-${layout} \u6709\u8F93\u51FA`, pos.length === rects.length, pos.length);
    let overlap = false;
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = i + 1; j < pos.length; j += 1) {
        const A = pos[i], B = pos[j];
        const ra = rects.find((r) => r.id === A.id), rb = rects.find((r) => r.id === B.id);
        if (A.x < B.x + rb.w && A.x + ra.w > B.x && A.y < B.y + rb.h && A.y + ra.h > B.y) overlap = true;
      }
    }
    ok(`B8-${layout} \u4E0D\u91CD\u53E0`, !overlap);
  }
  ok("B8.1 \u7A7A\u6570\u7EC4 \u2192 \u7A7A", arrangePositions([], "grid").length === 0 && alignDeltas([], "left").length === 0);
  ok("B8.2 \u5355\u5F20 \u2192 \u7A7A", arrangePositions([rect("a", 0, 0)], "grid").length === 0);
  ok("B8.3 \u6BCF\u79CD\u7B56\u7565\u90FD\u6709\u4E2D\u6587\u540D", ARRANGE_LAYOUTS.every((l) => !!ARRANGE_LABEL[l]));
  ok("B8.4 \u6BCF\u4E2A\u5BF9\u9F50\u65B9\u5411\u90FD\u6709\u4E2D\u6587\u540D", ["left", "center", "right", "top", "middle", "bottom"].every((d) => !!ALIGN_LABEL[d]));
}
console.log(`[\u7EC4\u6846\u91CD\u7B97+\u6392\u5217] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
