/**
 * business/table/rowEdits.ts —— 表格行编辑的纯函数（画布 Agent P2a；设计 v3 R7）
 *
 * 【为什么有它】核对表 / 用料表的行写入只有一个提交口：`flow/commit.commitTableRows`
 *   （把本表行写进自己，并把非自有行沿 src 写回真身、把新增行落到源头）。
 *   表格编辑器（TableEditorCore）是"改完整表 → 提交"；Agent 也必须这样，不能自己改 params。
 *   本文件只负责"在当前整表上改一格 / 加一行 / 删几行"，产出交给同一个提交口。
 *
 * 删除另走一条（与 TableEditorCore.deleteRows 同口径，用户 2026-11-20 裁定"物理删除"）：
 *   ① 本表去掉这些 rid → commitTableRows；② 行的 src 指向非表格节点（图片/图纸真身）时，
 *   从那个真身的 business.rows 里删同一批 rid，否则重建时又长回来。
 *
 * 全部纯函数：入参不改，输出新数组；没有变化时返回 null（调用方据此不写、也能告诉模型"没变"）。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { newUserRow } from "../../nodes/table/tableModel";
import { tableRowSourceOf } from "./tableRowSource";
import { fillAfterCellEdit } from "./material-rules";
import { materialRulesSync } from "./material-store";
import { commitTableRows } from "../flow/commit";
import { businessOf, withBusiness } from "../types";
import type { ReviewRow } from "../reviewRows";

export type RowEditResult =
    | { ok: true; nodes: NodeModel[]; message: string; rids: string[] }
    | { ok: false; code: "NOT_TABLE" | "ROW_GONE" | "BAD_COLUMN" | "NO_CHANGE" | "EMPTY"; message: string };

/**
 * 这张卡是不是可编辑的业务表格（核对表 / 用料表）——
 * 与 TableEditorCore 同一判据：有行数据源（tableRowSourceOf）才是。
 */
export function isRowTable(node: NodeModel | undefined): boolean {
    return !!node && !!tableRowSourceOf(node);
}

/** 列名（表头显示名，与表格编辑器一致）*/
const headersOf = (node: NodeModel): string[] => (tableRowSourceOf(node)?.headers ?? []).slice();

/** 列名 → 下标（接受中文列名或 1 基列号；找不到返回 -1）*/
export function columnIndexOf(columns: readonly string[], column: unknown): number {
    if (typeof column === "number" && Number.isInteger(column)) return column >= 1 && column <= columns.length ? column - 1 : -1;
    const s = String(column ?? "").trim();
    if (!s) return -1;
    const exact = columns.indexOf(s);
    if (exact >= 0) return exact;
    if (/^\d+$/.test(s)) {
        const n = Number(s);
        return n >= 1 && n <= columns.length ? n - 1 : -1;
    }
    return -1;
}

/** 工作视图的行（与 TableEditorCore 的 rowSource.rowsOf 同一读法）*/
const rowsOf = (node: NodeModel): ReviewRow[] => (tableRowSourceOf(node)?.rowsOf(node) ?? []).map((r) => ({ ...r, c: r.c.slice() }));
/** 提交口（唯一）：与表格编辑器（TableEditorCore.writeRows）同一个函数 */
const commit = (nodes: readonly NodeModel[], tableId: string, rows: readonly ReviewRow[]): NodeModel[] => commitTableRows(nodes, tableId, rows);

/** 行快照（返回给模型看的形状）*/
export function rowView(columns: readonly string[], row: ReviewRow): { rid: string; cells: Record<string, string> } {
    const cells: Record<string, string> = {};
    columns.forEach((col, i) => {
        cells[col] = String(row.c[i] ?? "");
    });
    return { rid: row.rid, cells };
}

/** 改一格：按 rid + 列名 */
export function setCellByRid(nodes: readonly NodeModel[], tableId: string, rid: string, column: unknown, value: unknown): RowEditResult {
    const table = nodes.find((n) => n.id === tableId);
    if (!table || !isRowTable(table)) return { ok: false, code: "NOT_TABLE", message: "这张卡不是核对表 / 用料表" };
    const columns = headersOf(table);
    const col = columnIndexOf(columns, column);
    if (col < 0) return { ok: false, code: "BAD_COLUMN", message: `没有这一列：${String(column)}。可用列：${columns.join("、")}` };
    const rows = rowsOf(table);
    const at = rows.findIndex((r) => r.rid === rid);
    if (at < 0) return { ok: false, code: "ROW_GONE", message: `这张表里没有 rid=${rid} 的行（可能已被删除或重建），请重新读取行` };
    const next = String(value ?? "");
    if ((rows[at].c[col] ?? "") === next) return { ok: false, code: "NO_CHANGE", message: `第 ${at + 1} 行「${columns[col]}」本来就是「${next}」` };
    const before = String(rows[at].c[col] ?? "");
    const cells = rows[at].c.slice();
    while (cells.length < columns.length) cells.push("");
    cells[col] = next;
    /*
     * 与表格编辑器 commitCell **同一口径**（TableEditorCore）：
     *   · 手改列标记 touched = 原有 ∪ 这次改的列（材料补全不会再覆盖它）
     *   · 改类别 / 名称后按材料字典补全其它列（fillAfterCellEdit；字典没加载就不补）
     */
    const touched = Array.from(new Set([...(rows[at].touched ?? []), col]));
    rows[at] = fillAfterCellEdit({ ...rows[at], c: cells, touched }, col, materialRulesSync() ?? [], touched) as ReviewRow;
    return {
        ok: true,
        nodes: commit(nodes, tableId, rows),
        message: `已把第 ${at + 1} 行「${columns[col]}」从「${before}」改成「${next}」`,
        rids: [rid],
    };
}

