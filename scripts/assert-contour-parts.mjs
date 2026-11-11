// src/app/editor/business/layout/contourParts.ts
var CURVE_STEPS = 4;
var num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
function bboxOf(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, w: 0, h: 0 };
  return { minX, minY, w: maxX - minX, h: maxY - minY };
}
function sampleSegment(a, b, steps) {
  const hox = num(a.handleOut?.x);
  const hoy = num(a.handleOut?.y);
  const hix = num(b.handleIn?.x);
  const hiy = num(b.handleIn?.y);
  const hasCp1 = hox !== 0 || hoy !== 0;
  const hasCp2 = hix !== 0 || hiy !== 0;
  if (!hasCp1 && !hasCp2) return [];
  const cp1 = hasCp1 ? { x: a.x + hox, y: a.y + hoy } : { x: a.x, y: a.y };
  const cp2 = hasCp2 ? { x: b.x + hix, y: b.y + hiy } : { x: b.x, y: b.y };
  const out = [];
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * mt * a.x + 3 * mt * mt * t * cp1.x + 3 * mt * t * t * cp2.x + t * t * t * b.x,
      mt * mt * mt * a.y + 3 * mt * mt * t * cp1.y + 3 * mt * t * t * cp2.y + t * t * t * b.y
    ]);
  }
  return out;
}
function flattenContour(points) {
  const list = Array.isArray(points) ? points : [];
  const n = list.length;
  if (n < 3) return [];
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const a = list[i];
    const b = list[(i + 1) % n];
    if (!a || !b) continue;
    out.push([num(a.x), num(a.y)]);
    out.push(...sampleSegment({ x: num(a.x), y: num(a.y), handleOut: a.handleOut }, { x: num(b.x), y: num(b.y), handleIn: b.handleIn }, CURVE_STEPS));
  }
  return out;
}
function contourToPart(c) {
  if (!c) return null;
  if (c.visible === false) return null;
  const flat = flattenContour(c.points);
  if (flat.length < 3) return null;
  const raw = flat.map(([x, y]) => [x, -y]);
  const rbb = bboxOf(raw);
  if (!(rbb.w > 0) || !(rbb.h > 0)) return null;
  const targetWmm = num(c.physicalWidth);
  const k = targetWmm > 0 ? targetWmm / rbb.w : 1;
  const scaled = raw.map(([x, y]) => [(x - rbb.minX) * k, (y - rbb.minY) * k]);
  const sbb = bboxOf(scaled);
  if (!(sbb.w > 0) || !(sbb.h > 0)) return null;
  return {
    /* 匹配核对表「子部件名称」列（DXF 那条路用的是 pieceName，同名同口径）*/
    pieceName: String(c.partName || c.label || "").trim(),
    partRowId: String(c.partRowId ?? "").trim(),
    sizeCm: String(c.sizeText ?? ""),
    /* 材质标记：源项目从 partName/label 取 "9MM" 这类；我们只作参考，不参与分桶 */
    material: String(c.partCategory ?? "").trim(),
    spec: String(c.partCategory ?? "").trim(),
    qty: Math.max(1, Math.round(num(c.copyCount) || 1)),
    points: scaled,
    wMm: sbb.w,
    hMm: sbb.h,
    /* 外接矩形面积（与 DXF 同口径，源项目 :148）*/
    areaM2: sbb.w * sbb.h / 1e6
  };
}
function contoursToParts(list) {
  const arr = Array.isArray(list) ? list : [];
  const out = [];
  for (const c of arr) {
    const p = contourToPart(c);
    if (p) out.push(p);
  }
  return out;
}

