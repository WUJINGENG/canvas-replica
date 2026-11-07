/**
 * review-rows-store.ts —— 核对表「行身份 rid」与标准表格模型的**唯一换算层**。
 *
 * 【背景】核对表数据存在标准表格模型（protocolParams.table.rows = string[][]，
 *   8 个读取方一律读 tableConfigOf）。但源项目的编辑内核按 **rid（行身份）** 工作：
 *   标记/锁定、手改列保护、连体高亮都要"改哪行认哪行"，行号会随删行/复制错位。
 *   用户口径（2026-11-06）：行身份按源项目来。
 *
 * 【方案】rows 仍是唯一数据真相；rid 作为**平行数组**存在同一张表的
 *   `protocolParams.table.rowRids: string[]`（rowRids[i] ↔ rows[i]）。
 *   · 读（reviewRowsOf）：有 rowRids 就配对；没有就按下标派生稳定占位号
 *     （d-{i}，不写数据 —— 纯读不产生写入，避免自激）。
 *   · 写（commitReviewRows）：整批写回 rows + rowRids + data 三处同步
 *     （与 tableOps.writeShape 同一口径：protocolParams.table 和 node.data 都要有）。
 *   · 新行（复制/插入/粘贴补行）在**出生地发新号**（ridOfUserRow，源项目同口径）。
 *
 * 【为什么放 protocolParams.table 里而不是 business】
 *   它和 rows 是同一份数据的两个视图，必须**同生同死**：删行、同步、迁移都整体处理。
 *   拆到 business 里就会出现"rows 删了 rid 没删"的错位 —— 这正是本项目踩过的双轨坑。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { ridOfUserRow, type ReviewRow } from "../reviewRows";

/** 从节点取平行 rid 数组（可能没有/长度不齐 → 返回 null 走派生） */
function storedRids(node: NodeModel): string[] | null {
    const table = ((node.params as Record<string, unknown> | undefined)?.protocolParams as Record<string, unknown> | undefined)?.table as
        | { rowRids?: unknown }
        | undefined;
    if (!Array.isArray(table?.rowRids)) return null;
    return (table!.rowRids as unknown[]).map((v) => String(v ?? ""));
}

/**
 * 标准模型 → 带 rid 的行（编辑内核的工作视图）。
 * 纯读：不写节点、不产生副作用。
 */
export function reviewRowsOf(node: NodeModel): ReviewRow[] {
    const cfg = tableConfigOf(node);
    const rids = storedRids(node);
    return cfg.rows.map((cells, i) => {
        const rid = rids?.[i] || `d-${i}`;
        return { rid, c: cells.slice() };
    });
}

/**
 * 带 rid 的行 → 写回标准模型（唯一写入口）。
 * 与 tableOps.writeShape 同一口径：protocolParams.table 与 node.data 双写，
 * 保证全屏 / LLM / measure / 下游读取全部看到同一份。
 */
export function commitReviewRows(node: NodeModel, rows: readonly ReviewRow[]): NodeModel {
    const params = (node.params ?? {}) as Record<string, unknown>;
    const pp = (params.protocolParams ?? {}) as Record<string, unknown>;
    const table = (pp.table ?? {}) as Record<string, unknown>;
    const columns = tableConfigOf(node).columns;
    const nextRows = rows.map((row) => columns.map((_c, i) => String(row.c[i] ?? "")));
    const nextRids = rows.map((row) => row.rid);
    return {
        ...node,
        params: {
            ...params,
            protocolParams: {
                ...pp,
                table: { ...table, kind: "table", version: 1, columns, rows: nextRows, rowRids: nextRids },
            },
        },
        data: { ...(node.data as object | undefined), columns, rows: nextRows } as NodeModel["data"],
    };
}

/**
 * 复制行时给副本发新号（源项目 ridOfUserRow 同口径：随机号避开已用集合）。
 * 已用集合 = 当前表内全部 rid + 本批已发的。
 */
export function newUserRid(existing: Iterable<string>): string {
    return ridOfUserRow(existing);
}
