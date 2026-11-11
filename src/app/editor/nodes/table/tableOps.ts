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
import { tableConfigOf, newUserRow, type TableRowCard } from "./tableModel";

type TableCfg = ReturnType<typeof tableConfigOf>;
type WidthList = (number | string | null)[];

/**
 * 表格写入的**唯一出口**（2026-11-07 卡片化）。
 *
 * 纪律（改这里之前先读）：
 *   · **真相只有 rowCards**（内容 + 身份一体）；`rows` 不落盘，只在读取时由 tableConfigOf 投影；
 *   · `node.data` 里的 columns/rows 副本**下线**（以前是三处写同一份 = 双轨的源头）；
 *   · 任何想改行/列形状的代码都必须调这里（或下面那几个操作），不许自己拼 table 对象。
 *
 * 为什么不再写 rows：只要它落盘，任何一处单独改 rows 就会和 rowCards 分叉 ——
 * 而分叉是静默的（不报错、只是某行身份对不上）。
 */
function writeCards(node: NodeModel, columns: string[], cards: TableRowCard[], patch: Record<string, unknown> = {}): NodeModel {
    const pp = ((node.params as Record<string, unknown> | undefined)?.protocolParams ?? {}) as Record<string, unknown>;
    const table = (pp.table ?? {}) as Record<string, unknown>;
    /**
     * ★ 显式剔除老字段 `rows` / `rowRids`：它们是要淘汰的"第二份真相"。
     *   如果只靠 `...table` 展开，历史字段会一直跟着走 —— 存储里会永远躺着两份行数据，
     *   将来谁读错一份就分叉。所以每次写入都把它们丢掉。
     */
    const { rows: _legacyRows, rowRids: _legacyRids, ...tableRest } = table;
    void _legacyRows;
    void _legacyRids;
    // data 里的 rows/columns 副本下线：留着就是第二份真相，迟早分叉
    const data = { ...((node.data as object | undefined) ?? {}) } as Record<string, unknown>;
    delete data.rows;
    delete data.columns;
    return {
        ...node,
        params: {
            ...(node.params ?? {}),
            protocolParams: {
                ...pp,
                table: { ...tableRest, kind: "table", version: 1, columns, rowCards: cards, ...patch },
            },
        },
        data: data as NodeModel["data"],
    };
}

/** 统一写入（只改宽度/行高/其它非行字段）：行卡片原样保留 */
export function writeTable(node: NodeModel, patch: Record<string, unknown>): NodeModel {
    const cfg = tableConfigOf(node);
    return writeCards(node, cfg.columns, cfg.rowCards, patch);
}

/** 已用 rid 集合（发新号前查重，保证表内唯一） */
function ridSetOf(cards: readonly TableRowCard[]): Set<string> {
    return new Set(cards.map((card) => card.rid));
}

/**
 * 整表替换（列 + 卡片一起换）：同步写入 / AI 识别落表用。
 * 卡片必须由**出生地**发好号（newTaskRow 确定性号 / newUserRow 随机号）再传进来。
 */
export function setTableShape(node: NodeModel, columns: string[], cards: readonly TableRowCard[]): NodeModel {
    return writeCards(
        node,
        columns,
        // 整条复制（含 box 等特征）：只换定位、不丢行身上的任何东西
        cards.map((card) => ({ ...card, c: card.c.slice() })),
    );
}

/**
 * 整批替换行卡片（编辑内核提交时用）：列不变、只换行。
 * 这是编辑内核「一次提交整表」的唯一入口 —— 内核里改完的卡片从这里落盘。
 */
export function setRowCards(node: NodeModel, cards: readonly TableRowCard[]): NodeModel {
    const cfg = tableConfigOf(node);
    return writeCards(
        node,
        cfg.columns,
        cards.map((card) => ({ ...card, c: card.c.slice() })),
    );
}

/** 删除行（GI） */
export function removeRow(node: NodeModel, rowIndex: number): NodeModel {
    const cfg = tableConfigOf(node);
    return writeCards(node, cfg.columns, cfg.rowCards.filter((_c, i) => i !== rowIndex));
}

/**
 * 添加行（qI / L70224）：**出生地发号**（唯一发号入口 newUserRow）。
 *
 * ★ 同时写来源 src = { nodeId: **本节点**, identity: "本节点id|行id" }：
 *   用户手输的行不是"没有来源"，而是**以自己为源头的真身**（用户 2026-11-08 口径）。
 *   所以任何重算都不会删它，下游也能把它当"本表的原始数据"继续传下去。
 */
export function addRow(node: NodeModel): NodeModel {
    const cfg = tableConfigOf(node);
    const card = newUserRow(cfg.columns, ridSetOf(cfg.rowCards));
    return writeCards(node, cfg.columns, [
        ...cfg.rowCards,
        { ...card, src: { nodeId: node.id, identity: `${node.id}|${card.rid}` } },
    ]);
}

/** 改列名（th>input onUpdate）：行卡片不受影响 */
export function setColumnName(node: NodeModel, colIndex: number, name: string): NodeModel {
    const cfg = tableConfigOf(node);
    return writeCards(node, cfg.columns.map((c, i) => (i === colIndex ? name : c)), cfg.rowCards);
}

/** 删除列（KI）：卡片里的 cells 跟着删，身份不变 */
export function removeColumn(node: NodeModel, colIndex: number): NodeModel {
    const cfg = tableConfigOf(node);
    return writeCards(
        node,
        cfg.columns.filter((_c, i) => i !== colIndex),
        cfg.rowCards.map((card) => ({ ...card, c: card.c.filter((_c, i) => i !== colIndex) })),
    );
}

/** 添加列（WI）：新列名「字段 N」；卡片补一格，身份不变 */
export function addColumn(node: NodeModel): NodeModel {
    const cfg = tableConfigOf(node);
    return writeCards(
        node,
        [...cfg.columns, `字段 ${cfg.columns.length + 1}`],
        cfg.rowCards.map((card) => ({ ...card, c: [...card.c, ""] })),
    );
}

/**
 * 写单元格（textarea onUpdate）：只改指定卡片的内容。
 *
 * ★ 2026-11-11 修：**用户一改，这行就归自己**（src 指向本节点）。
 *
 * 为什么必须这样：核对表的行有"投影行"和"自有行"两种（见 business/flow/derivers/review.ts 文件头）——
 *   投影行的内容随时会被上游数据刷新（DXF/识别结果一变就重铺）。
 *   如果手改后仍标成投影行，用户填的备注、利用率会在下一次派生时被**打回原样**
 *   （实测：填完一刷新就丢）。改成自有行 = 脱钩，此后上游再变也不覆盖这一行。
 */
export function setCell(node: NodeModel, rowIndex: number, colIndex: number, value: string): NodeModel {
    const cfg = tableConfigOf(node);
    return writeCards(
        node,
        cfg.columns,
        cfg.rowCards.map((card, i) => {
            if (i !== rowIndex) return card;
            const c = card.c.map((v, j) => (j === colIndex ? value : v));
            /* 已经是自有行 → 只改内容；是投影行/没身份 → 转成自有行（真身）*/
            if (card.src && card.src.nodeId === node.id) return { ...card, c };
            return { ...card, c, src: { nodeId: node.id, identity: `${node.id}|${card.rid}` } };
        }),
    );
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
