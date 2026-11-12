/**
 * 用 postcss（真 CSS 解析器）验令牌是否真的声明成功，
 * 不用自己的正则 —— 上一轮正是"正则能匹配到文本 ≠ 浏览器认它是条声明"骗了我。
 */
import { readFileSync } from "node:fs";
import postcss from "postcss";

const css = readFileSync("D:/应用盘/CanvasReplica/src/styles/canvas-app.css", "utf8");
const root = postcss.parse(css, { from: "canvas-app.css" });

const WANT = ["--canvas-card-face", "--canvas-empty-surface", "--canvas-unified-node-surface"];

console.log("════ postcss 认出的声明（按选择器）════");
for (const selWant of [":root", ".theme-dark", ".stage", ".theme-dark .stage"]) {
    root.walkRules((rule) => {
        if (rule.selector.replace(/\s+/g, "") !== selWant && !rule.selector.includes(selWant)) return;
        if (rule.selector.replace(/\s+/g, "") !== selWant) return;
        console.log(`\n【${rule.selector.slice(0, 40)}】`);
        for (const t of WANT) {
            let found = "(没声明)";
            rule.walkDecls(t, (d) => { found = d.value; });
            console.log(`   ${t.padEnd(32)} = ${found}`);
        }
        /* 顺便看有没有被吞进别的属性值里（那就是缺分号的指纹）*/
        rule.walkDecls((d) => {
            if (d.prop.startsWith("--") && d.value.includes("--canvas")) {
                console.log(`   ⚠ 吞并嫌疑：${d.prop} = ${d.value.slice(0, 110)}`);
            }
        });
    });
}
