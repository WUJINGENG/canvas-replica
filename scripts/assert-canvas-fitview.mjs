// scripts/assert-canvas-fitview.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/viewportFit.ts
function normalizePadding(p) {
  if (typeof p === "number") {
    const t = Math.max(0, p);
    return { top: t, right: t, bottom: t, left: t };
  }
  const q = p ?? {};
  return {
    top: Math.max(0, q.top ?? 0),
    right: Math.max(0, q.right ?? 0),
    bottom: Math.max(0, q.bottom ?? 0),
    left: Math.max(0, q.left ?? 0)
  };
}
function contentBoundsOf(rects) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let has = false;
  for (const r of rects) {
    if (![r.x, r.y, r.w, r.h].every(Number.isFinite)) return void 0;
    minX = Math.min(minX, r.x, r.x + r.w);
    minY = Math.min(minY, r.y, r.y + r.h);
    maxX = Math.max(maxX, r.x, r.x + r.w);
    maxY = Math.max(maxY, r.y, r.y + r.h);
    has = true;
  }
  return has ? { minX, minY, maxX, maxY } : void 0;
}
function fitViewportOf(opts) {
  const { width, height, rects, minScale, maxScale } = opts;
  if (!(width > 0) || !(height > 0)) return void 0;
  const bounds = contentBoundsOf(rects);
  if (!bounds) return void 0;
  const contentW = Math.max(bounds.maxX - bounds.minX, 1);
  const contentH = Math.max(bounds.maxY - bounds.minY, 1);
  const pad = normalizePadding(opts.padding);
  const vp = normalizePadding(opts.viewportPadding);
  const availW = width - vp.left - vp.right;
  const availH = height - vp.top - vp.bottom;
  if (!(availW > 0) || !(availH > 0)) return void 0;
  let scale = Math.min(
    availW / (contentW * (1 + pad.left + pad.right)),
    availH / (contentH * (1 + pad.top + pad.bottom))
  );
  if (!Number.isFinite(scale) || scale <= 0) scale = 1;
  if (typeof minScale === "number" && Number.isFinite(minScale)) scale = Math.max(scale, minScale);
  if (typeof maxScale === "number" && Number.isFinite(maxScale)) scale = Math.min(scale, maxScale);
  const cx = (bounds.minX + bounds.maxX) / 2 + (pad.right - pad.left) * contentW / 2;
  const cy = (bounds.minY + bounds.maxY) / 2 + (pad.bottom - pad.top) * contentH / 2;
  const x = vp.left + availW / 2 - cx * scale;
  const y = vp.top + availH / 2 - cy * scale;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return void 0;
  return { x, y, scale };
}

