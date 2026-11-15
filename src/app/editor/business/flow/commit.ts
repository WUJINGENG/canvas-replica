/**
 * flow/commit.ts —— **表格编辑的唯一写入口**（纯函数，一次算完整张画布）。
 *
 * ══════════ 为什么是它（方案 C，用户 2026-11-08 定）══════════
 * 编辑一张表，可能同时要改：
 *   · 本节点（用户看到的这张表）
 *   · 上游真身（这行其实属于上游：图片识别的行 / 上层表的行）
 * 如果是"先写本地、再回头补真身"（两次写入），中间就存在不一致态，而且命令式难断言。
 *
 * 所以统一成：
 *      commitTableRows(nodes, 表节点id, 新行) → 新的 nodes（一次性、纯函数）
 *
 * 组件层只做一件事：`setNodes(结果)`。没有钩子里的补写，没有多次 updateNode。
 *
 * ══════════ 谁能用（扩展性）══════════
 * 任何"表格类接收节点"都走这一个函数 —— 核对表、用料表、将来的**排版表 / 核算表**：
 *   · 行的来源由 `src` 决定（指向谁就写到谁）
 *   · 自有行（src 指向自己）只写本地
 * 所以新增节点类型不需要在这里加任何分支。
 *
 * ══════════ 依赖方向 ══════════
 *   表内核（nodes/table） ← 卡片 ← flow/commit ← tableModel/tableOps
 * 内核**不** import 本文件（避免环），由卡片把"提交"接过来。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ReviewRow } from "../reviewRows";
import { businessOf, withBusiness } from "../types";
import { rowKeyParse, tableConfigOf } from "../../nodes/table/tableModel";
import { tableRowSourceOf } from "../table/tableRowSource";

/** 拆 `<节点id>|<行id>` 形式的来源身份（行归属规则的唯一实现之一）*/
/**
 * 拆来源身份 → `{ nodeId, rowId }`。
 *
 * ★ 2026-11-15：**改为委托 tableModel.rowKeyParse**（唯一反解）。
 *   原来这里自己 `indexOf("|") + slice` 拆一遍，`business/sheet.ts`、
 *   `flow/derivers/sheet.ts` 又各拆一遍 —— 三份对同一个格式的理解可以各自漂移。
 *   保留本函数名（外部有引用），实现只剩转发，不再持有格式知识。
 */
export function splitIdentity(identity: string): { nodeId: string; rowId: string } | null {
    return rowKeyParse(identity);
}

/** 表格类节点？（按数据源派发规则判断，不硬编码类型名）*/
function rowSourceOfNode(node: NodeModel) {
    return tableRowSourceOf(node);
}

/**
 * 溯源到**最顶层真身**：顺着 src 一直往上，直到某个节点自己拥有这一行。
 * @returns 真身位置 { nodeId, rowId }
 */
export function resolveTrueOwner(
    nodes: readonly NodeModel[],
    start: { nodeId: string; rowId: string },
): { nodeId: string; rowId: string } {
    let cur = start;
    for (let depth = 0; depth < 5; depth += 1) {
        const node = nodes.find((n) => n.id === cur.nodeId);
        if (!node) return cur;
        const source = rowSourceOfNode(node);
        if (!source) return cur; // 非表格节点（图片/图纸）= 真身所在
        const card = tableConfigOf(node).rowCards.find((r) => r.rid === cur.rowId);
        if (!card) return cur; // 真身那行不在了 → 写到当前这一层（不猜更深）
        /* 该行自己是自有行 → 这里就是真身 */
        if (!card.src || card.src.nodeId === node.id) return { nodeId: node.id, rowId: card.rid };
        const up = splitIdentity(card.src.identity);
        if (!up) return { nodeId: node.id, rowId: card.rid };
        cur = up;
    }
    return cur;
}

/** 把内容写到"真身那一行"（新节点对象；不改入参）*/
function withCellsInOwner(node: NodeModel, rowId: string, cells: readonly string[]): NodeModel {
    const source = rowSourceOfNode(node);
    if (source) {
        /* 表格节点：改自己的行 */
        const rows = source.rowsOf(node);
        const at = rows.findIndex((r) => r.rid === rowId);
        if (at < 0) return node;
        const next = rows.slice();
        next[at] = { ...next[at], c: cells.map((x) => String(x ?? "")) };
        return source.commitRows(node, next);
    }
    /* 图片/图纸节点：改 business.rows 里的那一行（识别出来的真身）*/
    const rows = (businessOf(node) as { rows?: { rid?: string; c?: string[] }[] } | undefined)?.rows;
    if (!Array.isArray(rows)) return node;
    let changed = false;
    const nextRows = rows.map((row) => {
        if (String(row?.rid ?? "") !== rowId) return row;
        changed = true;
        return { ...row, c: cells.map((x) => String(x ?? "")) };
    });
    return changed ? withBusiness(node, { rows: nextRows as never }) : node;
}

/**
 * 提交一次表格编辑。
 *
 * @param nodes   当前画布全部节点（只读，不修改）
 * @param nodeId  发起编辑的表格节点
 * @param rows    编辑后的整表行
 * @param patch   随行一起写的节点字段（例如 touchedColumns）
 * @returns 新的 nodes 数组（未变化的节点原样返回，便于上层比较/跳过）
 */
export function commitTableRows(
    nodes: readonly NodeModel[],
    nodeId: string,
    rows: readonly ReviewRow[],
    patch: Record<string, unknown> = {},
): NodeModel[] {
    const target = nodes.find((n) => n.id === nodeId);
    const source = target ? rowSourceOfNode(target) : null;
    if (!target || !source) return nodes as NodeModel[];

    /* ① 本节点：先把行写进自己（同时保留业务字段）*/
    let selfNode = source.commitRows(target, rows as ReviewRow[]);
    const role = (businessOf(selfNode) as { role?: unknown } | undefined)?.role;
    if (Object.keys(patch).length || !role) {
        selfNode = withBusiness(selfNode, { ...patch, role: (role ?? source.role) as never });
    }

    /* ② 真身：这一批行里凡是"不属于本节点"的，沿来源链写到最顶层 */
    const updates = new Map<string, NodeModel>([[nodeId, selfNode]]);
    const snapshot = nodes.map((n) => updates.get(n.id) ?? n);
    for (const row of rows) {
        const src = row.src;
        if (!src) continue; // 没有来源（不应出现：新模型每行都有）→ 不猜
        if (src.nodeId === nodeId) continue; // 自有行 → 本节点已是真身
        const split = splitIdentity(src.identity);
        if (!split) continue;
        const owner = resolveTrueOwner(snapshot, split);
        if (owner.nodeId === nodeId) continue; // 溯源绕回自己 → 已写
        const ownerNode = updates.get(owner.nodeId) ?? snapshot.find((n) => n.id === owner.nodeId);
        if (!ownerNode) continue;
        const nextOwner = withCellsInOwner(ownerNode, owner.rowId, row.c);
        if (nextOwner !== ownerNode) updates.set(owner.nodeId, nextOwner);
    }

    /* ③ 组装结果（保持原顺序，未变的节点原样返回）*/
    return nodes.map((n) => updates.get(n.id) ?? n);
}
