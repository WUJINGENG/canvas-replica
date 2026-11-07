/**
 * reviewRowSource.ts —— 核对表的「表格数据源」实现（TableRowSource 的一个实现）。
 *
 * 这里只做**数据层的翻译**：内核说"读行/写行/什么角色/谁能学词"，这里回答核对表的做法。
 * 内核完全不知道"核对表"这三个字。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { REVIEW_COLUMNS, REVIEW_HEADERS, type ReviewRow } from "../reviewRows";
import { commitReviewRows, reviewRowsOf } from "./review-rows-store";
import type { TableRowSource } from "./tableRowSource";

/** 核对表节点类型（与 plugin.ts 的 BUSINESS_NODE_TYPES.review 一致；用后缀避免循环依赖） */
const REVIEW_SUFFIX = ".review";

export const reviewRowSource: TableRowSource = {
    columns: REVIEW_COLUMNS,
    headers: REVIEW_HEADERS,
    rowsOf: (node: NodeModel): ReviewRow[] => reviewRowsOf(node),
    commitRows: (node: NodeModel, rows: ReviewRow[]): NodeModel => commitReviewRows(node, rows),
    role: "review",
    /** 核对表是候选词的主要来源 */
    isVocabSource: (node: NodeModel): boolean => String(node.nodeType || "").endsWith(REVIEW_SUFFIX),
};