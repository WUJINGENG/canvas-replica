/**
 * selection-rect.ts —— 「表格选区矩形」的唯一实现（纯函数，无 React）。
 *
 * 逐字抄自源项目 `lib/table/selection-rect.ts`（含它登记的 2026-11-03 实测 bug 教训）：
 *   表格里有两件事看起来都是"亮一格"，但语义完全不同，必须**同时存在**：
 *     ① 本表格内的选区（用户按下拖出来的矩形，或单击的那一格）—— 用户的操作；
 *     ② 外部焦点格（画布页把全页唯一焦点/连体映射的那一格传进来）—— 别的节点的动作。
 *   上一版把 ② 写成"受控模式下只显示外部那一格"，而画布页永远会传 highlightCell
 *   → 用户拖出来的矩形被完全忽略 → 表现就是"拖选无效"。
 *
 * 口径（现在）：本地选区优先；本地没有选区才退回外部焦点格。
 */

/** 单元格位置（行/列下标，0 基） */
export type CellPosition = { row: number; col: number };

/** 归一化后的矩形选区（含边界，r1<=r2 / c1<=c2） */
export type SelectionRect = { r1: number; r2: number; c1: number; c2: number };

/**
 * 算当前该高亮的矩形。
 * 优先级：本地 anchor+selEnd > 外部单格 > 无
 */
export function resolveSelectionRect(
    anchor: CellPosition | null,
    selEnd: CellPosition | null,
    externalCell: CellPosition | null,
): SelectionRect | null {
    // ① 本地选区（用户自己框出来的）：无论朝哪个方向拖，行列都归一成从小到大
    if (anchor && selEnd) {
        return {
            r1: Math.min(anchor.row, selEnd.row),
            r2: Math.max(anchor.row, selEnd.row),
            c1: Math.min(anchor.col, selEnd.col),
            c2: Math.max(anchor.col, selEnd.col),
        };
    }
    // ② 本地没有选区 → 用外部焦点格（连体高亮仍然看得见）
    if (externalCell) {
        return { r1: externalCell.row, r2: externalCell.row, c1: externalCell.col, c2: externalCell.col };
    }
    // ③ 都没有：不高亮
    return null;
}
