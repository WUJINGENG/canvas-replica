// src/app/editor/business/layout/virtualStrip.ts
var SHEET_GAP_MM = 100;
function buildVirtualStrip(placements, mode, binLength, binWidth, edge, sheetCount) {
  const plateW = Math.max(1, binLength);
  const plateH = Math.max(1, binWidth);
  const e = Math.max(0, edge);
  const isSheets = mode === "sheets";
  const usedMaxBin = placements.length ? Math.max(...placements.map((p) => p.bin)) : 0;
  const count = Math.max(1, sheetCount, usedMaxBin + 1);
  const plates = Array.from({ length: count }, (_, i) => ({
    index: i,
    x: isSheets ? i * (plateW + SHEET_GAP_MM) : i * plateW,
    w: plateW,
    h: plateH
  }));
  const items = placements.map((p) => {
    const plate = plates[Math.min(Math.max(0, p.bin), plates.length - 1)];
    return {
      rid: p.rid,
      copyIndex: p.copyIndex,
      x: isSheets ? p.x + plate.x + e : p.x + e,
      y: p.y + e,
      angle: p.angle
    };
  });
  const platesRight = count * plateW + (isSheets ? (count - 1) * SHEET_GAP_MM : 0);
  const itemsRight = items.length ? Math.max(...items.map((it) => it.x)) : 0;
  const stripWidth = Math.max(platesRight, itemsRight) + e;
  const itemsTop = items.length ? Math.max(...items.map((it) => it.y)) : 0;
  const stripHeight = Math.max(plateH + 2 * e, itemsTop + e);
  return { stripWidth, stripHeight, plates, items };
}

