// src/app/editor/business/reviewRows.ts
var REVIEW_COLUMNS = [
  // 列顺序 = **老项目（CostPro-AI）的 12 列口径**（`AIAssistant.jsx:224`）：
  // 类别 名称 子部件名称 尺寸 数量 包板 等份 备注 利用率 单价 拆分 **工艺**
  // 工艺必须放最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改，老项目就是这个）。
  { key: "category", zh: "\u7C7B\u522B", recognized: true },
  { key: "name", zh: "\u540D\u79F0", recognized: true },
  { key: "subPart", zh: "\u5B50\u90E8\u4EF6\u540D\u79F0", recognized: true },
  { key: "size", zh: "\u5C3A\u5BF8", recognized: true },
  { key: "qty", zh: "\u6570\u91CF", recognized: true },
  { key: "board", zh: "\u5305\u677F", recognized: false },
  { key: "portions", zh: "\u7B49\u4EFD", recognized: false },
  { key: "remark", zh: "\u5907\u6CE8", recognized: false },
  { key: "utilization", zh: "\u5229\u7528\u7387", recognized: false },
  { key: "unitPrice", zh: "\u5355\u4EF7", recognized: false },
  { key: "split", zh: "\u62C6\u5206", recognized: false },
  { key: "process", zh: "\u5DE5\u827A", recognized: true }
];
var REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;
var COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index]));
var REVIEW_HEADERS = REVIEW_COLUMNS.map((column) => column.zh);
var FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);

// src/app/editor/business/layout/virtualStrip.ts
var SHEET_GAP_MM = 100;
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

// src/app/editor/business/layout/parse.ts
function identityOf(raw, ridByIndex) {
  const rawName = typeof raw.name === "string" ? raw.name : "";
  if (rawName) {
    const hash = rawName.indexOf("#");
    if (hash > 0) {
      const n = Number(rawName.slice(hash + 1));
      return { rid: rawName.slice(0, hash), copyIndex: Number.isFinite(n) ? n : null };
    }
    return { rid: rawName, copyIndex: null };
  }
  const idx = Number(raw.id ?? raw.item_id);
  if (Number.isFinite(idx) && ridByIndex[idx]) return { rid: ridByIndex[idx], copyIndex: null };
  return { rid: "", copyIndex: null };
}
function placementOf(raw, ridByIndex, fallbackCopy, bin) {
  const { rid, copyIndex } = identityOf(raw, ridByIndex);
  if (!rid) return null;
  const tr = raw.translation;
  let xMm = NaN;
  let yMm = NaN;
  if (Array.isArray(tr) && tr.length >= 2) {
    xMm = Number(tr[0]);
    yMm = Number(tr[1]);
  }
  if (!Number.isFinite(xMm) || !Number.isFinite(yMm)) {
    const pts = raw.points;
    if (!Array.isArray(pts) || !pts.length) return null;
    const xs = [];
    const ys = [];
    for (const q of pts) {
      if (!Array.isArray(q)) continue;
      const x = Number(q[0]);
      const y = Number(q[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        xs.push(x);
        ys.push(y);
      }
    }
    if (!xs.length) return null;
    xMm = Math.min(...xs);
    yMm = Math.min(...ys);
  }
  const angleRaw = Number(raw.rotation ?? raw.angle ?? raw.angleDeg ?? 0);
  const rawBin = Number(raw.sheetIndex ?? raw.sheet ?? bin);
  const reflected = raw.reflected;
  return {
    rid,
    copyIndex: copyIndex ?? fallbackCopy,
    xMm,
    yMm,
    angleDeg: Number.isFinite(angleRaw) ? Number(angleRaw.toFixed(4)) : 0,
    ...reflected === true ? { reflected: true } : {},
    bin: Number.isFinite(rawBin) ? Math.max(0, Math.trunc(rawBin)) : 0
  };
}
function maxXOfPl(raw) {
  const pts = raw.points;
  if (!Array.isArray(pts) || !pts.length) return null;
  let mx = -Infinity;
  for (const q of pts) {
    if (!Array.isArray(q)) continue;
    const x = Number(q[0]);
    if (Number.isFinite(x) && x > mx) mx = x;
  }
  return Number.isFinite(mx) ? mx : null;
}
function assignCopyIndex(list) {
  const seen = /* @__PURE__ */ new Map();
  return list.map((p) => {
    const used = seen.get(p.rid) ?? -1;
    const next = p.copyIndex != null && p.copyIndex > used ? p.copyIndex : used + 1;
    seen.set(p.rid, next);
    return { ...p, copyIndex: next };
  });
}
function collectRaw(items, ridByIndex, bin) {
  const out = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw;
    if (r.transformation && !r.points) {
      const idx = Number(r.item_id);
      const rid = ridByIndex[idx] ?? "";
      if (!rid) continue;
      const t = r.transformation;
      out.push({
        rid,
        copyIndex: 0,
        xMm: Number(t.translation?.[0] ?? 0) || 0,
        yMm: Number(t.translation?.[1] ?? 0) || 0,
        angleDeg: Number(t.rotation ?? 0) || 0,
        ...t.reflected === true ? { reflected: true } : {},
        bin
      });
      continue;
    }
    const one = placementOf(r, ridByIndex, 0, bin);
    if (one) out.push(one);
  }
  return out;
}

