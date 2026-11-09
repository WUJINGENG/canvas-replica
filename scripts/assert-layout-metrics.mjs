// src/app/editor/business/layout/metrics.ts
function netAreaOf(points) {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum / 2);
}
function totalAreaOf(parts) {
  let sum = 0;
  for (const p of parts) {
    const pts = p.points ?? [];
    if (pts.length < 3) continue;
    sum += netAreaOf(pts) * (Number(p.qty) || 0);
  }
  return sum;
}
function utilizationOf(result, totalAreaMm2, materialWidthMm) {
  if (!result) return 0;
  const official = Number(result.nestSummary?.utilization) || 0;
  if (official > 0) return official;
  const used = Number(result.stripWidth) || 0;
  const width = Number(materialWidthMm) || 0;
  if (!(used > 0) || !(width > 0)) return 0;
  const ratio = totalAreaMm2 / (width * used);
  return Number.isFinite(ratio) ? ratio * 100 : 0;
}

// scripts/assert-layout-metrics.ts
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
{
  const ccw = [[0, 0], [10, 0], [10, 10], [0, 10]];
  near("\u6B63\u65B9\u5F62 100", netAreaOf(ccw), 100, 1e-9, "validate.ts netArea = |area(outer)|");
  const cw = [[0, 0], [0, 10], [10, 10], [10, 0]];
  near("\u987A\u65F6\u9488\u4E5F 100\uFF08\u53D6\u7EDD\u5BF9\u503C\uFF09", netAreaOf(cw), 100, 1e-9, "\u540C\u4E0A Math.abs");
  eq("\u70B9\u6570\u4E0D\u8DB3 \u2192 0", netAreaOf([[0, 0], [1, 1]]), 0, "length<3");
  eq("null \u2192 0", netAreaOf(null), 0, "\u8C03\u7528\u65B9\u53EF\u80FD\u4F20 null");
  eq("undefined \u2192 0", netAreaOf(void 0), 0, "\u540C\u4E0A");
}
{
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const rect = [[0, 0], [20, 0], [20, 10], [0, 10]];
  near(
    "\u03A3\u9762\u79EF\xD7\u6570\u91CF",
    totalAreaOf([{ points: square, qty: 3 }, { points: rect, qty: 2 }]),
    700,
    1e-9,
    "App.tsx:864 reduce(netArea*quantity)"
  );
  near("qty=0 \u4E0D\u8BA1", totalAreaOf([{ points: square, qty: 0 }]), 0, 1e-9, "\xD70");
  near(
    "\u65E0\u51E0\u4F55\u8DF3\u8FC7",
    totalAreaOf([{ points: null, qty: 5 }, { points: square, qty: 1 }]),
    100,
    1e-9,
    "points<3 \u2192 continue"
  );
  eq("\u7A7A\u6570\u7EC4", totalAreaOf([]), 0, "reduce \u521D\u503C 0");
}
{
  const withOfficial = {
    mode: "sheets",
    stripWidth: 2e3,
    nestSummary: {
      sheetsUsed: 1,
      nests: 1,
      partsNested: 2,
      totalPartAreaMm2: 200,
      usedSheetAreaMm2: 1e3,
      utilization: 20,
      nestLengthMm: 100,
      nestEfficiency: null
    }
  };
  near(
    "\u5B98\u65B9 nestSummary \u4F18\u5148",
    utilizationOf(withOfficial, 999999, 1e3),
    20,
    1e-9,
    "App.tsx:869 nestSummary.utilization>0 \u2192 \u76F4\u63A5\u7528"
  );
}
{
  const noSummary = { mode: "strip", stripWidth: 2e3 };
  near(
    "\u6761\u5E26\u56DE\u9000\u53E3\u5F84",
    utilizationOf(noSummary, 500, 1e3),
    500 / (1e3 * 2e3) * 100,
    1e-12,
    "App.tsx:871 totalArea/(materialWidth*usedLength)*100"
  );
  const zeroSummary = {
    mode: "sheets",
    stripWidth: 1e3,
    nestSummary: {
      sheetsUsed: 0,
      nests: 1,
      partsNested: 0,
      totalPartAreaMm2: 0,
      usedSheetAreaMm2: 0,
      utilization: 0,
      nestLengthMm: 0,
      nestEfficiency: null
    }
  };
  near(
    "\u5B98\u65B9=0 \u2192 \u56DE\u9000",
    utilizationOf(zeroSummary, 100, 100),
    100 / (100 * 1e3) * 100,
    1e-12,
    "nestSummary.utilization>0 \u624D\u7528\u5B98\u65B9"
  );
}
{
  eq("\u65E0\u7ED3\u679C \u2192 0", utilizationOf(null, 500, 1e3), 0, "App.tsx:868 result? : 0");
  eq("undefined \u2192 0", utilizationOf(void 0, 500, 1e3), 0, "\u540C\u4E0A");
  eq("\u5DF2\u6392\u957F 0 \u2192 0", utilizationOf({ mode: "strip", stripWidth: 0 }, 500, 1e3), 0, "\u5206\u6BCD\u4FDD\u62A4");
  eq("\u6750\u6599\u5BBD 0 \u2192 0", utilizationOf({ mode: "strip", stripWidth: 1e3 }, 500, 0), 0, "\u5206\u6BCD\u4FDD\u62A4");
}
console.log(`
[\u6D3E\u751F\u6307\u6807] \u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log("[\u6D3E\u751F\u6307\u6807] \u5168\u90E8\u901A\u8FC7 \u2705");