// scripts/assert-layout-strip.ts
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
function pl(bin, x, y, angle = 0, rid = "r1", copyIndex = 0) {
  return { rid, copyIndex, x, y, angle, bin };
}
var BIN_L = 2e3;
var BIN_W = 1e3;
var EDGE = 5;
eq("SHEET_GAP_MM = 100", SHEET_GAP_MM, 100, "solver.worker.ts:52 \u539F\u6587\u503C");
{
  const strip = buildVirtualStrip([pl(0, 0, 0), pl(1, 2e3 + 10, 20)], "strip", BIN_L, BIN_W, EDGE, 2);
  eq("\u6761\u5E26 x +edge", strip.items[0].x, 0 + EDGE, "solver.worker.ts:276 x + e");
  eq("\u6761\u5E26 y +edge", strip.items[0].y, 0 + EDGE, "solver.worker.ts:277 y + e");
  eq(
    "\u6761\u5E26\u677F\u8D77\u70B9\u8FDE\u7EED\uFF08\u65E0\u95F4\u9699\uFF09",
    strip.plates.map((p) => p.x),
    [0, BIN_L],
    "sparrowNativeService.js:460 sheetIndex=floor(cx/binLength) \u2192 \u677F\u662F\u5207\u5206\u4E0D\u662F\u5E76\u6392"
  );
  near("\u6761\u5E26\u603B\u957F = \u677F\u6570\xD7\u677F\u5BBD", strip.stripWidth, 2 * BIN_L + EDGE, 1e-6, "\u677F\u8986\u76D6\u8303\u56F4 + edge");
}
{
  const strip = buildVirtualStrip([pl(0, 10, 20), pl(1, 30, 40)], "sheets", BIN_L, BIN_W, EDGE, 2);
  const gap = SHEET_GAP_MM;
  near("\u677F\u6750\u7B2C0\u5F20 x", strip.items[0].x, 10 + 0 + EDGE, 1e-6, "solver.worker.ts:231 \u677F\u8D77\u70B9+\u6BB5\u5185\u504F\u79FB+edge");
  near("\u677F\u6750\u7B2C0\u5F20 y", strip.items[0].y, 20 + EDGE, 1e-6, "solver.worker.ts:232 y \u53EA\u52A0 edge");
  near("\u677F\u6750\u7B2C1\u5F20 x", strip.items[1].x, 30 + (BIN_L + gap) + EDGE, 1e-6, "\u677F 1 \u8D77\u70B9 = \u677F\u5BBD+\u95F4\u9699");
  near(
    "\u677F\u6750\u7B2C1\u5F20 y\uFF08\u4E0D\u52A0\u677F\u4F4D\u79FB\uFF09",
    strip.items[1].y,
    40 + EDGE,
    1e-6,
    "solver.worker.ts:218 \u539F\u6587\u300Cy \u4E0D\u52A0\u4F4D\u79FB\uFF08\u8BC1\u636E\uFF1A\u5B98\u65B9 refY \u4E0D\u53C2\u4E0E\u96F6\u4EF6\u5B9A\u4F4D\uFF09\u300D"
  );
  eq(
    "\u677F\u6CBF X \u5E76\u6392",
    strip.plates.map((p) => p.x),
    [0, BIN_L + gap],
    "\u7528\u6237\u53E3\u5F84 2026-11-09\uFF1AX \u6A2A\u5411\u6392\u5F00\uFF0C\u4E0D\u8981\u4E0A\u4E0B\u63A5\u4E00\u8D77"
  );
  near(
    "\u677F\u6750\u603B\u957F = 2*\u677F\u5BBD + 1*\u95F4\u9699",
    strip.stripWidth,
    2 * BIN_L + gap + EDGE,
    1e-6,
    "\u677F\u8986\u76D6\u8303\u56F4\uFF08\u542B\u95F4\u9699\uFF09+ edge"
  );
  near("\u677F\u6750\u603B\u9AD8 = \u677F\u5BBD\u65B9\u5411\u5C3A\u5BF8", strip.stripHeight, BIN_W + 2 * EDGE, 1e-6, "\u591A\u5F20\u677F\u4E0D\u53E0\u9AD8");
}
{
  const strip = buildVirtualStrip([pl(0, 0, 0), pl(1, 3e3, 0)], "sheets", BIN_L, BIN_W, EDGE, 2);
  near(
    "\u603B\u957F\u8986\u76D6\u6700\u53F3\u96F6\u4EF6",
    strip.stripWidth,
    3e3 + (BIN_L + SHEET_GAP_MM) + EDGE + EDGE,
    1e-6,
    "solver.worker.ts:246-250 maxRight \u5FC5\u987B\u8986\u76D6\u5B9E\u9645\u6446\u4F4D"
  );
}
{
  const s1 = buildVirtualStrip([], "strip", BIN_L, BIN_W, EDGE, 0);
  eq("\u7A7A\u6446\u653E\u4E5F\u6709 1 \u5F20\u677F", s1.plates.length, 1, "Math.max(1, ...)");
  const s2 = buildVirtualStrip([pl(3, 0, 0)], "sheets", BIN_L, BIN_W, EDGE, 1);
  eq("\u677F\u53F7 3 \u2192 \u81F3\u5C11 4 \u5F20\u677F", s2.plates.length, 4, "usedMaxBin+1\uFF0C\u5426\u5219\u96F6\u4EF6\u4F1A\u753B\u5230\u677F\u5916");
}
{
  const strip = buildVirtualStrip([pl(0, 0, 0)], "strip", BIN_L, BIN_W, 0, 1);
  eq("edge=0 \u65F6 x \u4E0D\u504F\u79FB", strip.items[0].x, 0, "offsetSolution \u91CC e=0");
  near("edge=0 \u65F6\u603B\u957F = \u677F\u5BBD", strip.stripWidth, BIN_L, 1e-6, "\u65E0\u989D\u5916\u8FB9\u8DDD");
}
{
  const strip = buildVirtualStrip([pl(0, 0, 0, 90)], "strip", BIN_L, BIN_W, EDGE, 1);
  eq("\u89D2\u5EA6\u539F\u6837\uFF0890 \u5EA6\u4E0D\u6362\u7B97\uFF09", strip.items[0].angle, 90, "sparrowNativeService.js:448/452");
}
console.log(`
[\u865A\u62DF\u6761\u5E26] \u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log("[\u865A\u62DF\u6761\u5E26] \u5168\u90E8\u901A\u8FC7 \u2705");
