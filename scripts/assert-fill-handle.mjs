// scripts/assert-fill-handle.ts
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
var TSX = "src/app/editor/business/table/TableEditorCore.tsx";
var CSS = "src/styles/canvas-app.css";
var tsx = read(TSX);
var tsxCode = strip(tsx);
var css = read(CSS);
{
  const m = tsxCode.match(/const handlePos = useMemo\([\s\S]*?\}, \[[^\]]*\]\);/);
  ok("A0 \u627E\u5230 handlePos \u5B9E\u73B0", !!m);
  const body = m ? m[0] : "";
  ok("A1 \u2605\u4E0D\u518D\u7528 getBoundingClientRect \u7B97\u67C4\u4F4D\u7F6E", !/cr\.right|wr\.left/.test(body), "\u539F\u6765\u6DF7\u7528\u89C6\u53E3\u5750\u6807+scrollLeft");
  ok("A2 \u2605\u4E0D\u518D\u628A scrollLeft \u52A0\u8FDB\u5750\u6807", !/scrollLeft/.test(body), "scrollLeft \u672A\u7F29\u653E\uFF0C\u4E0E rect \u76F8\u52A0\u5FC5\u7136\u6F02\u79FB");
  ok("A3 \u6539\u7528 offsetLeft/offsetTop\uFF08layout \u5750\u6807\uFF0C\u4E0D\u53D7 scale \u5F71\u54CD\uFF09", /offsetLeft/.test(body) && /offsetTop/.test(body));
  ok("A4 \u7528 offsetWidth/offsetHeight \u53D6\u683C\u5C3A\u5BF8", /offsetWidth/.test(body) && /offsetHeight/.test(body));
  ok("A5 \u6CBF offsetParent \u94FE\u7D2F\u52A0\u5230\u5BB9\u5668\uFF08td \u7684 offsetParent \u53EF\u80FD\u4E0D\u662F\u5BB9\u5668\uFF09", /offsetParent/.test(body));
}
{
  ok("B1 \u6709\u6EDA\u52A8\u76D1\u542C", /onScroll=\{\(\) => setScrollTick/.test(tsxCode));
  ok("B2 \u6709 ResizeObserver\uFF08\u62D6\u5217\u5BBD\u4E0D\u89E6\u53D1 window.resize\uFF09", /new ResizeObserver/.test(tsxCode));
  ok("B3 handlePos \u4F9D\u8D56\u542B scrollTick", /\}, \[[^\]]*scrollTick[^\]]*\]\)/.test(tsxCode));
  ok("B4 handlePos \u4F9D\u8D56\u542B sizeTick", /\}, \[[^\]]*sizeTick[^\]]*\]\)/.test(tsxCode));
  ok("B5 scrollTick \u88AB\u58F0\u660E", /const \[scrollTick, setScrollTick\]/.test(tsxCode));
  ok("B6 sizeTick \u88AB\u58F0\u660E", /const \[sizeTick, setSizeTick\]/.test(tsxCode));
}
{
  ok("C1 \u6709 lastHandlePosRef \u515C\u5E95", /lastHandlePosRef/.test(tsxCode));
  ok("C2 \u627E\u4E0D\u5230 cell \u65F6\u8FD4\u56DE\u4E0A\u6B21\u4F4D\u7F6E\uFF08\u4E0D\u662F null\uFF09", /if \(!cell\) return lastHandlePosRef\.current/.test(tsxCode));
}
{
  ok("D1 \u6709 nearFillCorner \u72B6\u6001", /const \[nearFillCorner, setNearFillCorner\] = useState\(false\)/.test(tsxCode));
  ok("D2 \u9F20\u6807\u79FB\u52A8\u65F6\u5224\u5B9A\u8DDD\u79BB", /Math\.abs\(event\.clientX - cr\.right\) <= 12/.test(tsxCode));
  ok("D3 \u9F20\u6807\u79BB\u5F00\u5BB9\u5668\u65F6\u9690\u85CF", /onMouseLeave=\{\(\) => setNearFillCorner\(false\)\}/.test(tsxCode));
  ok("D4 \u2605\u62D6\u52A8\u671F\u95F4\u5F3A\u5236\u663E\u793A\uFF08\u5426\u5219\u624B\u67C4\u6D88\u5931\u5C31\u6CA1\u6CD5\u62D6\uFF09", /\{\(nearFillCorner \|\| fill\) && handlePos/.test(tsxCode));
  ok("D5 \u672A\u9009\u4E2D\u65F6\u4E0D\u663E\u793A", /if \(!selRect\) return;/.test(tsxCode));
}
{
  const m = css.match(/\.review-fill-handle\[data-v-11564ed9\] \{[\s\S]*?\n\}/);
  ok("E0 \u627E\u5230\u586B\u5145\u67C4 CSS", !!m);
  const rule = m ? m[0] : "";
  ok("E1 \u2605\u4E0D\u518D\u7528 padding \u6491\u547D\u4E2D\u5708", !/padding: 4px/.test(rule), "padding+background-clip \u4F1A\u8BA9\u89C6\u89C9\u4E2D\u5FC3\u504F\u79FB 4px");
  ok("E2 \u89C6\u89C9 7px", /width: 7px/.test(rule) && /height: 7px/.test(rule));
  ok("E3 \u6709\u767D\u63CF\u8FB9\uFF08\u4EFB\u4F55\u5E95\u8272\u4E0A\u90FD\u770B\u5F97\u6E05\uFF09", /border: 1\.5px solid var\(--solid\)/.test(rule));
  ok("E4 \u2605\u70ED\u533A\u7528 ::before \u6269\uFF08\u4E0D\u6539\u89C6\u89C9\u5C3A\u5BF8\uFF09", /\.review-fill-handle\[data-v-11564ed9\]::before \{[\s\S]*?inset: -4px/.test(css));
  ok("E5 \u4FDD\u7559 crosshair \u5149\u6807", /cursor: crosshair/.test(rule));
}
{
  ok("F1 \u62D6\u52A8\u65F6 elementFromPoint \u627E td[data-cell]\uFF08\u67C4\u53D8\u900F\u660E\u540E\u624D\u627E\u5F97\u5230\uFF09", /document\.elementFromPoint\(x, y\)\?\.closest\("td\[data-cell\]"\)/.test(tsxCode));
  ok("F2 \u62D6\u52A8\u5F00\u59CB\u628A\u67C4\u8BBE pointerEvents=none", /style\.pointerEvents = "none"/.test(tsxCode));
  ok("F3 \u7ED3\u675F\u540E\u590D\u539F pointerEvents", /style\.pointerEvents = ""/.test(tsxCode));
  ok("F4 \u6309\u7C7B\u540D\u627E\u67C4\u65F6\u7528\u7684\u7C7B\u540D\u4E0E\u6E32\u67D3\u4E00\u81F4", /querySelector\("\.review-fill-handle"\)/.test(tsxCode) && /className="review-fill-handle"/.test(tsxCode));
}
console.log(`[\u586B\u5145\u67C4] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