// src/app/editor/business/layout/place.ts
function stripContextOf(request) {
  const isSheets = request.mode === "sheets";
  const perContainerW = Array.isArray(request.containers) && request.containers.length ? request.containers.map((poly) => {
    let mn = Infinity;
    let mx = -Infinity;
    for (const q of poly) {
      const x = Number(Array.isArray(q) ? q[0] : 0);
      if (!Number.isFinite(x)) continue;
      if (x < mn) mn = x;
      if (x > mx) mx = x;
    }
    return Number.isFinite(mn) && mx > mn ? mx - mn : 0;
  }) : void 0;
  return {
    mode: request.mode,
    plateL: isSheets ? request.binLength : request.materialLengthMm ?? request.binLength,
    plateW: request.binWidth,
    edge: request.edgeSpacingMm,
    ...perContainerW ? { perContainerW } : {}
    /* sparrow 不返回官方 offsets（后端只有 NestFab 的 refX）→ 这里不给，走兜底 */
  };
}
function resultLikeOfEvent(record) {
  const solution = record.solution ?? {};
  const placements = [];
  const layouts = Array.isArray(solution.layouts) ? solution.layouts : null;
  if (layouts) {
    layouts.forEach((layout, binIdx) => {
      const items = layout && Array.isArray(layout.placed_items) ? layout.placed_items : [];
      for (const item of items) placements.push({ ...item, bin: binIdx });
    });
  } else {
    const layout = solution.layout ?? {};
    const items = Array.isArray(layout.placed_items) ? layout.placed_items : [];
    for (const item of items) placements.push({ ...item, bin: 0 });
  }
  return {
    placements,
    /* 板数与条带长：事件里在顶层 costpro* 字段上（protocol.ts:28-31,50-51）*/
    sheets: record.costproSheets,
    stripWidth: record.costproStripWidth ?? solution.strip_width,
    costproSheets: record.costproSheets,
    costproPlateL: record.costproPlateL,
    costproPlateW: record.costproPlateW,
    costproGap: record.costproGap,
    costproSheetOffsets: record.costproSheetOffsets,
    costproContainers: record.costproContainers,
    costproPlates: record.costproPlates,
    costproStripWidth: record.costproStripWidth,
    costproStripLength: record.costproStripLength,
    nestSummary: record.nestSummary,
    nestStats: record.nestStats,
    unplaced: record.unplaced,
    containerOverflow: record.containerOverflow
  };
}
function normalizeOutcome(resultRaw, ctx, ridByIndex) {
  const rawList = Array.isArray(resultRaw.placements) ? resultRaw.placements : [];
  const raw = collectRaw(rawList, ridByIndex, 0);
  if (!raw.length) return null;
  const withCopy = assignCopyIndex(raw);
  const sheetsRaw = Number(resultRaw.sheets);
  const sheetCount = Number.isFinite(sheetsRaw) && sheetsRaw > 0 ? Math.trunc(sheetsRaw) : Math.max(...withCopy.map((p) => p.bin)) + 1;
  const backendStripWidth = Number(resultRaw.stripWidth ?? resultRaw.strip_width ?? 0) || 0;
  const realSheets = Number.isFinite(sheetsRaw) && sheetsRaw > 0 ? Math.trunc(sheetsRaw) : ctx.mode === "sheets" ? sheetCount : Math.max(1, Math.ceil((backendStripWidth - 1e-6) / Math.max(1, ctx.plateW)));
  const strip = buildVirtualStrip(withCopy, ctx.mode, ctx.plateL, ctx.plateW, ctx.edge, sheetCount, ctx.perContainerW, ctx.offsets);
  const officialBins = Array.isArray(resultRaw.bins) ? resultRaw.bins : [];
  const rawByBin = /* @__PURE__ */ new Map();
  for (let i = 0; i < rawList.length; i += 1) {
    const raw2 = rawList[i];
    const binRaw = Number(raw2.sheetIndex ?? raw2.sheet ?? 0);
    const bin = Number.isFinite(binRaw) ? Math.max(0, Math.trunc(binRaw)) : 0;
    const mx = maxXOfPl(raw2);
    const fallback = Number(raw2.translation?.[0] ?? 0) || 0;
    const right = mx ?? fallback;
    if (right > (rawByBin.get(bin) ?? 0)) rawByBin.set(bin, right);
  }
  const plates = strip.plates.map((_plate, i) => {
    const inPlate = strip.placements.filter((p) => p.bin === i);
    const bin = officialBins[i] ?? {};
    const num = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : void 0;
    };
    const agg = /* @__PURE__ */ new Map();
    for (const p of inPlate) agg.set(p.rid, (agg.get(p.rid) ?? 0) + 1);
    return {
      index: num(bin.index) ?? i + 1,
      name: bin.name ? String(bin.name) : void 0,
      items: inPlate.length,
      parts: [...agg.entries()].map(([name, qty]) => ({ name, qty })),
      /* 板内已排 + edge（画布可视口径，solver.worker.ts:563）*/
      usedMm: Math.round(((rawByBin.get(i) ?? 0) + ctx.edge) * 100) / 100,
      utilization: num(bin.utilization),
      fillDensity: num(bin.fillDensity),
      nestLengthMm: num(bin.nestLengthMm),
      partAreaMm2: num(bin.partAreaMm2),
      sheetAreaMm2: num(bin.sheetAreaMm2),
      hasOffcut: bin.hasOffcut === true,
      /* ⚠ 兜底：官方 nestID 未透传（见 types.ts isLast 注释）→ 入参最后一张 */
      isLast: i === strip.plates.length - 1
    };
  });
  const backendSummary = resultRaw.nestSummary;
  const nestSummary = (() => {
    if (backendSummary && typeof backendSummary === "object") {
      const nm = (v) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      };
      return {
        sheetsUsed: nm(backendSummary.sheetsUsed),
        nests: nm(backendSummary.nests),
        partsNested: nm(backendSummary.partsNested),
        totalPartAreaMm2: nm(backendSummary.totalPartAreaMm2),
        usedSheetAreaMm2: nm(backendSummary.usedSheetAreaMm2),
        utilization: nm(backendSummary.utilization),
        nestLengthMm: nm(backendSummary.nestLengthMm),
        nestEfficiency: null
      };
    }
    const list = officialBins.filter(Boolean);
    if (!list.length) return void 0;
    const usedList = list.filter((b) => (Number(b.partCount) || 0) > 0);
    const totalPart = list.reduce((n, b) => n + (Number(b.partAreaMm2) || 0), 0);
    const usedArea = usedList.reduce((n, b) => n + (Number(b.sheetAreaMm2) || 0), 0);
    return {
      sheetsUsed: usedList.length,
      nests: strip.plates.length,
      partsNested: list.reduce((n, b) => n + (Number(b.partCount) || 0), 0),
      totalPartAreaMm2: Math.round(totalPart),
      usedSheetAreaMm2: Math.round(usedArea),
      utilization: usedArea > 0 ? totalPart / usedArea * 100 : 0,
      nestLengthMm: list.reduce((n, b) => n + (Number(b.nestLengthMm) || 0), 0),
      nestEfficiency: null
    };
  })();
  const engineRaw = String(resultRaw.engine ?? "").toLowerCase();
  return {
    engine: engineRaw.includes("nestfab") ? "nestfab" : "sparrow",
    mode: ctx.mode,
    /* sheets = 实际板数（报表口径）*/
    sheets: realSheets,
    density: Number(resultRaw.density ?? 0) || 0,
    /* stripWidth = 后端条带总长（条带模式）；板材模式下它是单板宽，画框用 costproPlateL */
    stripWidth: backendStripWidth || strip.width,
    stripHeight: strip.height,
    placements: strip.placements,
    elapsedMs: Number(resultRaw.elapsedMs ?? 0) || 0,
    unplaced: Math.max(0, Math.trunc(Number(resultRaw.unplaced ?? 0) || 0)),
    /* costproSheets = 画几个框（板材 N 个 / 条带 1 个）*/
    costproSheets: strip.plates.length,
    costproPlateL: ctx.plateL,
    costproPlateW: ctx.plateW,
    costproGap: ctx.mode === "sheets" ? 100 : 0,
    costproStripLength: ctx.mode === "sheets" ? void 0 : ctx.plateL,
    costproPlates: plates,
    /* 每张板的 X 起点（与 buildVirtualStrip 摆零件用的是同一套）*/
    costproSheetOffsets: strip.offsets,
    ...nestSummary ? { nestSummary } : {},
    /* ── 不规则容器（后端 sparrowNativeService.js:1020-1021 / :981）──
       · containers：逐容器外接框。后端在容器模式下**用它们覆盖了 binWidth/binLength**（:568-575），
         所以画布尺寸必须信这个，不能信用户填的板宽板长。
       · containerOverflow：落在轮廓外的件数（引擎改善阶段已知问题）→ >0 提示用户。*/
    ...Array.isArray(resultRaw.stats?.containers) && resultRaw.stats.containers.length ? {
      costproContainers: resultRaw.stats.containers.map((c, i) => ({
        index: Number(c.index) || i,
        w: Number(c.w) || 0,
        h: Number(c.h) || 0,
        area: Number(c.area) || 0
      }))
    } : {},
    ...Number(resultRaw.containerOverflow) > 0 ? { containerOverflow: Math.trunc(Number(resultRaw.containerOverflow)) } : {},
    /* 条带可用宽度 = binWidth − 2×edge（solver.worker.ts:729 同式；板材模式无此概念）*/
    ...ctx.mode === "strip" ? { costproStripWidth: Math.max(1, ctx.plateW - 2 * ctx.edge) } : {}
  };
}

