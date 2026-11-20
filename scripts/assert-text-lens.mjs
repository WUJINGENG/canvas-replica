// scripts/assert-text-lens.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/nodes/lensGeometry.ts
var MIN_ZOOM = 2;
var MAX_ZOOM = 8;
var DEFAULT_ZOOM = 4;
var LENS_BASE = 260;
function imageDisplayRect(args) {
  const { containerW, containerH, naturalW, naturalH } = args;
  if (!(containerW > 0 && containerH > 0)) return { x: 0, y: 0, w: 0, h: 0 };
  if (!(naturalW > 0 && naturalH > 0)) {
    return { x: 0, y: 0, w: containerW, h: containerH };
  }
  const s = Math.min(containerW / naturalW, containerH / naturalH);
  const w = naturalW * s;
  const h = naturalH * s;
  return { x: (containerW - w) / 2, y: (containerH - h) / 2, w, h };
}
function boxToRect(box, display) {
  return {
    x: display.x + box[0] * display.w,
    y: display.y + box[1] * display.h,
    w: Math.max(1, (box[2] - box[0]) * display.w),
    h: Math.max(1, (box[3] - box[1]) * display.h)
  };
}
function rectToBox(rect, display) {
  if (!(display.w > 0 && display.h > 0)) return [0, 0, 1, 1];
  return [
    (rect.x - display.x) / display.w,
    (rect.y - display.y) / display.h,
    (rect.x - display.x + rect.w) / display.w,
    (rect.y - display.y + rect.h) / display.h
  ];
}
function sourceRectOfBox(args) {
  const { box, naturalW, naturalH } = args;
  const nw = naturalW > 0 ? naturalW : 1;
  const nh = naturalH > 0 ? naturalH : 1;
  const x1 = Math.min(1, Math.max(0, box[0]));
  const y1 = Math.min(1, Math.max(0, box[1]));
  const x2 = Math.min(1, Math.max(0, box[2]));
  const y2 = Math.min(1, Math.max(0, box[3]));
  return {
    sx: x1 * nw,
    sy: y1 * nh,
    sw: Math.max(1, (x2 - x1) * nw),
    sh: Math.max(1, (y2 - y1) * nh)
  };
}
function lensSizeOf(zoom) {
  const z = Number.isFinite(zoom) && zoom >= MIN_ZOOM ? zoom : MIN_ZOOM;
  return Math.round(LENS_BASE * (z / DEFAULT_ZOOM));
}
function stepZoom(current, deltaY) {
  const next = current + (deltaY < 0 ? 0.5 : -0.5);
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 2) / 2));
}

