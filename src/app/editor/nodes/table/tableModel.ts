/**
 * 多维表格正文模型 —— 全部公式来自反编译源码，函数名对应注释行号：
 *   · nP(l)  L31218：表格配置归一化（列/行/格上限、列名修正、输入列补齐）
 *   · _l(l,i,isInput,fixed) L58306：列宽（存宽≥64→min(1600)；输入 112；输出自适应）
 *   · kb(l)  L58326：表宽 = Σ输入列宽 + Σ输出列宽 + 44
 *   · LI(l)  L58370：内容尺寸（宽 max(280, 表宽+2)；高 38 + Σ行高 + 2）
 *   · TL(l)  L58390：可滚 = 内容高 > 卡高 + 1
 *   · jX(cfg) L31166：自动行高 min/max（clamp 32..1200，默认 44/240）
 */
import type { NodeModel } from "../nodeModel";

export const TABLE_MIN_OUTPUT_COL_WIDTH = 132; // bbe（L39601）
export const TABLE_EXTRA_WIDTH = 44;         // t$（L39601）
export const TABLE_HEAD_HEIGHT = 38;         // wbe（L39601）
export const TABLE_EMPTY_ROWS_HEIGHT = 44;   // kbe（L39601）
export const TABLE_MAX_COLUMNS = 200;        // ek
export const TABLE_MAX_ROWS = 5000;          // tk
export const TABLE_MAX_CELL_CHARS = 20000;   // V0

export type TableConfig = {
    kind?: string;
    version?: number;
    columns: string[];
    rows: string[][];
    columnWidths?: (number | string)[];
    inputColumnWidths?: (number | string)[];
    rowHeights?: (number | string)[];
    selectedRows?: number[];
    mergedGroups?: unknown[];
};

export function protocolParamsOf(node: NodeModel): Record<string, unknown> {
    return ((node.params as Record<string, unknown> | undefined)?.protocolParams ?? {}) as Record<string, unknown>;
}

/** 等价 nP(l)：取表格配置并做与源码一致的最小归一化（列/行/格上限、列名兜底） */
export function tableConfigOf(node: NodeModel): TableConfig {
    const raw = protocolParamsOf(node).table as TableConfig | undefined;
    // 源码 nP 读 protocolParams.table；我们的快照把表格数据存在 data.columns/rows，
    // 这里做**数据适配**（仅搬运，不改语义）：优先 protocolParams.table，其次 data。
    const fromData = node.data as unknown as { columns?: string[]; rows?: string[][] } | undefined;
    const fallback: TableConfig | undefined =
        fromData && Array.isArray(fromData.columns) && Array.isArray(fromData.rows)
            ? { columns: fromData.columns, rows: fromData.rows }
            : undefined;
    const cfg: TableConfig = raw && Array.isArray(raw.columns) && Array.isArray(raw.rows) ? raw : fallback ?? { columns: [], rows: [] };
    cfg.kind = "table";
    cfg.version = 1;
    cfg.columns = cfg.columns.slice(0, TABLE_MAX_COLUMNS).map((c) => String(c ?? "").trim() || "未命名列");
    cfg.rows = cfg.rows
        .filter(Array.isArray)
        .slice(0, TABLE_MAX_ROWS)
        .map((row) => cfg.columns.map((_, i) => String(row[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS)));
    if (!Array.isArray(cfg.selectedRows)) cfg.selectedRows = [];
    if (!Array.isArray(cfg.mergedGroups)) cfg.mergedGroups = [];
    return cfg;
}

/** 等价 Kn(l)：输入通道（tableInputChannels） */
export function inputChannelsOf(node: NodeModel): { id: string; items: unknown[] }[] {
    const e = protocolParamsOf(node).tableInputChannels;
    if (!Array.isArray(e)) return [];
    return e.filter(
        (g): g is { id: string; items: unknown[] } =>
            !!g && typeof g === "object" && typeof (g as { id?: string }).id === "string" && Array.isArray((g as { items?: unknown[] }).items),
    );
}

function storedWidth(arr: (number | string)[] | undefined, i: number): number | null {
    const v = Number(arr?.[i]);
    return Number.isFinite(v) && v >= 64 ? Math.min(1600, v) : null;
}

/** 等价 _l(l, index, isInput, fixed)：列宽 */
export function columnWidth(node: NodeModel, index: number, isInput: boolean, fixed = false): number {
    const cfg = tableConfigOf(node);
    const stored = storedWidth(isInput ? cfg.inputColumnWidths : cfg.columnWidths, index);
    if (stored !== null) return stored;
    if (fixed) return isInput ? 112 : 240;
    if (isInput) return 112;
    const inputTotal = inputChannelsOf(node).reduce((acc, _c, i) => acc + columnWidth(node, i, true), 0);
    const storedOutputTotal = (cfg.columnWidths ?? []).reduce((acc: number, v) => {
        const n = Number(v);
        return acc + (n >= 64 ? Math.min(1600, n) : 0);
    }, 0);
    const autoColumns = cfg.columns.filter((_, i) => !(Number(cfg.columnWidths?.[i]) >= 64)).length;
    return Math.max(
        TABLE_MIN_OUTPUT_COL_WIDTH,
        (node.w - inputTotal - storedOutputTotal - TABLE_EXTRA_WIDTH - 2) / Math.max(1, autoColumns),
    );
}

/** 等价 kb(l)：表宽 */
export function tableWidth(node: NodeModel, fixed = false): number {
    const output = tableConfigOf(node).columns.reduce((acc, _c, i) => acc + columnWidth(node, i, false, fixed), 0);
    const input = inputChannelsOf(node).reduce((acc, _c, i) => acc + columnWidth(node, i, true, fixed), 0);
    return output + input + TABLE_EXTRA_WIDTH;
}

/** 等价 jX(cfg)：自动行高上下限 */
export function autoRowHeightLimits(node: NodeModel): { min: number; max: number } {
    const cfg = tableConfigOf(node) as TableConfig & { minRowHeight?: number; maxRowHeight?: number };
    const clamp = (v: unknown, fallback: number) =>
        typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(32, Math.min(1200, v))) : fallback;
    const min = clamp(cfg.minRowHeight, 44);
    return { min, max: Math.max(min, clamp(cfg.maxRowHeight, 240)) };
}

