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
    protocolParamsOf,
    tableWidth,
    textOutputOf,
    type TableConfig,
} from "./tableModel";
import { rowHeight } from "./measure";
import { TableCell } from "./TableCell";
import { dispatchIntent } from "../../interaction/intents";
import { beginResizeDrag } from "../../interaction/tableResize";

export function TableGrid({
    node,
    variant = "card",
    rootClassName,
    cfgOverride,
    onSubmitIntent,
    structureLocked = false,
}: {
    node: NodeModel;
    variant?: "card" | "fullscreen";
    rootClassName?: string;
    /**
     * 外部配置覆盖（业务表用）。**不传 = 读节点**，行为与本改动前逐字一致。
     * 为什么加：核对表的行/列是业务数据（params.business.rows），不存 protocolParams.table；
     * 但渲染与交互要复用这张表的实现 —— 所以让调用方把配置喂进来，
     * 而不是让表自己去猜「数据到底在哪个命名空间」。
     */
    cfgOverride?: TableConfig;
    /** 外部提交（业务表用）。**不传 = 走既有 dispatchIntent**，行为不变。 */
    onSubmitIntent?: (intent: Parameters<typeof dispatchIntent>[1]) => void;
    /**
     * 锁结构：隐藏「改列名 / 删列 / 增删行」这些入口（**列宽拖拽保留**）。
     * 核对表的 12 列是业务固定的，不该让人加删列。
     */
    structureLocked?: boolean;
}) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    /** 表格写操作统一走 Intent（为后端同步留口）；业务表可由调用方接管提交 */
    const runIntent =
        onSubmitIntent ??
        ((intent: Parameters<typeof dispatchIntent>[1]) => {
            void dispatchIntent({ getNode: (id) => (id === node.id ? node : undefined), updateNode: doc.updateNode }, intent);
        });
    const cfg = cfgOverride ?? tableConfigOf(node);
    /**
     * 测量用的节点：列宽/行高/表宽这些函数读的是**节点自己的** protocolParams.table，
     * 业务表的数据不在那里 —— 所以派生一个只用于测量的节点，把 cfgOverride 塞进它的
     * protocolParams.table，让 columnWidth/tableWidth/contentSize/rowHeight 拿到业务配置。
     * ⚠ 只用于测量：写入（runIntent）、id、editable 仍用**真节点**。
     */
    const measureNode: NodeModel = cfgOverride
        ? {
              ...node,
              params: { ...((node.params ?? {}) as Record<string, unknown>), protocolParams: { ...protocolParamsOf(node), table: cfgOverride } },
          }
        : node;
    // 锁结构时不渲染「输入通道列」：核对表的上游是一个整体（一条 rows 端口），
    // 不是多维表格那种「每个通道一列」；tkCard 给所有卡默认塞了一个 tableInputChannels，
    // 不排除就会多出一列「输入 1」。
    const inputs = structureLocked ? [] : inputChannelsOf(node);
    const totalRowHeight = cfg.rows.reduce((acc, row, i) => acc + rowHeight(measureNode, row, i), 0);
    const size = contentSize(measureNode, totalRowHeight, cfg.rows.length > 0);
    const scrollable = isTableScrollable(measureNode, size.height);

    const inputWidths = inputs.map((_ch, i) => columnWidth(measureNode, i, true, true));
    const outputWidths = cfg.columns.map((_c, i) => columnWidth(measureNode, i, false, true));
    const ACTIONS_WIDTH = 44;

    return (
        <div
            className={["table-node-grid", scrollable ? "scrollable" : "", rootClassName ?? ""].filter(Boolean).join(" ")}
            {...V}
        >
            <table style={{ width: `${tableWidth(measureNode)}px` }} {...V}>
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
                    {/* 行尾列：.table-actions-column 44（锁结构时不渲染，免得留一列空白） */}
                    {structureLocked ? null : <col key="cact" className="table-actions-column" style={{ width: `${ACTIONS_WIDTH}px` }} {...V} />}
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
                                                startValue: columnWidth(measureNode, idx, true, true),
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
                                {/* 锁结构时列名是只读文本（核对表 12 列固定，不给改名） */}
                                {structureLocked ? (
                                    <span className="table-head-label" {...V}>
                                        {c}
                                    </span>
                                ) : (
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
                                )}
                                {editable ? (
                                    <>
                                        {/* 删列按钮：锁结构时不给（列宽拖柄保留 —— 那只是观感，不动数据） */}
                                        {structureLocked ? null : (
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
                                        )}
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
                                                    startValue: columnWidth(measureNode, i, false, true),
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
                        {structureLocked ? null : <th className="table-actions-head" {...V} />}
                    </tr>
                </thead>

                <tbody {...V}>
                    {cfg.rows.map((row, ri) => (
                        <tr key={`r${ri}`} style={{ height: `${rowHeight(measureNode, row, ri)}px` }} {...V}>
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
                                                        startValue: rowHeight(measureNode, row, ri),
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
                            {/* 行尾列：删除行（源码 L70128）；锁结构时不渲染 */}
                            {structureLocked ? null : (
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
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>

            {/* 添加行：源码 L70224（锁结构时不渲染：核对表的行来自解析，不是手点出来的） */}
            {structureLocked ? null : (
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
            )}
            {/* 添加列：源码 L70213（锁结构时不渲染） */}
            {structureLocked ? null : (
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
            )}
        </div>
    );
}
