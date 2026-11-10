// src/app/editor/business/layout/mergeOutcome.ts
function lacksStats(o) {
  if (!o) return true;
  if (o.nestSummary && Number(o.nestSummary.utilization) > 0) return false;
  const plates = Array.isArray(o.costproPlates) ? o.costproPlates : [];
  return !plates.some((p) => Number(p?.utilization) > 0);
}
function mergeOutcomeStats(final, best) {
  if (!best) return final;
  const out = { ...final };
  const finalUtil = Number(final.nestSummary?.utilization) || 0;
  if (finalUtil <= 0 && Number(best.nestSummary?.utilization) > 0) {
    out.nestSummary = best.nestSummary;
  }
  const finalPlates = Array.isArray(final.costproPlates) ? final.costproPlates : [];
  const finalHasUtil = finalPlates.some((p) => Number(p?.utilization) > 0);
  if (!finalHasUtil) {
    const bestPlates = Array.isArray(best.costproPlates) ? best.costproPlates : [];
    if (bestPlates.some((p) => Number(p?.utilization) > 0)) out.costproPlates = bestPlates;
  }
  if (out.costproStripWidth === void 0 && best.costproStripWidth !== void 0) {
    out.costproStripWidth = best.costproStripWidth;
  }
  return out;
}

// scripts/assert-layout-merge.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });
var mk = (o) => ({
  sheets: 1,
  stripWidth: 2440,
  mode: "sheets",
  placements: [],
  ...o
});
ok("A1 \u7A7A\u5BF9\u8C61\u7B97\u7F3A", lacksStats(mk({})));
ok("A2 \u6709 nestSummary.utilization \u7B97\u6709", !lacksStats(mk({ nestSummary: { utilization: 82 } })));
ok("A3 \u6709\u9010\u677F utilization \u7B97\u6709", !lacksStats(mk({ costproPlates: [{ utilization: 70 }] })));
ok("A4 utilization=0 \u4ECD\u7B97\u7F3A", lacksStats(mk({ nestSummary: { utilization: 0 } })));
ok("A5 null \u7B97\u7F3A", lacksStats(null));
{
  const final = mk({});
  const best = mk({ nestSummary: { utilization: 82 } });
  const out = mergeOutcomeStats(final, best);
  eq("B1 \u8865\u4E0A\u4E86 nestSummary", out.nestSummary, best.nestSummary);
}
{
  const final = mk({ costproPlates: [{ index: 1, items: 16, usedMm: 1 }] });
  const best = mk({ costproPlates: [{ index: 1, items: 16, utilization: 68.5 }] });
  const out = mergeOutcomeStats(final, best);
  eq("B2 \u9010\u677F\u7EDF\u8BA1\u88AB\u8865\u9F50", out.costproPlates[0].utilization, 68.5);
}
{
  const final = mk({ nestSummary: { utilization: 90 } });
  const best = mk({ nestSummary: { utilization: 82 } });
  const out = mergeOutcomeStats(final, best);
  eq("B3 \u6700\u7EC8\u7ED3\u679C\u4F18\u5148\uFF0C\u4E0D\u88AB best \u8986\u76D6", out.nestSummary.utilization, 90);
}
{
  const final = mk({ costproPlates: [{ index: 1, utilization: 75 }] });
  const best = mk({ costproPlates: [{ index: 1, utilization: 68 }] });
  const out = mergeOutcomeStats(final, best);
  eq("B4 \u9010\u677F\u5DF2\u6709\u503C\u4E0D\u8986\u76D6", out.costproPlates[0].utilization, 75);
}
{
  const final = mk({});
  const out1 = mergeOutcomeStats(final, null);
  eq("B5 best \u4E3A null \u2192 \u539F\u6837", out1, final);
  const out2 = mergeOutcomeStats(final, mk({}));
  ok("B6 best \u4E5F\u7F3A \u2192 \u4ECD\u65E0 nestSummary", out2.nestSummary === void 0);
}
{
  const final = mk({ sheets: 3, stripWidth: 5e3 });
  const best = mk({ sheets: 1, stripWidth: 2440, nestSummary: { utilization: 80 } });
  const out = mergeOutcomeStats(final, best);
  eq("B7 sheets \u7528 final", out.sheets, 3);
  eq("B8 stripWidth \u7528 final", out.stripWidth, 5e3);
}
{
  const final = mk({});
  const best = mk({ nestSummary: { utilization: 82 } });
  mergeOutcomeStats(final, best);
  ok("B9 final \u672A\u88AB\u5C31\u5730\u4FEE\u6539", final.nestSummary === void 0);
}
console.log(`
[\u6392\u7248\u7EDF\u8BA1\u8865\u9F50] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
