/**
 * sheetRowSource.ts —— 用料表的「表格数据源」实现（TableRowSource 的第二个实现）。
 *
 * 与核对表的差别只有两点：
 *   ① 行里带 `origin`（来源指针）—— 读的时候保留、写的时候也保留（否则连体同步立刻失效）；
 *   ② 候选词学习源包含**核对表 + 用料表**（用料表是汇总，词覆盖更全）。
 * 其余（列定义、行存储模型）与核对表完全一致 —— 它们本来就是同一套 12 列表格。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { REVIEW_COLUMNS, REVIEW_HEADERS, type ReviewRow } from "../reviewRows";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { setRowCards } from "../../nodes/table/tableOps";
import type { TableRowSource } from "./tableRowSource";

const SHEET_SUFFIX = ".sheet";
const REVIEW_SUFFIX = ".review";

/** 行 → 卡片（保留 origin 与 box：它们都是行的一部分） */
function toCards(rows: readonly ReviewRow[]) {
    return rows.map((row) => ({
        rid: row.rid,
        c: row.c.slice(),
        ...(row.box ? { box: row.box } : {}),
        ...(row.origin ? { origin: { ...row.origin } } : {}),
    }));
}

/** 卡片 → 行（同上） */
function toRows(node: NodeModel): ReviewRow[] {
    return tableConfigOf(node).rowCards.map((card) => ({
        ...card,
        c: card.c.slice(),
    })) as ReviewRow[];
}

export const sheetRowSource: TableRowSource = {
    columns: REVIEW_COLUMNS,
    headers: REVIEW_HEADERS,
    rowsOf: (node: NodeModel): ReviewRow[] => toRows(node),
    /** 写回：走与核对表同一个写出口（setRowCards），只是卡片里多了 origin */
    commitRows: (node: NodeModel, rows: ReviewRow[]): NodeModel => setRowCards(node, toCards(rows)),
    role: "sheet",
    /** 核对表 + 用料表都参与学词（用料表是汇总，词更全） */
    isVocabSource: (node: NodeModel): boolean => {
        const t = String(node.nodeType || "");
        return t.endsWith(SHEET_SUFFIX) || t.endsWith(REVIEW_SUFFIX);
    },
};