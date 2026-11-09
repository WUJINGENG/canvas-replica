// src/app/editor/business/layout/usage.ts
var STRIP_LENGTH_CATEGORIES = ["\u4EBA\u9020\u9769", "\u5E03\u7C7B", "\u8F85\u5E03"];
var HIDE_BASE = 825;
var HIDE_VERSION_SCALE = 10;
var M2_TO_SF = 10.76;
function genericUsage(input) {
  if (input.mode === "strip") {
    const used = Number(input.stripUsedMm) || 0;
    if (!(used > 0)) return null;
    return {
      value: used / 1e3,
      formula: `\u5377\u6750\u6392\u7248\u957F\u5EA6 ${Math.round(used)} mm \u2192 ${(used / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
    };
  }
  const L = Number(input.plateL) || 0;
  if (!(L > 0)) return null;
  const n = Number(input.sheets) || input.plates.length || 0;
  if (n <= 0) return null;
  const last = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
  return {
    value: n - 1 + last / L,
    formula: `${n} \u5F20 = \u524D ${Math.max(0, n - 1)} \u5F20\u6574\u5F20 + \u672B\u5F20\u5B9E\u6392 ${Math.round(last)} mm \xF7 \u677F\u957F ${Math.round(L)} mm`
  };
}
function layoutUsageOf(input) {
  const n = Number(input.sets) > 0 ? Number(input.sets) : 1;
  if (input.category === "\u5934\u5C42\u725B\u76AE" && input.mode === "sheets") {
    const plates = input.plates;
    const areas = input.containersAreaM2;
    const version = Number(input.hideVersion) || 0;
    if (plates.length && areas && areas.length === plates.length && version > 0) {
      const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
      let sum = 0;
      let ok = true;
      const flags = [];
      plates.forEach((p, i) => {
        const areaM2 = Number(areas[i]) || 0;
        if (!(areaM2 > 0)) {
          ok = false;
          return;
        }
        const last = typeof p.isLast === "boolean" ? p.isLast : i === plates.length - 1;
        const fill = Number(p.fillDensity) || 0;
        const denom = last && fill > 0 ? full / (fill / 100) : full;
        sum += areaM2 * M2_TO_SF / denom;
        flags[i] = last && fill > 0;
      });
      if (ok && sum > 0) {
        return {
          value: sum / n,
          formula: `\u725B\u76AE\u9010\u5F20\uFF1A\u7248\u672C\u6570 ${version}\uFF5C\u6EE1\u76AE\u5F53\u91CF ${full.toFixed(4)}\uFF5C` + plates.map(
            (p, i) => `#${i + 1} ${(Number(areas[i]) || 0).toFixed(3)}m\xB2${flags[i] ? `\xD7\u5BC6\u5EA6${Number(p.fillDensity).toFixed(1)}%\uFF08\u5B98\u65B9\u6700\u540E\u4E00\u5F20\uFF09` : "\uFF08\u6EE1\u76AE\uFF09"}`
          ).join(" ")
        };
      }
    }
  }
  if (STRIP_LENGTH_CATEGORIES.includes(input.category)) {
    let usedMm = 0;
    let how = "";
    if (input.mode === "strip") {
      usedMm = Number(input.stripUsedMm) || 0;
      how = "\u5377\u6750\u6392\u7248\u957F\u5EA6";
    } else {
      const L = Number(input.plateL) || 0;
      const sheetN = Number(input.sheets) || input.plates.length || 0;
      if (L > 0 && sheetN > 0) {
        const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
        usedMm = (sheetN - 1) * L + lastUsed;
        how = `\u56FA\u5B9A\u677F\u6750 ${sheetN} \u5F20 \xD7 \u677F\u957F ${Math.round(L)} mm\uFF08\u672B\u5F20\u5B9E\u6392 ${Math.round(lastUsed)} mm\uFF09`;
      }
    }
    if (usedMm > 0) {
      return {
        value: usedMm / 1e3 / n,
        formula: `${input.category} \u6392\u7248\u957F\u5EA6 ${Math.round(usedMm)} mm \u2192 ${(usedMm / 1e3).toFixed(3)} \u7C73\uFF08${how}\uFF1B\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
      };
    }
  }
  const u = genericUsage(input);
  if (!u || !(u.value > 0)) return { value: 0, formula: "" };
  return { value: u.value / n, formula: `${u.formula}\uFF5C\xF7 \u5957\u6570 ${n}` };
}

// scripts/assert-layout-usage.ts
var pass = 0;
var failures = [];
function near(name, actual, expected, eps, evidence) {
  if (Math.abs(actual - expected) <= eps) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${actual}
    \u671F\u671B=${expected}\xB1${eps}
    \u4F9D\u636E=${evidence}`);
}
function eq(name, actual, expected, evidence) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${a}
    \u671F\u671B=${b}
    \u4F9D\u636E=${evidence}`);
}
function plate(i, usedMm, fillDensity = 0, isLast) {
  const p = { index: i + 1, items: 1, usedMm, fillDensity };
  if (typeof isLast === "boolean") p.isLast = isLast;
  return p;
}
var base = {
  category: "\u73AF\u4FDD\u677F\u6750",
  mode: "sheets",
  stripUsedMm: 0,
  plateL: 2e3,
  sheets: 2,
  plates: [plate(0, 1950), plate(1, 800)]
};
eq("STRIP_LENGTH_CATEGORIES \u9010\u5B57", STRIP_LENGTH_CATEGORIES, ["\u4EBA\u9020\u9769", "\u5E03\u7C7B", "\u8F85\u5E03"], "WoodPage.jsx:117");
{
  const r = layoutUsageOf(base);
  near("\u677F\u6750\uFF1A(n\u22121)+\u672B\u5F20\xF7\u677F\u957F", r.value, 1.4, 1e-9, "WoodPage.jsx:265\uFF1B\u624B\u7B97 1+0.4=1.4");
}
{
  const r = layoutUsageOf({ ...base, sheets: 1, plates: [plate(0, 2e3)] });
  near("\u4E00\u5F20\u6392\u6EE1 = 1 \u5F20", r.value, 1, 1e-9, "WoodPage.jsx:256\u300C\u4E00\u5F20\u677F\u6392\u6EE1\u2192\u7528\u91CF=1\u5F20\u2713\u300D");
}
{
  const r = layoutUsageOf({ ...base, plateL: 0 });
  eq("\u677F\u957F\u7F3A\u5931 \u2192 0\uFF08\u4E0D\u731C\uFF09", r.value, 0, "actualUsageOf L259 !(L>0) return null");
}
{
  const r = layoutUsageOf({ ...base, mode: "strip", stripUsedMm: 4880 });
  near("\u6761\u5E26\uFF1A\u957F\u5EA6\xF71000=\u7C73", r.value, 4.88, 1e-9, "WoodPage.jsx:249\uFF1B4880/1000");
  eq("\u6761\u5E26\u516C\u5F0F\u6587\u6848\u542B'\u4E0D\u662F\u5BBD\u5E45'", r.formula.includes("\u4E0D\u662F\u5BBD\u5E45"), true, "WoodPage.jsx:251 \u539F\u6587\u5F3A\u8C03");
}
{
  const r = layoutUsageOf({ ...base, category: "\u5E03\u7C7B" });
  near("\u5E03\u7C7B\u677F\u6750\uFF1A((n\u22121)\xD7L+\u672B\u5F20)/1000", r.value, 2.8, 1e-9, "WoodPage.jsx:506\uFF1B\u624B\u7B97 2800/1000");
}
{
  const r = layoutUsageOf({ ...base, category: "\u4EBA\u9020\u9769", mode: "strip", stripUsedMm: 3500 });
  near("\u4EBA\u9020\u9769\u5377\u6750\uFF1Astrip \u957F\u5EA6", r.value, 3.5, 1e-9, "WoodPage.jsx:498");
}
{
  const r = layoutUsageOf({
    ...base,
    category: "\u5934\u5C42\u725B\u76AE",
    plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
    containersAreaM2: [4, 3],
    hideVersion: 95
  });
  near("\u725B\u76AE\u9010\u5F20\uFF08\u542B\u4F59\u6599\u6253\u6298\uFF09", r.value, 43.04 / (825 / 950) + 32.28 / (825 / 950 / 0.8), 1e-9, "WoodPage.jsx:447-471 \u624B\u7B97");
  eq("\u725B\u76AE\u516C\u5F0F\u6587\u6848\u6807\u4E86\u6700\u540E\u4E00\u5F20", r.formula.includes("\u5B98\u65B9\u6700\u540E\u4E00\u5F20"), true, "WoodPage.jsx:479");
}
{
  const r1 = layoutUsageOf({
    ...base,
    category: "\u5934\u5C42\u725B\u76AE",
    plates: [plate(0, 1900, 90), plate(1, 800, 80)],
    containersAreaM2: [4, 3],
    hideVersion: 95
  });
  const r2 = layoutUsageOf({
    ...base,
    category: "\u5934\u5C42\u725B\u76AE",
    plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
    containersAreaM2: [4, 3],
    hideVersion: 95
  });
  near("isLast \u515C\u5E95=\u5165\u53C2\u6700\u540E\u4E00\u5F20", r1.value, r2.value, 1e-9, "WoodPage.jsx:469 \u540C\u6B3E\u515C\u5E95");
  const r3 = layoutUsageOf({
    ...base,
    category: "\u5934\u5C42\u725B\u76AE",
    plates: [plate(0, 1900, 90, false), plate(1, 800, 80, false)],
    containersAreaM2: [4, 3],
    hideVersion: 95
  });
  near("\u663E\u5F0F false \u4E0D\u6253\u6298", r3.value, 43.04 / (825 / 950) + 32.28 / (825 / 950), 1e-9, "\u4E24\u677F\u90FD\u6309\u6EE1\u76AE\u5F53\u91CF");
}
{
  const r1 = layoutUsageOf({ ...base, category: "\u5934\u5C42\u725B\u76AE", hideVersion: 95 });
  near("\u725B\u76AE\u7F3A\u8F6E\u5ED3 \u2192 \u843D\u56DE\u2462", r1.value, 1.4, 1e-9, "WoodPage.jsx:420-421 \u6570\u636E\u4E0D\u9F50\u843D\u56DE");
  const r2 = layoutUsageOf({ ...base, category: "\u5934\u5C42\u725B\u76AE", containersAreaM2: [4, 3], hideVersion: 0 });
  near("\u725B\u76AE\u65E0\u7248\u672C\u6570 \u2192 \u843D\u56DE\u2462", r2.value, 1.4, 1e-9, "usageRidIndex.js:102 \u8FD4\u56DE0\u2192\u8C03\u7528\u65B9\u653E\u5F03");
  const r3 = layoutUsageOf({ ...base, category: "\u5934\u5C42\u725B\u76AE", containersAreaM2: [4], hideVersion: 95 });
  near("\u725B\u76AE\u5F20\u6570\u4E0D\u7B26 \u2192 \u843D\u56DE\u2462", r3.value, 1.4, 1e-9, "WoodPage.jsx:441-442 \u4E0D\u731C");
}
{
  const r = layoutUsageOf({ ...base, sets: 2 });
  near("\u677F\u6750 \xF7 \u5957\u6570", r.value, 0.7, 1e-9, "WoodPage.jsx:524 u.value/n\uFF1B1.4/2");
  const rh = layoutUsageOf({
    ...base,
    category: "\u5934\u5C42\u725B\u76AE",
    plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
    containersAreaM2: [4, 3],
    hideVersion: 95,
    sets: 10
  });
  const rFull = layoutUsageOf({
    ...base,
    category: "\u5934\u5C42\u725B\u76AE",
    plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
    containersAreaM2: [4, 3],
    hideVersion: 95
  });
  near("\u725B\u76AE \xF7 \u5957\u6570", rh.value, rFull.value / 10, 1e-9, "WoodPage.jsx:476 sum/n");
}
{
  const r = layoutUsageOf({ ...base, category: "\u5E03\u7C7B", plateL: 0, sheets: 0, plates: [] });
  eq("\u5168\u7F3A \u2192 0", r.value, 0, "WoodPage.jsx:493 \u7B97\u4E0D\u51FA\u957F\u5EA6\u843D\u56DE\u65E7\u53E3\u5F84\uFF1B\u65E7\u53E3\u5F84\u4E5F\u7F3A \u2192 0");
}
console.log(`
[\u7528\u91CF\u4E09\u53E3\u5F84] \u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log("[\u7528\u91CF\u4E09\u53E3\u5F84] \u5168\u90E8\u901A\u8FC7 \u2705");
