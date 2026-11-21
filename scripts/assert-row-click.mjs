// scripts/assert-row-click.ts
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
var tsx = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
var trBlock = (() => {
  const m = tsx.match(/<tr\s+key=\{row\.rid\}[\s\S]*?onContextMenu=\{[\s\S]*?\n\s*\}\}/);
  return m ? m[0] : "";
})();
var headBlock = (() => {
  const m = tsx.match(/<td\s+className="review-row-head"[\s\S]*?\{\.\.\.V\}/);
  return m ? m[0] : "";
})();
{
  ok("A0 \u627E\u5230 tr \u5757", trBlock.length > 0);
  ok("A1 \u2605<tr> \u91CC\u4E0D\u518D\u8C03 onRowClick\uFF08\u70B9\u5355\u5143\u683C\u4E0D\u5F39\u7A97\uFF09", !/onRowClick\?\./.test(trBlock), "\u539F\u6765\u6302\u5728\u8FD9\u91CC \u2192 \u70B9\u4EFB\u4F55\u5355\u5143\u683C\u90FD\u5F39");
  ok("A2 <tr> \u4ECD\u4FDD\u7559\u300C\u6362\u884C\u4E0D\u6362\u5217\u300D\u7684\u951A\u70B9\u903B\u8F91", /setAnchor\(\{ row: rowIndex/.test(trBlock), "\u5220\u89E6\u53D1\u70B9\u4E0D\u80FD\u8FDE\u5E26\u5220\u6389 tr \u81EA\u5DF1\u7684\u804C\u8D23");
  ok("A3 <tr> \u4ECD\u4FDD\u7559\u53CC\u51FB\u4FDD\u62A4\uFF08detail>1 \u4E0D\u52A8\u951A\u70B9\uFF09", /event\.detail > 1/.test(trBlock));
}
{
  ok("B0 \u627E\u5230\u884C\u53F7\u683C\u5757", headBlock.length > 0);
  ok("B1 \u2605\u884C\u53F7\u683C\u4E0D\u518D\u76F4\u63A5\u4E0A\u62A5\uFF08\u907F\u514D\u4E0E effect \u91CD\u590D\u4E0A\u62A5\uFF09", !/onRowClick\?\.\(rowIndex\)/.test(headBlock), "\u884C\u53F7 click + effect \u90FD\u62A5 = toggle \u4E24\u6B21 = \u5F00\u4E86\u53C8\u5173");
  ok("B2 \u2605\u4E0A\u62A5\u6536\u655B\u5230 selectedRows \u7684 effect", /useEffect\(\(\) => \{[\s\S]{0,400}onRowClickRef\.current\?\.\(/.test(tsx), "6 \u4E2A\u5199\u5165\u53E3\u4E00\u5904\u4E0D\u6F0F");
}
{
  ok(
    "C1 \u2605\u591A\u9009\u884C\u4E5F\u4E0A\u62A5\uFF08\u5F39\u6700\u540E\u70B9\u7684\u90A3\u884C\uFF09",
    (() => {
      const onClickPart = headBlock.slice(headBlock.indexOf("onClick"));
      return !/selectedRows\.size > 1[^;]*return/.test(onClickPart);
    })()
  );
  ok("C2 \u884C\u53F7\u683C\u4ECD\u6709 onMouseDown\uFF08\u9009\u6574\u884C\uFF09", /onMouseDown=\{\(event\) => handleRowHeadDown/.test(headBlock));
  ok("C3 \u9009\u4E2D\u6574\u884C\u7684\u5224\u5B9A\u4ECD\u8986\u76D6\u5168\u90E8\u5217", /setRect\([^)]*columns\.length - 1\)/.test(tsx));
}
{
  const review = strip(read("src/app/editor/business/nodes/reviewNode.tsx"));
  ok("D1 \u6838\u5BF9\u8868\u4ECD\u4F20 onRowClick", /onRowClick=\{/.test(review));
  ok("D2 \u6838\u5BF9\u8868\u70B9\u884C \u2192 \u9AD8\u4EAE\u6EAF\u6E90\u5230\u771F\u8EAB", /resolveTrueOwner/.test(review) && /highlightRid/.test(review));
  const hits = (tsx.match(/onRowClickRef\.current\?\.\(/g) ?? []).length;
  ok("D3 \u2605\u5185\u6838\u91CC\u53EA\u6709\u4E00\u5904\u4E0A\u62A5\uFF08effect\uFF0C\u552F\u4E00 owner\uFF09", hits === 1, `\u5B9E\u9645 ${hits} \u5904`);
  ok("D4 \u2605\u4E0A\u62A5 null \u8868\u793A\u9000\u51FA\u6838\u5BF9\uFF08\u6E05\u7A7A\u9009\u4E2D\uFF09", /onRowClickRef\.current\?\.\(idx >= 0 \? idx : null\)/.test(tsx));
}
console.log(`[\u70B9\u884C\u51FA\u653E\u5927\u7A97] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
