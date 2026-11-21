/**
 * assert-review-exit.ts —— 「取消选中 = 退出核对模式」四条路径的断言（用户 2026-11-21）
 *
 * 用户问：「选中行取消后，是不是也就退出核对模式，目前选中行是怎么取消的」
 * 用户定：甲（highlightedRid 为唯一真相）+ 四条取消路径全加。
 *
 * 修之前的真实问题：
 *   表格的 selectedRows（6 个写入口，散落各处）与画布的 highlightedRid **没有联动**。
 *   结果：表格里清空选中了，画布还以为在核对 → 放大窗挂着、框画着。
 *
 * 架构 = 唯一真相 + 一处上报：
 *   表格 selectedRows 变 → effect 观察 → 上报 onRowClick(idx | null)
 *     · 1 行  → 上报该行（进入/保持核对）
 *     · 0 行或多行 → 上报 null（退出核对）
 *
 * 四条路径：
 *   A 再点同一行号（表格侧 toggle）
 *   B Esc（清选区时连带清行选中）
 *   C 点画布空白（onSelection([]) → 清高亮）
 *   D 点另一张表的行（自动切换，effect 自然实现）
 */

import { readFileSync } from "node:fs";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const read = (p: string) => readFileSync(p, "utf8");
const strip = (s: string) =>
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

const core = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
const stage = strip(read("src/app/editor/EditorStage.tsx"));
const review = strip(read("src/app/editor/business/nodes/reviewNode.tsx"));
const sheet = strip(read("src/app/editor/business/nodes/SheetBizNode.tsx"));

/* ═══ 唯一真相：上报只在 effect 一处 ═══ */
{
    ok("0 ★上报收敛到 selectedRows 的 effect（6 个写入口一处不漏）", /onRowClickRef\.current\?\.\(idx >= 0 \? idx : null\)/.test(core));
    ok("1 ★1 行 = 上报该行；0 行/多行 = 上报 null", /selectedRows\.size === 1 \? \[\.\.\.selectedRows\]\[0\] : null/.test(core));
    ok("2 onRowClickRef 用 ref 存（避免父组件换函数导致 effect 重跑）", /const onRowClickRef = useRef\(onRowClick\)/.test(core));
    ok("3 行号格不再直接上报（避免重复 → toggle 抵消）", !/onRowClick\?\.\(rowIndex\)/.test(core));
}

/* ═══ 路径 A：再点同一行号 ═══ */
{
    ok("A1 ★同 rid 再点 → 清空选中（路径 A）", /selectedRows\.size === 1 && selectedRows\.has\(rid\)/.test(core), "表格侧 toggle，再由 effect 上报 null");
}

/* ═══ 路径 B：Esc ═══ */
{
    ok("B1 ★Esc 清选区时连带清行选中（路径 B）", /clearSelection\(\);[\s\S]{0,400}setSelectedRows\(new Set\(\)\)/.test(core));
    ok("B2 Esc 在没有矩形选区时也能清行选中", (() => {
        const m = core.match(/input\.key === "Escape"[\s\S]{0,900}?return false;/);
        return !!m && (m[0].match(/setSelectedRows\(new Set\(\)\)/g) ?? []).length >= 2;
    })());
    ok("B3 Esc 三层顺序：编辑 > 选区 > 选中行", (() => {
        const m = core.match(/input\.key === "Escape"[\s\S]*?return false;/);
        if (!m) return false;
        const iEdit = m[0].indexOf("editingRef.current");
        const iSel = m[0].indexOf("clearSelection()");
        const iRow = m[0].indexOf("setSelectedRows(new Set())");
        return iEdit >= 0 && iSel > iEdit && iRow > iSel;
    })());
}

/* ═══ 路径 C：点画布空白 ═══ */
{
    ok("C1 ★点空白清高亮（路径 C）", /onSelection: \(ids\) => \{[\s\S]{0,200}if \(ids\.length === 0\) setHighlightedRid\(null\)/.test(stage));
}

/* ═══ 路径 D：另一张表 ═══ */
{
    ok("D1 ★核对表上报 null 时清空高亮（跟随表格选中）", /rowIndex === null[\s\S]{0,120}doc\.highlightRid\?\.\(""\)/.test(review));
    ok("D2 ★用料表同样处理 null", /rowIndex === null[\s\S]{0,120}doc\.highlightRid\?\.\(""\)/.test(sheet));
}

/* ═══ 画布侧：设值/清空，不再 toggle ═══ */
{
    ok("E1 ★highlightRid 改成设值/清空（不再 toggle）", /setHighlightedRid\(rid \? rid : null\)/.test(stage));
    ok("E2 ★不再有 prev === rid ? null : rid（那是双重上报会互相抵消的根源）", !/prev === rid \? null : rid/.test(stage));
}

console.log(`[取消选中=退出核对] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
