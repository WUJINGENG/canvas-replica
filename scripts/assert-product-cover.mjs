// src/app/editor/view/productCoverTrim.ts
var COVER_BG_TOL = 20;
var MIN_FG_RATIO = 5e-3;
var BOX_PAD_RATIO = 0.015;
function colorDist(d, i, bg) {
  return Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]));
}
function cornerColor(d, w, h, cx, cy) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.max(0, cy - 1); y <= Math.min(h - 1, cy + 1); y++) {
    for (let x = Math.max(0, cx - 1); x <= Math.min(w - 1, cx + 1); x++) {
      const i = (y * w + x) * 4;
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
      n++;
    }
  }
  return [r / n, g / n, b / n];
}
function analyzeCover(d, w, h) {
  if (w < 4 || h < 4) return null;
  let borderN = 0, borderClear = 0;
  const visitBorder = (fn) => {
    for (let x = 0; x < w; x++) {
      fn(x, 0);
      fn(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      fn(0, y);
      fn(w - 1, y);
    }
  };
  visitBorder((x, y) => {
    borderN++;
    if (d[(y * w + x) * 4 + 3] < 16) borderClear++;
  });
  let mode;
  let isFg;
  let bgMask;
  let bg;
  if (borderClear / borderN >= 0.4) {
    mode = "alpha";
    isFg = (p) => d[p * 4 + 3] >= 16;
  } else {
    const cs = [cornerColor(d, w, h, 1, 1), cornerColor(d, w, h, w - 2, 1), cornerColor(d, w, h, 1, h - 2), cornerColor(d, w, h, w - 2, h - 2)];
    for (const c of cs) for (const k of cs) if (Math.max(...[0, 1, 2].map((j) => Math.abs(c[j] - k[j]))) > COVER_BG_TOL) return null;
    bg = [0, 1, 2].map((j) => (cs[0][j] + cs[1][j] + cs[2][j] + cs[3][j]) / 4);
    mode = "color";
    const mask = new Uint8Array(w * h);
    const stack = [];
    const push = (x, y) => {
      const p = y * w + x;
      if (mask[p]) return;
      if (d[p * 4 + 3] >= 16 && colorDist(d, p * 4, bg) > COVER_BG_TOL) return;
      mask[p] = 1;
      stack.push(p);
    };
    visitBorder(push);
    while (stack.length) {
      const p = stack.pop();
      const x = p % w, y = (p - x) / w;
      if (x > 0) push(x - 1, y);
      if (x < w - 1) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y < h - 1) push(x, y + 1);
    }
    bgMask = mask;
    isFg = (p) => !mask[p];
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1, fg = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isFg(y * w + x)) continue;
      fg++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (fg < w * h * MIN_FG_RATIO) return null;
  const pad = Math.round(Math.max(w, h) * BOX_PAD_RATIO);
  const bx = Math.max(0, x0 - pad), by = Math.max(0, y0 - pad);
  const box = { x: bx, y: by, w: Math.min(w, x1 + 1 + pad) - bx, h: Math.min(h, y1 + 1 + pad) - by };
  return mode === "color" ? { box, mode, bgMask, bg } : { box, mode };
}
function clearCoverBackground(d, w, h, a) {
  if (a.mode !== "color" || !a.bgMask || !a.bg) return;
  const m = a.bgMask;
  for (let p = 0; p < w * h; p++) {
    if (m[p]) {
      d[p * 4 + 3] = 0;
      continue;
    }
    const x = p % w, y = (p - x) / w;
    const edge = x > 0 && m[p - 1] || x < w - 1 && m[p + 1] || y > 0 && m[p - w] || y < h - 1 && m[p + w];
    if (!edge) continue;
    const dist = colorDist(d, p * 4, a.bg);
    const t = Math.min(1, Math.max(0, (dist - COVER_BG_TOL) / COVER_BG_TOL));
    d[p * 4 + 3] = Math.round(d[p * 4 + 3] * Math.max(0.35, t));
  }
}

// scripts/assert-product-cover.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
function img(w, h, bg) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) d.set(bg, p * 4);
  const rect = (x0, y0, x1, y1, c) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set(c, (y * w + x) * 4);
  };
  return { d, rect };
}
var px = (d, w, x, y) => Array.from(d.slice((y * w + x) * 4, (y * w + x) * 4 + 4));
{
  const { d, rect } = img(200, 100, [0, 0, 0, 0]);
  rect(50, 20, 150, 80, [120, 80, 40, 255]);
  const a = analyzeCover(d, 200, 100);
  ok("A1 \u900F\u660E\u5E95\u8BC6\u522B\u4E3A alpha", a?.mode === "alpha", a?.mode);
  ok("A2 \u5305\u56F4\u76D2 = \u4E3B\u4F53 + 3px \u5916\u6269", !!a && a.box.x === 47 && a.box.y === 17 && a.box.w === 106 && a.box.h === 66, a?.box);
}
{
  const { d, rect } = img(200, 100, [250, 250, 250, 255]);
  rect(60, 30, 140, 70, [90, 60, 30, 255]);
  const a = analyzeCover(d, 200, 100);
  ok("B1 \u767D\u5E95\u8BC6\u522B\u4E3A color", a?.mode === "color", a?.mode);
  ok("B2 \u5305\u56F4\u76D2\u8D34\u4E3B\u4F53", !!a && a.box.x === 57 && a.box.y === 27 && a.box.w === 86 && a.box.h === 46, a?.box);
  clearCoverBackground(d, 200, 100, a);
  ok("B3 \u80CC\u666F\u62A0\u6210\u900F\u660E", px(d, 200, 5, 5)[3] === 0);
  ok("B4 \u4E3B\u4F53\u5185\u90E8\u4E0D\u52A8", px(d, 200, 100, 50)[3] === 255);
}
{
  const { d, rect } = img(100, 100, [250, 250, 250, 255]);
  rect(0, 0, 10, 10, [10, 120, 200, 255]);
  ok("C1 \u56DB\u89D2\u4E0D\u4E00\u81F4\u4E0D\u88C1", analyzeCover(d, 100, 100) === null);
}
{
  const { d, rect } = img(100, 100, [255, 255, 255, 255]);
  rect(20, 20, 80, 80, [30, 30, 30, 255]);
  rect(40, 40, 60, 60, [255, 255, 255, 255]);
  const a = analyzeCover(d, 100, 100);
  clearCoverBackground(d, 100, 100, a);
  ok("D1 \u5185\u90E8\u767D\u8272\u4E0D\u88AB\u62A0", px(d, 100, 50, 50)[3] === 255);
}
{
  const { d, rect } = img(100, 100, [255, 255, 255, 255]);
  rect(50, 50, 52, 52, [0, 0, 0, 255]);
  ok("E1 \u4E3B\u4F53\u592A\u5C0F\u4E0D\u88C1", analyzeCover(d, 100, 100) === null);
}
console.log(`[\u4EA7\u54C1\u4E3B\u56FE\u53BB\u7559\u767D] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
