// src/app/editor/business/layout/metrics.ts
var NUL = String.fromCharCode(0);

// src/app/editor/business/layout/virtualStrip.ts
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

// src/app/editor/business/layout/params.ts
function rotationsOf(kind) {
  switch (kind) {
    case "free":
      return { kind: "continuous" };
    case "quarter":
      return { kind: "discrete", degrees: [0, 90, 180, 270] };
    case "half":
      return { kind: "discrete", degrees: [0, 180] };
    case "none":
    default:
      return { kind: "discrete", degrees: [0] };
  }
}
function modeOf(kind) {
  return kind === "strip" ? "strip" : "sheets";
}
function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function paramsHashOf(params, mode, containerCount) {
  return hash32(
    [
      params.engine,
      mode,
      params.binWidth,
      params.binLength,
      params.spacing,
      params.margin,
      params.rotations,
      layoutTimeLimitSec(params),
      // ★ 唯一出口（不是裸 params.timeLimitSec）
      params.sets,
      containerCount
    ].join("|")
  );
}
function partsHashOf(group2) {
  if (!group2) return hash32("");
  const rows = group2.parts.map((p) => `${p.rid}:${p.pieceKey ?? ""}:${p.qty}`).slice().sort();
  return hash32(rows.join("|"));
}
var MAX_COPIES = 500;
var MAX_SHEET_STOCK = 500;
function buildNestingRequest(input) {
  const { params, group: group2, containers } = input;
  if (!group2 || group2.parts.length === 0) {
    return { ok: false, error: "\u8FD9\u7EC4\u8FD8\u6CA1\u6709\u96F6\u4EF6\uFF1A\u5148\u8FDE\u6838\u5BF9\u8868\uFF08\u6570\u636E\uFF09\u4E0E DXF/\u8F6E\u5ED3\uFF08\u51E0\u4F55\uFF09" };
  }
  if (group2.missingGeo >= group2.parts.length) {
    return { ok: false, error: "\u5168\u90E8\u96F6\u4EF6\u90FD\u7F3A\u51E0\u4F55\uFF1A\u628A DXF \u6216\u8F6E\u5ED3\u8FDE\u8FDB\u6765" };
  }
  const usable = group2.parts.filter((p) => p.points && p.points.length >= 3);
  if (usable.length === 0) {
    return { ok: false, error: "\u6CA1\u6709\u53EF\u7528\u8F6E\u5ED3\uFF1A\u96F6\u4EF6\u70B9\u4E0D\u8DB3 3 \u4E2A\uFF0C\u68C0\u67E5 DXF/\u8F6E\u5ED3\u662F\u5426\u89E3\u6790\u6210\u529F" };
  }
  const hasContainers = (containers?.length ?? 0) > 0;
  const wantOutline = params.containerKind === "outline";
  const isOutline = wantOutline || hasContainers;
  const mode = isOutline ? "sheets" : modeOf(params.containerKind);
  const outlineCount = isOutline ? containers?.length ?? 0 : 0;
  const isSheets = mode === "sheets";
  let binW;
  let binL;
  if (isOutline) {
    const boxes = (containers ?? []).map((c) => boundsOf(c.points));
    binL = Math.max(1, ...boxes.map((b) => b.w));
    binW = Math.max(1, ...boxes.map((b) => b.h));
  } else {
    binW = Math.max(1, params.binWidth);
    binL = isSheets ? Math.max(1, params.binLength) : binW;
  }
  if (params.engine === "nestfab" && mode === "strip") {
    return {
      ok: false,
      error: "NestFab \u4E0D\u652F\u6301\u8FDE\u7EED\u5377\u6750\uFF1A\u8BF7\u628A\u5BB9\u5668\u6539\u6210\u300C\u677F\u6750\u300D\uFF0C\u6216\u628A\u5F15\u64CE\u5207\u56DE sparrow"
    };
  }
  if (isOutline && outlineCount === 0) {
    return { ok: false, error: "\u9009\u4E86\u300C\u4E0D\u89C4\u5219\u5BB9\u5668\u300D\u4F46\u8FD8\u6CA1\u5BFC\u5165\u5BB9\u5668\u8F6E\u5ED3" };
  }
  if (isOutline && params.engine === "sparrow") {
  }
  if (!isOutline) {
    if (!(binW > 0) || !(binL > 0)) {
      return { ok: false, error: "\u677F\u6750\u5C3A\u5BF8\u65E0\u6548\uFF1A\u5BBD\u548C\u957F\u90FD\u8981\u5927\u4E8E 0" };
    }
  }
  if (!isOutline) {
    const edge = Math.max(0, params.margin);
    if (!(binW - 2 * edge > 0)) {
      return {
        ok: false,
        error: `\u8FB9\u8DDD\u8FC7\u5927\uFF08${edge}mm\uFF09\uFF1A\u6750\u6599\u5BBD ${binW}mm \u51CF\u53BB\u4E24\u4FA7\u8FB9\u8DDD\u540E\u5DF2\u65E0\u53EF\u7528\u533A\u57DF`
      };
    }
    if (!(binW - 2 * params.spacing > 0)) {
      return {
        ok: false,
        error: `\u95F4\u9699\u8FC7\u5927\uFF08${params.spacing}mm\uFF09\uFF1A\u6750\u6599\u5BBD ${binW}mm \u51CF\u53BB\u4E24\u4FA7\u95F4\u9699\u540E\u5DF2\u65E0\u53EF\u7528\u533A\u57DF`
      };
    }
  }
  const sets = Math.max(1, Math.round(params.sets || 1));
  const totalCopies = usable.reduce((n, p) => n + Math.max(1, Math.round(p.qty)) * sets, 0);
  if (totalCopies > MAX_COPIES) {
    return {
      ok: false,
      error: `\u603B\u4EF6\u6570 ${totalCopies} \u8D85\u8FC7\u4E0A\u9650 ${MAX_COPIES}\uFF1A\u8BF7\u51CF\u5C11\u751F\u4EA7\u5957\u6570\uFF08\u5F53\u524D ${sets} \u5957\uFF09`
    };
  }
  const sheetStock = params.engine === "nestfab" ? Math.min(MAX_SHEET_STOCK, Math.max(1, totalCopies)) : void 0;
  if (!isOutline) {
    const limitW = params.binWidth - 2 * Math.max(0, params.margin);
    const limitL = params.binLength - 2 * Math.max(0, params.margin);
    for (const part2 of usable) {
      const box = boundsOf(part2.points);
      const fits = box.w <= limitW + 1e-6 && box.h <= limitL + 1e-6 || params.rotations !== "none" && box.h <= limitW + 1e-6 && box.w <= limitL + 1e-6;
      if (!fits) {
        return {
          ok: false,
          error: `\u96F6\u4EF6\u300C${part2.name || part2.rid}\u300D\u5C3A\u5BF8 ${box.w.toFixed(1)}\xD7${box.h.toFixed(1)}mm \u8D85\u51FA\u53EF\u7528\u677F\u6750 ${limitW.toFixed(0)}\xD7${limitL.toFixed(0)}mm`
        };
      }
    }
  }
  const ordered = usable.slice().sort((a, b) => a.rid < b.rid ? -1 : a.rid > b.rid ? 1 : 0);
  const ridByIndex = ordered.map((p) => p.rid);
  const parts = ordered.map((p) => ({
    name: p.rid,
    /* nestfab 会生成 `${rid}#${copyIndex}`，回来能 split('#') 反查 */
    points: normalizePolygonToOrigin(p.points ?? []),
    qty: Math.max(1, Math.round(p.qty)) * sets
  }));
  const request = {
    parts,
    binWidth: binW,
    binLength: binL,
    /** 用户填的"长"（材料长度）。条带模式画绿框用它（Workspace.tsx:396-399），
     *  但传给后端的 binLength 是 binWidth（solver.worker.ts:366）—— 两者必须分开存。 */
    materialLengthMm: Math.max(1, params.binLength),
    spacing: Math.max(0, params.spacing),
    /* ★ 套数显式发给后端（件数已乘过它，后端无法反推），并要求结果回显 ——
       producer 算反写要用它把"排版用量(N套)"换算到与净用量(单套)同单位。 */
    sets: Math.max(1, Math.round(params.sets) || 1),
    /* ★ 边距字段名是 edgeSpacingMm（不是 margin）—— nestfabStreamService.js:87 / sparrowNativeService.js:372
       ★ 用户拍板（2026-11-09 选 A「跟源项目等价」）：
         源项目容器模式**照传用户边距**（solver.worker.ts:626 `edgeSpacingMm: EDGE_SPACING_MM`），
         后端 sparrowNativeService.js:589-592 会把它按 0 处理并在 buildVirtualStrip 里加回去。
         所以这里也照传原值 —— 与源项目行为逐位一致（含那个 edge 偏移）。 */
    edgeSpacingMm: Math.max(0, params.margin),
    rotations: rotationsOf(params.rotations),
    /* ★ 时限唯一出口：按当前引擎取它自己那份挡位（老数据带错值也在这里被纠正）*/
    timeLimitSec: layoutTimeLimitSec(params),
    mode,
    engine: params.engine,
    ...sheetStock !== void 0 ? { sheetStock } : {},
    ...hasContainers ? {
      /* ⚠ 发请求前**必须归零**（幂等）：后端 sparrowNativeService.js:238-242 会
         把容器平移到左下角 (0,0) 再排；前端若发未归零的旧数据（中心坐标 -906..905），
         零件的坐标系与画布画的轮廓就会整体错开一个偏移量。 */
      containers: containers.map((c) => normalizePolygonToOrigin(c.points))
    } : {}
  };
  return {
    ok: true,
    request,
    ridByIndex,
    paramsHash: paramsHashOf(params, mode, outlineCount),
    partsHash: partsHashOf(group2)
  };
}
function boundsOf(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { w: 0, h: 0 };
  return { w: maxX - minX, h: maxY - minY };
}
var TIME_PRESETS_BY_ENGINE = {
  sparrow: [
    ["fast", "\u5FEB\u901F", 150],
    ["standard", "\u6807\u51C6", 300],
    ["deep", "\u6DF1\u5EA6", 600]
  ],
  nestfab: [
    ["fast", "\u5FEB\u901F", 30],
    ["standard", "\u6807\u51C6", 60],
    ["deep", "\u6DF1\u5EA6", 90]
  ]
};
var TIME_PRESETS = TIME_PRESETS_BY_ENGINE.sparrow;
function timePresetsOf(engine) {
  return TIME_PRESETS_BY_ENGINE[engine] ?? TIME_PRESETS_BY_ENGINE.sparrow;
}
function timeLimitSecOf(engine, preset) {
  const table = timePresetsOf(engine);
  return table.find(([k]) => k === preset)?.[2] ?? table[1][2];
}
function timePresetOf(engine, sec) {
  const table = timePresetsOf(engine);
  const target = Math.max(1, Number(sec) || 0);
  let key = table[1][0];
  let best = Infinity;
  for (const [k, , v] of table) {
    const d = Math.abs(Math.log(target / v));
    if (d < best) {
      best = d;
      key = k;
    }
  }
  return key;
}
function timePresetForKey(params) {
  const engine = params.engine === "nestfab" ? "nestfab" : "sparrow";
  return params.timePresetByEngine?.[engine] ?? timePresetOf(engine, params.timeLimitSec);
}
function layoutTimeLimitSec(params) {
  const engine = params.engine === "nestfab" ? "nestfab" : "sparrow";
  return timeLimitSecOf(engine, timePresetForKey(params));
}