// scripts/assert-text-lens.ts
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
{
  const d = imageDisplayRect({ containerW: 300, containerH: 200, naturalW: 3072, naturalH: 3072 });
  ok("A1 contain \u7559\u767D\u6362\u7B97\u6B63\u786E", d.w === 200 && d.h === 200 && d.x === 50 && d.y === 0, d);
  const d2 = imageDisplayRect({ containerW: 300, containerH: 300, naturalW: 3e3, naturalH: 1500 });
  ok("A2 \u5BBD\u56FE\u4E0A\u4E0B\u7559\u767D\u5C45\u4E2D", d2.w === 300 && d2.h === 150 && d2.y === 75, d2);
  const d3 = imageDisplayRect({ containerW: 300, containerH: 200, naturalW: 0, naturalH: 0 });
  ok("A3 \u5C3A\u5BF8\u672A\u77E5\u65F6\u6309\u586B\u6EE1\u5904\u7406", d3.w === 300 && d3.h === 200, d3);
  const d4 = imageDisplayRect({ containerW: 0, containerH: 0, naturalW: 100, naturalH: 100 });
  ok("A4 \u5BB9\u5668\u4E3A 0 \u65F6\u4E0D\u4EA7\u751F NaN", d4.w === 0 && d4.h === 0, d4);
  const r = boxToRect([0.2, 0.3, 0.4, 0.5], d);
  ok(
    "A5 box\u2192\u77E9\u5F62 \u542B\u7559\u767D\u8865\u507F",
    Math.abs(r.x - 90) < 0.01 && Math.abs(r.y - 60) < 0.01 && Math.abs(r.w - 40) < 0.01,
    r
  );
  const b = rectToBox(r, d);
  ok(
    "A6 rect\u2192box \u5F80\u8FD4\u4E00\u81F4",
    Math.abs(b[0] - 0.2) < 1e-3 && Math.abs(b[2] - 0.4) < 1e-3,
    b
  );
  const s = sourceRectOfBox({ box: [0.2, 0.3, 0.4, 0.5], naturalW: 3072, naturalH: 3072 });
  ok(
    "A7 \u6E90\u533A\u57DF = box \xD7 \u539F\u56FE\u50CF\u7D20",
    Math.abs(s.sx - 614.4) < 0.1 && Math.abs(s.sw - 614.4) < 0.1,
    s
  );
  const s2 = sourceRectOfBox({ box: [-0.5, -0.5, 1.5, 1.5], naturalW: 1e3, naturalH: 1e3 });
  ok("A8 \u8D8A\u754C box \u88AB\u5939\u53D6", s2.sx === 0 && s2.sy === 0 && s2.sw === 1e3 && s2.sh === 1e3, s2);
  ok("A9 4 \u500D\u65F6\u7A97 = \u57FA\u51C6\u5C3A\u5BF8", lensSizeOf(4) === 260, lensSizeOf(4));
  ok("A10 8 \u500D\u7A97\u662F 4 \u500D\u7684\u4E24\u500D", lensSizeOf(8) === lensSizeOf(4) * 2, { z8: lensSizeOf(8), z4: lensSizeOf(4) });
  ok("A11 \u9ED8\u8BA4 4 \u500D", DEFAULT_ZOOM === 4);
  ok("A12 \u4E0A\u6EDA +0.5", stepZoom(4, -1) === 4.5);
  ok("A13 \u4E0D\u8D85\u4E0A\u9650", stepZoom(MAX_ZOOM, -1) === MAX_ZOOM);
  ok("A14 \u4E0D\u8D85\u4E0B\u9650", stepZoom(MIN_ZOOM, 1) === MIN_ZOOM);
}
{
  const marquee = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
  ok("B1 \u6846\u53EF\u62D6\u52A8", /marqueeDragRef\.current = \{ sx: e\.clientX/.test(marquee));
  ok("B2 \u6846\u62D6\u52A8\u5939\u5728\u56FE\u7247\u663E\u793A\u533A\u5185", /Math\.min\(\s*Math\.max\(displayRect\.x/.test(marquee));
  ok("B3 \u62D6\u52A8\u540E\u5199\u56DE\u5F52\u4E00\u5316 box", /setDraftBox\(rectToBox/.test(marquee));
  ok("B4 \u6846\u4E0A\u6EDA\u8F6E\u8C03\u500D\u6570", /setLensZoom\(\(z\) => stepZoom/.test(marquee));
  ok("B5 \u6EDA\u8F6E\u4E0D\u5916\u4F20\uFF08\u5426\u5219\u7F29\u653E\u753B\u5E03\uFF09", /onWheel[\s\S]{0,140}stopPropagation/.test(marquee));
  ok("B6 \u963B\u6B62\u5361\u7247\u62D6\u52A8", /e\.stopPropagation\(\)/.test(marquee));
  ok("B7 \u62D6\u52A8\u7981\u6D4F\u89C8\u5668\u624B\u52BF", /touch-action: none/.test(read("src/styles/canvas-app.css")));
}
{
  const win = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
  ok("C1 \u7528 canvas \u7ED8\u5236", /<canvas/.test(win) && /getContext\("2d"\)/.test(win));
  ok("C2 drawImage \u6E90\u533A\u57DF\u94FA\u6EE1\u7A97\u53E3", /drawImage\(img, s\.sx, s\.sy, s\.sw, s\.sh, 0, 0, px, px\)/.test(win));
  ok("C3 \u9AD8\u6E05\u5E73\u6ED1\uFF08\u771F\u6B63\u8BA9\u6587\u5B57\u6E05\u695A\uFF09", /imageSmoothingQuality = "high"/.test(win));
  ok("C4 \u9002\u914D\u9AD8\u5206\u5C4F", /devicePixelRatio/.test(win));
  ok("C5 \u52A0\u8F7D\u72B6\u6001\u53EF\u89C1\uFF08\u4E0D\u80FD\u9759\u9ED8\u7A7A\u767D\uFF09", /加载中/.test(win) && /图片加载失败/.test(win));
  ok("C6 \u4E0D\u518D\u7528 aspect-ratio \u5B9A\u4F4D\u5C42", !/image-lens-anchor/.test(read("src/app/editor/business/nodes/ImageBizNode.tsx")));
}
{
  const img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
  const css = read("src/styles/canvas-app.css");
  ok("D1 \u73BB\u7483\u6846\u5728\u5361\u7247\u5185\u6E32\u67D3", /className="image-highlight-box"/.test(img));
  ok("D2 \u653E\u5927\u7A97\u4E5F\u6E32\u67D3", /<LensWindow/.test(img));
  ok("D3 \u7A97\u53E3\u7528 fixed \u5B9A\u4F4D\uFF08\u4E0D\u88AB\u5361\u7247\u88C1\u526A\uFF09", /\.lens-window\[[\s\S]{0,120}position: fixed/.test(css));
  ok("D4 \u6846\u662F\u73BB\u7483\u6001\u534A\u900F\u660E", /\.image-highlight-box\[[\s\S]{0,400}background: rgba/.test(css));
  ok("D5 \u6846\u4E0E\u7A97\u90FD\u5E26 data-v \u4F5C\u7528\u57DF\uFF08\u5426\u5219\u6837\u5F0F\u5931\u6548\uFF09", /\.\.\.V/.test(img) && /\.\.\.V/.test(read("src/app/editor/business/nodes/LensWindow.tsx")));
  ok("D6 \u955C\u5185\u4E0D\u542B AI \u6587\u5B57", !/aiText/.test(img));
}
{
  const win = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
  ok("E1 \u653E\u5927\u7A97\u7528 createPortal \u6302\u5230 body", /createPortal\(/.test(win) && /document\.body/.test(win));
  ok("E2 \u7A97\u7528 fixed \u5B9A\u4F4D", /\.lens-window\[[\s\S]{0,120}position: fixed/.test(read("src/styles/canvas-app.css")));
}
{
  const stage = strip(read("src/app/editor/EditorStage.tsx"));
  const table = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
  const highlightFn = stage.slice(stage.indexOf("const handleHighlightRid"));
  const highlightBody = highlightFn.slice(0, highlightFn.indexOf("}, [])") + 8);
  ok("F1 \u70B9\u884C\u4E0D\u5E73\u79FB\u753B\u5E03", !/setViewport/.test(highlightBody));
  ok("F2 \u70B9\u884C\u4ECD\u8BBE\u7F6E\u9AD8\u4EAE\uFF08\u653E\u5927\u955C\u6570\u636E\u6E90\u4E0D\u4E22\uFF09", /setHighlightedRid/.test(highlightBody));
  ok("F3 \u53CC\u51FB\u4E0D\u89E6\u53D1\u70B9\u884C\uFF08detail \u5224\u65AD\uFF09", /event\.detail > 1\) return;/.test(table));
}
{
  const table = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
  ok("G1 \u7F16\u8F91\u6846\u4E0D\u7528\u88F8 autoFocus\uFF08\u4F1A\u6EDA\u52A8\u753B\u5E03\uFF09", !/^\s+autoFocus\s*$/m.test(table));
  ok("G2 \u7F16\u8F91\u6846\u7528 preventScroll \u805A\u7126", /focus\(\{ preventScroll: true \}\)/.test(table));
}
{
  const table = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
  const pasteBlock = table.slice(table.indexOf("onPaste={(event) => {"));
  const pasteBody = pasteBlock.slice(0, 600);
  ok("H1 \u5BB9\u5668 onPaste \u5728\u7F16\u8F91\u6001\u653E\u884C\u7ED9\u6D4F\u89C8\u5668", /if \(editing\) return;/.test(pasteBody));
  ok(
    "H2 \u653E\u884C\u5224\u65AD\u5728 preventDefault \u4E4B\u524D",
    pasteBody.indexOf("if (editing) return;") < pasteBody.indexOf("event.preventDefault()")
  );
  ok("H3 \u975E\u7F16\u8F91\u6001\u4ECD\u8D70\u6574\u683C\u7C98\u8D34\uFF08\u539F\u8BBE\u8BA1\u4E0D\u4E22\uFF09", /applyPastedText\(text\)/.test(pasteBody));
}
console.log(`[\u7535\u5546\u653E\u5927\u955C] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
