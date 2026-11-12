// scripts/verify-token-decls.ts
import { readFileSync } from "node:fs";
import postcss from "postcss";
var css = readFileSync("D:/\u5E94\u7528\u76D8/CanvasReplica/src/styles/canvas-app.css", "utf8");
var root = postcss.parse(css, { from: "canvas-app.css" });
var WANT = ["--canvas-card-face", "--canvas-empty-surface", "--canvas-unified-node-surface"];
console.log("\u2550\u2550\u2550\u2550 postcss \u8BA4\u51FA\u7684\u58F0\u660E\uFF08\u6309\u9009\u62E9\u5668\uFF09\u2550\u2550\u2550\u2550");
for (const selWant of [":root", ".theme-dark", ".stage", ".theme-dark .stage"]) {
  root.walkRules((rule) => {
    if (rule.selector.replace(/\s+/g, "") !== selWant && !rule.selector.includes(selWant)) return;
    if (rule.selector.replace(/\s+/g, "") !== selWant) return;
    console.log(`
\u3010${rule.selector.slice(0, 40)}\u3011`);
    for (const t of WANT) {
      let found = "(\u6CA1\u58F0\u660E)";
      rule.walkDecls(t, (d) => {
        found = d.value;
      });
      console.log(`   ${t.padEnd(32)} = ${found}`);
    }
    rule.walkDecls((d) => {
      if (d.prop.startsWith("--") && d.value.includes("--canvas")) {
        console.log(`   \u26A0 \u541E\u5E76\u5ACC\u7591\uFF1A${d.prop} = ${d.value.slice(0, 110)}`);
      }
    });
  });
}
