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

// src/app/editor/business/layout/util2d.ts
var num = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
function splitSize(size) {
  return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}
function rowNetAreaMm2(row2) {
  const seg = splitSize(String(row2[COL.size] ?? ""));
  const lenCm = num(seg[0]);
  const widCm = num(seg[1]);
  const qty = num(row2[COL.qty]);
  if (!(lenCm > 0) || !(widCm > 0) || !(qty > 0)) return 0;
  return lenCm * widCm * qty * 100;
}
function rowUtil(row2) {
  return num(row2[COL.utilization]);
}
function avgUtilOf(rows) {
  let sum = 0;
  let n = 0;
  for (const r of rows) {
    if (num(r[COL.qty]) > 0 && rowUtil(r) > 0) {
      sum += rowUtil(r);
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function actualAreaMm2(rows) {
  let sum = 0;
  for (const r of rows) {
    const net = rowNetAreaMm2(r);
    if (!(net > 0)) continue;
    const u = rowUtil(r);
    sum += net / (u > 0 ? u : 1);
  }
  return sum;
}
function solveUtilization2D(rows, consumeAreaMm2) {
  const consume = num(consumeAreaMm2);
  const actual = actualAreaMm2(rows);
  const avgRaw = avgUtilOf(rows);
  if (!(actual > 0)) return { ok: false, reason: "\u8BE5\u7C7B\u522B\u51C0\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u5BBD\u6216\u6570\u91CF\u4E3A 0\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  if (!(consume > 0)) return { ok: false, reason: "\u6392\u7248\u6D88\u8017\u9762\u79EF\u4E3A 0\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  const avgFallback = !(avgRaw > 0);
  const avg = avgFallback ? 1 : avgRaw;
  const util = actual * avg / consume;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387" };
  return { ok: true, util, ...avgFallback ? { avgFallback } : {} };
}
function polygonAreaMm2(points) {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum / 2);
}
function layoutUsedAreaOf(result, opts) {
  if (!result) return 0;
  const plateL = num(result.costproPlateL) || num(result.plateL) || num(opts.plateL);
  const plateW = num(result.costproPlateW) || num(result.plateW) || num(opts.plateW);
  const containers = opts.containerAreas ?? [];
  const irregular = containers.length > 0;
  const plates = result.plates ?? [];
  if (plates.length) {
    let sum = 0;
    for (let i = 0; i < plates.length; i += 1) {
      const p = plates[i];
      const isLast = p.isLast === true || i === plates.length - 1;
      if (!isLast) {
        const full = num(p.sheetAreaMm2) || (irregular ? num(containers[i]) : 0) || (plateL > 0 && plateW > 0 ? plateL * plateW : 0);
        sum += full;
        continue;
      }
      if (irregular) {
        const area = num(p.sheetAreaMm2) || num(containers[i]);
        const pct = num(p.utilization);
        if (area > 0 && pct > 0) {
          sum += pct / 100 * area;
          continue;
        }
        if (num(p.usedMm) > 0 && plateW > 0) {
          sum += num(p.usedMm) * plateW;
          continue;
        }
        sum += area;
        continue;
      }
      const usedLen = num(p.usedMm) || num(p.nestLengthMm);
      if (usedLen > 0 && plateW > 0) {
        sum += usedLen * plateW;
        continue;
      }
      sum += num(p.sheetAreaMm2) || (plateL > 0 && plateW > 0 ? plateL * plateW : 0);
    }
    return sum;
  }
  const stripW = num(result.stripWidth);
  const wid = plateW;
  if (stripW > 0 && wid > 0) return stripW * wid;
  const sheets = num(result.sheets) || num(result.costproSheets);
  if (sheets > 0 && plateL > 0 && plateW > 0) return sheets * plateL * plateW;
  return 0;
}

// scripts/assert-util2d.ts
var pass = 0;
var fail = 0;
var ok = (name, cond, extra) => {
  if (cond) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${name}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var near = (name, actual, expect, tol = 1e-6) => {
  ok(`${name}\uFF08\u671F\u671B ${expect}\uFF0C\u5B9E\u9645 ${actual}\uFF09`, Math.abs(actual - expect) <= tol, { actual, expect });
};
var eq = (name, actual, expect) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expect);
  ok(`${name}\uFF08\u671F\u671B ${b}\uFF0C\u5B9E\u9645 ${a}\uFF09`, a === b);
};
var row = (cat, size, qty, util) => {
  const c = new Array(12).fill("");
  c[0] = cat;
  c[1] = "\u6D4B\u8BD5";
  c[3] = size;
  c[4] = qty;
  c[8] = util;
  return c;
};
{
  near("A1 \u51C0\u9762\u79EF = \u957F\xD7\u5BBD\xD7\u6570\u91CF\xD7100", rowNetAreaMm2(row("\u73AF\u4FDD\u677F\u6750", "150.5\xD71.7\xD73.7", "4", "0.93")), 150.5 * 1.7 * 4 * 100);
  near("A2 \u4E0E m\xB2 \u53E3\u5F84\u4E00\u81F4\uFF08\xF71e6\uFF09", rowNetAreaMm2(row("\u73AF\u4FDD\u677F\u6750", "150.5\xD71.7\xD73.7", "4", "0.93")) / 1e6, 150.5 * 1.7 * 4 / 1e4);
  eq("A3 \u5C3A\u5BF8\u7F3A\u5BBD \u2192 0\uFF08\u7B97\u4E0D\u51FA\u5C31\u4E0D\u731C\uFF09", rowNetAreaMm2(row("\u73AF\u4FDD\u677F\u6750", "150.5", "4", "0.93")), 0);
  eq("A4 \u6570\u91CF 0 \u2192 0", rowNetAreaMm2(row("\u73AF\u4FDD\u677F\u6750", "150.5\xD71.7", "0", "0.93")), 0);
  near("A5 \u534A\u89D2 * \u4E5F\u8BA4", rowNetAreaMm2(row("\u73AF\u4FDD\u677F\u6750", "10*20", "1", "0.9")), 10 * 20 * 1 * 100);
  near("A6 \u659C\u6760 / \u4E5F\u8BA4", rowNetAreaMm2(row("\u73AF\u4FDD\u677F\u6750", "10/20", "1", "0.9")), 10 * 20 * 1 * 100);
}
{
  near("B1 \u4E24\u884C 0.93 \u2192 0.93", avgUtilOf([
    row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "2", "0.93"),
    row("\u73AF\u4FDD\u677F\u6750", "80\xD740", "1", "0.93")
  ]), 0.93);
  near("B2 0.9 \u4E0E 0.5 \u2192 \u7B97\u672F\u5E73\u5747 0.7", avgUtilOf([
    row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "2", "0.9"),
    row("\u73AF\u4FDD\u677F\u6750", "80\xD740", "1", "0.5")
  ]), 0.7);
  near("B3 \u7A7A\u5229\u7528\u7387\u884C\u4E0D\u8FDB\u5E73\u5747", avgUtilOf([
    row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "2", "0.9"),
    row("\u73AF\u4FDD\u677F\u6750", "80\xD740", "1", "")
  ]), 0.9);
  near("B4 \u6570\u91CF 0 \u7684\u884C\u4E0D\u8FDB\u5E73\u5747", avgUtilOf([
    row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "2", "0.9"),
    row("\u73AF\u4FDD\u677F\u6750", "80\xD740", "0", "0.2")
  ]), 0.9);
  eq("B5 \u5168\u7A7A \u2192 0", avgUtilOf([row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "2", "")]), 0);
}
{
  const one = [row("\u73AF\u4FDD\u677F\u6750", "150.5\xD71.7\xD73.7", "4", "0.93")];
  near("C1 \u5B9E\u9645 = \u51C0\xF7\u5229\u7528\u7387", actualAreaMm2(one), 150.5 * 1.7 * 4 * 100 / 0.93);
  near("C2 \u5229\u7528\u7387\u7A7A \u2192 \u6309 1\uFF08\u4E0D\u9664\u96F6\uFF09", actualAreaMm2([row("\u73AF\u4FDD\u677F\u6750", "10\xD710", "1", "")]), 10 * 10 * 1 * 100);
  near("C3 \u5229\u7528\u7387 0 \u2192 \u6309 1", actualAreaMm2([row("\u73AF\u4FDD\u677F\u6750", "10\xD710", "1", "0")]), 10 * 10 * 1 * 100);
  near("C4 \u591A\u884C\u7D2F\u52A0", actualAreaMm2([
    row("\u73AF\u4FDD\u677F\u6750", "10\xD710", "1", "0.5"),
    row("\u73AF\u4FDD\u677F\u6750", "10\xD710", "1", "0.5")
  ]), 2 * (10 * 10 * 1 * 100) / 0.5);
}
{
  const rows = [
    row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "2", "0.9"),
    // 净 10000 cm² ×2 = 2000000 mm²
    row("\u73AF\u4FDD\u677F\u6750", "80\xD740", "3", "0.9")
    // 净 3200 cm² ×3 = 960000 mm²
  ];
  const netSum = rows.reduce((s, r) => s + rowNetAreaMm2(r), 0);
  const consume = 2 * 1220 * 2440;
  const solved = solveUtilization2D(rows, consume);
  ok("D1 \u80FD\u7B97\u51FA\u6765", solved.ok === true, solved);
  near("D2 \u5229\u7528\u7387\u4E00\u81F4 \u2192 \u7B49\u4E8E \u9700\u6C42\u9762\u79EF\xF7\u6D88\u8017\u9762\u79EF", solved.util ?? 0, netSum / consume, 1e-9);
}
{
  const rows = [
    row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "1", "0.9"),
    row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "1", "0.5")
  ];
  const consume = 2976800;
  const solved = solveUtilization2D(rows, consume);
  const netSum = rows.reduce((s, r) => s + rowNetAreaMm2(r), 0);
  const naive = netSum / consume;
  ok("E1 \u4E24\u884C\u5229\u7528\u7387\u4E0D\u540C \u2192 \u4E0E\u7B80\u5355\u9762\u79EF\u6BD4\u4E0D\u540C", Math.abs((solved.util ?? 0) - naive) > 1e-9, {
    source: solved.util,
    naive
  });
  const net = 100 * 50 * 1 * 100;
  near("E2 \u624B\u7B97\u4E00\u81F4", solved.util ?? 0, (net / 0.9 + net / 0.5) * 0.7 / consume, 1e-12);
}
{
  const PL = 2440;
  const PW = 1220;
  const FULL = PL * PW;
  near(
    "F1 \u4E24\u5F20\u6EE1\u677F \u2192 2\xD7\u6574\u677F\u9762\u79EF",
    layoutUsedAreaOf(
      { mode: "sheets", plates: [{ usedMm: PL, sheetAreaMm2: FULL }, { usedMm: PL, sheetAreaMm2: FULL }] },
      { plateL: PL, plateW: PW }
    ),
    2 * FULL
  );
  near(
    "F2 \u6EE1\u677F + \u672B\u5F20(156mm) \u2192 \u6574\u677F + 156\xD7\u677F\u5BBD",
    layoutUsedAreaOf(
      { mode: "sheets", plates: [{ usedMm: PL, sheetAreaMm2: FULL }, { usedMm: 156, sheetAreaMm2: FULL }] },
      { plateL: PL, plateW: PW }
    ),
    FULL + 156 * PW
  );
  ok(
    "F2b \u672B\u5F20\u53EA\u7B97\u5DF2\u7528\u90E8\u5206 < \u6309\u4E24\u5F20\u6574\u677F\u7B97\uFF08\u4E0D\u865A\u9AD8\uFF09",
    layoutUsedAreaOf(
      { plates: [{ usedMm: PL }, { usedMm: 156 }] },
      { plateL: PL, plateW: PW }
    ) < 2 * FULL
  );
  const C = 5e6;
  near(
    "F3 \u4E0D\u89C4\u5219 \u6EE1\u5BB9\u5668 + \u672B\u5F20 40%",
    layoutUsedAreaOf(
      { plates: [{ sheetAreaMm2: C }, { sheetAreaMm2: C, utilization: 40 }] },
      { plateL: PL, plateW: PW, containerAreas: [C, C] }
    ),
    C + 0.4 * C
  );
  near(
    "F3b \u4E0D\u89C4\u5219 \u672B\u5F20 100% \u2192 \u4E24\u5757\u6574\u5BB9\u5668",
    layoutUsedAreaOf(
      { plates: [{ sheetAreaMm2: C }, { sheetAreaMm2: C, utilization: 100 }] },
      { containerAreas: [C, C] }
    ),
    2 * C
  );
  near(
    "F3c \u4E0D\u89C4\u5219\u672B\u5F20\u7F3A\u767E\u5206\u6BD4 \u2192 \u9000 \u5DF2\u6392\u957F\xD7\u677F\u5BBD",
    layoutUsedAreaOf(
      { plates: [{ sheetAreaMm2: C }, { sheetAreaMm2: C, usedMm: 200 }] },
      { plateW: PW, containerAreas: [C, C] }
    ),
    C + 200 * PW
  );
  near(
    "F4 \u6761\u5E26 = \u5DF2\u6392\u603B\u957F \xD7 \u677F\u5BBD",
    layoutUsedAreaOf({ mode: "strip", stripWidth: 5e3 }, { plateW: PW }),
    5e3 * PW
  );
  near(
    "F5 \u65E0\u9010\u677F\u6570\u636E \u2192 \u5F20\u6570\xD7\u6574\u677F",
    layoutUsedAreaOf({ sheets: 2 }, { plateL: PL, plateW: PW }),
    2 * FULL
  );
  eq("F6 \u7A7A\u7ED3\u679C \u2192 0", layoutUsedAreaOf({}, { plateL: PL, plateW: PW }), 0);
  eq("F7 null \u2192 0", layoutUsedAreaOf(null, { plateW: PW }), 0);
  eq("F8 \u5168\u65E0\u5C3A\u5BF8 \u2192 0\uFF08\u4E0D\u731C\uFF09", layoutUsedAreaOf({ plates: [{}] }, {}), 0);
  near("F9 \u77E9\u5F62\u8F6E\u5ED3\u9762\u79EF", polygonAreaMm2([[0, 0], [1e3, 0], [1e3, 500], [0, 500]]), 5e5);
  eq("F10 \u5C11\u4E8E\u4E09\u70B9 \u2192 0", polygonAreaMm2([[0, 0], [1, 1]]), 0);
}
{
  const rows = [row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "1", "0.9")];
  ok("G1 \u51C0\u7528\u91CF 0\uFF08\u5C3A\u5BF8\u7F3A\u5BBD\uFF09\u2192 \u62D2\u7EDD", solveUtilization2D([row("\u73AF\u4FDD\u677F\u6750", "100", "1", "0.9")], 2976800).ok === false);
  const noUtil = solveUtilization2D([row("\u73AF\u4FDD\u677F\u6750", "100\xD750", "1", "")], 2976800);
  ok("G2 \u5229\u7528\u7387\u5168\u7A7A \u2192 \u4ECD\u80FD\u7B97\u51FA\uFF08\u4E0D\u4E22\u6574\u7C7B\uFF09", noUtil.ok === true, noUtil);
  ok("G2b \u5E76\u6807\u8BB0\u7528\u4E86\u515C\u5E95", noUtil.avgFallback === true);
  near("G2c \u515C\u5E95\u503C = \u9700\u6C42\u9762\u79EF \xF7 \u6D88\u8017\u9762\u79EF", noUtil.util ?? 0, 100 * 50 * 1 * 100 / 2976800);
  ok("G3 \u6D88\u8017\u9762\u79EF 0 \u2192 \u62D2\u7EDD", solveUtilization2D(rows, 0).ok === false);
  ok("G4 \u6B63\u5E38 \u2192 ok", solveUtilization2D(rows, 2976800).ok === true);
  ok("G4b \u6709\u5229\u7528\u7387\u65F6**\u4E0D**\u6807\u8BB0\u515C\u5E95", solveUtilization2D(rows, 2976800).avgFallback === void 0);
  const big = solveUtilization2D(rows, 1e3);
  ok("G5 \u53EF >1\uFF08\u4E0D\u62E6\uFF09", (big.util ?? 0) > 1, big);
  ok("G6 >1 \u4ECD ok", big.ok === true);
}
{
  near("H1 \u53D6\u5229\u7528\u7387\u5217", rowUtil(row("\u73AF\u4FDD\u677F\u6750", "10\xD710", "1", "0.93")), 0.93);
  eq("H2 \u7A7A \u2192 0", rowUtil(row("\u73AF\u4FDD\u677F\u6750", "10\xD710", "1", "")), 0);
}
console.log(`
[\u4E8C\u7EF4\u53CD\u63A8\u5229\u7528\u7387] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
