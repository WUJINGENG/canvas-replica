/**
 * 表格数据变换（纯函数）。对应源码：
 *   GI 删除行 / KI 删除列 / WI 添加列 / qI 添加行 / 单元格与列名写入
 *   Al 拖拽写列宽·行高、Tl 双击复位、I1 行高范围
 *
 * 规则：只做数据变换，不碰 DOM；调用方通过 BodyContext.updateNode 写回。
 * 关键教训：写入必须以「当前生效配置」(tableConfigOf) 为底，
 *          否则 protocolParams.table 丢 columns/rows → 读取回退到 data → 宽度/行高"写了没效果"。
 */
import type { NodeModel } from "../nodeModel";
import { tableConfigOf } from "./tableModel";

type TableCfg = ReturnType<typeof tableConfigOf>;
type WidthList = (number | string | null)[];

/** 统一写入：保留当前生效的 columns/rows 与已有数组，再合并补丁 */
export function writeTable(node: NodeModel, patch: Record<string, unknown>): NodeModel {
    const cfg = tableConfigOf(node);
    const pp = ((node.params as Record<string, unknown> | undefined)?.protocolParams ?? {}) as Record<string, unknown>;
    const table = (pp.table ?? {}) as Record<string, unknown>;
    return {
        ...node,
        params: {
            ...(node.params ?? {}),
            protocolParams: {
                ...pp,
                table: { ...table, kind: "table", version: 1, columns: cfg.columns, rows: cfg.rows, ...patch },
            },
        },
    };
}

/** 形状变化（行/列增删、改字）时同时写 protocolParams.table 与 data */
function writeShape(node: NodeModel, columns: string[], rows: string[][], patch: Record<string, unknown> = {}): NodeModel {
    const pp = ((node.params as Record<string, unknown> | undefined)?.protocolParams ?? {}) as Record<string, unknown>;
    const table = (pp.table ?? {}) as Record<string, unknown>;
    return {
        ...node,
        params: {
            ...(node.params ?? {}),
            protocolParams: { ...pp, table: { ...table, kind: "table", version: 1, columns, rows, ...patch } },
        },
        data: { ...(node.data as object | undefined), columns, rows } as NodeModel["data"],
    };
}

/** 删除行（GI） */
export function removeRow(node: NodeModel, rowIndex: number): NodeModel {
    const cfg = tableConfigOf(node);
    return writeShape(node, cfg.columns, cfg.rows.filter((_r, i) => i !== rowIndex));
}

/** 添加行（qI / L70224） */
export function addRow(node: NodeModel): NodeModel {
    const cfg = tableConfigOf(node);
    return writeShape(node, cfg.columns, [...cfg.rows, cfg.columns.map(() => "")]);
}

/** 改列名（th>input onUpdate） */
export function setColumnName(node: NodeModel, colIndex: number, name: string): NodeModel {
    const cfg = tableConfigOf(node);
    return writeShape(node, cfg.columns.map((c, i) => (i === colIndex ? name : c)), cfg.rows);
}

/** 删除列（KI） */
export function removeColumn(node: NodeModel, colIndex: number): NodeModel {
    const cfg = tableConfigOf(node);
    return writeShape(
        node,
        cfg.columns.filter((_c, i) => i !== colIndex),
        cfg.rows.map((r) => r.filter((_c, i) => i !== colIndex)),
    );
}

/** 添加列（WI）：新列名「字段 N」 */
export function addColumn(node: NodeModel): NodeModel {
    const cfg = tableConfigOf(node);
    return writeShape(node, [...cfg.columns, `字段 ${cfg.columns.length + 1}`], cfg.rows.map((r) => [...r, ""]));
}

/** 写单元格（textarea onUpdate） */
export function setCell(node: NodeModel, rowIndex: number, colIndex: number, value: string): NodeModel {
    const cfg = tableConfigOf(node);
    const rows = cfg.rows.map((r, i) => (i === rowIndex ? r.map((c, j) => (j === colIndex ? value : c)) : r));
    return writeShape(node, cfg.columns, rows);
}

/** 清空某格（table-cell-remove） */
export function clearCell(node: NodeModel, rowIndex: number, colIndex: number): NodeModel {
    return setCell(node, rowIndex, colIndex, "");
}

/** 列宽（Al）。clamp 64..1600 */
export function setColumnWidth(node: NodeModel, index: number, width: number, isInput = false): NodeModel {
    if (!Number.isFinite(width)) return node;
    const v = Math.round(Math.max(64, Math.min(1600, width)));
    const cfg = tableConfigOf(node) as TableCfg & { inputColumnWidths?: WidthList };
    const key = isInput ? "inputColumnWidths" : "columnWidths";
    const current = cfg[key];
    const list: WidthList = Array.isArray(current) ? [...current] : [];
    while (list.length <= index) list.push(null);
    list[index] = v;
    return writeTable(node, { [key]: list });
}

/** 行高（Al）。clamp 32..1200 */
export function setRowHeight(node: NodeModel, index: number, height: number): NodeModel {
    if (!Number.isFinite(height)) return node;
    const v = Math.round(Math.max(32, Math.min(1200, height)));
    const cfg = tableConfigOf(node);
    const list: WidthList = Array.isArray(cfg.rowHeights) ? [...cfg.rowHeights] : [];
    while (list.length <= index) list.push(null);
    list[index] = v;
    return writeTable(node, { rowHeights: list });
}

/** 双击复位（Tl L58484）：写 null = 自动（真实数据形如 [null,null,44,null…]，不是 0） */
export function resetSize(node: NodeModel, kind: "column" | "row" | "input", index: number): NodeModel {
    const cfg = tableConfigOf(node) as TableCfg & { inputColumnWidths?: WidthList };
    const key = kind === "row" ? "rowHeights" : kind === "input" ? "inputColumnWidths" : "columnWidths";
    const list: WidthList = Array.isArray(cfg[key]) ? [...(cfg[key] as WidthList)] : [];
    if (index < list.length) list[index] = null;
    return writeTable(node, { [key]: list });
}

/** 行高范围（I1）：clamp 32..1200 且 max≥min */
export function setRowHeightLimit(node: NodeModel, which: "min" | "max", raw: number): NodeModel {
    if (!Number.isFinite(raw)) return node;
    const cfg = tableConfigOf(node) as TableCfg & { minRowHeight?: number; maxRowHeight?: number };
    const curMin = typeof cfg.minRowHeight === "number" ? cfg.minRowHeight : 44;
    const curMax = typeof cfg.maxRowHeight === "number" ? cfg.maxRowHeight : 240;
    const v = Math.round(Math.max(32, Math.min(1200, raw)));
    const next = which === "min" ? { min: v, max: Math.max(v, curMax) } : { min: curMin, max: Math.max(curMin, v) };
    return writeTable(node, { minRowHeight: next.min, maxRowHeight: next.max });
}
