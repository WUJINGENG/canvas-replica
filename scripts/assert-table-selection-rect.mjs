// src/app/editor/business/table/selection-rect.ts
function resolveSelectionRect(anchor, selEnd, externalCell) {
  if (anchor && selEnd) {
    return {
      r1: Math.min(anchor.row, selEnd.row),
      r2: Math.max(anchor.row, selEnd.row),
      c1: Math.min(anchor.col, selEnd.col),
      c2: Math.max(anchor.col, selEnd.col)
    };
  }
  if (externalCell) {
    return { r1: externalCell.row, r2: externalCell.row, c1: externalCell.col, c2: externalCell.col };
  }
  return null;
}

// scripts/assert-table-selection-rect.ts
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
var eq = (n, actual, expected) => ok(n, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });
eq("\u62D6\u9009\uFF1A\u5DE6\u4E0A\u2192\u53F3\u4E0B \u5F52\u4E00\u6210\u77E9\u5F62", resolveSelectionRect({ row: 0, col: 0 }, { row: 1, col: 2 }, null), {
  r1: 0,
  r2: 1,
  c1: 0,
  c2: 2
});
eq("\u62D6\u9009\uFF1A\u53F3\u4E0B\u2192\u5DE6\u4E0A \u540C\u6837\u5F52\u4E00\uFF08\u884C\u5217\u90FD\u53D6\u5C0F\u5230\u5927\uFF09", resolveSelectionRect({ row: 2, col: 2 }, { row: 0, col: 1 }, null), {
  r1: 0,
  r2: 2,
  c1: 1,
  c2: 2
});
eq("\u5355\u51FB\u4E00\u683C \u2192 \u5355\u683C\u9009\u533A", resolveSelectionRect({ row: 1, col: 3 }, { row: 1, col: 3 }, null), {
  r1: 1,
  r2: 1,
  c1: 3,
  c2: 3
});
eq("\u672C\u5730\u6CA1\u6709\u9009\u533A \u2192 \u7528\u5916\u90E8\u7126\u70B9\u683C\uFF08\u8FDE\u4F53\u9AD8\u4EAE\u4ECD\u5728\uFF09", resolveSelectionRect(null, null, { row: 4, col: 5 }), {
  r1: 4,
  r2: 4,
  c1: 5,
  c2: 5
});
eq(
  "\u2605 \u672C\u5730\u9009\u533A\u4F18\u5148\u4E8E\u5916\u90E8\u7126\u70B9\u683C\uFF08\u62D6\u9009\u5931\u6548\u7684\u6839\u56E0\uFF0C\u5FC5\u987B\u56DE\u5F52\uFF09",
  resolveSelectionRect({ row: 2, col: 0 }, { row: 3, col: 1 }, { row: 9, col: 9 }),
  { r1: 2, r2: 3, c1: 0, c2: 1 }
);
ok("\u90FD\u6CA1\u6709 \u2192 \u4E0D\u9AD8\u4EAE\uFF08null\uFF09", resolveSelectionRect(null, null, null) === null);
console.log(`
[\u8868\u683C\u9009\u533A\u77E9\u5F62] ${pass} \u901A\u8FC7 / ${fail} \u5931\u8D25`);
if (fail) process.exit(1);