// scripts/assert-contour-parts.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${n}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var eq = (n, a, b) => ok(`${n}\uFF08\u671F\u671B ${JSON.stringify(b)}\uFF0C\u5B9E\u9645 ${JSON.stringify(a)}\uFF09`, JSON.stringify(a) === JSON.stringify(b));
var near = (n, a, b, tol = 1e-6) => ok(`${n}\uFF08\u671F\u671B ${b}\uFF0C\u5B9E\u9645 ${a}\uFF09`, Math.abs(a - b) <= tol, { actual: a, expect: b });
var rect = (x, y, w, h) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h }
];
{
  eq("A1 \u77E9\u5F62\uFF08\u5168\u76F4\u7EBF\u6BB5\uFF09\u2192 4 \u4E2A\u70B9\uFF08\u4E0D\u52A0\u91C7\u6837\u70B9\uFF09", flattenContour(rect(0, 0, 10, 10)).length, 4);
  const curve = [
    { x: 0, y: 0, handleOut: { x: 5, y: 0 } },
    { x: 10, y: 10, handleIn: { x: -5, y: 0 } },
    { x: 20, y: 0 }
  ];
  const flat = flattenContour(curve);
  ok("A2 \u66F2\u7EBF\u6BB5\u4F1A\u63D2\u91C7\u6837\u70B9", flat.length > 3, flat.length);
  eq("A3 \u4E00\u6BB5\u66F2\u7EBF\u63D2 3 \u70B9\uFF08CURVE_STEPS=4\uFF09", flat.length, 3 + 3 + 0);
  eq("A4 \u5C11\u4E8E 3 \u4E2A\u951A\u70B9 \u2192 \u7A7A", flattenContour([{ x: 0, y: 0 }, { x: 1, y: 1 }]), []);
  eq("A5 \u7A7A/undefined \u2192 \u7A7A", flattenContour(void 0), []);
}
{
  const part = contourToPart({ id: "c1", points: rect(0, 0, 100, 50), physicalWidth: 100 });
  ok("B1 \u80FD\u8F6C\u51FA\u96F6\u4EF6", !!part);
  if (part) {
    near("B2 \u5BBD = \u7269\u7406\u5BBD 100mm", part.wMm, 100);
    near("B3 \u9AD8\u6309\u6BD4\u4F8B = 50mm\uFF08100\xD750 \u7684\u77E9\u5F62\uFF09", part.hMm, 50);
    const minY = Math.min(...part.points.map((p) => p[1]));
    near("B4 \u5F52\u4E00\u5316\u540E\u6700\u5C0F y = 0", minY, 0);
    const maxY = Math.max(...part.points.map((p) => p[1]));
    near("B5 \u6700\u5927 y = \u9AD8", maxY, 50);
  }
}
{
  const part = contourToPart({ id: "c2", points: rect(0, 0, 1e3, 400), physicalWidth: 500 });
  ok("C1 \u80FD\u8F6C\u51FA", !!part);
  if (part) {
    near("C2 \u5BBD\u7F29\u5230 500mm", part.wMm, 500);
    near("C3 \u9AD8\u6309\u540C\u6BD4\u4F8B\u7F29\uFF08400\u2192200\uFF09", part.hMm, 200);
    near("C4 \u9762\u79EF = 0.1 m\xB2", part.areaM2, 500 * 200 / 1e6);
  }
  const a = contourToPart({ id: "x", points: rect(0, 0, 1e3, 400), physicalWidth: 500 });
  const b = contourToPart({ id: "x", points: rect(0, 0, 1e3, 400), physicalWidth: 1e3 });
  ok("C5 \u6807\u5B9A\u4E0D\u540C \u2192 \u5C3A\u5BF8\u4E0D\u540C", a && b && Math.abs(a.wMm - b.wMm) > 1);
  if (a && b) near("C6 \u6807\u5B9A\u7FFB\u500D \u2192 \u5BBD\u7FFB\u500D", b.wMm, a.wMm * 2);
}
{
  const part = contourToPart({
    id: "c3",
    label: "\u6C99\u53D1\u5F27\u9762",
    points: rect(300, 700, 200, 100),
    physicalWidth: 200,
    copyCount: 3,
    partName: "\u5EA7\u67B6\u4FA7\u677F",
    partCategory: "\u6D77\u7EF5",
    sizeText: "200*100*50"
  });
  ok("D1 \u80FD\u8F6C\u51FA", !!part);
  if (part) {
    eq("D2 \u96F6\u4EF6\u540D\u4F18\u5148\u53D6 partName", part.pieceName, "\u5EA7\u67B6\u4FA7\u677F");
    eq("D3 \u4EF6\u6570\u53D6 copyCount", part.qty, 3);
    eq("D4 \u5C3A\u5BF8\u6587\u6848\u4FDD\u7559", part.sizeCm, "200*100*50");
    eq("D5 \u6750\u8D28", part.material, "\u6D77\u7EF5");
    const minX = Math.min(...part.points.map((p) => p[0]));
    const minY = Math.min(...part.points.map((p) => p[1]));
    near("D6 \u5F52\u4E00\u5316\u5230 minX=0", minX, 0);
    near("D7 \u5F52\u4E00\u5316\u5230 minY=0", minY, 0);
    near("D8 \u5BBD = physicalWidth", part.wMm, 200);
  }
  const noName = contourToPart({ id: "c4", points: rect(0, 0, 10, 10), physicalWidth: 10 });
  eq("D9 \u65E0 partName \u65E0 label \u2192 \u7A7A\u540D", noName?.pieceName, "");
  const onlyLabel = contourToPart({ id: "c5", label: "\u5F27\u9762", points: rect(0, 0, 10, 10), physicalWidth: 10 });
  eq("D10 \u9000\u5230 label", onlyLabel?.pieceName, "\u5F27\u9762");
}
{
  eq("E1 \u9690\u85CF\u8F6E\u5ED3 \u2192 null", contourToPart({ id: "h", points: rect(0, 0, 10, 10), visible: false }), null);
  eq("E2 \u6279\u91CF\u91CC\u8DF3\u8FC7\u9690\u85CF", contoursToParts([
    { id: "a", points: rect(0, 0, 10, 10), physicalWidth: 10, partName: "A" },
    { id: "b", points: rect(0, 0, 10, 10), visible: false, partName: "B" }
  ]).length, 1);
  eq("E3 \u70B9\u6570\u4E0D\u8DB3 \u2192 null", contourToPart({ id: "few", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }), null);
  const noScale = contourToPart({ id: "ns", points: rect(0, 0, 100, 100), physicalWidth: 0 });
  ok("E4 \u65E0\u6807\u5B9A\u4ECD\u4EA7\u51FA\uFF08\u4E0D\u7F29\u653E\uFF09", !!noScale);
  if (noScale) near("E5 \u65E0\u6807\u5B9A\u65F6\u5C3A\u5BF8 = \u50CF\u7D20\u6570", noScale.wMm, 100);
  eq("E6 \u9000\u5316\u8F6E\u5ED3\uFF08\u4E00\u6761\u7EBF\uFF09\u2192 null", contourToPart({ id: "z", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }], physicalWidth: 10 }), null);
  eq("E7 null \u2192 null", contourToPart(null), null);
  eq("E8 \u7A7A\u6570\u7EC4 \u2192 \u7A7A\u7ED3\u679C", contoursToParts([]), []);
}
console.log(`
[\u8F6E\u5ED3\u8F6C\u96F6\u4EF6] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