// scripts/assert-canvas-fitview.ts
var pass = 0;
var fail = 0;
function ok(name, cond, note = "") {
  if (cond) {
    pass += 1;
    console.log(`  \u2713 ${name}`);
  } else {
    fail += 1;
    console.log(`  \u2717 ${name}${note ? `  \u2014\u2014 ${note}` : ""}`);
  }
}
var read = (p) => readFileSync(p, "utf8");
{
  const a = normalizePadding(0.18);
  ok("A1 number \u2192 \u56DB\u8FB9\u540C\u503C", a.top === 0.18 && a.right === 0.18 && a.bottom === 0.18 && a.left === 0.18);
  const b = normalizePadding(-5);
  ok("A2 \u8D1F\u6570\u94B3\u5230 0\uFF08\u7167\u6284 Math.max(0, \u2026)\uFF09", b.top === 0 && b.left === 0);
  const c = normalizePadding({ top: 0.14, right: 0.18, bottom: 0.4, left: 0.18 });
  ok("A3 \u56DB\u8FB9\u5BF9\u8C61\u539F\u6837\u4FDD\u7559\uFF08\u5C0F\u4E91\u96C0 jC \u5C31\u662F\u975E\u5BF9\u79F0\u7684\uFF09", c.top === 0.14 && c.bottom === 0.4);
  const d = normalizePadding(void 0);
  ok("A4 \u7F3A\u7701 = \u56DB\u8FB9 0", d.top === 0 && d.bottom === 0 && d.left === 0 && d.right === 0);
}
{
  const b = contentBoundsOf([
    { x: 0, y: 0, w: 100, h: 50 },
    { x: 200, y: 300, w: 100, h: 50 }
  ]);
  ok("B1 \u5408\u5E76\u591A\u77E9\u5F62", b?.minX === 0 && b?.minY === 0 && b?.maxX === 300 && b?.maxY === 350);
  ok("B2 \u7A7A\u6570\u7EC4 \u2192 undefined", contentBoundsOf([]) === void 0);
  ok("B3 \u542B NaN \u2192 undefined\uFF08\u7167\u6284 every(Number.isFinite)\uFF09", contentBoundsOf([{ x: NaN, y: 0, w: 1, h: 1 }]) === void 0);
  ok("B4 \u542B Infinity \u2192 undefined", contentBoundsOf([{ x: 0, y: 0, w: Infinity, h: 1 }]) === void 0);
}
{
  const W = 1200;
  const H = 800;
  const rect = { x: 100, y: 100, w: 400, h: 300 };
  const r = fitViewportOf({ width: W, height: H, rects: [rect] });
  const scale = Math.min(W / rect.w, H / rect.h);
  const ex = W / 2 - (rect.x + rect.w / 2) * scale;
  const ey = H / 2 - (rect.y + rect.h / 2) * scale;
  ok(
    "C1 padding=0 \u65F6\u4E0E zoomToCard \u516C\u5F0F\u5B8C\u5168\u4E00\u81F4",
    !!r && Math.abs(r.x - ex) < 1e-6 && Math.abs(r.y - ey) < 1e-6 && Math.abs(r.scale - scale) < 1e-9
  );
}
{
  const W = 1200;
  const H = 900;
  const rect = { x: 0, y: 0, w: 680, h: 500 };
  const r = fitViewportOf({ width: W, height: H, rects: [rect], padding: 0.18 });
  const expected = Math.min(W / (680 * 1.36), H / (500 * 1.36));
  ok("D1 scale = min(\u53EF\u7528\u5BBD/(\u5185\u5BB9\u5BBD\xD71.36), \u2026)", !!r && Math.abs(r.scale - expected) < 1e-9);
  ok("D2 \u5185\u5BB9\u5360\u89C6\u53E3\u7EA6 73.5%\uFF081/1.36\uFF09", !!r && Math.abs(680 * r.scale / W - 1 / 1.36) < 1e-6);
}
{
  const r = fitViewportOf({ width: 4e3, height: 3e3, rects: [{ x: 0, y: 0, w: 100, h: 100 }], padding: 0.18, maxScale: 1 });
  ok("E1 \u6781\u5C0F\u5185\u5BB9\u4E5F\u4E0D\u8D85\u8FC7 maxScale 1.0", !!r && r.scale <= 1 + 1e-9);
  const r2 = fitViewportOf({ width: 4e3, height: 3e3, rects: [{ x: 0, y: 0, w: 100, h: 100 }], minScale: 0.3 });
  ok("E2 minScale \u751F\u6548", !!r2 && r2.scale >= 0.3 - 1e-9);
}
{
  const W = 1e3;
  const H = 700;
  const rects = [
    { x: 0, y: 0, w: 300, h: 200 },
    { x: 800, y: 600, w: 300, h: 200 },
    { x: 400, y: 300, w: 300, h: 200 }
  ];
  const r = fitViewportOf({ width: W, height: H, rects, padding: 0.18 });
  const inView = !!r && rects.every((rc) => {
    const sx = rc.x * r.scale + r.x;
    const sy = rc.y * r.scale + r.y;
    const ex = (rc.x + rc.w) * r.scale + r.x;
    const ey = (rc.y + rc.h) * r.scale + r.y;
    return sx >= -0.5 && sy >= -0.5 && ex <= W + 0.5 && ey <= H + 0.5;
  });
  ok("F1 \u6240\u6709\u5185\u5BB9\u90FD\u843D\u5728\u89C6\u53E3\u5185", inView);
}
{
  ok("G1 \u7A7A\u5185\u5BB9 \u2192 undefined", fitViewportOf({ width: 100, height: 100, rects: [] }) === void 0);
  ok("G2 \u5BB9\u5668\u5BBD 0 \u2192 undefined", fitViewportOf({ width: 0, height: 100, rects: [{ x: 0, y: 0, w: 1, h: 1 }] }) === void 0);
  ok("G3 \u5BB9\u5668\u9AD8 0 \u2192 undefined", fitViewportOf({ width: 100, height: 0, rects: [{ x: 0, y: 0, w: 1, h: 1 }] }) === void 0);
  ok(
    "G4 viewportPadding \u5403\u6EE1\u5BB9\u5668 \u2192 undefined\uFF08\u4E0D\u4F1A\u7B97\u51FA\u8D1F\u53EF\u7528\u533A\uFF09",
    fitViewportOf({ width: 100, height: 100, rects: [{ x: 0, y: 0, w: 1, h: 1 }], viewportPadding: { left: 60, right: 60 } }) === void 0
  );
}
{
  const stage = read("src/app/editor/EditorStage.tsx");
  const i = stage.indexOf("const runOrganize = ");
  const seg = stage.slice(i, i + 9e3);
  ok("H1 \u2605\u6574\u7406\u540E\u8C03 fitViewToCards\uFF08\u7B49\u4EF7\u5C0F\u4E91\u96C0\u7684 camera.fitView\uFF09", /fitViewToCards\(nodes\.filter\(\(n\) => !n\.groupId\)/.test(seg));
  ok("H2 \u76EE\u6807 = \u6240\u6709\u9876\u5C42\u8282\u70B9\uFF08\u4E0D\u662F\u672C\u6B21\u4F5C\u7528\u57DF\uFF0C\u7167\u6284\u6E90\u7801\uFF09", /!n\.groupId\)\.map\(\(n\) => n\.id\)/.test(seg));
  ok("H3 padding \u9ED8\u8BA4 0.18\uFF08\u7167\u6284\uFF09", /padding: opts\?\.padding \?\? 0\.18/.test(stage));
  ok("H4 maxScale \u9ED8\u8BA4 1.0\uFF08= \u5C0F\u4E91\u96C0 maxZoom 1.4 \u6362\u7B97\uFF09", /maxScale: opts\?\.maxScale \?\? 1\.0/.test(stage));
  ok("H5 \u89C6\u53E3\u503C\u8D70 fitViewportOf\uFF08\u7EAF\u51FD\u6570\uFF0C\u552F\u4E00\u5B9E\u73B0\uFF09", /const target = fitViewportOf\(\{/.test(stage) && /setViewport\(target\)/.test(stage));
}
console.log(`
[\u753B\u5E03\u6574\u7406 \xB7 \u89C6\u53E3\u9002\u914D] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
process.exit(fail ? 1 : 0);
