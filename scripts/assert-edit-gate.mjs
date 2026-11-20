// scripts/assert-edit-gate.ts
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
{
  const ed = read("src/app/editor/state/editability.ts");
  ok("A1 \u9608\u503C = 0.52\uFF08\u4E1A\u52A1\u51B3\u7B56\uFF0C\u552F\u4E00 owner\uFF09", /export const EDITABLE_SCALE_THRESHOLD = 0\.52;/.test(ed));
  const gateUsers = ["src/app/editor/business/nodes/ImageBizNode.tsx", "src/app/editor/business/nodes/dxfNode.tsx"];
  for (const f of gateUsers) {
    ok(`A2 ${f.split("/").pop()} \u4E0D\u5199\u6B7B\u7F29\u653E\u6570\u5B57`, !/scale\s*>=\s*0\.\d/.test(strip(read(f))));
  }
}
{
  const opCards = [
    "src/app/editor/business/nodes/ImageBizNode.tsx",
    "src/app/editor/business/nodes/dxfNode.tsx",
    "src/app/editor/business/nodes/contourNode.tsx",
    "src/app/editor/business/nodes/layoutNode.tsx",
    "src/app/editor/business/bom/BomNode.tsx",
    "src/app/editor/nodes/GroupNode.tsx"
  ];
  for (const f of opCards) {
    const body = strip(read(f));
    const name = f.split("/").pop();
    ok(`B1 ${name} \u7528 doc.canEdit`, /doc\.canEdit/.test(body));
    ok(`B2 ${name} \u4E0D\u518D\u7ED1\u7F29\u653E\u95E8 doc.editable`, !/doc\.editable\(/.test(body));
  }
  const tf = strip(read("src/app/editor/business/nodes/transformNode.tsx"));
  ok("B3 \u53D8\u6362\u5361\u91C7\u7EB3\u6309\u94AE\u7528\u6743\u9650", /disabled=\{!doc\.canEdit/.test(tf) && !/doc\.editable\(/.test(tf));
  const wd = strip(read("src/app/editor/business/layout/useWood1D.ts"));
  ok("B4 \u4E00\u7EF4\u6392\u7248\u64CD\u4F5C\u7528\u6743\u9650", /doc\.canEdit/.test(wd) && !/doc\.editable\(/.test(wd));
}
{
  const tableBodies = [
    "src/app/editor/business/table/TableEditorCore.tsx",
    "src/app/editor/nodes/table/TableGrid.tsx",
    "src/app/editor/business/nodes/reviewNode.tsx",
    "src/app/editor/nodes/TableNode.tsx",
    "src/app/editor/view/TableFullscreenPanel.tsx"
  ];
  for (const f of tableBodies) {
    ok(`C1 ${f.split("/").pop()} \u683C\u5185\u7F16\u8F91\u4ECD\u8D70\u7F29\u653E\u95E8`, /doc\.editable\(node\.id\)/.test(read(f)));
  }
  const sh = strip(read("src/app/editor/business/nodes/SheetBizNode.tsx"));
  ok("C2 \u7528\u6599\u8868\u683C\u5185\u4FDD\u7559\u7F29\u653E\u95E8", /const editable = doc\.editable\(node\.id\);/.test(sh));
  ok("C3 \u7528\u6599\u8868\u64CD\u4F5C\u6309\u94AE\u7528\u6743\u9650", /const canOperate = doc\.canEdit;/.test(sh) && /disabled=\{busy !== "" \|\| !canOperate\}/.test(sh));
}
{
  const sp = read("src/app/editor/nodes/table/TableStaticPreview.tsx");
  ok("D1 \u9884\u89C8\u63D0\u793A\u6587\u6848\u5F15\u7528\u5E38\u91CF\uFF08\u9608\u503C\u6539\u4E86\u6587\u6848\u81EA\u52A8\u8DDF\uFF09", /Math\.round\(EDITABLE_SCALE_THRESHOLD \* 100\)/.test(sp));
  const bom = strip(read("src/app/editor/business/bom/BomNode.tsx"));
  ok("D2 BOM \u6838\u7B97\u7981\u7528\u6587\u6848\u4E0D\u518D\u63D0\u7F29\u653E", !/放大到 \d+%/.test(bom), "\u6838\u7B97\u73B0\u5728\u53EA\u770B\u6743\u9650\uFF0C\u63D0\u7F29\u653E\u4F1A\u8BEF\u5BFC");
}
console.log(`[\u5224\u636E\u5206\u5DE5] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