/** 等价 LI(l)：内容尺寸（行高合计由 measure.ts 提供） */
export function contentSize(node: NodeModel, totalRowHeight: number, hasRows: boolean): { width: number; height: number } {
    return {
        width: Math.max(280, tableWidth(node) + 2),
        height: TABLE_HEAD_HEIGHT + (hasRows ? totalRowHeight : TABLE_EMPTY_ROWS_HEIGHT) + 2,
    };
}

/** 等价 TL(l)：是否需要滚动 */
export function isTableScrollable(node: NodeModel, contentHeight: number): boolean {
    return contentHeight > node.h + 1;
}

/** 单元格绑定（源码 YI 返回的 item） */
export type CellBinding = { type?: "media" | "text" | string; text?: string; nodeId?: string; media?: unknown } | null;

/** 等价 od(l)：tableInputCellOverrides（只留合法对象） */
export function cellOverridesOf(node: NodeModel): Record<string, unknown> {
    const a = protocolParamsOf(node).tableInputCellOverrides;
    if (!a || typeof a !== "object" || Array.isArray(a)) return {};
    return Object.fromEntries(
        Object.entries(a as Record<string, unknown>).filter(([, v]) => v && typeof v === "object" && !Array.isArray(v)),
    );
}

/** 等价 Ol(chId,row)：cell:<encodeURIComponent(chId)>:<row> */
export function cellKeyOf(channelId: string, row: number): string {
    return `cell:${encodeURIComponent(channelId)}:${row}`;
}

/** 等价 YI(l,ch,row)：先查覆盖表，再用通道 items（sequence 按下标，否则 clamp 到最后一项） */
export function cellBindingOf(node: NodeModel, chIndex: number, row: number): CellBinding {
    const ch = inputChannelsOf(node)[chIndex];
    if (!ch) return null;
    const override = cellOverridesOf(node)[cellKeyOf(ch.id, row)] as { item?: CellBinding } | undefined;
    if (override) return override.item ?? null;
    const items = ch.items ?? [];
    if (!items.length) return null;
    const mode = (ch as { mode?: string }).mode;
    return (mode === "sequence" ? items[row] : items[Math.min(row, items.length - 1)]) as CellBinding;
}

/** 等价 Eu(l,ch,row)：媒体格判定 */
export function isMediaCell(node: NodeModel, chIndex: number, row: number): boolean {
    const b = cellBindingOf(node, chIndex, row);
    if (!b || b.type !== "media") return false;
    if (b.media) return true;
    return (node.inputs ?? []).some((g) => (g as { nodeId?: string }).nodeId === b.nodeId);
}

/** 等价 Rp(l,ch,row)：文本输出（非 text 返回空串） */
export function textOutputOf(node: NodeModel, chIndex: number, row: number): string {
    const b = cellBindingOf(node, chIndex, row);
    return b?.type === "text" ? String(b.text ?? "") : "";
}

/** 批量起始行（源码 Pb L59641） */
export function batchStartRowOf(node: NodeModel): number {
    return Math.max(1, Math.floor(Number(protocolParamsOf(node).tableBatchStartRow) || 1));
}

/** 并发数（源码 _1 L59634，上限 Yp=20） */
export const TABLE_BATCH_MAX_CONCURRENCY = 20;
export function batchConcurrencyOf(node: NodeModel): number {
    const n = Math.floor(Number(protocolParamsOf(node).tableBatchConcurrency) || 1);
    return Number.isFinite(n) ? Math.max(1, Math.min(TABLE_BATCH_MAX_CONCURRENCY, n)) : 1;
}

/** 手动选择模式（源码 za L59644） */
export function isBatchManual(node: NodeModel): boolean {
    return protocolParamsOf(node).tableBatchManualSelection === true;
}

export type BatchRow = { rowNumber: number; text: string; media: unknown[] };

/** 预览行（源码 Ll L59694）：手动模式取选中行，否则取 rowNumber >= 起始行；都要求有媒体或文本 */
export function batchRowsOf(node: NodeModel): BatchRow[] {
    const cfg = tableConfigOf(node);
    const rows: BatchRow[] = cfg.rows.map((row, i) => ({
        rowNumber: i + 1,
        text: row.join(" "),
        media: [],
    }));
    const picked = isBatchManual(node) ? rows : rows.filter((r) => r.rowNumber >= batchStartRowOf(node));
    return picked.filter((r) => r.media.length > 0 || !!r.text);
}

/** 是否并发行（源码 nx L59705） */
export function isConcurrentRow(node: NodeModel, rowNumber: number): boolean {
    const rows = batchRowsOf(node);
    const idx = rows.findIndex((r) => r.rowNumber === rowNumber);
    return idx >= 0 && idx < batchConcurrencyOf(node);
}

/** 该行媒体（源码 A1 L59715）：inputs + row.media 按 nodeId 去重 */
export function batchMediaOf(node: NodeModel, row: BatchRow): unknown[] {
    const all = [...(node.inputs ?? []), ...row.media] as { nodeId?: string }[];
    return all.filter((o, i, arr) => arr.findIndex((c) => c.nodeId === o.nodeId) === i);
}
