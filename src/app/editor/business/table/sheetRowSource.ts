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
import { setTableShape } from "../../nodes/table/tableOps";
import type { TableRowSource } from "./tableRowSource";

const SHEET_SUFFIX = ".sheet";
const REVIEW_SUFFIX = ".review";

/**
 * 行 → 卡片：**整条搬**（与核对表 review-rows-store.commitReviewRows 同口径）。
 * ★ 2026-11-24：原来这里挑字段（只留 rid/c/box/origin），src / touched / splitOf 每提交一次就丢一次 ——
 *   用料表里复制出来的行记不住拆分来源，派生行的 src 也被抹掉、靠下一轮派生重建。
 *   tableModel 的规则是「行上加字段，读写都得带着」；整条搬就不会再漏下一个字段。
 */
function toCards(rows: readonly ReviewRow[]) {
    return rows.map((row) => ({ ...row, c: row.c.slice() }));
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
    /**
     * 写回：卡片里多了 origin；并且**保证节点上有列定义**。
     *
     * ★ 2026-11-08 根因修复：
     *   以前只调 setRowCards，它沿用节点现有的 columns；而用料表节点从来没被写入过列定义
     *   （columns=[]），于是 tableConfigOf 按列数规范化单元格时把每行内容裁成 []：
     *     · 卡片里看不到内容
     *     · origin 也被丢 → 派生行被判成人工行 → 连体同步永久失效
     *     · 同步每轮都认为"有变化" → 写回 → 又裁空 → 死循环（实测每秒 1 次保存）
     *   列定义的 owner 就是本数据源的标题表（REVIEW_HEADERS，与核对表同一套 12 列），
     *   写回时补齐它，上面四个症状一起消失。
     */
    commitRows: (node: NodeModel, rows: ReviewRow[]): NodeModel => {
        const columns = tableConfigOf(node).columns;
        const shape = columns.length ? columns : REVIEW_HEADERS.slice();
        return setTableShape(node, shape, toCards(rows));
    },
    role: "sheet",
    /** 核对表 + 用料表都参与学词（用料表是汇总，词更全） */
    isVocabSource: (node: NodeModel): boolean => {
        const t = String(node.nodeType || "");
        return t.endsWith(SHEET_SUFFIX) || t.endsWith(REVIEW_SUFFIX);
    },
};