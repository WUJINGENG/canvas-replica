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

/**
 * 行卡片 —— **一行的完整身份**（2026-11-07 换血：原先是 rows + rowRids 两个平行数组）。
 *
 * 为什么换：平行数组靠"第几行"对齐，任何一处漏写/插行/删行就静默错位
 * （实证：tableOps.writeShape 删行时 rows 少一行、rowRids 还是老长度 → 立即错位）。
 * 卡片把"内容 + 身份"焊在一个对象上 —— 行怎么挪都不会散，**结构上不可能错位**。
 *
 * 作用域：**表内唯一**即可，不需要全局唯一。
 *   定位一行用 `nodeId + rid` 组合（节点 id 在复制画布时会被后端重映射），
 *   所以 rid 可以短（`r0-pABCx0` / `r-1-k3f9a`），不必上 UUID。
 */
export type TableRowCard = {
    /** 行身份（表内唯一；生成规则见 newRow / ridOfTaskRow / ridOfUserRow） */
    rid: string;
    /** 行内容（列数与 columns 对齐） */
    c: string[];
};

export type TableConfig = {
    kind?: string;
    version?: number;
    columns: string[];
    /**
     * 视图投影：纯内容二维。**所有渲染/量尺/LLM 读取方用这个**（形状与以前完全一致，
     * 所以他们一行都不用改）。它是 rowCards 的投影，与 rowCards 严格同长同序。
     */
    rows: string[][];
    /** 存储真相：与 rows 严格一一对应（同长、同序）。写入层只认它 */
    rowCards: TableRowCard[];
    columnWidths?: (number | string)[];
    inputColumnWidths?: (number | string)[];
    rowHeights?: (number | string)[];
    selectedRows?: number[];
    mergedGroups?: unknown[];
};

/* ══════════ 行身份（rid）生成规则 —— 全项目唯一实现 ══════════
 * reviewRows.ts 从这里 re-export（保持既有 import 不变），别处不许自己拼 rid。
 */

/**
 * 种子 → 8 位域标识（djb2 哈希）。
 *
 * ★ 2026-11-07 改哈希（原先是"删掉非字母数字后取前 8 位"）：
 *   新口径要求种子带上画布标识（`${canvasId}|${来源}`），而"取前 8 位"会让
 *   **同一画布的 uuid 前缀吃掉全部 8 位** → 同画布不同图纸得到同一个域 → 行号撞车。
 *   哈希让整串参与运算，任意两位不同都会散开。
 *
 * 确定性：同一输入永远同一输出（所以同一来源重复同步，行身份不变）。
 */
export function taskKeyOf(taskId: string): string {
    const s = String(taskId || "");
    if (!s) return "notask";
    let h = 5381;
    for (let i = 0; i < s.length; i += 1) {
        // djb2：h * 33 + c（>>> 0 保证 32 位无符号）
        h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    }
    return h.toString(36).padStart(7, "0").slice(0, 8);
}

/**
 * AI/DXF 行号：**确定性** —— 同一任务同一行永远同一个号。
 * 所以同一份图纸重复同步，行的身份不变（下游引用不会断）。
 */
export function ridOfTaskRow(taskId: string, rowIndex: number): string {
    return `r${rowIndex}-p${taskKeyOf(taskId)}x${rowIndex}`;
}

/** 用户造的行号（插入 / 复制 / 粘贴补行）：随机尾段，且避开已用集合 */
export function ridOfUserRow(existing?: Iterable<string>): string {
    const seen = new Set(existing || []);
    let id = "";
    do {
        id = `r-1-${Math.random().toString(36).slice(2, 7)}`;
    } while (seen.has(id));
    return id;
}

/* ══════════ 行卡片工厂 —— 所有"行诞生"的唯一入口 ══════════
 * 纪律：行一诞生就在**出生地**发号（插入 / 粘贴 / 复制 / 同步 / AI 写入都调这里）。
 * 别处不许自己拼 { rid, c } —— 拼漏一次就是身份错位。
 */

/** 用户造的新行（插入行 / 复制行 / 粘贴补行）：随机号，避开已用集合 */
export function newUserRow(columns: readonly string[], existing: Iterable<string> = [], cells: readonly string[] = []): TableRowCard {
    return {
        rid: ridOfUserRow(existing),
        c: columns.map((_c, i) => String(cells[i] ?? "")),
    };
}

/**
 * 任务造的行（DXF 解析 / AI 识别写入）：**确定性号** —— 同一任务同一行永远同一个号。
 * 所以同一份图纸重复同步，行身份不变，下游引用不会断。
 */
export function newTaskRow(columns: readonly string[], taskId: string, rowIndex: number, cells: readonly string[] = []): TableRowCard {
    return {
        rid: ridOfTaskRow(taskId, rowIndex),
        c: columns.map((_c, i) => String(cells[i] ?? "")),
    };
}

export function protocolParamsOf(node: NodeModel): Record<string, unknown> {
    return ((node.params as Record<string, unknown> | undefined)?.protocolParams ?? {}) as Record<string, unknown>;
}