// scripts/assert-layout-params.ts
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
function ok(name, cond, evidence) {
  if (cond) pass += 1;
  else failures.push(`${name}
    \u6761\u4EF6\u4E0D\u6210\u7ACB
    \u4F9D\u636E=${evidence}`);
}
var P = (over = {}) => ({
  engine: "sparrow",
  containerKind: "sheet",
  binWidth: 1220,
  binLength: 2440,
  rotations: "free",
  spacing: 1,
  margin: 5,
  timeLimitSec: 30,
  sets: 1,
  ...over
});
function part(rid, qty = 1, pieceKey = `k-${rid}`) {
  return {
    rid,
    name: rid,
    size: "10*10",
    qty,
    points: [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10]
    ],
    pieceKey
  };
}
function group(parts) {
  return {
    category: "\u677F\u6750A",
    parts,
    totalQty: parts.reduce((n, p) => n + p.qty, 0),
    missingGeo: parts.filter((p) => !p.points).length
  };
}
eq("free \u2192 continuous", rotationsOf("free"), { kind: "continuous" }, "sparrowNativeService.js:328");
eq(
  "quarter \u2192 [0,90,180,270]",
  rotationsOf("quarter"),
  { kind: "discrete", degrees: [0, 90, 180, 270] },
  "sparrowNativeService.js:333"
);
eq(
  "half \u2192 [0,180]",
  rotationsOf("half"),
  { kind: "discrete", degrees: [0, 180] },
  "\u6E90\u9879\u76EE App.tsx:1242 \u534A\u5708\u6863"
);
eq("none \u2192 [0]", rotationsOf("none"), { kind: "discrete", degrees: [0] }, "\u6E90\u9879\u76EE App.tsx:1244 \u56FA\u5B9A0\xB0");
eq("sheet \u2192 sheets", modeOf("sheet"), "sheets", "nestingStreamController.js:59");
eq("strip \u2192 strip", modeOf("strip"), "strip", "nestingStreamController.js:59");
eq("outline \u2192 sheets", modeOf("outline"), "sheets", "\u5BB9\u5668\u6A21\u5F0F\u4E5F\u662F sheets\uFF08nestfabStreamService.js:98-101\uFF09");
{
  const built = buildNestingRequest({ params: P(), group: group([part("r1", 2), part("r2", 1)]) });
  ok("\u6B63\u5E38\u6784\u9020\u6210\u529F", built.ok, "\u5E94\u65E0\u6821\u9A8C\u9519\u8BEF");
  if (built.ok) {
    const req = built.request;
    eq("\u8FB9\u8DDD\u5B57\u6BB5\u540D = edgeSpacingMm", typeof req.edgeSpacingMm, "number", "nestfabStreamService.js:87");
    ok("\u4E0D\u51FA\u73B0 margin \u5B57\u6BB5", !("margin" in req), "\u540E\u7AEF stream \u7248\u6CA1\u6709 margin \u5B57\u6BB5");
    eq("spacing \u4F20\u539F\u503C", req.spacing, 1, "\u7528\u6237\u53E3\u5F84 2026-11-09\uFF1A\u95F4\u9699\u9ED8\u8BA4 1");
    eq("\u8FB9\u8DDD\u503C\u6620\u5C04", req.edgeSpacingMm, 5, "params.margin=5 \u2192 edgeSpacingMm=5\uFF08params.ts:255\uFF09");
    eq("mode = sheets", req.mode, "sheets", "nestingStreamController.js:59");
    eq(
      "parts \u6309 rid \u6392\u5E8F",
      req.parts.map((p) => p.name),
      ["r1", "r2"],
      "\u7ED3\u679C\u8EAB\u4EFD = \u5165\u53C2\u4E0B\u6807\uFF08sparrowNativeService.js:183\uFF09"
    );
    eq("ridByIndex \u4E0E parts \u540C\u5E8F", built.ridByIndex, ["r1", "r2"], "\u53CD\u67E5\u8868\u5FC5\u987B\u540C\u5E8F");
    eq(
      "sets=1 \u65F6 qty \u4E0D\u653E\u5927",
      req.parts.map((p) => p.qty),
      [2, 1],
      "\u6E90\u9879\u76EE applyBatches = \u6570\u91CF \xD7 \u5957\u6570\uFF08App.tsx:1223\uFF09"
    );
  }
}
{
  const built = buildNestingRequest({ params: P({ sets: 3 }), group: group([part("r1", 2)]) });
  if (built.ok) {
    eq(
      "sets=3 \u65F6 qty = 2\xD73",
      built.request.parts[0].qty,
      6,
      "\u6E90\u9879\u76EE App.tsx:1223\u300C\u5957\u6570 = \u6BCF\u4E2A\u96F6\u4EF6\u7684\u6570\u91CF \xD7 N\u300D"
    );
  }
}
{
  const built = buildNestingRequest({ params: P({ binWidth: 0 }), group: group([part("r1")]) });
  ok("A3 \u677F\u5BBD=0 \u88AB\u62E6", !built.ok, "sparrowNativeService.js:371 \u677F\u6750\u5C3A\u5BF8\u65E0\u6548");
}
{
  const built = buildNestingRequest({ params: P({ margin: 700 }), group: group([part("r1")]) });
  ok("A1 \u8FB9\u8DDD\u8FC7\u5927\u88AB\u62E6", !built.ok, "sparrowNativeService.js:373 binWidth-2*edge>0");
}
{
  const built = buildNestingRequest({ params: P({ spacing: 700 }), group: group([part("r1")]) });
  ok("A2 \u95F4\u9699\u8FC7\u5927\u88AB\u62E6", !built.ok, "sparrowNativeService.js:346 spacing \u517C\u4F5C\u5230\u8FB9\u7F18\u8DDD\u79BB");
}
{
  const built = buildNestingRequest({ params: P(), group: null });
  ok("A6 \u65E0\u96F6\u4EF6\u88AB\u62E6", !built.ok, "sparrowNativeService.js:397 \u6CA1\u6709\u53EF\u6392\u6837\u7684\u96F6\u4EF6");
}
{
  const big = {
    ...part("r1"),
    points: [
      [0, 0],
      [9999, 0],
      [9999, 9999],
      [0, 9999]
    ]
  };
  const built = buildNestingRequest({ params: P(), group: group([big]) });
  ok("A5 \u96F6\u4EF6\u8D85\u677F\u88AB\u62E6", !built.ok, "sparrowNativeService.js:437 sparrow \u672A\u4EA7\u51FA\u53EF\u884C\u89E3");
}
{
  const built = buildNestingRequest({ params: P(), group: group([part("r1", 600)]) });
  ok("A10 \u603B\u4EF6\u6570>500 \u88AB\u62E6", !built.ok, "\u6E90\u9879\u76EE App.tsx:1219-1223 \u603B\u526F\u672C\u6570\u4E0D\u80FD\u8D85\u8FC7 500");
}
{
  const built = buildNestingRequest({
    params: P({ engine: "nestfab", containerKind: "strip" }),
    group: group([part("r1")])
  });
  ok("nestfab+strip \u88AB\u62D2\u7EDD", !built.ok, "nestingStreamController.js:61-63 \u4F1A\u9759\u9ED8\u56DE\u9000 sparrow");
}
{
  const built = buildNestingRequest({ params: P({ containerKind: "outline" }), group: group([part("r1")]) });
  ok("outline \u65E0\u5BB9\u5668\u88AB\u62E6", !built.ok, "nestfabStreamService.js:98-101 \u9700\u8981 containers");
}
{
  const g = group([part("r1", 1), part("r2", 2)]);
  const a = partsHashOf(g);
  const b = partsHashOf(group([part("r2", 2), part("r1", 1)]));
  eq("\u96F6\u4EF6\u6307\u7EB9\u4E0E\u987A\u5E8F\u65E0\u5173", a, b, "partsHashOf \u5185\u90E8 slice().sort()");
  const c = partsHashOf(group([part("r1", 5), part("r2", 2)]));
  ok("\u4EF6\u6570\u53D8\u5316 \u2192 \u6307\u7EB9\u53D8\u5316", a !== c, "\u52A0\u56FA 3\uFF1A\u4E0A\u6E38\u53D8\u66F4\u8981\u80FD\u8BC6\u522B");
  const d = partsHashOf(group([part("r1", 1, "newkey"), part("r2", 2)]));
  ok("\u51E0\u4F55\u8EAB\u4EFD\u53D8\u5316 \u2192 \u6307\u7EB9\u53D8\u5316", a !== d, "pieceKey \u8FDB\u6307\u7EB9");
}
{
  const h1 = paramsHashOf(P(), "sheets", 0);
  const h2 = paramsHashOf(P({ spacing: 2 }), "sheets", 0);
  ok("\u53C2\u6570\u53D8\u5316 \u2192 \u53C2\u6570\u6307\u7EB9\u53D8\u5316", h1 !== h2, "\u52A0\u56FA 2\uFF1A\u53C2\u6570\u6539\u4E86\u8981\u80FD\u8BC6\u522B\u7ED3\u679C\u8FC7\u671F");
  eq("\u540C\u53C2\u6570 \u2192 \u6307\u7EB9\u7A33\u5B9A", h1, paramsHashOf(P(), "sheets", 0), "\u6307\u7EB9\u5FC5\u987B\u53EF\u590D\u73B0");
}
eq("hash32 \u7A33\u5B9A", hash32("abc"), hash32("abc"), "FNV-1a \u7EAF\u51FD\u6570");
{
  const container = {
    label: "\u76AE1",
    path: "uploads/hide1.dxf",
    points: [
      [0, 0],
      [500, 0],
      [500, 800],
      [0, 800]
    ]
  };
  const built = buildNestingRequest({
    params: P({ engine: "nestfab", containerKind: "outline" }),
    group: group([part("r1")]),
    containers: [container]
  });
  ok("outline+nestfab \u6784\u9020\u6210\u529F", built.ok, "\u8D70 NFB \u8DEF\u5F84");
  if (built.ok) {
    eq("containers \u5DF2\u900F\u4F20", built.request.containers?.length, 1, "nestfabStreamService.js:98");
    eq("\u5BB9\u5668\u8F6E\u5ED3\u70B9\u6570", built.request.containers?.[0]?.length, 4, "\u70B9\u4E32\u539F\u6837\u4F20");
  }
}
{
  const c1 = { label: "\u76AE1", path: "a.dxf", points: [[0, 0], [10, 0], [10, 10]] };
  const c2 = { label: "\u76AE2", path: "b.dxf", points: [[0, 0], [20, 0], [20, 20], [0, 20]] };
  const built = buildNestingRequest({
    params: P({ engine: "nestfab", containerKind: "outline" }),
    group: group([part("r1")]),
    containers: [c1, c2]
  });
  ok("\u591A\u5F20\u5BB9\u5668\u6784\u9020\u6210\u529F", built.ok, "\u6570\u7EC4\u900F\u4F20");
  if (built.ok) {
    eq("\u591A\u5F20\u5BB9\u5668\u90FD\u4F20\u4E86", built.request.containers?.length, 2, "\u987A\u5E8F\u4E0D\u53D8");
    eq("\u7B2C2\u5F20\u70B9\u6570", built.request.containers?.[1]?.length, 4, "\u5404\u5F20\u72EC\u7ACB");
  }
}
{
  const poly = {
    label: "\u76AE1",
    path: "hide.dxf",
    points: [
      [100, 200],
      [3100, 200],
      [3100, 1700],
      [100, 1700]
    ]
  };
  const built = buildNestingRequest({
    params: P({ engine: "nestfab", containerKind: "outline", binWidth: 1220, binLength: 2440, margin: 5 }),
    group: group([part("r1")]),
    containers: [poly]
  });
  ok("\u5BB9\u5668\u6A21\u5F0F\u6784\u9020\u6210\u529F", built.ok, "\u6709\u5BB9\u5668\u5373\u53EF");
  if (built.ok) {
    eq("binLength = \u5BB9\u5668\u5BBD 3000", built.request.binLength, 3e3, "sparrowNativeService.js:573 \u5BB9\u5668 w \u8986\u76D6");
    eq("binWidth = \u5BB9\u5668\u9AD8 1500", built.request.binWidth, 1500, "sparrowNativeService.js:574 \u5BB9\u5668 h \u8986\u76D6");
    eq("\u5BB9\u5668\u6A21\u5F0F\u8FB9\u8DDD\u7167\u4F20\uFF08A \u65B9\u6848\uFF09", built.request.edgeSpacingMm, 5, "\u7528\u6237 2026-11-09 \u9009 A\uFF1A\u4E0E\u6E90\u9879\u76EE worker:626 \u4E00\u81F4");
  }
}
{
  const a = { label: "\u76AE1", path: "a.dxf", points: [[0, 0], [1e3, 0], [1e3, 500], [0, 500]] };
  const b = { label: "\u76AE2", path: "b.dxf", points: [[0, 0], [2e3, 0], [2e3, 900], [0, 900]] };
  const built = buildNestingRequest({
    params: P({ engine: "nestfab", containerKind: "outline" }),
    group: group([part("r1")]),
    containers: [a, b]
  });
  if (built.ok) {
    eq("\u591A\u5F20\u53D6\u6700\u5927\u5BBD 2000", built.request.binLength, 2e3, "max(w)");
    eq("\u591A\u5F20\u53D6\u6700\u5927\u9AD8 900", built.request.binWidth, 900, "max(h)");
  } else {
    ok("\u591A\u5F20\u5BB9\u5668\u5E94\u6784\u9020\u6210\u529F", false, built.error);
  }
}
{
  const built = buildNestingRequest({
    params: P({ engine: "nestfab", containerKind: "sheet", binWidth: 1220, binLength: 2440, margin: 5 }),
    group: group([part("r1")])
  });
  if (built.ok) {
    eq("\u677F\u6750\u6A21\u5F0F \u957F=2440", built.request.binLength, 2440, "\u7528\u6237\u586B\u7684\u503C\uFF1B\u957F\u8FB9\u653E x");
    eq("\u677F\u6750\u6A21\u5F0F \u5BBD=1220", built.request.binWidth, 1220, "\u7528\u6237\u586B\u7684\u503C");
    eq("\u677F\u6750\u6A21\u5F0F\u8FB9\u8DDD\u7167\u4F20", built.request.edgeSpacingMm, 5, "\u975E\u5BB9\u5668\u6A21\u5F0F\u4E0D\u88AB\u6E05\u96F6");
  }
}
{
  const poly = {
    label: "\u76AE1",
    path: "hide.dxf",
    points: [[0, 0], [3e3, 0], [3e3, 1500], [0, 1500]]
  };
  const built = buildNestingRequest({
    params: P({ containerKind: "sheet", binWidth: 1e3, binLength: 2e3, margin: 5 }),
    group: group([part("r1")]),
    containers: [poly]
  });
  ok("\u5BB9\u5668\u5B58\u5728\u5C31\u5F3A\u5236\uFF08\u4E0D\u62A5\u9519\uFF09", built.ok, "\u62BD\u5C49\u9009\u677F\u6750\u4E5F\u8D70\u5BB9\u5668");
  if (built.ok) {
    eq("mode \u5F3A\u5236 sheets", built.request.mode, "sheets", "worker:364");
    eq("containers \u5FC5\u53D1", built.request.containers?.length, 1, "worker:650");
    eq("\u5C3A\u5BF8\u53D6\u5BB9\u5668 bbox \u5BBD", built.request.binLength, 3e3, "worker:573 \u540C\u53E3\u5F84");
    eq("\u5C3A\u5BF8\u53D6\u5BB9\u5668 bbox \u9AD8", built.request.binWidth, 1500, "worker:574 \u540C\u53E3\u5F84");
    eq("\u8FB9\u8DDD\u7167\u4F20\uFF08A \u65B9\u6848\uFF09", built.request.edgeSpacingMm, 5, "\u7528\u6237 2026-11-09 \u9009 A\uFF1A\u4E0E\u6E90\u9879\u76EE\u7B49\u4EF7");
  }
}
{
  const absPart = {
    rid: "r1",
    qty: 1,
    points: [[1200, 800], [1400, 800], [1400, 950], [1200, 950]]
  };
  const centered = {
    label: "\u76AE1",
    path: "hide.dxf",
    points: [[-900, -1300], [900, -1300], [900, 1300], [-900, 1300]]
  };
  const built = buildNestingRequest({
    params: P({ engine: "nestfab", containerKind: "outline" }),
    group: group([absPart]),
    containers: [centered]
  });
  ok("\u6784\u9020\u6210\u529F", built.ok, built.ok ? "" : "\u5E94\u6210\u529F");
  if (built.ok) {
    const pp = built.request.parts[0].points;
    eq("\u96F6\u4EF6\u70B9\u5DF2\u5F52\u96F6 minX", Math.min(...pp.map((q) => q[0])), 0, "nestfabNfbService.js:51-54 \u540C\u4E00\u5750\u6807\u6846");
    eq("\u96F6\u4EF6\u70B9\u5DF2\u5F52\u96F6 minY", Math.min(...pp.map((q) => q[1])), 0, "\u540C\u4E0A");
    const cp = built.request.containers[0];
    eq("\u5BB9\u5668\u70B9\u5DF2\u5F52\u96F6 minX", Math.min(...cp.map((q) => q[0])), 0, "App.tsx:135 \u540C\u53E3\u5F84");
    eq("\u5BB9\u5668\u70B9\u5DF2\u5F52\u96F6 minY", Math.min(...cp.map((q) => q[1])), 0, "\u540C\u4E0A");
    eq("\u5BB9\u5668 bbox \u5BBD 1800", Math.max(...cp.map((q) => q[0])), 1800, "\u5E73\u79FB\u4E0D\u6539\u5F62\u72B6");
    eq("binLength = 1800", built.request.binLength, 1800, "worker:573");
    eq("binWidth = 2600", built.request.binWidth, 2600, "worker:574");
  }
}
console.log(`
\u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log("\u5168\u90E8\u65AD\u8A00\u901A\u8FC7 \u2705");
