// scripts/assert-review-exit.ts
import { readFileSync } from "node:fs";
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var read = (p) => readFileSync(p, "utf8");
var strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
var core = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
var stage = strip(read("src/app/editor/EditorStage.tsx"));
var review = strip(read("src/app/editor/business/nodes/reviewNode.tsx"));
var sheet = strip(read("src/app/editor/business/nodes/SheetBizNode.tsx"));
{
  ok("0 \u2605\u4E0A\u62A5\u6536\u655B\u5230 selectedRows \u7684 effect\uFF086 \u4E2A\u5199\u5165\u53E3\u4E00\u5904\u4E0D\u6F0F\uFF09", /onRowClickRef\.current\?\.\(idx >= 0 \? idx : null\)/.test(core));
  ok("1 \u26051 \u884C = \u4E0A\u62A5\u8BE5\u884C\uFF1B0 \u884C/\u591A\u884C = \u4E0A\u62A5 null", /selectedRows\.size === 1 \? \[\.\.\.selectedRows\]\[0\] : null/.test(core));
  ok("2 onRowClickRef \u7528 ref \u5B58\uFF08\u907F\u514D\u7236\u7EC4\u4EF6\u6362\u51FD\u6570\u5BFC\u81F4 effect \u91CD\u8DD1\uFF09", /const onRowClickRef = useRef\(onRowClick\)/.test(core));
  ok("3 \u884C\u53F7\u683C\u4E0D\u518D\u76F4\u63A5\u4E0A\u62A5\uFF08\u907F\u514D\u91CD\u590D \u2192 toggle \u62B5\u6D88\uFF09", !/onRowClick\?\.\(rowIndex\)/.test(core));
}
{
  ok("A1 \u2605\u540C rid \u518D\u70B9 \u2192 \u6E05\u7A7A\u9009\u4E2D\uFF08\u8DEF\u5F84 A\uFF09", /selectedRows\.size === 1 && selectedRows\.has\(rid\)/.test(core), "\u8868\u683C\u4FA7 toggle\uFF0C\u518D\u7531 effect \u4E0A\u62A5 null");
}
{
  ok("B1 \u2605Esc \u6E05\u9009\u533A\u65F6\u8FDE\u5E26\u6E05\u884C\u9009\u4E2D\uFF08\u8DEF\u5F84 B\uFF09", /clearSelection\(\);[\s\S]{0,400}setSelectedRows\(new Set\(\)\)/.test(core));
  ok("B2 Esc \u5728\u6CA1\u6709\u77E9\u5F62\u9009\u533A\u65F6\u4E5F\u80FD\u6E05\u884C\u9009\u4E2D", (() => {
    const m = core.match(/input\.key === "Escape"[\s\S]{0,900}?return false;/);
    return !!m && (m[0].match(/setSelectedRows\(new Set\(\)\)/g) ?? []).length >= 2;
  })());
  ok("B3 Esc \u4E09\u5C42\u987A\u5E8F\uFF1A\u7F16\u8F91 > \u9009\u533A > \u9009\u4E2D\u884C", (() => {
    const m = core.match(/input\.key === "Escape"[\s\S]*?return false;/);
    if (!m) return false;
    const iEdit = m[0].indexOf("editingRef.current");
    const iSel = m[0].indexOf("clearSelection()");
    const iRow = m[0].indexOf("setSelectedRows(new Set())");
    return iEdit >= 0 && iSel > iEdit && iRow > iSel;
  })());
}
{
  ok("C1 \u2605\u70B9\u7A7A\u767D\u6E05\u9AD8\u4EAE\uFF08\u8DEF\u5F84 C\uFF09", /onSelection: \(ids\) => \{[\s\S]{0,200}if \(ids\.length === 0\) setHighlightedRid\(null\)/.test(stage));
}
{
  ok("D1 \u2605\u6838\u5BF9\u8868\u4E0A\u62A5 null \u65F6\u6E05\u7A7A\u9AD8\u4EAE\uFF08\u8DDF\u968F\u8868\u683C\u9009\u4E2D\uFF09", /rowIndex === null[\s\S]{0,120}doc\.highlightRid\?\.\(""\)/.test(review));
  ok("D2 \u2605\u7528\u6599\u8868\u540C\u6837\u5904\u7406 null", /rowIndex === null[\s\S]{0,120}doc\.highlightRid\?\.\(""\)/.test(sheet));
}
{
  ok("E1 \u2605highlightRid \u6539\u6210\u8BBE\u503C/\u6E05\u7A7A\uFF08\u4E0D\u518D toggle\uFF09", /setHighlightedRid\(rid \? rid : null\)/.test(stage));
  ok("E2 \u2605\u4E0D\u518D\u6709 prev === rid ? null : rid\uFF08\u90A3\u662F\u53CC\u91CD\u4E0A\u62A5\u4F1A\u4E92\u76F8\u62B5\u6D88\u7684\u6839\u6E90\uFF09", !/prev === rid \? null : rid/.test(stage));
}
console.log(`[\u53D6\u6D88\u9009\u4E2D=\u9000\u51FA\u6838\u5BF9] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
