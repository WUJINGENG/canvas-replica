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
import { rowIdOf, rowKeyParse, tableConfigOf } from "../../nodes/table/tableModel";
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

/**
 * 任意一个行身份 → 它的**真身行 id**（★ GB-16 P6 联动高亮的唯一比对口径）。
 *   画布的高亮身份 highlightedRid 是真身行 id（表格点行时经 resolveTrueOwner 溯源后上报）；
 *   排版零件 / 轮廓绑定记的是核对表的行 id —— 先找到持有这一行的表，再顺 src 溯源，两边才可比。
 *   没有表持有它（人工行 / 已删）→ 原样返回（不猜）。
 */
export function trueRidOf(nodes: readonly NodeModel[], rid: string): string {
    if (!rid) return "";
    const holder = nodes.find((n) => rowSourceOfNode(n) && tableConfigOf(n).rowCards.some((r) => r.rid === rid));
    return holder ? resolveTrueOwner(nodes, { nodeId: holder.id, rowId: rid }).rowId : rid;
}

/** 这些行身份里，哪些此刻被高亮（与画布高亮身份同真身）—— 排版卡 / 轮廓卡点亮用 */
export function linkedRidsOf(nodes: readonly NodeModel[], highlightedRid: string | null | undefined, rids: Iterable<string>): Set<string> {
    const out = new Set<string>();
    if (!highlightedRid) return out;
    for (const rid of rids) if (rid && (rid === highlightedRid || trueRidOf(nodes, rid) === highlightedRid)) out.add(rid);
    return out;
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
     *   · 复制行的 rid 是新号（唯一身份），但它**寄生在源行上** → src 仍指向上游图片；
     *   · 而图片的 business.rows 里没有这个新 rid →
     *     derive 判「来源真不在」→ 投影消失 → 删掉。
     *   所以"复制行只存在表格卡上"是结构后果 —— 删卡重建就无处可寻。
     *
     * ⚠ 这里**只追加、只覆盖内容，绝不删除**（用户 2026-11-20 架构裁定）：
     *   business.rows 是被多张表共享的**真身**。若让"某张表提交时本表没有的行"被删除，
     *   就等于「下游用『我没显示它』推断『它不存在』」——
     *   兄弟表还在用的数据会被静默删掉（实测：表A 只投影 2 行 → 表B 的第 3 行被删）。
     *   所以删除是**独立的显式动作**（见 deleteRowsFromRoot），不在提交时推断。
     */
    const rootOwner = findRootOwnerNode(snapshot, nodeId);
    if (rootOwner) {
        /* ★ 2026-11-24 splitOf 是本表的 rid；落到真身前换成真身那一行的 rid（用料表里复制的行也认得原行）*/
        const rootRows = rows.map((row) => (row.splitOf ? { ...row, splitOf: rootRowIdOf(snapshot, nodeId, row.splitOf) } : row));
        const nextRoot = appendRowsIntoRoot(rootOwner, rootRows);
        if (nextRoot !== rootOwner) updates.set(rootOwner.id, nextRoot);
    }

    /* ③ 组装结果（保持原顺序，未变的节点原样返回）*/
    return nodes.map((n) => updates.get(n.id) ?? n);
}

/**
 * 本表某一行（rid）在**最顶层真身**里的 rid：投影行沿 src 溯源（resolveTrueOwner 唯一实现），
 * 自有行 / 已删的行 → 原样（自有行落到真身时 rid 不变；已删的行无从溯源，不猜）。
 */
