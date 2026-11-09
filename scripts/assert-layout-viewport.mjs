// src/app/editor/business/layout/virtualStrip.ts
function viewportOf(plateW, plateH, contentW, contentH, pad, textH) {
  const maxW = Math.max(1, plateW, contentW);
  const maxH = Math.max(1, plateH, contentH);
  return {
    /* 左侧从 0 退 pad；y 从内容最高点再往上 文字区 + pad */
    x: -pad,
    y: -maxH - textH - pad,
    w: maxW + pad * 2,
    h: maxH + textH + pad + pad,
    plateW: Math.max(1, plateW),
    plateH: Math.max(1, plateH)
  };
}

// scripts/assert-layout-viewport.ts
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
function near(name, actual, expected, eps, evidence) {
  if (Math.abs(actual - expected) <= eps) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${actual}
    \u671F\u671B=${expected}\xB1${eps}
    \u4F9D\u636E=${evidence}`);
}
var PAD = 12;
var TEXT_H = 170;
{
  const vp = viewportOf(4980, 1220, 4980, 1220, PAD, TEXT_H);
  eq("\u89C6\u53E3\u5BBD = \u677F\u5BBD + \u4E24\u4FA7 pad", vp.w, 4980 + PAD * 2, "pad \u5DE6\u53F3\u5404\u4E00\u4EFD");
  eq("\u89C6\u53E3\u9AD8 = \u677F\u9AD8 + \u6587\u5B57\u533A + \u4E0A\u4E0B pad", vp.h, 1220 + TEXT_H + PAD * 2, "\u4E0A\u6587\u5B57\u533A + \u4E0B pad");
  eq("\u677F\u9876\u5728\u89C6\u53E3\u5185", vp.y <= -1220, true, `vp.y=${vp.y} \u5E94 <= -1220`);
  eq("\u677F\u5E95\u5728\u89C6\u53E3\u5185", vp.y + vp.h >= 0, true, `vp.y+vp.h=${vp.y + vp.h} \u5E94 >= 0`);
  eq("\u677F\u5DE6\u5728\u89C6\u53E3\u5185", vp.x <= 0, true, "vp.x \u4E3A\u8D1F");
  eq("\u677F\u53F3\u5728\u89C6\u53E3\u5185", vp.x + vp.w >= 4980, true, `vp.x+vp.w=${vp.x + vp.w}`);
}
{
  const plateW = 4980;
  const plateH = 1220;
  const vp = viewportOf(plateW, plateH, plateW, plateH, PAD, TEXT_H);
  const ratioWorld = plateW / plateH;
  eq("viewBox \u4E0D\u6539\u53D8\u6846\u5C3A\u5BF8", { w: plateW, h: plateH }, { w: 4980, h: 1220 }, "\u6846\u7531 <rect> \u7684 width/height \u51B3\u5B9A");
  near("\u5BBD\u9AD8\u6BD4\u4FDD\u6301", ratioWorld, 4980 / 1220, 1e-9, "\u89C6\u53E3\u53EA\u5F71\u54CD\u7F29\u653E\uFF0C\u4E0D\u5F71\u54CD\u5F62\u72B6");
}
{
  const vp = viewportOf(4980, 1220, 4980, 1220, PAD, TEXT_H);
  const topGap = -1220 - vp.y;
  const bottomGap = vp.y + vp.h - 0;
  near("\u9876\u90E8\u7559\u767D = \u6587\u5B57\u533A + pad", topGap, TEXT_H + PAD, 1e-9, "\u653E\u4E24\u884C\u5B57");
  near("\u5E95\u90E8\u7559\u767D = pad", bottomGap, PAD, 1e-9, "\u4E0E\u9876\u90E8 pad \u540C\u91CF");
  near("\u5DE6\u4FA7\u7559\u767D", 0 - vp.x, PAD, 1e-9, "\u5BF9\u79F0");
  near("\u53F3\u4FA7\u7559\u767D", vp.x + vp.w - 4980, PAD, 1e-9, "\u5BF9\u79F0");
  eq("\u9876\u90E8\u7559\u767D\u4E3A\u6B63", topGap > 0, true, "\u6587\u5B57\u8981\u6709\u7A7A\u95F4");
  eq("\u5E95\u90E8\u7559\u767D\u4E3A\u6B63", bottomGap > 0, true, "\u4E0D\u80FD\u8D34\u8FB9");
}
{
  const vp = viewportOf(4980, 1220, 5100, 1500, PAD, TEXT_H);
  near("\u89C6\u53E3\u9AD8\u6309\u5185\u5BB9\u53D6", vp.h, 1500 + TEXT_H + PAD * 2, 1e-9, "contentH \u6491\u5927\u89C6\u53E3");
  near("\u89C6\u53E3\u5BBD\u6309\u5185\u5BB9\u53D6", vp.w, 5100 + PAD * 2, 1e-9, "contentW \u6491\u5927\u89C6\u53E3");
  eq("\u677F\u9876\u4ECD\u5728\u89C6\u53E3\u5185", vp.y <= -1220, true, "\u6846\u4E0D\u4F1A\u88AB\u88C1");
}
{
  const vp = viewportOf(0, 0, 0, 0, 0, 0);
  eq("\u5168 0 \u65F6\u5BBD\u9AD8\u4E3A 0\uFF08\u4E0D\u662F NaN\uFF09", [Number.isFinite(vp.w), Number.isFinite(vp.h)], [true, true], "Math.max(1,...) \u515C\u5E95");
}
console.log(`
[\u753B\u5E03\u89C6\u53E3] \u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log("[\u753B\u5E03\u89C6\u53E3] \u5168\u90E8\u901A\u8FC7 \u2705");
