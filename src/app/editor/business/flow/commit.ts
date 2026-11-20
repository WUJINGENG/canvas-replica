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
 * @param patch   随行一起写的节点字段（例如业务角色）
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
        if (!src) continue; // 无 src 的行由 ②b 统一同步到源头（见下）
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

    /*
     * ②b ★ 2026-11-20：本表**新增的行**（复制行 / 插入行 / 粘贴行）要落到**源头图片**的真身里。
     *
     * 为什么必须做（用户实测：「核对表新增的复制行，重建后，消失了」）：
     *   · 复制行的 rid 是新号（后端/前端发的唯一身份），但它**寄生在源行上** →
     *     src 仍指向上游图片，isOwn 为假；
     *   · 而图片的 business.rows 里没有这个新 rid →
     *     derive 判「来源真不在」→ 投影消失 → 删掉。
     *   所以"复制行只存在表格卡上"是结构后果 —— 删卡重建就无处可寻。
     *
     * 做法：取本表**源头的那个非表格节点**（图片/图纸 = 真身所在），
     *   把本表里「图片还没有的 rid」按原顺序追加进它的 business.rows；
     *   同时把「图片有、本表已删」的原有行从 business.rows 移除（用户口径：
     *   「有些数据用不到的删除，这个删除也要写进图片真身」）。
     *
     * ⚠ 边界（用户明确）：
     *   · 只处理**核对表**这一类表的源头同步；不改变既有单行写回（①②）的语义
     *   · rid 一律原样保留，**绝不重发号**（它是后端发的唯一身份）
     *   · 重新识别仍是整体替换（人工行不保留）—— 那是 recognition 那边的事，这里不动
     */
    const rootOwner = findRootOwnerNode(snapshot, nodeId);
    if (rootOwner) {
        const nextRoot = syncRowsIntoRoot(rootOwner, rows);
        if (nextRoot !== rootOwner) updates.set(rootOwner.id, nextRoot);
    }

    /* ③ 组装结果（保持原顺序，未变的节点原样返回）*/
    return nodes.map((n) => updates.get(n.id) ?? n);
}

/**
 * 找到这张表**上游的那个真身节点**（图片/图纸 —— 系统里唯一"存原始数据"的地方）。
 *
 * 沿 src 链路向上，直到遇到"不是表格的节点"（rowSourceOfNode 为 null）——
 * 那才是数据的家。找不到（表里没有任何带来源的行）→ 返回 null，不猜。
 */
function findRootOwnerNode(nodes: readonly NodeModel[], tableId: string): NodeModel | null {
    const table = nodes.find((n) => n.id === tableId);
    if (!table) return null;
    const cards = tableConfigOf(table).rowCards;
    for (const card of cards) {
        if (!card.src?.nodeId) continue;
        const owner = resolveTrueOwner(nodes, { nodeId: card.src.nodeId, rowId: card.src.rowId ?? card.rid });
        const node = nodes.find((n) => n.id === owner.nodeId);
        /* 真身 = 非表格节点（图片/图纸）。表格节点不是终点，继续找它上面的 */
        if (node && !rowSourceOfNode(node)) return node;
    }
    return null;
}

/**
 * 把「本表期望的行集合」同步进源头图片的 business.rows。
 *
 * 两条动作（用户口径：「包括首次提取的图片数据，有些数据用不到的需要删除，
 * 这个删除也要写进图片真身」）：
 *   · 本表有、图片没有的 rid → **追加**（复制行/插入行/粘贴行）
 *   · 图片有、本表已删的 rid → **移除**（用户在表里删掉的识别行）
 *
 * ⚠ rid 原样保留，绝不重发号；行内容以本表为准（表是用户看得见、改得到的界面）。
 */
function syncRowsIntoRoot(root: NodeModel, rows: readonly ReviewRow[]): NodeModel {
    const biz = businessOf(root) as { rows?: { rid?: string; c?: string[]; box?: number[]; touched?: number[] }[] } | null;
    const current = Array.isArray(biz?.rows) ? biz!.rows! : [];

    /* 本表这一批行（保留顺序），按 rid 索引 */
    const wanted = rows.map((row) => ({
        rid: String(row.rid ?? ""),
        c: (row.c ?? []).map((x) => String(x ?? "")),
        ...(row.box ? { box: row.box } : {}),
        ...(row.touched && row.touched.length ? { touched: row.touched } : {}),
    }));
    const wantedRids = new Set(wanted.map((x) => x.rid).filter(Boolean));

    /*
     * 合并策略：以**图片现有行**为基础（保留它们的原顺序与未知字段），
     *   ① 图片有、本表没有 → 删（用户删掉的行要落盘）
     *   ② 图片有、本表也有   → 用本表的内容覆盖（用户改过的值）
     *   ③ 本表有、图片没有   → 追加到末尾（复制行/插入行）
     */
    const byRid = new Map(wanted.map((x) => [x.rid, x]));
    const merged: typeof current = [];
    for (const row of current) {
        const rid = String(row?.rid ?? "");
        if (!rid) continue;
        if (!wantedRids.has(rid)) continue; // ① 本表已删 → 从真身移除
        const next = byRid.get(rid)!;
        merged.push({ ...row, c: next.c, ...(next.box ? { box: next.box } : {}), ...(next.touched ? { touched: next.touched } : {}) });
        byRid.delete(rid);
    }
    /* ③ 本表有、图片还没有的 → 追加 */
    for (const row of wanted) {
        if (!row.rid || !byRid.has(row.rid)) continue;
        merged.push(row);
    }

    /* 无变化 → 返回原节点（避免无意义 setState / 自激）*/
    if (merged.length === current.length && merged.every((row, i) => JSON.stringify(row) === JSON.stringify(current[i]))) {
        return root;
    }
    return withBusiness(root, { rows: merged } as never);
}
