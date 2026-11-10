/**
 * 诊断：为什么 D3/D5/D6/D9/E1 失败
 * 直接调 applyTransforms 看各操作对测试数据的真实行为
 */
import { applyTransforms } from "@/app/editor/business/transform/transformModel";
import { splitSpecs } from "@/app/editor/business/transform/transformSpec";

const HEADERS = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
const mk = (c: string[]): string[] => { const o = c.slice(); while (o.length < 12) o.push(""); return o; };

const rows = [
    mk(["环保板材", "9MM", "座架侧板", "95.5*66", "1", "G", "", "", "0.92", "10", "", ""]),
    mk(["环保板材", "9MM", "扶手压板", "95*29.7", "1", "G", "", "", "0.92", "10", "左手，右手", ""]),
    mk(["木方", "2000*40*40", "框架", "83*2*4", "2", "", "", "", "1", "5", "左单，右单", ""]),
    mk(["海绵", "25D", "坐垫", "50*50", "1", "", "", "", "0.85", "30", "", ""]),
];
const table = [HEADERS, ...rows];

console.log("════ 原始（第 0 行是表头）════");
table.forEach((r, i) => console.log(`  ${i}: ${JSON.stringify(r.slice(0, 11))}`));

console.log("\n════ splitSpecs 实测（拆分列）════");
console.log(`  "左手，右手" → ${JSON.stringify(splitSpecs("左手，右手"))}`);
console.log(`  "左单，右单" → ${JSON.stringify(splitSpecs("左单，右单"))}`);

console.log("\n════ setUtil 环保板材 0.7 ════");
applyTransforms(table, [{ type: "setUtil", category: "环保板材", util: 0.7 }]).forEach((r, i) => {
    if (i === 0) return;
    console.log(`  ${i}: 类别=${r[0]} 利用率=${JSON.stringify(r[8])}`);
});

console.log("\n════ deleteSpec 右手 ════");
applyTransforms(table, [{ type: "deleteSpec", spec: "右手" }]).forEach((r, i) => {
    if (i === 0) return;
    console.log(`  ${i}: 类别=${r[0]} 子部件=${r[2]} 拆分=${JSON.stringify(r[10])} 数量=${r[4]}`);
});

console.log("\n════ adjustSize -5 ════");
applyTransforms(table, [{ type: "adjustSize", delta: -5 }]).forEach((r, i) => {
    if (i === 0) return;
    console.log(`  ${i}: 类别=${r[0]} 包板=${JSON.stringify(r[5])} 尺寸=${JSON.stringify(r[3])}`);
});

console.log("\n════ isPassthroughRow 检查（表头行会不会被跳过）════");
const { isPassthroughRow } = await import("@/app/editor/business/transform/transformModel");
[0, 1, 2, 3, 4].forEach((i) => {
    const r = i === 0 ? HEADERS : rows[i - 1];
    console.log(`  行${i}: isPassthrough=${isPassthroughRow(r, i)}  内容=${JSON.stringify((r ?? []).slice(0, 3))}`);
});
