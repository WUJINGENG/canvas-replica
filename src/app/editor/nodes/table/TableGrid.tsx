/**
 * 表格网格（编辑态）—— 列类型驱动，结构对齐源码 L69914（卡内）与 L75340（全屏）。
 *
 * 【列序】输入列 → 输出列 → 行尾列（源码 colgroup/thead/tbody 同序）
 * 【列宽】输入 `_l(...,true,true)`=112（卡内 col 用 class .table-input-column；全屏用内联宽）
 *         输出 `_l(...,false,true)`（卡内计算值；全屏 CSS 240）
 *         行尾 col.table-actions-column 44
 * 【单元格】输入列 td（class: table-media-cell / table-text-output-cell）+ .table-cell-content + 端口
 *           输出列 td > textarea（readonly 判据，aria-label「第 R 行第 C 列」）
 *           行尾 td.table-row-actions > 删除行
 */
import { V } from "@/shared/scopes";
import type { NodeModel } from "../nodeModel";
import { useBodyDoc } from "../BodyContext";
import {
    columnWidth,
    contentSize,
    inputChannelsOf,
    isTableScrollable,
    isMediaCell,
    tableConfigOf,
    tableWidth,
    textOutputOf,
} from "./tableModel";
import { rowHeight } from "./measure";
import { TableCell } from "./TableCell";
import { dispatchIntent } from "../../interaction/intents";
import { beginResizeDrag } from "../../interaction/tableResize";

