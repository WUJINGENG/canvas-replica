/**
 * 表格编辑内核（TableEditorCore）的一行 —— **记忆化**的渲染单元。
 *
 * ★ 2026-12-17 性能拆分（用户实测「表格输入、点选迟钝」）：
 *   原来所有行都内联在内核的一次 render 里，任何选区 / 编辑态变化都把全部行 × 13 列重建一遍
 *   （300 行时点一下单元格 500ms+）。现在每行是一个 memo 组件，props 全是**稳定值**：
 *     · 选区 / 剪贴板标记 / 填充预览：只有落在本行的才传矩形，其余行拿到 null（不变 = 不重渲染）
 *     · 编辑态 / 候选词表：只传给正在编辑的那一行
 *     · 事件：一个稳定的 api 对象（内核用 ref 转发到最新实现），不随每次渲染换引用
 *   行为与原内联实现逐条一致：手势、样式类、描边、双击落点、行号拖高、复制 / 删除行都不变。
 */
import { memo } from "react";
import { V } from "@/shared/scopes";
import type { ReviewRow } from "../reviewRows";
import type { SelectionRect } from "./selection-rect";
import type { Vocab } from "./vocab";
import { TableCellEditor } from "./TableCellEditor";

/** 行内事件的唯一出口（内核实现；引用稳定）*/
export type TableRowApi = {
    rowClick: (event: React.MouseEvent<HTMLTableRowElement>, rowIndex: number, rid: string) => void;
    rowContextMenu: (event: React.MouseEvent<HTMLTableRowElement>, rid: string) => void;
    rowHeadDown: (event: React.MouseEvent<HTMLTableCellElement>, rid: string) => void;
    rowResizeDown: (event: React.PointerEvent<HTMLSpanElement>, rowIndex: number, height: number) => void;
    rowResizeReset: (rowIndex: number) => void;
    cellMouseDown: (event: React.MouseEvent<HTMLTableCellElement>, rowIndex: number, colIndex: number) => void;
    cellMouseEnter: (rowIndex: number, colIndex: number) => void;
    cellDoubleClick: (event: React.MouseEvent<HTMLTableCellElement>, rowIndex: number, colIndex: number, value: string) => void;
    duplicateRow: (rowIndex: number) => void;
    deleteRow: (rowIndex: number) => void;
    commit: (value: string) => void;
    commitMove: (value: string, rowDelta: number, colDelta: number) => void;
    cancel: () => void;
};

export type TableRowEdit = { col: number; value: string; caret?: number };
export type TableRowFill = { from: SelectionRect; preview: SelectionRect };

export type TableEditorRowProps = {
    row: ReviewRow;
    rowIndex: number;
    columns: readonly { key: string }[];
    height: number;
    /** review-row-selected / review-row-linked / "" */
    rowClass: string;
    readOnly: boolean;
    editable: boolean;
    /** 当前选区（仅当本行落在选区行范围内，否则 null）*/
    sel: SelectionRect | null;
    /** 锚点列（锚点在本行时；否则 -1）*/
    anchorCol: number;
    /** 剪贴板来源区（仅当本行落在其中）*/
    mark: SelectionRect | null;
    /** 填充拖动态（仅当本行落在预览范围内）*/
    fill: TableRowFill | null;
    /** 编辑态（仅正在编辑的行）*/
    edit: TableRowEdit | null;
    /** 候选词表（仅正在编辑的行）*/
    vocab: Vocab | null;
    api: TableRowApi;
};

const inRect = (rect: SelectionRect | null, row: number, col: number) =>
    !!rect && row >= rect.r1 && row <= rect.r2 && col >= rect.c1 && col <= rect.c2;

