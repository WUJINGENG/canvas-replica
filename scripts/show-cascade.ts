import { readFileSync } from "node:fs";
import { parseRules, effective } from "./lib/cssCascade";

const css = readFileSync("D:/应用盘/CanvasReplica/src/styles/canvas-app.css", "utf8");
const rules = parseRules(css);
const anc = new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]);
const panel = new Set(["node-params", "bom-panel", "data-v-11564ed9", "@div"]);
const other = new Set(["node-params", "data-v-11564ed9", "@div"]);
const card = new Set(["biz-panel", "bom-card", "data-v-11564ed9", "@div"]);

const show = (label: string, own: Set<string>, prop: string) => {
    const w = effective(rules, prop, own, anc);
    console.log(`  ${label.padEnd(12)} ${prop.padEnd(15)} = ${w.val.slice(0, 62).padEnd(64)} ← ${w.sel.slice(0, 46)}`);
};

console.log("════ 上卡片（biz-panel bom-card）════");
["background", "border", "border-radius", "box-shadow", "backdrop-filter"].forEach((p) => show("上卡片", card, p));
console.log("\n════ BOM 下卡片（node-params bom-panel）════");
["background", "border", "border-radius", "box-shadow", "backdrop-filter"].forEach((p) => show("下卡片", panel, p));
console.log("\n════ 其他卡的下卡片（node-params，无 bom-panel）════");
["background", "backdrop-filter", "border"].forEach((p) => show("其他卡", other, p));
