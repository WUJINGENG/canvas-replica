/**
 * tableRowSource.ts —— 「表格卡的数据源」契约（内核与具体业务类型之间的唯一接缝）。
 *
 * 为什么需要它（2026-11-07 架构收口）：
 *   表格编辑内核有 1300+ 行（选区/粘贴/撤销/填充/锁定/候选词/材料补全），核对表与用料表**都要用**。
 *   如果内核直接写死"读 reviewRowsOf / 写 commitReviewRows / 角色 review / 候选词只学核对表"，
 *   用料表就只能复制一份内核 —— 那是最贵的重复（两份 1300 行，改一处漏一处）。
 *   所以：内核只认这个契约，具体类型各自实现一份。
 *
 * 依赖方向（单向、无环）：
 *   nodes/*（卡正文） → TableEditorCore → tableRowSource（类型 + 选择器）
 *                                            ↑ 实现：reviewRowSource / sheetRowSource
 *   实现只实现接口，**不反向 import 本文件**，因此不会成环。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { BusinessRole } from "../types";
import type { ReviewColumn, ReviewRow } from "../reviewRows";
import { reviewRowSource } from "./reviewRowSource";
import { sheetRowSource } from "./sheetRowSource";

export type TableRowSource = {
    /** 列定义（全项目 12 列，语义唯一来源是 reviewRows.REVIEW_COLUMNS） */
    columns: readonly ReviewColumn[];
    /** 表头显示名 */
    headers: readonly string[];

    /** 读行（纯读，不写节点） */
    rowsOf: (node: NodeModel) => ReviewRow[];
    /** 写行（唯一写入口，走各自的行存储） */
    commitRows: (node: NodeModel, rows: ReviewRow[]) => NodeModel;

    /** 业务命名空间里的角色（写 touchedColumns / verifiedRids 时用） */
    role: BusinessRole;

    /**
     * 这张卡是不是"候选词学习源"。
     * 口径（源项目）：候选词从**全画布所有表格卡**的行里学词频 ——
     * 核对表是主要来源；用料表是汇总（词覆盖更全），也应参与。
     */
    isVocabSource: (node: NodeModel) => boolean;
};

/**
 * 表格卡的**类型**（三态）—— 全项目唯一判据。
 *
 * 为什么单独抽出来：标题（核对表/用料表/多维表格）、按钮（能不能加行/加列）、
 * 空态文案都要按类型分支。以前这些分支散在各处、且有的地方只有两态，
 * 于是「用料表」在全屏里被叫成「多维表格」（用户 2026-11-10 实测反馈）。
 *
 * · review = 核对表（12 列固定）
 * · sheet  = 用料表（12 列固定）
 * · plain  = 普通多维表格（列可增减）
 */
export type TableKind = "review" | "sheet" | "plain";

export function tableKindOf(node: Pick<NodeModel, "nodeType"> | null | undefined): TableKind {
    const nodeType = String(node?.nodeType || "");
    // 用 nodeType 后缀判定（不 import 常量，避免无关模块被拉进依赖图）
    if (nodeType.endsWith(".review")) return "review";
    if (nodeType.endsWith(".sheet")) return "sheet";
    return "plain";
}

/**
 * 按节点类型选出数据源。
 * 新增表格类业务节点（用料表 / 核算表 / BOM）时**只改这里一处** ——
 * 内核与卡片正文都不用知道有哪些类型。
 */
export function tableRowSourceOf(node: NodeModel): TableRowSource | null {
    const kind = tableKindOf(node);
    if (kind === "review") return reviewRowSource;
    if (kind === "sheet") return sheetRowSource;
    return null;
}