/**
 * 派生"迁移号"：给**没有身份的老结构**（rows + 可选 rowRids）补一个稳定号。
 *
 * 只用确定性前缀 `m-{下标}`：同一份老数据每次读都得到同一个号（重复读不会换人）。
 * 它只是"读时的兜底"，一旦发生一次写入，号就落成卡片固定下来，此后跟着行走。
 */
function migratedRid(index: number): string {
    return `m-${index}`;
}

/**
 * 等价 nP(l)：取表格配置并做与源码一致的最小归一化（列/行/格上限、列名兜底）。
 *
 * 【2026-11-07 换血要点】
 *   · 行一律解析成 **rowCards**（内容 + 身份一体的真相），`rows` 只是它的投影；
 *   · **纯函数**：不修改节点里的对象（旧实现会 mutate protocolParams.table）；
 *   · 兼容两种存储：新结构读 rowCards；老结构（rows + rowRids）派生确定性迁移号；
 *   · 读取方拿到的 rows 形状与以前完全一致 → 8 个读取方零改动。
 */
export function tableConfigOf(node: NodeModel): TableConfig {
    const raw = protocolParamsOf(node).table as Record<string, unknown> | undefined;
    // 源码 nP 读 protocolParams.table；我们的快照把表格数据存在 data.columns/rows，
    // 这里做**数据适配**（仅搬运，不改语义）：优先 protocolParams.table，其次 data。
    //
    // ★ 2026-11-07 卡片化注意：数据源判定不能只认 rows —— 新结构里行存在 rowCards，
    //   **根本没有 rows 字段**。所以判据是「有列，且（有卡片 或 有老式 rows）」。
    const fromData = node.data as unknown as { columns?: string[]; rows?: string[][]; rowCards?: unknown[] } | undefined;
    const usable = (cand: Record<string, unknown> | undefined): boolean =>
        !!cand && Array.isArray(cand.columns) && (Array.isArray(cand.rowCards) || Array.isArray(cand.rows));
    const src: Record<string, unknown> = usable(raw)
        ? raw!
        : usable(fromData as unknown as Record<string, unknown>)
          ? (fromData as unknown as Record<string, unknown>)
          : { columns: [], rowCards: [] };

    const columns = (src.columns as unknown[])
        .slice(0, TABLE_MAX_COLUMNS)
        .map((c) => String(c ?? "").trim() || "未命名列");
    const normalizeCells = (cells: unknown[]): string[] =>
        columns.map((_x, i) => String((cells as unknown[])[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS));

    /** ① 新结构：rowCards 是唯一真相 */
    const rawCards = Array.isArray(src.rowCards) ? (src.rowCards as unknown[]) : null;

    const rowCards: TableRowCard[] = [];
    if (rawCards) {
        for (const card of rawCards.slice(0, TABLE_MAX_ROWS)) {
            const o = card && typeof card === "object" ? (card as { rid?: unknown; c?: unknown }) : {};
            const cells = Array.isArray(o.c) ? o.c : [];
            const rid = String(o.rid ?? "").trim() || migratedRid(rowCards.length);
            rowCards.push({ rid, c: normalizeCells(cells) });
        }
    } else {
        /**
         * ② 兜底：只有 rows 没有 rowCards 的旧节点（**不做迁移**，只为"打不开不崩"）。
         *   按下标派生确定性迁移号 m-{i}；一旦发生任何写入，号就落成卡片固定下来。
         *   注意：旧结构的平行数组 rowRids 不再读取 —— 它正是要淘汰的东西，
         *   继续读它等于把双轨又请回来。
         */
        const rawRows = (src.rows as unknown[]).filter(Array.isArray).slice(0, TABLE_MAX_ROWS);
        rawRows.forEach((row, i) => {
            rowCards.push({ rid: migratedRid(i), c: normalizeCells(row as unknown[]) });
        });
    }

    /**
     * rid 表内去重（防御）：历史数据里可能出现重复号（老结构长度错位导致），
     * 出现就顺延补一个确定性号 —— 宁可换个号，也不能让两行共用一个身份。
     */
    const used = new Set<string>();
    for (let i = 0; i < rowCards.length; i += 1) {
        let rid = rowCards[i].rid;
        if (used.has(rid)) {
            let n = i;
            while (used.has(migratedRid(n))) n += 1;
            rid = migratedRid(n);
            rowCards[i] = { ...rowCards[i], rid };
        }
        used.add(rid);
    }

    return {
        kind: "table",
        version: 1,
        columns,
        rows: rowCards.map((card) => card.c),
        rowCards,
        columnWidths: src.columnWidths as (number | string)[] | undefined,
        inputColumnWidths: src.inputColumnWidths as (number | string)[] | undefined,
        rowHeights: src.rowHeights as (number | string)[] | undefined,
        selectedRows: Array.isArray(src.selectedRows) ? (src.selectedRows as number[]) : [],
        mergedGroups: Array.isArray(src.mergedGroups) ? (src.mergedGroups as unknown[]) : [],
    };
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
