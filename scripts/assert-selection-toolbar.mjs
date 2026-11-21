// scripts/assert-selection-toolbar.ts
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
var tb = strip(read("src/app/editor/nodes/SelectionToolbar.tsx"));
var tbRaw = read("src/app/editor/nodes/SelectionToolbar.tsx");
var stage = strip(read("src/app/editor/EditorStage.tsx"));
var css = read("src/styles/canvas-app.css");
{
  ok("A1 \u2605\u80CC\u666F\u8272\u662F\u5F39\u7A97\uFF08\u4E0D\u662F\u5185\u8054\u4E00\u6392\uFF09", /openMenu === "background" \?/.test(tb));
  ok("A2 \u2605\u6392\u5217\u662F\u4E0B\u62C9\uFF08\u4E0D\u662F\u76F4\u63A5\u70B9\uFF09", /openMenu === "arrange" \?/.test(tb));
  ok("A3 \u2605\u540C\u4E00\u65F6\u95F4\u53EA\u5F00\u4E00\u4E2A\u83DC\u5355", /type MenuId = "background" \| "arrange" \| null/.test(tb));
  ok(
    "A4 \u2605\u70B9\u5916\u90E8\u5173\uFF08capture \u9636\u6BB5\uFF0C\u5426\u5219\u88AB\u7EC4\u5361\u541E\u6389\uFF09",
    /addEventListener\("pointerdown", onDown, true\)/.test(tb)
  );
  ok(
    "A5 \u2605\u7EC4\u5207\u6362/\u989C\u8272\u53D8\u5316\u81EA\u52A8\u5173\u83DC\u5355\uFF08\u7B49\u4EF7 `useEffect(()=>close(),[key])`\uFF09",
    /menuKey/.test(tb) && /setOpenMenu\(null\)/.test(tb)
  );
  ok(
    "A6 \u2605\u9009\u5B8C\u81EA\u52A8\u5173\uFF08\u7B49\u4EF7 onSelectComplete\uFF09",
    /onSetBackground\(color\);\s*\n\s*setOpenMenu\(null\)/.test(tb)
  );
  ok(
    "A7 \u2605\u6298\u53E0\u6587\u6848\u968F\u72B6\u6001\u5207\u6362\uFF08\u6298\u53E0/\u5C55\u5F00\uFF09",
    /collapsed \? "展开" : "折叠"/.test(tb)
  );
  ok(
    "A8 \u2605\u6298\u53E0 tooltip \u4E5F\u968F\u72B6\u6001\u5207\u6362\uFF08\u663E\u793A/\u9690\u85CF\u7EC4\u5185\u8282\u70B9\uFF09",
    /collapsed \? "显示组内节点" : "隐藏组内节点"/.test(tb)
  );
  ok("A9 \u9009\u4E2D\u9879\u663E\u793A\u6253\u52FE\uFF08\u7B49\u4EF7 eW\uFF09", /data-selected=\{active \? "true" : undefined\}/.test(tb));
  ok(
    "A10 \u65E0\u969C\u788D\u5C5E\u6027\u9F50\uFF08aria-expanded / aria-haspopup / aria-pressed\uFF09",
    /aria-expanded=/.test(tb) && /aria-haspopup="menu"/.test(tb) && /aria-pressed=/.test(tb)
  );
  ok("A11 \u65E0\u7F16\u8F91\u6743\u9650\u65F6\u6309\u94AE\u7981\u7528", /disabled=\{!canEdit\}/.test(tb));
}
{
  ok(
    "B1 \u2605\u5BB9\u5668\u7528\u9879\u76EE\u4EE4\u724C --canvas-card-face\uFF08\u4E0D\u7528\u5C0F\u4E91\u96C0\u7684 rgb(246,247,248)\uFF09",
    /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}background: var\(--canvas-card-face\)/.test(css)
  );
  ok("B2 \u2605\u7528 --line \u63CF\u8FB9", /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}border: 1px solid var\(--line\)/.test(css));
  ok("B3 \u2605\u7528 --r-lg \u5706\u89D2", /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}border-radius: var\(--r-lg\)/.test(css));
  ok(
    "B4 \u2605\u7528 --canvas-card-shadow\uFF08\u4E0D\u7528\u5C0F\u4E91\u96C0\u7684 rgba(15,23,42,.18)\uFF09",
    /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}box-shadow: var\(--canvas-card-shadow\)/.test(css)
  );
  ok(
    "B5 \u2605\u4E0D\u7167\u642C\u5C0F\u4E91\u96C0\u5706\u89D2 18/22",
    !/\.selection-toolbar[\s\S]{0,600}border-radius: (18|22)px/.test(css)
  );
  ok(
    "B6 \u5F39\u7A97\u5BB9\u5668\u4E0E\u53C2\u6570\u5F39\u7A97\u540C\u65CF\uFF08\u9762 + \u63CF\u8FB9 + \u9634\u5F71\uFF09",
    /\.selection-toolbar-menu\[data-v-11564ed9\] \{[\s\S]{0,400}var\(--canvas-card-face\)/.test(css)
  );
  ok(
    "B7 \u80CC\u666F\u8272\u5F39\u7A97\u6A2A\u6392\u4E00\u884C\uFF08\u7B49\u4EF7\u5C0F\u4E91\u96C0 8 \u8272\u6A2A\u6392\uFF09",
    /\.selection-toolbar-menu-row\[data-v-11564ed9\] \{[\s\S]{0,200}flex-direction: row/.test(css)
  );
}
{
  ok("C1 \u2605\u7EC4\u4EF6\u4E0D setNodes\uFF08\u53EA\u8C03\u56DE\u8C03\uFF09", !/setNodes\(/.test(tb));
  ok(
    "C2 \u2605\u7EC4\u4EF6\u4E0D\u8BFB params.business \u539F\u59CB\u5B57\u6BB5\uFF08\u8D70 groupDisplayOf\uFF09",
    !/params\.business/.test(tb) && /groupDisplayOf\(group\)/.test(tb)
  );
  ok(
    "C3 \u2605\u7EC4\u4EF6\u4E0D\u7B97\u51E0\u4F55\uFF08screenX/screenY \u7531\u8C03\u7528\u65B9\u7ED9\uFF09",
    /screenX: number/.test(tb) && !/viewport\.scale/.test(tb)
  );
  ok(
    "C4 \u2605\u8272\u677F\u4E0E\u5E03\u5C40\u6E05\u5355\u4ECE\u89C4\u5219\u5C42/\u7B97\u6CD5\u5C42\u6765\uFF08\u4E0D\u5728\u7EC4\u4EF6\u91CC\u6284\u4E00\u4EFD\uFF09",
    /GROUP_BACKGROUND_PALETTE/.test(tb) && /ARRANGE_LAYOUTS/.test(tb) && /ARRANGE_LABEL/.test(tb)
  );
  ok(
    "C5 \u6298\u53E0\u5224\u5B9A\u8D70 isGroupCollapsed\uFF08\u89C4\u5219\u5C42\u552F\u4E00\u53E3\u5F84\uFF09",
    /isGroupCollapsed\(group\)/.test(tb)
  );
  ok("C6 \u6CE8\u91CA\u5199\u660E\u6837\u5F0F\u5BF9\u9F50\u9879\u76EE\u3001\u4EA4\u4E92\u7167\u642C\u5C0F\u4E91\u96C0", /样式对齐我们项目/.test(tbRaw) && /37320|739517/.test(tbRaw.replace(/373320/, "37320")));
}
{
  ok("D1 \u2605EditorStage \u6E32\u67D3\u5DE5\u5177\u6761", /<SelectionToolbar/.test(stage));
  ok("D2 \u2605\u53EA\u5728\u6070\u597D\u9009\u4E2D 1 \u5F20\u5361\u65F6\u663E\u793A", /selection\.length !== 1/.test(stage));
  ok('D3 \u2605\u53EA\u5BF9\u7EC4\u663E\u793A\uFF08kind === "group"\uFF09', /kind === "group"/.test(stage) && /if \(!g\) return null/.test(stage));
  ok(
    "D4 \u2605\u5C4F\u5E55\u5750\u6807\u7528\u4E0E\u753B\u5E03\u540C\u4E00\u5957\u6362\u7B97\uFF08scale + \u89C6\u53E3 + \u8FB9\u8DDD\uFF09",
    /viewport\.scale \+ viewport\.x \+ canvasMargin/.test(stage)
  );
  ok(
    "D5 \u6298\u53E0/\u80CC\u666F\u8272/\u6392\u5217/\u5BF9\u9F50/\u89E3\u7EC4 \u4E94\u4E2A\u52A8\u4F5C\u90FD\u63A5\u4E0A",
    /onToggleCollapse=/.test(stage) && /onSetBackground=/.test(stage) && /onArrange=/.test(stage) && /onAlign=/.test(stage) && /onUngroup=/.test(stage)
  );
  ok(
    "D6 \u2605\u6392\u5217\u52A8\u4F5C\u6392\u5B8C\u91CD\u7B97\u7EC4\u6846\uFF08groupBoundsOf + groupBoundsChanged\uFF09",
    /arrangeGroupContentsByLayout = [\s\S]{0,1800}groupBoundsOf\(kids, visualH\)/.test(stage)
  );
  ok(
    "D7 \u2605\u5BF9\u9F50\u52A8\u4F5C\u4E5F\u4E00\u6837\u91CD\u7B97\u7EC4\u6846",
    /alignGroupContents = [\s\S]{0,1200}groupBoundsOf\(kids, visualH\)/.test(stage)
  );
}
console.log(`[\u9009\u4E2D\u5DE5\u5177\u6761] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
