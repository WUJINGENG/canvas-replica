// scripts/assert-lens-gate.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/nodes/lensGeometry.ts
var MIN_ZOOM = 2;
var MAX_ZOOM = 8;
var DEFAULT_ZOOM = 4;
function stepZoom(current, deltaY) {
  const next = current + (deltaY < 0 ? 0.5 : -0.5);
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 2) / 2));
}
function normalizeZoom(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_ZOOM;
  const snapped = Math.round(n * 2) / 2;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, snapped));
}
function zoomToStore(zoom) {
  return normalizeZoom(zoom).toFixed(1);
}

// scripts/assert-lens-gate.ts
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
var img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
var lens = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
var css = read("src/styles/canvas-app.css");
{
  ok("A1 \u2605\u95E8 = \u6709\u9009\u4E2D\u884C\uFF08\u590D\u7528\u65E2\u6709 highlightedRid\uFF0C\u4E0D\u65B0\u9020\u72B6\u6001\uFF09", /const inReviewMode = !!doc\.highlightedRid/.test(img));
  ok("A2 \u2605\u95E8\u5916\u4E0D\u753B\u6846", /\{inReviewMode && marqueeRect\.w > 0 \?/.test(img), "\u7528\u6237\u2460\uFF1A\u4E0D\u5728\u6838\u5BF9\u5C31\u4E0D\u8BE5\u51FA\u73B0");
  ok("A3 \u2605\u95E8\u5916 activeBox \u4E3A null", (() => {
    const m = img.match(/const activeBox = useMemo[\s\S]*?\}, \[[^\]]*\]\);/);
    return !!m && /if \(!inReviewMode\) return null/.test(m[0]);
  })());
  ok("A4 \u2605\u95E8\u5916\u60AC\u505C\u4E0D\u54CD\u5E94\uFF08\u4E0D\u5199 hoverAt\uFF09", /if \(!inReviewMode\) return; \/\/ 门外：毫无反应/.test(img));
  ok("A5 \u2605\u95E8\u5916\u70B9\u51FB\u4E0D\u54CD\u5E94", (() => {
    const m = img.match(/const onWrapClick = useCallback[\s\S]*?\n\s*\),/);
    return !!m && m[0].length > 100 && /if \(!inReviewMode\) return;/.test(m[0]);
  })());
}
{
  ok("B1 \u6709 lensOpen \u5F00\u5173\uFF08\u95E8\u5185\u7684\u72EC\u7ACB\u5F00\u5408\uFF09", /const \[lensOpen, setLensOpen\] = useState/.test(img));
  ok("B2 \u7A97\u663E\u793A\u6761\u4EF6 = \u95E8\u5185 + \u5F00\u5173\u6253\u5F00", /\{lensOpen && activeBox && winPos \?/.test(img));
  ok("B3 \u6709 closeLens\uFF08\u5173\u7A97\u7684\u552F\u4E00\u5165\u53E3\uFF09", /const closeLens = useCallback/.test(img));
  ok("B4 \u2605closeLens \u4E0D\u6E05\u9009\u4E2D\u884C\uFF08\u7528\u6237\u5B9A\u4E59\uFF09", (() => {
    const m = img.match(/const closeLens = useCallback\([\s\S]*?\}, \[\]\);/);
    return !!m && !/highlightRid/.test(m[0]) && !/highlightedRid/.test(m[0]);
  })(), "\u65E7\u4EE3\u7801 toggle \u4F1A\u628A\u9009\u4E2D\u884C\u4E00\u8D77\u6E05\u6389 \u2014\u2014 \u7528\u6237\u660E\u786E\u5426\u51B3");
  ok("B5 onClose \u7ED1\u7684\u662F closeLens\uFF08\u4E0D\u662F\u5185\u8054\u7684 highlightRid\uFF09", /onClose=\{closeLens\}/.test(img));
  ok("B6 \u2605\u6574\u4E2A\u6587\u4EF6\u4E0D\u518D\u7528 highlightRid \u505A\u5173\u7A97", !/doc\.highlightRid\?\.\(doc\.highlightedRid/.test(img));
}
{
  ok("C1 \u6846\u8DDF\u968F\u4ECD\u5728\uFF08onWrapMove \u5199 hoverAt\uFF09", /setHoverAt\(at\)/.test(img));
  ok("C2 \u2605\u9489\u4F4F\u4ECD\u5728\uFF08\u7528\u6237\u660E\u786E\u8981\u6C42\u4FDD\u7559\uFF09", /const \[pinnedAt, setPinnedAt\]/.test(img));
  ok("C3 \u62D6\u6846\u5FAE\u8C03\u4ECD\u5728", /const onMarqueeDown = useCallback/.test(img) && /setDraftBox\(/.test(img));
  ok("C4 \u70B9\u51FB\u56FE\u7247\u53EF\u9489\u4F4F/\u89E3\u9664", /if \(pinnedAt\) \{[\s\S]{0,140}setPinnedAt\(null\)/.test(img));
}
{
  ok("D1 \u2605\u8FDB\u5165\u6838\u5BF9\u6A21\u5F0F\u81EA\u52A8\u5F00\u7A97", /if \(inReviewMode && !prevInReviewRef\.current\) \{[\s\S]{0,90}setLensOpen\(true\)/.test(img));
  ok("D2 \u2605\u9000\u51FA\u6838\u5BF9\u6A21\u5F0F\u5168\u90E8\u6E05\u7A7A", /if \(!inReviewMode && prevInReviewRef\.current\) \{[\s\S]{0,300}setPinnedAt\(null\)/.test(img));
  ok("D3 \u2605\u5173\u7A97\u540E\u70B9\u56FE\u7247\u80FD\u91CD\u5F00", /if \(!lensOpen\) \{[\s\S]{0,90}setLensOpen\(true\)/.test(img));
  ok("D4 \u9000\u51FA\u65F6\u6E05 lastHoverRef\uFF08\u4E0D\u5E26\u5230\u4E0B\u6B21\uFF09", /lastHoverRef\.current = null;[\s\S]{0,40}prevInReviewRef\.current = inReviewMode/.test(img) || /prevInReviewRef[\s\S]{0,400}lastHoverRef\.current = null/.test(img));
}
{
  ok("E1 \u2605\u6EDA\u8F6E\u7ED1\u5728\u7A97\u4E0A\uFF08\u539F\u6765\u7ED1\u5728 130px \u7684\u6846\u4E0A\uFF0C\u96BE\u7784\u51C6\uFF09", /onWheel=\{[^}]*onZoomStep\?\.\(e\.deltaY\)/.test(lens));
  ok("E2 \u6EDA\u8F6E\u6709 stopPropagation\uFF08\u5426\u5219\u7F29\u653E\u6574\u4E2A\u753B\u5E03\uFF09", /onWheel=\{\(e\) => \{\s*e\.stopPropagation\(\)/.test(lens));
  ok("E3 \u2605\u6709 \u2212 / \uFF0B \u6309\u94AE\uFF08\u4E0D\u7528\u6EDA\u8F6E\u4E5F\u80FD\u8C03\uFF09", /aria-label="缩小"/.test(lens) && /aria-label="放大"/.test(lens));
  ok("E4 \u2605\u6709\u300C\u6EDA\u8F6E\u7F29\u653E\u300D\u6587\u5B57\u63D0\u793A\uFF08\u89E3\u51B3'\u4E0D\u77E5\u9053\u600E\u4E48\u529E'\uFF09", /滚轮缩放/.test(lens));
  ok("E5 \u7A97\u81EA\u5DF1\u4E0D\u77E5\u9053 MIN/MAX\uFF08\u8FB9\u754C\u53EA\u5728 lensGeometry \u4E00\u5904\uFF09", !/MIN_ZOOM|MAX_ZOOM/.test(lens));
  ok("E6 \u2605\u500D\u6570\u8BFB\u5B58\u50A8\uFF08\u5168\u753B\u5E03\u5171\u7528\uFF09", /normalizeZoom\(readStore\(LENS_ZOOM_KEY\)\)/.test(img));
  ok("E7 \u2605\u500D\u6570\u5199\u5B58\u50A8\uFF08\u552F\u4E00\u5199\u5165\u53E3 setLensZoom\uFF09", /writeStore\(LENS_ZOOM_KEY, zoomToStore\(next\)\)/.test(img));
  ok("E8 \u2605\u8D70 platform/storage\uFF08\u753B\u5E03\u5C42\u4E0D\u76F4\u63A5\u78B0 localStorage\uFF09", /from "\.\.\/\.\.\/\.\.\/platform\/storage"/.test(img) && !/localStorage/.test(img));
  ok("E9 normalizeZoom \u810F\u6570\u636E\u56DE\u843D\u9ED8\u8BA4", normalizeZoom("abc") === DEFAULT_ZOOM, normalizeZoom("abc"));
  ok("E10 normalizeZoom \u5939\u5728\u8303\u56F4\u5185", normalizeZoom(99) === MAX_ZOOM && normalizeZoom(0) === MIN_ZOOM);
  ok("E11 normalizeZoom \u5BF9\u9F50 0.5 \u523B\u5EA6", normalizeZoom(4.3) === 4.5, normalizeZoom(4.3));
  ok("E12 zoomToStore \u56FA\u5B9A\u4E00\u4F4D\u5C0F\u6570", zoomToStore(4) === "4.0", zoomToStore(4));
  ok("E13 stepZoom \u4E0A\u9650\u4E0D\u6EA2\u51FA", stepZoom(MAX_ZOOM, -1) === MAX_ZOOM);
  ok("E14 stepZoom \u4E0B\u9650\u4E0D\u6EA2\u51FA", stepZoom(MIN_ZOOM, 1) === MIN_ZOOM);
  ok("E15 \u5355\u4E00\u80F6\u56CA\uFF08.lens-window-zoom \u627F\u8F7D \u2212 4.0\xD7 \uFF0B\uFF09", /\.lens-window-zoom\[data-v-11564ed9\]/.test(css));
  ok("E16 \u2605\u5220\u6389\u4E86\u81EA\u9020\u7684 zoom \u5DE5\u5177\u6761\u6837\u5F0F", !/\.lens-window-zoombar/.test(css) && !/\.lens-window-zoombtn/.test(css));
  ok("E17 \u2605\u6309\u94AE\u65E0\u767D\u5E95\u65B9\u5757\uFF08\u6CBF\u7528\u65E2\u6709\u6D6E\u5C42\u8BED\u8A00\uFF09", /\.lens-zoom-btn\[data-v-11564ed9\] \{[\s\S]{0,200}background: transparent/.test(css));
  ok("E18 \u2605\u6309\u94AE\u663E\u5F0F\u6E05\u6389\u6D4F\u89C8\u5668\u9ED8\u8BA4\u5916\u89C2\uFF08\u5426\u5219\u767D\u5E95\u65B9\u5757\uFF09", /\.lens-zoom-btn\[data-v-11564ed9\] \{[\s\S]{0,400}appearance: none/.test(css));
  ok("E19 \u2605\u4E0E\u5173\u95ED\u952E\u540C\u4E00\u5957\u5E95\u8272\uFF08\u56FE\u7247\u6D6E\u5C42\u60EF\u4F8B\uFF09", /\.lens-window-zoom\[data-v-11564ed9\] \{[\s\S]{0,400}background: rgba\(0, 0, 0, 0\.5\)/.test(css) && /\.lens-window-close\[data-v-11564ed9\] \{[\s\S]{0,300}background: rgba\(0, 0, 0, 0\.5\)/.test(css));
  ok("E20 \u2605\u80F6\u56CA\u53EA\u6709\u4E00\u5904\u5B9A\u4E49\uFF08\u9632\u91CD\u590D\u8986\u76D6\uFF09", (css.match(/\.lens-window-zoom\[data-v-11564ed9\] \{/g) ?? []).length === 1);
  const lensSrc = read("src/app/editor/business/nodes/LensWindow.tsx");
  const scopeMissing = [];
  {
    const lines = lensSrc.split("\n");
    let inTag = false;
    let name = "";
    let start = 0;
    let hasV = false;
    let cls = "";
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!inTag) {
        const m = line.match(/<(button|span|div|canvas)\b/);
        if (m) {
          inTag = true;
          name = m[1];
          start = i + 1;
          hasV = false;
          cls = "";
        }
      }
      if (!inTag) continue;
      if (/\.\.\.V/.test(line)) hasV = true;
      if (!cls) {
        const c = line.match(/className=\{[^}]*"([^"]+)"/) ?? line.match(/className="([^"]+)"/);
        if (c) cls = c[1];
      }
      if (/(^|[^-=])>(?!>)/.test(line)) {
        if (!hasV) scopeMissing.push("L" + start + " <" + name + " class=" + cls + ">");
        inTag = false;
      }
    }
  }
  ok("E21 \u2605\u2605\u6BCF\u4E2A\u5E26\u7C7B\u540D\u7684\u5143\u7D20\u90FD\u6709 {...V}\uFF08\u6F0F\u4E86 = scoped CSS \u9759\u9ED8\u5931\u6548\uFF09", scopeMissing.length === 0, scopeMissing);
  ok("E22 \u2605\u7F29\u653E\u6309\u94AE\u6709 {...V}\uFF08DOM \u5B9E\u6D4B\u8FC7\u7684\u90A3\u4E24\u4E2A\uFF09", /className="lens-zoom-btn"/.test(lensSrc) && /\.\.\.V/.test(lensSrc));
  ok("E23 \u2605\u6309\u94AE\u7528 SVG \u56FE\u6807\uFF08\u4E0D\u662F\u6587\u5B57\u5B57\u7B26\uFF09", /viewBox="0 0 16 16"/.test(lensSrc));
  ok("E24 \u2605\u6309\u94AE JSX \u91CC\u4E0D\u518D\u6709 \u2212/\uFF0B \u5B57\u7B26\uFF08\u53EA\u5728\u6CE8\u91CA/title \u91CC\uFF09", !/>\s*[−＋]\s*</.test(lensSrc));
  ok("E25 \u2605\u6309\u94AE grid \u5C45\u4E2D\uFF08\u9879\u76EE\u65E2\u6709\u56FE\u6807\u6309\u94AE\u505A\u6CD5\uFF09", /\.lens-zoom-btn\[data-v-11564ed9\] \{[\s\S]{0,400}place-items: center/.test(css), "\u6284 .contour-icon-btn\uFF1A\u4E0D\u9760 baseline");
  ok("E26 \u2605SVG \u6709\u56FA\u5B9A\u5C3A\u5BF8\uFF0816\xD716\uFF0C\u540C .contour-icon-btn svg\uFF09", /\.lens-zoom-btn\[data-v-11564ed9\] svg \{[\s\S]{0,120}width: 16px/.test(css));
  ok("E27 \u2605\u51CF\u53F7\u6A2A\u7EBF\u51E0\u4F55\u5C45\u4E2D\uFF087.25 + 1.5/2 = 8\uFF09", /y="7\.25" width="10" height="1\.5"/.test(lensSrc));
  ok("E28 \u2605\u52A0\u53F7\u7AD6\u7EBF\u51E0\u4F55\u5C45\u4E2D\uFF08x=7.25 w=1.5 \u2192 \u4E2D\u5FC3 8\uFF09", /x="7\.25" y="3" width="1\.5" height="10"/.test(lensSrc));
}
console.log(`[\u6838\u5BF9\u6A21\u5F0F\u95E8] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
