/**
 * 表格度量（唯一归属）—— 行高与列宽百分比换算
 *
 * 【为什么要有这个文件】
 *   核对表（TableEditorCore）里 `ROW_H_DEFAULT = 26` 和列宽百分比换算原本都写在组件内部、
 *   没有导出。BOM 表格要跟它一样，只能在自己的 CSS / TSX 里再写一份 → 同一套度量两处维护，
 *   核对表一改，BOM 立刻不一致（用户已经指出这个问题）。
 *
 *   所以把"度量"提到这里，**两处共用**：
 *     · TableEditorCore（核对表，可编辑、可拖）
 *     · BomNode（BOM 预览，只读展示）
 *   视觉类（.table-node-grid / .review-table / .review-cell / .table-head-label）同样共用，
 *   但**不复用交互组件** —— 核对表带选区/编辑/拖拽，BOM 只读，不需要。
 *
 * 【列宽为什么必须是百分比】（TableEditorCore 原文记录的事故）
 *   「列宽一律换算成百分比（合计恰好 100%）：表格 width:100% + table-layout:fixed
 *     → 无论卡片还是全屏、无论面板多宽，列永远不会溢出容器被裁掉
 *     （实测教训：px 累加 1628px > 面板 970px 时，右侧列既看不见也点不到）」
 */

/** 行高默认值（px）：Excel 手感的紧凑行高。用户拖过则用存的值，见 rowHeightOf */
export const ROW_H_DEFAULT = 26;

/** 行高下限（低于它视为没存过）*/
export const ROW_H_MIN = 20;

/** 行高上限（防止误存超大值）*/
export const ROW_H_MAX = 1200;

/**
 * 取某一行的高度：有存值（且合理）用存值，否则用默认值。
 * 与 TableEditorCore 里 rowHOf 的判据完全一致（>=20 才算有效、上限 1200）。
 */
export function rowHeightOf(storedRowHeights: readonly unknown[] | undefined, index: number): number {
    const stored = Number(storedRowHeights?.[index]);
    return Number.isFinite(stored) && stored >= ROW_H_MIN ? Math.min(ROW_H_MAX, stored) : ROW_H_DEFAULT;
}

/**
 * 把一组"比例基准宽"换算成百分比字符串（合计恰好 100%）。
 * 用于 <col style={{ width: pct }}>，配合 table { width:100%; table-layout:fixed }。
 */
export function colPercents(widths: readonly number[]): string[] {
    const total = widths.reduce((a, w) => a + w, 0);
    if (!total) return widths.map(() => "0%");
    return widths.map((w) => `${((w / total) * 100).toFixed(4)}%`);
}