function TableEditorRowImpl({ row, rowIndex, columns, height, rowClass, readOnly, editable, sel, anchorCol, mark, fill, edit, vocab, api }: TableEditorRowProps) {
    return (
        <tr
            data-rid={row.rid}
            className={rowClass}
            style={{ height: `${height}px` }}
            onClick={(event) => api.rowClick(event, rowIndex, row.rid)}
            onContextMenu={(event) => api.rowContextMenu(event, row.rid)}
            {...V}
        >
            <td className="review-row-head" data-row-head="" onMouseDown={(event) => api.rowHeadDown(event, row.rid)} {...V}>
                {rowIndex + 1}
                {editable ? (
                    <span
                        className="table-row-resize"
                        title="拖动调整行高，双击恢复自动"
                        onPointerDown={(e) => api.rowResizeDown(e, rowIndex, height)}
                        onDoubleClick={(e) => {
                            e.stopPropagation();
                            api.rowResizeReset(rowIndex);
                        }}
                        {...V}
                    />
                ) : null}
            </td>
            {columns.map((column, colIndex) => {
                const value = row.c[colIndex] ?? "";
                const isEditing = edit !== null && edit.col === colIndex;
                const selected = inRect(sel, rowIndex, colIndex);
                const marked = inRect(mark, rowIndex, colIndex);
                const fillPrev = fill ? !inRect(fill.from, rowIndex, colIndex) && inRect(fill.preview, rowIndex, colIndex) : false;
                return (
                    <td
                        key={column.key}
                        data-cell={`${rowIndex}:${colIndex}`}
                        onMouseDown={(event) => api.cellMouseDown(event, rowIndex, colIndex)}
                        onMouseEnter={() => api.cellMouseEnter(rowIndex, colIndex)}
                        className={[
                            "review-cell",
                            selected ? "review-cell-selected" : "",
                            selected && anchorCol === colIndex ? "review-cell-anchor" : "",
                            isEditing ? "review-cell-editing" : "",
                            marked ? "review-cell-mark" : "",
                            fillPrev ? "review-cell-fill" : "",
                        ]
                            .filter(Boolean)
                            .join(" ")}
                        /* 选区描边只画外沿；复制来源区用 1px 虚线（box-shadow 画不出虚线）*/
                        style={
                            selected
                                ? { boxShadow: selectionEdgeShadow(rowIndex, colIndex, sel!) }
                                : fillPrev
                                  ? { boxShadow: selectionEdgeShadow(rowIndex, colIndex, fill!.preview) }
                                  : marked
                                    ? clipboardDashStyle(rowIndex, colIndex, mark!)
                                    : undefined
                        }
                        title={value}
                        onDoubleClick={(event) => api.cellDoubleClick(event, rowIndex, colIndex, value)}
                        {...V}
                    >
                        {isEditing ? (
                            <TableCellEditor
                                key={`${row.rid}:${colIndex}`}
                                initialValue={edit.value}
                                caret={edit.caret}
                                vocab={vocab ?? EMPTY_VOCAB}
                                col={colIndex}
                                onCommit={api.commit}
                                onCommitMove={api.commitMove}
                                onCancel={api.cancel}
                            />
                        ) : (
                            <span className="review-cell-value" {...V}>
                                {value || <span className="review-cell-dash" {...V}>-</span>}
                            </span>
                        )}
                    </td>
                );
            })}
            <td className="review-actions" {...V}>
                {readOnly ? null : (
                    <div className="review-row-btns" {...V}>
                        <button
                            type="button"
                            title="复制行"
                            aria-label="复制行"
                            onMouseDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation();
                                api.duplicateRow(rowIndex);
                            }}
                            {...V}
                        >
                            ⧉
                        </button>
                        <button
                            type="button"
                            className="danger"
                            title="删除行"
                            aria-label="删除行"
                            onMouseDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation();
                                api.deleteRow(rowIndex);
                            }}
                            {...V}
                        >
                            ×
                        </button>
                    </div>
                )}
            </td>
        </tr>
    );
}

const EMPTY_VOCAB: Vocab = new Map();

export const TableEditorRow = memo(TableEditorRowImpl);

/**
 * 选区外沿描边（Excel 口径）：只给矩形四条外边画线，内部格子不画。
 * @param color 线色（选区=标的蓝；剪贴板来源区=弱化的 ink-soft）
 */
export function selectionEdgeShadow(row: number, col: number, rect: SelectionRect, color = "var(--review-selection)"): string {
    const parts: string[] = [];
    if (row === rect.r1) parts.push(`inset 0 2px 0 0 ${color}`);
    if (row === rect.r2) parts.push(`inset 0 -2px 0 0 ${color}`);
    if (col === rect.c1) parts.push(`inset 2px 0 0 0 ${color}`);
    if (col === rect.c2) parts.push(`inset -2px 0 0 0 ${color}`);
    return parts.join(", ");
}

/**
 * 复制来源区的**虚线**外沿（只画矩形四条外边）。
 *
 * 为什么不用 selectionEdgeShadow：box-shadow 画不出虚线，而用户 2026-11-13 反馈
 * 原来的标记"太重、没对齐令牌"（当时是 --ink 35% 的 2px 实线 + 5% 铺底）。
 * 这里改用标的自己的虚线语言（.upload-dropzone / .new-project-tile 都是
 * `1px dashed var(--line)` 那一档），用 repeating-linear-gradient 逐边画：
 *   · 线宽 1px、颜色取最浅的文字令牌 --ink-faint，不铺底色
 *   · 横向边用 90deg 渐变、纵向边用 0deg 渐变，3px 实 / 3px 空 = 虚线节奏
 * 只设 background-image/size/position/repeat，不动 background-color，
 * 因此不会盖掉单元格自身的底色。
 */
export function clipboardDashStyle(row: number, col: number, rect: SelectionRect): React.CSSProperties | undefined {
    const color = "var(--ink-faint)";
    /** 虚线段：3px 实 + 3px 空 */
    const dash = (deg: number) => `repeating-linear-gradient(${deg}, ${color} 0 3px, transparent 3px 6px)`;
    const images: string[] = [];
    const sizes: string[] = [];
    const positions: string[] = [];
    const push = (img: string, size: string, pos: string) => {
        images.push(img);
        sizes.push(size);
        positions.push(pos);
    };
    if (row === rect.r1) push(dash(90), "100% 1px", "0 0");          // 上边
    if (row === rect.r2) push(dash(90), "100% 1px", "0 100%");       // 下边
    if (col === rect.c1) push(dash(0), "1px 100%", "0 0");           // 左边
    if (col === rect.c2) push(dash(0), "1px 100%", "100% 0");        // 右边
    if (!images.length) return undefined;
    return {
        backgroundImage: images.join(", "),
        backgroundSize: sizes.join(", "),
        backgroundPosition: positions.join(", "),
        backgroundRepeat: "no-repeat",
    };
}

/**
 * 说明：本内核对**任何具体业务类型零依赖**（不导出某张表的表头、不 import 任何行存储）。
 * 需要"12 列表头"的地方请直接用 `business/reviewRows` 的 REVIEW_HEADERS，
 * 或从 `tableRowSourceOf(node).headers` 取 —— 那两处才是唯一来源。
 */
