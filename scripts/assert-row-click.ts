/**
 * assert-row-click.ts —— 「只有选中整行才出放大窗」的断言（用户 2026-11-21）
 *
 * 用户实测反馈：
 *   「点行出来的放大窗，目前由于其位置不是特别准，所以会误导用户，
 *     而且点击每个单元格都跳出来会影响用户输入操作，
 *     所以改成只有选中整行才出现放大窗，点击其他单元格不弹出。」
 *
 * 根因：`onRowClick` 原来挂在 `<tr>` 上 → 点**任何单元格**都冒泡触发。
 *
 * 修法（不打补丁）：把上报点从 `<tr>` 移到**行号格**——
 *   行号格 = 选中整行的唯一入口（handleRowHeadDown 在那里 setRect 整行）。
 *   不是给 tr 加 if 判断，而是把触发点放到真正表达"选中整行"的元素上。
 *
 * 本节断言（源码结构）：
 *   A tr 不再上报点行（点单元格不弹窗）
 *   B 行号格上报（选中整行才弹）
 *   C 边界：不冒泡到 tr、多选也上报、双击不动锚点
 *   D 行号格的既有职责不被破坏（mousedown 选行仍在）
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

const tsx = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));

/*
 * ⚠ 定位必须精确（我第一次写错过）：
 *   ① 文件里有 3 个 <tr>：表头 / 空态行 / **数据行**。只有数据行带 key={row.rid}。
 *   ② "review-row-head" 第一次出现是表头的 <th>，不是数据行的 <td>。
 *   所以：数据行 tr 用 key={row.rid} 锚定；行号格必须匹配 `<td ... className="review-row-head"`。
 */
const trBlock = (() => {
    const m = tsx.match(/<tr\s+key=\{row\.rid\}[\s\S]*?onContextMenu=\{[\s\S]*?\n\s*\}\}/);
    return m ? m[0] : "";
})();

const headBlock = (() => {
    const m = tsx.match(/<td\s+className="review-row-head"[\s\S]*?\{\.\.\.V\}/);
    return m ? m[0] : "";
})();

/* ═══ A tr 不再上报点行 ═══ */
{
    ok("A0 找到 tr 块", trBlock.length > 0);
    ok("A1 ★<tr> 里不再调 onRowClick（点单元格不弹窗）", !/onRowClick\?\./.test(trBlock), "原来挂在这里 → 点任何单元格都弹");
    /* 但 tr 自己的职责必须保留：换行不换列 */
    ok("A2 <tr> 仍保留「换行不换列」的锚点逻辑", /setAnchor\(\{ row: rowIndex/.test(trBlock), "删触发点不能连带删掉 tr 自己的职责");
    ok("A3 <tr> 仍保留双击保护（detail>1 不动锚点）", /event\.detail > 1/.test(trBlock));
}

/* ═══ B 行号格上报 ═══ */
{
    ok("B0 找到行号格块", headBlock.length > 0);
    ok("B1 ★行号格调 onRowClick（选中整行才弹）", /onRowClick\?\.\(rowIndex\)/.test(headBlock), "行号格 = 选中整行的唯一入口");
    ok("B2 ★行号格点击不冒泡到 tr（stopPropagation）", /event\.stopPropagation\(\)/.test(headBlock), "否则 tr 的锚点逻辑也会跑");
}

/* ═══ C 边界 ═══ */
{
    /* 多选（Ctrl / Shift）时也要上报 —— 用户定「弹最后点的那一行」*/
    ok(
        "C1 ★多选行也上报（弹最后点的那行）",
        (() => {
            /* 行号 click 里不应有"多选就不上报"的短路 */
            const onClickPart = headBlock.slice(headBlock.indexOf("onClick"));
            return !/selectedRows\.size > 1[^;]*return/.test(onClickPart);
        })(),
    );

    /* 行号格的 mousedown（选行）必须还在 —— 触发点上移不能破坏原职责 */
    ok("C2 行号格仍有 onMouseDown（选整行）", /onMouseDown=\{\(event\) => handleRowHeadDown/.test(headBlock));
    /* 整行选中的语义仍在：handleRowHeadDown 里 setRect 到最后一列 */
    ok("C3 选中整行的判定仍覆盖全部列", /setRect\([^)]*columns\.length - 1\)/.test(tsx));
}

/* ═══ D 消费方一致（核对表 / 用料表都只有点行号才弹）═══ */
{
    const review = strip(read("src/app/editor/business/nodes/reviewNode.tsx"));
    ok("D1 核对表仍传 onRowClick", /onRowClick=\{/.test(review));
    ok("D2 核对表点行 → 高亮溯源到真身", /resolveTrueOwner/.test(review) && /highlightRid/.test(review));

    /* 表内核只有**一处**上报点行（唯一 owner）*/
    const hits = (tsx.match(/onRowClick\?\.\(/g) ?? []).length;
    ok("D3 ★内核里只有一处上报点行（唯一 owner）", hits === 1, `实际 ${hits} 处`);
}

console.log(`[点行出放大窗] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