export function TableGrid({
    node,
    variant = "card",
    rootClassName,
}: {
    node: NodeModel;
    variant?: "card" | "fullscreen";
    rootClassName?: string;
}) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    /** 表格写操作统一走 Intent（为后端同步留口） */
    const runIntent = (intent: Parameters<typeof dispatchIntent>[1]) => {
        void dispatchIntent({ getNode: (id) => (id === node.id ? node : undefined), updateNode: doc.updateNode }, intent);
    };
    const cfg = tableConfigOf(node);
    const inputs = inputChannelsOf(node);
    const totalRowHeight = cfg.rows.reduce((acc, row, i) => acc + rowHeight(node, row, i), 0);
    const size = contentSize(node, totalRowHeight, cfg.rows.length > 0);
    const scrollable = isTableScrollable(node, size.height);

    const inputWidths = inputs.map((_ch, i) => columnWidth(node, i, true, true));
    const outputWidths = cfg.columns.map((_c, i) => columnWidth(node, i, false, true));
    const ACTIONS_WIDTH = 44;

    return (
        <div
            className={["table-node-grid", scrollable ? "scrollable" : "", rootClassName ?? ""].filter(Boolean).join(" ")}
            {...V}
        >
            <table style={{ width: `${tableWidth(node)}px` }} {...V}>
                <colgroup {...V}>
                    {/* 输入列：卡内用 .table-input-column（112px），全屏只给内联宽度（源码无类） */}
                    {inputWidths.map((w, i) => (
                        <col
                            key={`cin-${i}`}
                            className={variant === "card" ? "table-input-column" : undefined}
                            style={{ width: `${w}px` }}
                            {...V}
                        />
                    ))}
                    {/* 输出列：无类（全屏宽度由 CSS 240 决定） */}
                    {outputWidths.map((w, i) => (
                        <col key={`cout-${i}`} style={{ width: `${w}px` }} {...V} />
                    ))}
                    {/* 行尾列：.table-actions-column 44 */}
                    <col key="cact" className="table-actions-column" style={{ width: `${ACTIONS_WIDTH}px` }} {...V} />
                </colgroup>

                <thead {...V}>
                    <tr {...V}>
                        {inputs.map((ch, idx) => (
                            <th key={`in-${ch.id}`} className="table-input-head" {...V}>
                                <span {...V}>{`输入 ${idx + 1}`}</span>
                                {editable ? (
                                    <span
                                        className="table-column-resize"
                                        title="拖动调整列宽，双击恢复自动"
                                        onPointerDown={(e) => {
                                            e.stopPropagation();
                                            const grid = (e.currentTarget as HTMLElement).closest(".table-node-grid") as HTMLElement | null;
                                            if (!grid) return;
                                            beginResizeDrag({
                                                gridEl: grid,
                                                startClient: e.clientX,
                                                startValue: columnWidth(node, idx, true, true),
                                                clamp: (v) => Math.max(64, Math.min(1600, v)),
                                                onMove: (w) => runIntent({ type: "table.setColumnWidth", id: node.id, index: idx, width: w, isInput: true }),
                                                onEnd: () => {},
                                            });
                                        }}
                                        onDoubleClick={(e) => {
                                            e.stopPropagation();
                                            runIntent({ type: "table.resetSize", id: node.id, kind: "input", index: idx });
                                        }}
                                        {...V}
                                    />
                                ) : null}
                            </th>
                        ))}
                        {cfg.columns.map((c, i) => (
                            <th key={`h${i}`} {...V}>
                                <input
                                    value={c}
                                    readOnly={!editable}
                                    aria-label={`第 ${i + 1} 列表头`}
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                        if (e.key === "Escape") {
                                            e.stopPropagation();
                                            (e.target as HTMLElement).blur();
                                        }
                                    }}
                                    onChange={(e) => runIntent({ type: "table.setColumnName", id: node.id, col: i, name: e.target.value })}
                                    {...V}
                                />
                                {editable ? (
                                    <>
                                        <button
                                            type="button"
                                            className="table-delete-column"
                                            title="删除列"
                                            aria-label="删除列"
                                            onPointerDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                runIntent({ type: "table.removeColumn", id: node.id, col: i });
                                            }}
                                            {...V}
                                        >
                                            ×
                                        </button>
                                        <span
                                            className="table-column-resize"
                                            title="拖动调整列宽，双击恢复自动"
                                            onPointerDown={(e) => {
                                                e.stopPropagation();
                                                const grid = (e.currentTarget as HTMLElement).closest(".table-node-grid") as HTMLElement | null;
                                                if (!grid) return;
                                                beginResizeDrag({
                                                    gridEl: grid,
                                                    startClient: e.clientX,
                                                    startValue: columnWidth(node, i, false, true),
                                                    clamp: (v) => Math.max(64, Math.min(1600, v)),
                                                    onMove: (w) => runIntent({ type: "table.setColumnWidth", id: node.id, index: i, width: w }),
                                                    onEnd: () => {},
                                                });
                                            }}
                                            onDoubleClick={(e) => {
                                                e.stopPropagation();
                                                runIntent({ type: "table.resetSize", id: node.id, kind: "column", index: i });
                                            }}
                                            {...V}
                                        />
                                    </>
                                ) : null}
                            </th>
                        ))}
                        <th className="table-actions-head" {...V} />
                    </tr>
                </thead>

                <tbody {...V}>
                    {cfg.rows.map((row, ri) => (
                        <tr key={`r${ri}`} style={{ height: `${rowHeight(node, row, ri)}px` }} {...V}>
                            {/* 输入列单元格：媒体/文本输出态 + 端口；行高拖柄也在这里（源码） */}
                            {inputs.map((_ch, ci) => {
                                const mediaCell = !!isMediaCell(node, ci, ri);
                                const textCell = !!textOutputOf(node, ci, ri);
                                return (
                                    <td
                                        key={`in-${ci}`}
                                        className={[mediaCell ? "table-media-cell" : "", textCell ? "table-text-output-cell" : ""]
                                            .filter(Boolean)
                                            .join(" ")}
                                        {...V}
                                    >
                                        <TableCell node={node} channelIndex={ci} rowIndex={ri} />
                                        {editable ? (
                                            <span
                                                className="table-row-resize"
                                                title="拖动调整行高，双击恢复自动"
                                                onPointerDown={(e) => {
                                                    e.stopPropagation();
                                                    const grid = (e.currentTarget as HTMLElement).closest(".table-node-grid") as HTMLElement | null;
                                                    if (!grid) return;
                                                    beginResizeDrag({
                                                        gridEl: grid,
                                                        startClient: e.clientY,
                                                        axis: "y",
                                                        startValue: rowHeight(node, row, ri),
                                                        clamp: (v) => Math.max(32, Math.min(1200, v)),
                                                        onMove: (h) => runIntent({ type: "table.setRowHeight", id: node.id, index: ri, height: h }),
                                                        onEnd: () => {},
                                                    });
                                                }}
                                                onDoubleClick={(e) => {
                                                    e.stopPropagation();
                                                    runIntent({ type: "table.resetSize", id: node.id, kind: "row", index: ri });
                                                }}
                                                {...V}
                                            />
                                        ) : null}
                                    </td>
                                );
                            })}
                            {/* 输出列单元格：textarea */}
                            {outputWidths.map((_w, ci) => (
                                <td key={`c${ri}-${ci}`} {...V}>
                                    <textarea
                                        value={row[ci] ?? ""}
                                        readOnly={!editable}
                                        aria-label={`第 ${ri + 1} 行第 ${ci + 1} 列`}
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onKeyDown={(e) => {
                                            if (e.key === "Escape") {
                                                e.stopPropagation();
                                                (e.target as HTMLElement).blur();
                                            }
                                        }}
                                        onChange={(e) => runIntent({ type: "table.setCell", id: node.id, row: ri, col: ci, value: e.target.value })}
                                        {...V}
                                    />
                                </td>
                            ))}
                            {/* 行尾列：删除行（源码 L70128） */}
                            <td className="table-row-actions" {...V}>
                                {editable ? (
                                    <button
                                        type="button"
                                        title="删除行"
                                        aria-label="删除行"
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            runIntent({ type: "table.removeRow", id: node.id, row: ri });
                                        }}
                                        {...V}
                                    />
                                ) : null}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            {/* 添加行：源码 L70224 */}
            <button
                type="button"
                className="table-add-row"
                title="添加行"
                aria-label="添加行"
                onClick={(e) => {
                    e.stopPropagation();
                    runIntent({ type: "table.addRow", id: node.id });
                }}
                {...V}
            >
                +
            </button>
            {/* 添加列：源码 L70213 */}
            <button
                type="button"
                className="table-add-column-floating"
                title="添加列"
                aria-label="添加列"
                onClick={(e) => {
                    e.stopPropagation();
                    runIntent({ type: "table.addColumn", id: node.id });
                }}
                {...V}
            >
                +
            </button>
        </div>
    );
}
