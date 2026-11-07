/**
 * review-rows-store.ts —— 核对表「带身份的行」与标准表格模型的**唯一换算层**。
 *
 * 【2026-11-07 卡片化后，本文件退化成一层薄壳】
 *   以前：数据存 `rows: string[][]` + `rowRids: string[]` 两个平行数组，靠下标对齐。
 *         任何一处漏写/插行/删行就静默错位（实证：tableOps.writeShape 删行时
 *         rows 少一行、rowRids 还是老长度）。
 *   现在：行身份与内容**焊在一张卡片上**（`{ rid, c }`），存在
 *         `params.protocolParams.table.rowCards` —— 存储唯一真相，结构上不可能错位。
 *         读取投影（rows: string[][]）由 tableModel.tableConfigOf 现场生成、不落盘。
 *
 * 【本文件现在只做两件事】
 *   · reviewRowsOf：卡片 → 编辑内核工作视图（ReviewRow，形状不变，内核零改动）
 *   · commitReviewRows：工作视图 → 卡片（走 tableOps.setRowCards 的单一写出口）
 *
 * 【为什么不再有 storedRids / 平行数组逻辑】
 *   平行数组就是要淘汰的东西；留着它就是给"两份真相"留后门。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { setRowCards } from "../../nodes/table/tableOps";
/* 发号规则唯一实现在 tableModel；这里 re-export，保持既有 import 路径不变 */
export { ridOfUserRow, ridOfTaskRow, newUserRow, newTaskRow, taskKeyOf } from "../../nodes/table/tableModel";
import { newUserRow } from "../../nodes/table/tableModel";
import type { ReviewRow } from "../reviewRows";

/**
 * 标准模型 → 带 rid 的行（编辑内核的工作视图）。
 * 纯读：不写节点、不产生副作用。卡片就是真相，直接搬。
 */
export function reviewRowsOf(node: NodeModel): ReviewRow[] {
    // 卡片整条搬（rid + 内容 + box 等特征）；box 是行的一部分，不是附加信息
    return tableConfigOf(node).rowCards.map((card) => ({ ...card, c: card.c.slice() }));
}

/**
 * 带 rid 的行 → 写回标准模型（唯一写入口，落到 rowCards）。
 * 列不动，只换行；已用 rid 集合由调用方保证表内唯一（内核发号时查过重）。
 */
export function commitReviewRows(node: NodeModel, rows: readonly ReviewRow[]): NodeModel {
    return setRowCards(
        node,
        // 整条搬：内容之外的 box 等特征原样写回，不许在提交时被裁掉
        rows.map((row) => ({ ...row, c: row.c.slice() })),
    );
}

/**
 * 复制行时给副本发新号（唯一发号入口的薄封装）。
 * 已用集合 = 当前表内全部 rid + 本批已发的（调用方传进来）。
 */
export function newUserRid(existing: Iterable<string>): string {
    // newUserRow 需要列来造 cells；这里只要号，传空列即可（只取 rid）
    return newUserRow([], existing).rid;
}