// scripts/assert-layout-normalize.ts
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
var square = (x, y) => [
  [x, y],
  [x + 10, y],
  [x + 10, y + 10],
  [x, y + 10]
];
{
  const raw = {
    engine: "sparrow-native",
    sheets: 2,
    density: 0.8,
    stripWidth: 4880,
    elapsedMs: 1234,
    unplaced: 0,
    /* 后端是百分数（sparrowNativeService.js:508 `* 100`）*/
    utilization: 76.56,
    placements: [
      {
        key: "0-0",
        id: 0,
        name: "r1",
        /* ★ rotation 是**度**（sparrowNativeService.js:448 取值，:452 后端自己转弧度）*/
        rotation: 90,
        translation: [10, 20],
        sheetIndex: 0,
        points: square(10, 20),
        areaMm2: 100
      },
      {
        key: "0-1",
        id: 0,
        name: "r1",
        rotation: 0,
        translation: [40, 20],
        sheetIndex: 1,
        points: square(40, 20),
        areaMm2: 100
      }
    ]
  };
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2e3, edgeSpacingMm: 0 });
  const out = normalizeOutcome(raw, ctx, ["r1"]);
  if (!out) {
    failures.push("sparrow \u5F52\u4E00\u5316\u8FD4\u56DE null\uFF08\u4E0D\u5E94\u8BE5\uFF09");
  } else {
    near("\u540E\u7AEF\u5BC6\u5EA6\u539F\u6837\u4FDD\u7559", out.density, 0.8, 1e-9, "solution.density \u539F\u6837\u900F\u4F20\uFF0C\u4E0D\u5F53\u5229\u7528\u7387\u7528");
    eq("\u5F20\u6570\u539F\u6837", out.sheets, 2, "sparrowNativeService.js:493");
    eq("\u6761\u5E26\u603B\u957F", out.stripWidth, 4880, "sparrowNativeService.js:495");
    eq("\u4EF6\u6570", out.placements.length, 2, "\u4E24\u4EF6\u90FD\u8981\u4FDD\u7559");
    eq("\u7B2C\u4E00\u4EF6\u89D2\u5EA6\u539F\u6837\uFF08\u5EA6\uFF0C\u4E0D\u6362\u7B97\uFF09", out.placements[0].angleDeg, 90, "sparrowNativeService.js:448 rotation \u5373\u5EA6");
    eq("\u7B2C\u4E00\u4EF6 x", out.placements[0].xMm, 10, "translation[0]");
    eq("\u7B2C\u4E00\u4EF6 y", out.placements[0].yMm, 20, "translation[1]");
    eq("\u7B2C\u4E00\u4EF6\u677F\u53F7", out.placements[0].bin, 0, "sheetIndex");
    eq("\u7B2C\u4E8C\u4EF6\u677F\u53F7", out.placements[1].bin, 1, "sheetIndex");
    eq(
      "\u540C rid \u4E24\u4EF6\u7684 copyIndex",
      out.placements.map((p) => p.copyIndex),
      [0, 1],
      "qty>1 \u65F6\u540E\u7AEF\u5C55\u5F00\u6210\u591A\u4EF6\uFF08\u7528\u6237\u53E3\u5F84 2026-11-09 \u786E\u8BA4\uFF09"
    );
  }
}
{
  const raw = {
    engine: "nestfab",
    sheets: 1,
    density: 0.62,
    stripWidth: 1220,
    elapsedMs: 2e3,
    unplaced: 1,
    utilization: 62.5,
    placements: [
      {
        name: "r9#0",
        rotation: 45,
        translation: [5, 6],
        sheetIndex: 0,
        points: square(5, 6),
        areaMm2: 100
      },
      {
        name: "r9#1",
        rotation: 0,
        translation: [50, 6],
        sheetIndex: 0,
        points: square(50, 6),
        areaMm2: 100
      }
    ]
  };
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2e3, edgeSpacingMm: 0 });
  const out = normalizeOutcome(raw, ctx, []);
  if (!out) {
    failures.push("nestfab \u5F52\u4E00\u5316\u8FD4\u56DE null\uFF08\u4E0D\u5E94\u8BE5\uFF09");
  } else {
    eq("nestfab \u89D2\u5EA6\u4E0D\u6362\u7B97\uFF08\u5DF2\u662F\u5EA6\uFF09", out.placements[0].angleDeg, 45, "nestfabService.js parseResultCSV \u5DF2 \xD7180/\u03C0");
    eq("nestfab rid \u4ECE name \u62C6\u51FA", out.placements[0].rid, "r9", "name \u5F62\u5982 rid#copyIndex");
    eq(
      "nestfab copyIndex \u53D6 #\u540E\u6570\u5B57",
      out.placements.map((p) => p.copyIndex),
      [0, 1],
      "nestfabStreamService.js:100 `name = base#q`"
    );
    eq("unplaced \u900F\u4F20", out.unplaced, 1, "nestfabStreamService.js:383");
    eq("\u5F15\u64CE\u540D\u5F52\u4E00\u5316", out.engine, "nestfab", "");
  }
}
{
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2e3, edgeSpacingMm: 0 });
  const out = normalizeOutcome({ placements: [] }, ctx, []);
  eq("\u7A7A\u7ED3\u679C \u2192 null", out, null, "\u4E0A\u5C42\u636E\u6B64\u63D0\u793A\u300C\u96F6\u4EF6\u53EF\u80FD\u5168\u90E8\u6CA1\u6392\u8FDB\u53BB\u300D");
}
{
  const raw = {
    engine: "sparrow-native",
    mode: "sheets",
    sheets: 2,
    utilization: 80,
    density: 0.8,
    stripWidth: 2440,
    elapsedMs: 100,
    unplaced: 0,
    placements: [
      {
        name: "rA",
        translation: [100, 0],
        rotation: 0,
        sheetIndex: 0,
        points: [[100, 0], [150, 0], [150, 40], [100, 40]]
      },
      {
        name: "rB",
        translation: [20, 0],
        rotation: 0,
        sheetIndex: 1,
        points: [[20, 0], [35, 0], [35, 30], [20, 30]]
      }
    ],
    /* 后端 nestStats.js:104-123 的 bins 形状（利用率/密度都是百分数）*/
    bins: [
      {
        index: 1,
        name: "Sheet 1",
        partCount: 1,
        utilization: 88.5,
        fillDensity: 91.2,
        nestLengthMm: 150,
        partAreaMm2: 2e6,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      },
      {
        index: 2,
        name: "Sheet 2",
        partCount: 1,
        utilization: 12.3,
        fillDensity: 20,
        nestLengthMm: 35,
        partAreaMm2: 105e3,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      }
    ]
  };
  const ctx = stripContextOf({
    mode: "sheets",
    binWidth: 1220,
    binLength: 2440,
    edgeSpacingMm: 5
  });
  const out = normalizeOutcome(raw, ctx, ["rA", "rB"]);
  if (!out) throw new Error("\u5F52\u4E00\u5316\u8FD4\u56DE\u7A7A");
  const p0 = out.costproPlates?.[0];
  const p1 = out.costproPlates?.[1];
  eq("\u677F0 usedMm = 150 + 5", p0?.usedMm, 155, "solver.worker.ts:563 usedMm+EDGE");
  eq("\u677F1 usedMm = 35 + 5", p1?.usedMm, 40, "\u540C\u4E0A");
  eq("\u677F0 utilization \u900F\u4F20", p0?.utilization, 88.5, "nestStats.js:111 \u767E\u5206\u6570");
  eq("\u677F0 fillDensity \u900F\u4F20", p0?.fillDensity, 91.2, "nestStats.js:119 \u767E\u5206\u6570");
  eq("\u677F0 nestLengthMm \u900F\u4F20", p0?.nestLengthMm, 150, "nestStats.js:117");
  eq("\u677F0 hasOffcut \u900F\u4F20", p0?.hasOffcut, true, "nestStats.js:103");
  eq("\u677F0 name \u900F\u4F20", p0?.name, "Sheet 1", "nestStats.js:106");
  eq("isLast \u53EA\u6807\u6700\u540E\u4E00\u5F20", [p0?.isLast, p1?.isLast], [false, true], "WoodPage.jsx:469 \u515C\u5E95\u53E3\u5F84");
  eq("\u5F52\u4E00\u5316\u7ED3\u679C\u4E0D\u5E26 utilization", "utilization" in out, false, "App.tsx:868-872 \u6D3E\u751F\u53E3\u5F84");
}
{
  const raw = {
    engine: "sparrow-native",
    mode: "sheets",
    sheets: 2,
    density: 87.5,
    stripWidth: 2e3,
    elapsedMs: 10,
    placements: [
      {
        name: "rA",
        translation: [100, 0],
        rotation: 0,
        sheetIndex: 0,
        points: [[100, 0], [150, 0], [150, 40], [100, 40]]
      },
      {
        name: "rA",
        translation: [200, 0],
        rotation: 0,
        sheetIndex: 0,
        points: [[200, 0], [250, 0], [250, 40], [200, 40]]
      },
      {
        name: "rB",
        translation: [20, 0],
        rotation: 0,
        sheetIndex: 1,
        points: [[20, 0], [35, 0], [35, 30], [20, 30]]
      }
    ],
    bins: [
      {
        index: 1,
        name: "Sheet 1",
        partCount: 2,
        utilization: 88.5,
        fillDensity: 91.2,
        nestLengthMm: 150,
        partAreaMm2: 2e6,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      },
      {
        index: 2,
        name: "Sheet 2",
        partCount: 1,
        utilization: 12.3,
        fillDensity: 20,
        nestLengthMm: 35,
        partAreaMm2: 105e3,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      }
    ]
  };
  const ctx = stripContextOf({
    mode: "sheets",
    binWidth: 1220,
    binLength: 2440,
    edgeSpacingMm: 5
  });
  const out = normalizeOutcome(raw, ctx, ["rA", "rB"]);
  if (!out) throw new Error("\u5F52\u4E00\u5316\u8FD4\u56DE\u7A7A");
  near("density \u539F\u6837\u900F\u4F20\uFF08\u4E0D\u6298\u7B97\uFF09", out.density, 87.5, 1e-9, "solution.density \u662F\u540E\u7AEF\u539F\u503C\uFF0C\u5229\u7528\u7387\u53E6\u7B97");
  const sm = out.nestSummary;
  eq("sheetsUsed = \u6709\u96F6\u4EF6\u7684\u677F\u6570", sm?.sheetsUsed, 2, "worker L570 partCount>0");
  eq("nests = \u603B\u677F\u6570", sm?.nests, 2, "worker L575");
  eq("totalPartAreaMm2", sm?.totalPartAreaMm2, 2105e3, "worker L571 \u03A3partArea");
  eq("usedSheetAreaMm2", sm?.usedSheetAreaMm2, 488e4, "worker L572 \u03A3\u5DF2\u7528\u677F\u9762\u79EF");
  near("\u6574\u4F53\u5229\u7528\u7387\uFF08\u4E0D\u662F\u9664\u4EE5\u5168\u90E8\u677F\xD7\u5F20\u6570\uFF09", sm?.utilization ?? 0, 2105e3 / 488e4 * 100, 1e-9, "worker L579");
  eq("nestLengthMm = \u03A3", sm?.nestLengthMm, 185, "worker L580 150+35");
  eq("nestEfficiency \u6052 null", sm?.nestEfficiency, null, "\u5B98\u65B9\u539F\u751F\u7B97\u6CD5\u4E0D\u8F93\u51FA");
  eq("\u677F0 parts \u805A\u5408", out.costproPlates?.[0]?.parts, [{ name: "rA", qty: 2 }], "worker L564 Map \u805A\u5408");
  eq("\u677F1 parts", out.costproPlates?.[1]?.parts, [{ name: "rB", qty: 1 }], "\u540C\u4E0A");
  eq("\u677F\u6750\u65E0 stripWidth \u5B57\u6BB5", out.costproStripWidth, void 0, "worker L729 \u4EC5\u6761\u5E26\u5206\u652F");
}
{
  const raw = {
    engine: "nestfab",
    mode: "sheets",
    sheets: 1,
    density: 0.875,
    stripWidth: 2e3,
    placements: [{ name: "rA", translation: [10, 0], rotation: 0, sheetIndex: 0, points: [[10, 0], [60, 0], [60, 40], [10, 40]] }],
    bins: [{ index: 1, name: "Sheet 1", partCount: 1, utilization: 88.5, sheetAreaMm2: 244e4, partAreaMm2: 2e6 }]
  };
  const ctx = stripContextOf({ mode: "sheets", binWidth: 1220, binLength: 2440, edgeSpacingMm: 0 });
  const out = normalizeOutcome(raw, ctx, ["rA"]);
  eq("\u65E0 density \u65F6\u4E0D\u4EA7 utilization \u5B57\u6BB5", "utilization" in out, false, "\u6D3E\u751F\u804C\u8D23\u5DF2\u5916\u79FB");
  const raw2 = { ...raw, density: 0 };
  const out2 = normalizeOutcome(raw2, ctx, ["rA"]);
  eq("density=0 \u4E5F\u4E0D\u4EA7 utilization", "utilization" in (out2 ?? {}), false, "\u540C\u4E0A");
}
{
  const raw = {
    engine: "sparrow-native",
    mode: "strip",
    sheets: 2,
    density: 0.8,
    stripWidth: 3e3,
    placements: [{ name: "rA", translation: [10, 0], rotation: 0, sheetIndex: 0, points: [[10, 0], [60, 0], [60, 40], [10, 40]] }]
  };
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2440, edgeSpacingMm: 5 });
  const out = normalizeOutcome(raw, ctx, ["rA"]);
  eq("\u6761\u5E26\u53EF\u7528\u5BBD = 1000\u22122\xD75", out?.costproStripWidth, 990, "worker L729 binWidth\u22122\xD7edge");
}
console.log(`
[\u5F52\u4E00\u5316] \u901A\u8FC7 ${pass} \u6761`);
{
  const sheetsEvent = {
    kind: "event",
    type: "candidate",
    costproSheets: 2,
    costproPlateL: 1e3,
    costproPlateW: 600,
    costproGap: 100,
    solution: {
      layouts: [
        { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [10, 20] } }] },
        { placed_items: [{ item_id: 1, transformation: { rotation: 0, translation: [30, 40] } }] }
      ]
    }
  };
  const like1 = resultLikeOfEvent(sheetsEvent);
  const pl1 = like1.placements;
  eq("\u677F\u6750 candidate \u644A\u5E73\u540E 2 \u4EF6", pl1.length, 2, "App.tsx:1287 \u51BB\u7ED3\u6700\u4F18\u89E3");
  eq("\u7B2C 1 \u4EF6 bin", pl1[0].bin, 0, "layouts \u4E0B\u6807");
  eq("\u7B2C 2 \u4EF6 bin", pl1[1].bin, 1, "layouts \u4E0B\u6807");
  eq("sheets \u900F\u4F20", like1.sheets, 2, "protocol.ts:28");
  eq("plateL \u900F\u4F20", like1.costproPlateL, 1e3, "protocol.ts:29");
  const req2 = {
    parts: [
      { name: "r0", points: [[0, 0], [100, 0], [100, 100], [0, 100]], qty: 1 },
      { name: "r1", points: [[0, 0], [100, 0], [100, 100], [0, 100]], qty: 1 }
    ],
    binWidth: 600,
    binLength: 1e3,
    spacing: 0,
    edgeSpacingMm: 0,
    rotations: { kind: "continuous" },
    timeLimitSec: 5,
    mode: "sheets"
  };
  const ctx2 = stripContextOf(req2);
  const out2 = normalizeOutcome(like1, ctx2, ["r0", "r1"]);
  eq("\u677F\u6750 candidate \u80FD\u5F52\u4E00\u5316\u6210 outcome", !!out2, true, "\u5426\u5219\u300C\u5F53\u524D\u6700\u4F18\u89E3\u300D\u6309\u94AE\u65E0\u4ECE\u843D\u5E93");
  if (out2) {
    eq("outcome \u4EF6\u6570", out2.placements.length, 2, "\u540C\u4E0A");
    eq("outcome mode", out2.mode, "sheets", "\u6709 layouts \u5C31\u662F\u677F\u6750");
    eq("outcome sheets", out2.sheets, 2, "\u53D6 costproSheets\uFF0C\u4E0D\u81EA\u5DF1\u91CD\u7B97");
  }
  const stripEvent = {
    kind: "event",
    type: "candidate",
    costproStripWidth: 800,
    solution: {
      strip_width: 800,
      layout: { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [5, 6] } }] }
    }
  };
  const like2 = resultLikeOfEvent(stripEvent);
  const pl2 = like2.placements;
  eq("\u6761\u5E26 candidate \u644A\u5E73\u540E 1 \u4EF6", pl2.length, 1, "solution.layout.placed_items");
  eq("\u6761\u5E26 bin \u6052 0", pl2[0].bin, 0, "\u5355\u6761\u5E26\u65E0\u677F\u53F7");
  eq("stripWidth \u53D6 costproStripWidth", like2.stripWidth, 800, "protocol.ts:50");
}
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log(`[\u5F52\u4E00\u5316] \u901A\u8FC7 ${pass} \u6761`);
console.log("[\u5F52\u4E00\u5316] \u5168\u90E8\u901A\u8FC7 \u2705");