/** 追加一行：values 可以是按列顺序的数组，或 {列名: 值} */
export function appendRow(nodes: readonly NodeModel[], tableId: string, values: unknown): RowEditResult {
    const table = nodes.find((n) => n.id === tableId);
    if (!table || !isRowTable(table)) return { ok: false, code: "NOT_TABLE", message: "这张卡不是核对表 / 用料表" };
    const columns = headersOf(table);
    let cells: string[] = columns.map(() => "");
    if (Array.isArray(values)) {
        cells = columns.map((_c, i) => String(values[i] ?? ""));
    } else if (values && typeof values === "object") {
        const bad: string[] = [];
        for (const [k, v] of Object.entries(values as Record<string, unknown>)) {
            const i = columnIndexOf(columns, k);
            if (i < 0) bad.push(k);
            else cells[i] = String(v ?? "");
        }
        if (bad.length) return { ok: false, code: "BAD_COLUMN", message: `没有这些列：${bad.join("、")}。可用列：${columns.join("、")}` };
    }
    if (cells.every((c) => !c.trim())) return { ok: false, code: "EMPTY", message: "新行的内容是空的" };
    const rows = rowsOf(table);
    /* 号在出生地发（tableModel 纪律：别处不许自己拼 {rid,c}）—— 与表格「追加空行」同一入口 */
    const card = newUserRow(columns, rows.map((r) => r.rid), cells);
    rows.push({ rid: card.rid, c: card.c.slice() });
    return { ok: true, nodes: commit(nodes, tableId, rows), message: `已在末尾追加第 ${rows.length} 行`, rids: [card.rid] };
}

/** 删行（本表 + 图片/图纸真身同步物理删，口径同 TableEditorCore.deleteRows）*/
export function deleteRowsByRid(nodes: readonly NodeModel[], tableId: string, rids: readonly string[]): RowEditResult {
    const table = nodes.find((n) => n.id === tableId);
    if (!table || !isRowTable(table)) return { ok: false, code: "NOT_TABLE", message: "这张卡不是核对表 / 用料表" };
    const doomed = new Set(rids.map((r) => String(r ?? "")).filter(Boolean));
    const rows = rowsOf(table);
    const hit = rows.filter((r) => doomed.has(r.rid));
    if (!hit.length) return { ok: false, code: "ROW_GONE", message: "要删的行都不在这张表里（可能已被删除或重建），请重新读取行" };
    /* ① 本表 */
    let out = commit(nodes, tableId, rows.filter((r) => !doomed.has(r.rid)));
    /* ② 真身：src 指向的非表格节点（与 TableEditorCore 同判据：business.rows 是数组才动）*/
    const roots = new Set<string>();
    for (const r of hit) {
        const src = r.src;
        if (src?.nodeId && src.nodeId !== tableId) roots.add(src.nodeId);
    }
    if (roots.size) {
        out = out.map((n) => {
            if (!roots.has(n.id)) return n;
            const biz = businessOf(n) as { rows?: { rid?: string }[] } | null;
            if (!Array.isArray(biz?.rows)) return n;
            const kept = biz!.rows!.filter((r) => !doomed.has(String(r?.rid ?? "")));
            return kept.length === biz!.rows!.length ? n : withBusiness(n, { rows: kept } as never);
        });
    }
    return { ok: true, nodes: out, message: `已删除 ${hit.length} 行（源头图纸里的同一行一并删除）`, rids: hit.map((r) => r.rid) };
}

/** 读行（分页）：offset 0 基；默认 50 行，最多 200 行 */
export function readRows(
    node: NodeModel,
    opts: { offset?: unknown; limit?: unknown; columns?: unknown; match?: unknown } = {},
): { columns: string[]; total: number; offset: number; rows: { index: number; rid: string; cells: Record<string, string> }[] } {
    const columns = headersOf(node);
    const source = rowsOf(node);
    const want = Array.isArray(opts.columns) ? opts.columns.map((c) => columnIndexOf(columns, c)).filter((i) => i >= 0) : [];
    const offset = Math.max(0, Math.floor(Number(opts.offset) || 0));
    const limit = Math.max(1, Math.min(200, Math.floor(Number(opts.limit) || 50)));
    const q = String(opts.match ?? "").trim();
    const all = source.map((r, i) => ({ r, i })).filter(({ r }) => !q || r.c.some((v) => String(v ?? "").includes(q)));
    return {
        columns: want.length ? want.map((i) => columns[i]) : columns,
        total: all.length,
        offset,
        rows: all.slice(offset, offset + limit).map(({ r, i }) => {
            const v = rowView(columns, r);
            if (want.length) v.cells = Object.fromEntries(want.map((k) => [columns[k], v.cells[columns[k]]]));
            return { index: i + 1, ...v };
        }),
    };
}
