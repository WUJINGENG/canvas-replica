/**
 * 断言：表格卡类型判据 tableKindOf（全屏标题 / 按钮 / 空态文案都靠它）
 * 依据：用户 2026-11-10 实测「用料表全屏里被叫成多维表格、还显示 0 列」。
 */
import { tableKindOf, tableRowSourceOf } from "../src/app/editor/business/table/tableRowSource";

let pass = 0;
const failures: string[] = [];
function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}

/** 造一个最小节点（只需要 nodeType） */
const node = (nodeType: string) => ({ nodeType }) as never;

/* ① 三态判定 */
eq("review 节点", tableKindOf(node("infinite-canvas.review")), "review", "nodeType 后缀 .review");
eq("sheet 节点", tableKindOf(node("infinite-canvas.sheet")), "sheet", "nodeType 后缀 .sheet");
eq("普通多维表格", tableKindOf(node("table")), "plain", "无业务后缀");
eq("空节点", tableKindOf(null), "plain", "null 不崩、按普通表");

/* ② 数据源跟着类型走（用料表/核对表有，普通表没有） */
eq("review 有数据源", !!tableRowSourceOf(node("infinite-canvas.review")), true, "reviewRowSource");
eq("sheet 有数据源", !!tableRowSourceOf(node("infinite-canvas.sheet")), true, "sheetRowSource");
eq("plain 无数据源", tableRowSourceOf(node("table")), null, "内核会 throw → 全屏改用 TableGrid");

/* ③ 12 列固定表：列数只能取数据源（不能取节点 cfg.columns，未种表时是 0）*/
const sheetSrc = tableRowSourceOf(node("infinite-canvas.sheet"))!;
eq("用料表数据源列数 = 12", sheetSrc.columns.length, 12, "REVIEW_COLUMNS");
eq("用料表角色", sheetSrc.role, "sheet", "空态文案/回写口径都按 role 分支");

if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log(`[表格类型] 通过 ${pass} 条`);
console.log("[表格类型] 全部通过 ✅");
