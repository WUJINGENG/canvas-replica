// src/app/editor/business/layout/virtualStrip.ts
var SHEET_GAP_MM = 100;
function outlinePathOf(points) {
  const stride = Math.max(1, Math.floor(points.length / 800));
  let d = "";
  for (let i = 0; i < points.length; i += stride) {
    const q = points[i];
    d += (d ? "L" : "M") + q[0].toFixed(2) + "," + (-q[1]).toFixed(2);
  }
  return d ? d + "Z" : "";
}
function normalizePolygonToOrigin(points) {
  if (!points.length) return [];
  let minX = Infinity;
  let minY = Infinity;
  for (const [x, y] of points) {
    if (Number.isFinite(x) && x < minX) minX = x;
    if (Number.isFinite(y) && y < minY) minY = y;
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return [];
  return points.map(([x, y]) => [x - minX, y - minY]);
}
function buildVirtualStrip(placements, mode, plateL, plateW, edge, sheetCount, perContainerW, offsets) {
  const L = Math.max(1, plateL);
  const W = Math.max(1, plateW);
  const e = Math.max(0, edge);
  const isSheets = mode === "sheets";
  const usedMaxBin = placements.length ? Math.max(...placements.map((p) => p.bin)) : 0;
  const count = Math.max(1, sheetCount, usedMaxBin + 1);
  const g = SHEET_GAP_MM;
  const srcW = (i) => {
    const w = perContainerW?.[i];
    return Number.isFinite(Number(w)) && Number(w) > 0 ? Number(w) : L;
  };
  const offs = isSheets ? Array.isArray(offsets) && offsets.length === count && offsets.every((v) => Number.isFinite(Number(v))) ? offsets.map(Number) : Array.from({ length: count }, (_, i) => i * (srcW(i) + g)) : [0];
  const plates = isSheets ? Array.from({ length: count }, (_, i) => ({ index: i, x: offs[i], w: srcW(i), h: W })) : [{ index: 0, x: 0, w: L, h: W }];
  const out = placements.map((p) => {
    const plateX = isSheets ? offs[Math.min(Math.max(0, p.bin), offs.length - 1)] : 0;
    return {
      ...p,
      xMm: p.xMm + plateX + e,
      yMm: p.yMm + e
    };
  });
  const width = isSheets ? Math.max(1, ...plates.map((p) => p.x + p.w), (count - 1) * (L + g) + L) : L;
  return { placements: out, plates, width, height: W, offsets: offs };
}
function platesUsedMm(placements, plates) {
  const out = plates.map(() => 0);
  for (const p of placements) {
    const i = Math.min(Math.max(0, p.bin), plates.length - 1);
    const right = p.xMm - plates[i].x;
    if (right > out[i]) out[i] = right;
  }
  return out.map((v) => Math.round(v * 100) / 100);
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
var mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5]
];
var apply = (m, p) => [
  m[0] * p[0] + m[2] * p[1] + m[4],
  m[1] * p[0] + m[3] * p[1] + m[5]
];
var T = (x, y) => [1, 0, 0, 1, x, y];
var R = (deg) => {
  const r = deg * Math.PI / 180;
  return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
};
var S = (sx, sy) => [sx, 0, 0, sy, 0, 0];
var canvasMatrix = (xMm, yMm, angleDeg) => mul(mul(T(xMm, -yMm), R(-angleDeg)), S(1, -1));
var modelMatrix = (xMm, yMm, angleDeg) => mul(T(xMm, yMm), R(angleDeg));
{
  const pts = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10]
  ];
  const xMm = 50;
  const yMm = 20;
  const angle = 90;
  const cm = canvasMatrix(xMm, yMm, angle);
  const mm = modelMatrix(xMm, yMm, angle);
  for (const p of pts) {
    const svgPt = apply(cm, p);
    const mmPt = apply(mm, p);
    near(`SVG x == mm x\uFF08\u70B9 ${p}\uFF09`, svgPt[0], mmPt[0], 1e-9, "Workspace.tsx:205 vs validate.ts:5-8");
    near(`SVG y == \u2212mm y\uFF08\u70B9 ${p}\uFF09`, svgPt[1], -mmPt[1], 1e-9, "Workspace.tsx:317-319\u300C\u96F6\u4EF6\u843D\u5728 y \u2208 [-W,0]\u300D");
  }
  const corner1 = apply(cm, [10, 0]);
  near("\u624B\u7B97\uFF1A\u89D2 (10,0) \u2192 SVG x = 50", corner1[0], 50, 1e-9, "R(90)\xB7(10,0)=(0,10)\uFF0C+t=(50,30)");
  near("\u624B\u7B97\uFF1A\u89D2 (10,0) \u2192 SVG y = \u221230", corner1[1], -30, 1e-9, "\u540C\u4E0A\uFF0Cy \u53D6\u8D1F");
  const corner2 = apply(cm, [0, 10]);
  near("\u624B\u7B97\uFF1A\u89D2 (0,10) \u2192 SVG x = 40", corner2[0], 40, 1e-9, "R(90)\xB7(0,10)=(\u221210,0)\uFF0C+t=(40,20)");
  near("\u624B\u7B97\uFF1A\u89D2 (0,10) \u2192 SVG y = \u221220", corner2[1], -20, 1e-9, "\u540C\u4E0A\uFF0Cy \u53D6\u8D1F");
}
{
  const cm = canvasMatrix(30, 40, 0);
  const p = apply(cm, [10, 5]);
  near("0\xB0\uFF1ASVG x = xMm + px", p[0], 40, 1e-9, "\u65E0\u65CB\u8F6C\u65F6\u76F4\u63A5\u5E73\u79FB");
  near("0\xB0\uFF1ASVG y = \u2212(yMm + py)", p[1], -45, 1e-9, "y \u53D6\u8D1F");
}
eq("SHEET_GAP_MM = 100", SHEET_GAP_MM, 100, "solver.worker.ts:52 \u539F\u6587\u503C");
{
  const pl = (bin, x, y) => ({
    rid: "r1",
    copyIndex: 0,
    xMm: x,
    yMm: y,
    angleDeg: 0,
    bin
  });
  const strip = buildVirtualStrip([pl(0, 10, 20)], "strip", 2e3, 1e3, 5, 1);
  near("\u6761\u5E26 x + edge", strip.placements[0].xMm, 15, 1e-9, "solver.worker.ts:717 offsetSolution");
  near("\u6761\u5E26 y + edge", strip.placements[0].yMm, 25, 1e-9, "\u540C\u4E0A\uFF08x/y \u90FD\u52A0\uFF09");
  eq("\u6761\u5E26\u53EA 1 \u4E2A\u6846", strip.plates.length, 1, "Workspace.tsx:396-399 \u6761\u5E26\u53EA\u753B 1 \u4E2A\u7EFF\u6846");
  near("\u6761\u5E26\u6846\u5BBD = \u6750\u6599\u957F\u5EA6", strip.plates[0].w, 2e3, 1e-9, "\u7EFF\u6846\u6309\u7528\u6237\u586B\u7684\u6750\u6599\u957F\u5EA6\u753B");
}
{
  const pl = (bin, x, y) => ({
    rid: "r1",
    copyIndex: 0,
    xMm: x,
    yMm: y,
    angleDeg: 0,
    bin
  });
  const strip = buildVirtualStrip([pl(0, 10, 20), pl(1, 30, 40)], "sheets", 2e3, 1e3, 5, 2);
  near("\u677F\u6750\u7B2C0\u5F20 x", strip.placements[0].xMm, 10 + 0 + 5, 1e-9, "\u677F\u8D77\u70B90 + edge");
  near("\u677F\u6750\u7B2C0\u5F20 y", strip.placements[0].yMm, 20 + 5, 1e-9, "y \u53EA\u52A0 edge");
  near(
    "\u677F\u6750\u7B2C1\u5F20 x",
    strip.placements[1].xMm,
    30 + (2e3 + 100) + 5,
    1e-9,
    "solver.worker.ts:221 `i*(plateL+gap)`"
  );
  near(
    "\u677F\u6750\u7B2C1\u5F20 y\uFF08\u4E0D\u52A0\u677F\u4F4D\u79FB\uFF09",
    strip.placements[1].yMm,
    40 + 5,
    1e-9,
    "solver.worker.ts:218\u300Cy \u4E0D\u52A0\u4F4D\u79FB\uFF08\u5B98\u65B9 refY \u4E0D\u53C2\u4E0E\u96F6\u4EF6\u5B9A\u4F4D\uFF09\u300D"
  );
  eq(
    "\u677F\u6CBF X \u5E76\u6392",
    strip.plates.map((p) => p.x),
    [0, 2e3 + 100],
    "export/svg.ts:31 `(n-1)*(L+gap)+L` \u540C\u6E90"
  );
  near("\u6574\u6761\u5BBD\u5EA6 = (n-1)*(L+gap)+L", strip.width, 2e3 + 100 + 2e3, 1e-9, "export/svg.ts:31");
}
{
  const strip = buildVirtualStrip([], "sheets", 2e3, 1e3, 0, 0);
  eq("\u7A7A\u6446\u653E\u4E5F\u6709 1 \u5F20\u677F", strip.plates.length, 1, "Math.max(1, ...)");
  const s2 = buildVirtualStrip(
    [{ rid: "r", copyIndex: 0, xMm: 0, yMm: 0, angleDeg: 0, bin: 3 }],
    "sheets",
    2e3,
    1e3,
    0,
    1
  );
  eq("\u677F\u53F7 3 \u2192 \u81F3\u5C11 4 \u5F20", s2.plates.length, 4, "\u5426\u5219\u96F6\u4EF6\u753B\u5230\u677F\u5916");
}
{
  const pl = (bin, x) => ({
    rid: "r1",
    copyIndex: 0,
    xMm: x,
    yMm: 0,
    angleDeg: 0,
    bin
  });
  const strip = buildVirtualStrip(
    [pl(0, 150), pl(0, 20), pl(1, 35)],
    "sheets",
    2e3,
    1e3,
    5,
    2
  );
  const used = platesUsedMm(strip.placements, strip.plates);
  eq("\u677F0 used = 150+5", used[0], 155, "solver.worker.ts:563 usedMm+EDGE");
  eq("\u677F1 used = 35+5", used[1], 40, "\u540C\u4E0A");
  const strip2 = buildVirtualStrip([pl(0, 100)], "strip", 2440, 1e3, 5, 1);
  eq("\u6761\u5E26 used = 100+5", platesUsedMm(strip2.placements, strip2.plates)[0], 105, "plate.x=0");
  const strip3 = buildVirtualStrip([], "sheets", 2e3, 1e3, 5, 2);
  eq("\u7A7A \u2192 used \u5168 0", platesUsedMm(strip3.placements, strip3.plates), [0, 0], "u<=0 \u4E0D\u753B\u865A\u7EBF");
}
{
  const raw = [[1e3, 500], [4e3, 500], [4e3, 2500], [1e3, 2500]];
  const norm = normalizePolygonToOrigin(raw);
  eq("minX \u5F52\u96F6", Math.min(...norm.map((p) => p[0])), 0, "normalizeToOrigin");
  eq("minY \u5F52\u96F6", Math.min(...norm.map((p) => p[1])), 0, "\u540C\u4E0A");
  eq("\u5916\u63A5\u5BBD\u4FDD\u6301 3000", Math.max(...norm.map((p) => p[0])), 3e3, "\u5F62\u72B6\u4E0D\u53D8\uFF0C\u53EA\u5E73\u79FB");
  eq("\u5916\u63A5\u9AD8\u4FDD\u6301 2000", Math.max(...norm.map((p) => p[1])), 2e3, "\u540C\u4E0A");
  eq("\u70B9\u6570\u4E0D\u53D8", norm.length, raw.length, "\u4E0D\u589E\u5220\u70B9");
  eq("\u7A7A\u8F93\u5165 \u2192 \u7A7A", normalizePolygonToOrigin([]).length, 0, "\u4FDD\u62A4");
  const d = outlinePathOf([[0, 0], [10, 0], [10, 5]]);
  eq("y \u53D6\u8D1F", d, "M0.00,0.00L10.00,0.00L10.00,-5.00Z", "Workspace.tsx:34 -q[1]");
  eq("\u7A7A\u70B9\u4E32 \u2192 \u7A7A", outlinePathOf([]), "", "L36 d ? d+Z : \u7A7A\u4E32");
  const perW = [1e3, 3e3];
  const stripC = buildVirtualStrip([], "sheets", 3e3, 2e3, 0, 2, perW);
  eq("\u7B2C1\u5F20\u8D77\u70B9 0", stripC.offsets[0], 0, "i=0");
  eq("\u7B2C2\u5F20\u8D77\u70B9 = 1*(3000+100)", stripC.offsets[1], 3100, "worker :221 \u7528\u7684\u662F perContainerW[i]=3000");
  eq("\u5404\u5F20\u7528\u81EA\u5DF1\u7684\u5BBD", stripC.plates.map((p) => p.w), [1e3, 3e3], "perContainerW");
  eq("\u603B\u5BBD\u8986\u76D6\u6700\u53F3\u8FB9\u754C", stripC.width, 6100, "3100+3000\uFF08worker :247-249 max(offs+w)\uFF09");
  const stripD = buildVirtualStrip([], "sheets", 3e3, 2e3, 0, 2, perW, [0, 2100]);
  eq("\u5B98\u65B9 offsets \u751F\u6548", stripD.offsets, [0, 2100], "solver.worker.ts:458-460");
  eq("\u957F\u5EA6\u4E0D\u7B26\u5219\u5FFD\u7565", buildVirtualStrip([], "sheets", 3e3, 2e3, 0, 2, perW, [0]).offsets[1], 3100, "\u56DE\u9000\u515C\u5E95 = i*(w_i+gap)");
}
console.log(`
[\u865A\u62DF\u6761\u5E26+\u4E16\u754C\u5750\u6807] \u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log("[\u865A\u62DF\u6761\u5E26+\u4E16\u754C\u5750\u6807] \u5168\u90E8\u901A\u8FC7 \u2705");