function rootRowIdOf(nodes: readonly NodeModel[], tableId: string, rid: string): string {
    const table = nodes.find((n) => n.id === tableId);
    const card = table ? tableConfigOf(table).rowCards.find((c) => c.rid === rid) : undefined;
    if (!card?.src || card.src.nodeId === tableId) return rid;
    const up = splitIdentity(card.src.identity);
    return up ? resolveTrueOwner(nodes, up).rowId : rid;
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
 * 把「本表有、真身还没有的行」**追加**进源头图片的 business.rows。
 *
 * 只做两件事：
 *   · 真身已有该 rid → 用本表内容覆盖（你改过的值要落盘，rid 不变）
 *   · 真身没有该 rid → 追加（复制行 / 插入行 / 粘贴补行）
 *
 * ★ **绝不删除**：删除是用户的显式动作，走 deleteRowsFromRoot。
 *   提交时按"本表没有"去删 = 用单表视图判断全局事实，会误删兄弟表的数据。
 *
 * ⚠ rid 原样保留，绝不重发号（后端发的唯一身份，不漂移）。
 */
function appendRowsIntoRoot(root: NodeModel, rows: readonly ReviewRow[]): NodeModel {
    const biz = businessOf(root) as { rows?: { rid?: string; c?: string[]; box?: number[]; touched?: number[]; splitOf?: string }[] } | null;
    const current = Array.isArray(biz?.rows) ? biz!.rows! : [];

    const byRid = new Map<string, (typeof current)[number]>();
    for (const row of rows) {
        const rid = String(row.rid ?? "");
        if (!rid) continue;
        byRid.set(rid, {
            rid,
            c: (row.c ?? []).map((x) => String(x ?? "")),
            ...(row.box ? { box: row.box } : {}),
            ...(row.touched && row.touched.length ? { touched: row.touched } : {}),
            ...(row.splitOf ? { splitOf: row.splitOf } : {}),
        });
    }

    const merged: typeof current = [];
    const handled = new Set<string>();
    for (const row of current) {
        const rid = String(row?.rid ?? "");
        if (!rid) continue;
        const next = byRid.get(rid);
        if (!next) {
            /* 真身有、本表没有 → **保留**（可能是兄弟表的数据，也可能本表只是没显示）*/
            merged.push(row);
            continue;
        }
        handled.add(rid);
        merged.push({
            ...row,
            c: next.c,
            ...(next.box ? { box: next.box } : {}),
            ...(next.touched ? { touched: next.touched } : {}),
            ...(next.splitOf ? { splitOf: next.splitOf } : {}),
        });
    }
    /* 真身没有、本表有 → 追加（复制行/插入行）*/
    for (const [rid, row] of byRid) {
        if (handled.has(rid)) continue;
        merged.push(row);
    }

    if (merged.length === current.length && merged.every((row, i) => JSON.stringify(row) === JSON.stringify(current[i]))) {
        return root;
    }
    return withBusiness(root, { rows: merged } as never);
}

/**
 * ★ 2026-11-20 **删除行 → 从源头真身物理删除**（用户裁定：「直接物理删除，
 *   因为那是不要的东西，没有必要留」）。
 *
 * 【为什么是独立函数，而不是塞进 commitTableRows】
 *   删除是**用户的显式动作**（右键删行 / 选中批量删），不是"提交时算出来的差异"。
 *   两者混在一起就会出现：表A 只显示 2 行、提交 → 推断"第 3 行被删了" → 误删兄弟表的数据。
 *   分开之后语义干净：
 *     · commitTableRows  = 保存内容（只增只改）
 *     · deleteRowsFromRoot = 用户说这行不要了（真删）
 *
 * 【边界】
 *   · 只删**指定 rid**，不猜、不扩散
 *   · 兄弟表如果还显示这行，下次 derive 会因"来源不在"而消失 —— 这是**正确**的：
 *     用户已经决定这份原始数据不要了，所有消费方都该跟着消失
 *   · 重新识别仍是整体覆盖（人工行/复制行一起没了），与删除是两条独立路径
 *
 * @param rootNodeId 真身节点（图片/图纸）
 * @param rids       要删除的行 id（后端/确定性发的唯一身份，原样匹配）
 */
export function deleteRowsFromRoot(rootNodeId: string, rids: readonly string[]): (node: NodeModel) => NodeModel {
    const doomed = new Set(rids.map((r) => String(r ?? "")).filter(Boolean));
    return (node: NodeModel): NodeModel => {
        if (node.id !== rootNodeId || !doomed.size) return node;
        const biz = businessOf(node) as { rows?: { rid?: string }[] } | null;
        const current = Array.isArray(biz?.rows) ? biz!.rows! : [];
        const kept = current.filter((row) => !doomed.has(String(row?.rid ?? "")));
        if (kept.length === current.length) return node;
        return withBusiness(node, { rows: kept } as never);
    };
}

/**
 * ★ 2026-11-25 **从真身往下写一个格子**（`commitTableRows` 的反方向：表 → 真身 ↔ 真身 → 表）。
 *
 * 用途：真身节点上的**显式动作**改了某一行的某一列（目前：DXF「算空余」改尺寸列）。
 *   核对表的派生是「只认行、不覆盖内容」（derivers/review.ts ③），上游改内容**不会**自己流下去 ——
 *   这是有意的（保护人工核对过的内容）。所以显式动作必须自己把这一格写到**所有投影**里。
 *
 * 写哪些地方：
 *   · 真身 business.rows 里 rid 那一行
 *   · 全画布每张表格卡（核对表 / 用料表…）里，沿 src 溯源（resolveTrueOwner）落到 {rootId, rid} 的行
 * 每一处都用 `next(旧值)` 算新值 —— 各表可能已被人工改过这一格，按各自的现值算，而不是一刀切覆盖。
 *
 * 不改：行身份、src、其它列、行数。没有任何变化 → 原数组原样返回（调用方据此不写）。
 */
export function writeRowCellFromRoot(
    nodes: readonly NodeModel[],
    rootId: string,
    rid: string,
    col: number,
    next: (prev: string) => string,
): NodeModel[] {
    if (!rid || col < 0) return nodes as NodeModel[];
    let changed = false;
    const out = nodes.map((node) => {
        /* ① 真身 */
        if (node.id === rootId) {
            const rows = (businessOf(node) as { rows?: { rid?: string; c?: string[] }[] } | undefined)?.rows;
            if (!Array.isArray(rows)) return node;
            let hit = false;
            const nextRows = rows.map((row) => {
                if (String(row?.rid ?? "") !== rid) return row;
                const c = (row.c ?? []).slice();
                const v = next(String(c[col] ?? ""));
                if (v === c[col]) return row;
                c[col] = v;
                hit = true;
                return { ...row, c };
            });
            if (!hit) return node;
            changed = true;
            return withBusiness(node, { rows: nextRows as never });
        }
        /* ② 投影（表格卡）*/
        const source = rowSourceOfNode(node);
        if (!source) return node;
        const rows = source.rowsOf(node);
        let hit = false;
        const nextRows = rows.map((row) => {
            const card = tableConfigOf(node).rowCards.find((x) => x.rid === row.rid);
            const src = card?.src;
            if (!src || src.nodeId === node.id) return row;
            const owner = resolveTrueOwner(nodes, { nodeId: src.nodeId, rowId: rowIdOf(src) ?? row.rid });
            if (owner.nodeId !== rootId || owner.rowId !== rid) return row;
            const c = row.c.slice();
            const v = next(String(c[col] ?? ""));
            if (v === c[col]) return row;
            c[col] = v;
            hit = true;
            return { ...row, c };
        });
        if (!hit) return node;
        changed = true;
        return source.commitRows(node, nextRows);
    });
    return changed ? out : (nodes as NodeModel[]);
}
