/**
 * 核对表的「表格语义」—— 把业务规则落在**标准表格模型**上。
 *
 * 【为什么是标准表格模型，而不是另立一份 business.rows】
 *   表格数据在本项目里有一整条链在读（8 处）：
 *     卡内网格 TableGrid / 低缩放预览 TableStaticPreview / **全屏面板 TableFullscreenPanel**
 *     / EditorStage 的端口几何 / **BodyContext.tableRowsOf（LLM 读上游表格行）**
 *     / measure 行高 / tableOps 全部写入 / LlmNode 拼提示词
 *   它们**一律读 `tableConfigOf(node)`**。所以行数据只要离开标准模型，
 *   全屏就会空、下游就读不到 —— 那正是「半成品」。
 *   结论：核对表的数据仍然存 `params.protocolParams.table`（+ 回退 `node.data`），
 *   与多维表格**完全同一条链**；差异只在「12 列固定」这一条业务约束上。
 *
 * 【行身份 rid】暂不进数据（用户 2026-11-06：先不定）。
 *   将来如需稳定行身份，可按下标派生（源项目 `ridOfTaskRow(fileKey, i)` 就是这么来的），
 *   不需要在 data.rows 里额外存一列。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { COL, REVIEW_COLUMNS, REVIEW_HEADERS } from "./reviewRows";

/** 核对表的 nodeType（节点身份，与声明表 panelNodes/tableNodes 里的一致） */
export const REVIEW_NODE_TYPE = "infinite-canvas.review";

/** 12 列的默认列宽（px）—— 与 REVIEW_HEADERS 顺序一一对应。
 *  依据：核对表卡 1000×560，12 列 + 行尾 44 要排得下；
 *  文字长的列（子部件名称/尺寸/备注）给宽些，短的（数量/等份/拆分）给窄些。
 *
 *  ⚠ 全部必须 ≥ 64：`tableModel.storedWidth` 把 < 64 当成"用户没设过"，
 *  于是 `columnWidth(...,fixed=true)` 回落到 240 兜底 → 表宽暴涨到 1628px、
 *  右侧列被容器裁掉点不到（2026-11-07 实测：正是"右边格子点不进去"的真因）。 */
export const REVIEW_COLUMN_WIDTHS = [64, 96, 132, 116, 64, 64, 64, 128, 64, 64, 64, 96];

/** 该节点是不是核对表（按 nodeType 判定 —— 节点身份的唯一来源） */
export function isReviewTable(node: Pick<NodeModel, "nodeType"> | null | undefined): boolean {
    return node?.nodeType === REVIEW_NODE_TYPE;
}

/** 当前列是否已经是 12 列业务列（逐项比对，顺序也要求一致） */
export function hasReviewColumns(columns: readonly string[] | undefined): boolean {
    if (!columns || columns.length !== REVIEW_HEADERS.length) return false;
    return REVIEW_HEADERS.every((h, i) => columns[i] === h);
}

/** 列宽是否与业务口径一致（不一致时种一次；用户之后拖过的宽度不再覆盖） */
function hasReviewWidths(widths: readonly unknown[] | undefined): boolean {
    if (!Array.isArray(widths) || widths.length !== REVIEW_COLUMN_WIDTHS.length) return false;
    return REVIEW_COLUMN_WIDTHS.every((w, i) => Number(widths[i]) === w);
}

/**
 * 把节点「种」成一张核对表：12 列业务列 + 业务列宽。
 * **幂等**：已经是 12 列就不再动（只补缺失的部分）。
 *
 * 为什么要在卡里种、而不是建卡时种：
 *   节点可能来自菜单 / 拉线菜单 / Agent 三个入口，建卡路径不唯一；
 *   把「这张表该长什么样」放在表的正文里，任何入口建出来的核对表都一致。
 */
export function seedReviewTable(node: NodeModel): NodeModel {
    const params = (node.params ?? {}) as Record<string, unknown>;
    const pp = (params.protocolParams ?? {}) as Record<string, unknown>;
    const table = (pp.table ?? {}) as Record<string, unknown>;
    const columns = Array.isArray(table.columns) ? (table.columns as string[]) : [];
    const needColumns = !hasReviewColumns(columns);
    const needWidths = !hasReviewWidths(table.columnWidths as unknown[]);
    if (!needColumns && !needWidths) return node;

    const nextColumns = needColumns ? REVIEW_HEADERS.slice() : columns;
    // 行的格子数跟随列数：多出来的截掉、缺的补空（tableConfigOf 之后也会按列数归一化）
    const rawRows = Array.isArray(table.rows) ? (table.rows as unknown[]) : [];
    const nextRows = rawRows
        .filter(Array.isArray)
        .map((row) => nextColumns.map((_c, i) => String((row as unknown[])[i] ?? "")));

    return {
        ...node,
        params: {
            ...params,
            protocolParams: {
                ...pp,
                table: {
                    ...table,
                    kind: "table",
                    version: 1,
                    columns: nextColumns,
                    rows: nextRows,
                    columnWidths: needWidths ? REVIEW_COLUMN_WIDTHS.slice() : table.columnWidths,
                },
            },
        },
    };
}

/** 核对表的行列摘要（「5 行 × 12 列」，与多维表格同一句式） */
export function reviewSummaryOf(rowCount: number, colCount: number): string {
    return `${rowCount} 行 × ${colCount} 列`;
}

/** 核对表某列的下标（给下游按语义取列用，不写死数字） */
export { COL as REVIEW_COL, REVIEW_COLUMNS };
