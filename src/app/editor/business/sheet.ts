/**
 * sheet.ts —— 「核对表 → 用料表」的汇总与连体同步（**唯一实现**，纯函数，不碰 React）。
 *
 * 来源：源项目 `lib/sheet/collect-rows.ts`（逐条读全后按我们的卡片模型重写）。
 *
 * ★ 核心口径（照抄，未改）：
 *   **连不连体，看连线，不看组。**
 *     · 核对表 X 有连线指向用料表 S  → X 的所有行都在 S 里，双向同步（改/删/复制都跟）
 *     · X 断开连线                  → X 的行从 S 里直接移除
 *     · 一张 S 可同时接多张核对表    → **拼接，一行对一行，不合并**
 *   组只是批量连线的快捷方式，不参与连体判断。
 *
 * ★ 行身份（与"发号"的区别，别混）：
 *   用料表行是**核对表行的投影/别名**，不是独立实体，所以它的 id 由来源**确定性派生**：
 *     `s-{hash16(核对表节点id)}-{hash16(来源行id)}`
 *   这**不是**给真实实体发推导号（那才会漂移）：来源行 id 是后端一次性 uuid，永不重用，
 *   所以派生值永远指向同一来源行 → 同步天然幂等（不会重复插入）。
 *   人工行（导入/手工新增）另有随机 id，与派生行天然隔离。
 *
 * ★ 三种行（同步时的处理各不相同）：
 *   ① 派生行（rid === 派生值且有 origin）→ 跟随来源（内容以核对表为准、来源没了就删）
 *   ② 复制行（有 origin 但 rid ≠ 派生值）→ **独立行**：用户复制出来的副本，不被覆盖/删除
 *   ③ 人工行（无 origin）→ 独立行：导入/手工新增，原样保留
 *
 * ★ 行顺序 = 用料表自己的事（用户口径）：
 *   同步只负责"内容对不对、行该不该在"，**不改顺序**；新出现的来源行追加到末尾，不插队。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import type { ReviewRow } from "./reviewRows";

/** 用料表行 = 带 origin 的表格行 */
export type SheetRow = ReviewRow;

/** 派生行的 id 前缀（与人工行一眼分得开） */
const SHEET_ROW_PREFIX = "s-";

/**
 * 16 位十六进制哈希（两段不同初值的 FNV-1a 拼接）。
 *
 * 为什么不用"节点 id 后 8 位"（源项目原写法）：截 8 位 = 32 bit，
 * 画布上核对表一多就有碰撞可能（生日悖论），碰撞后两个来源的行算出同一个号 → **静默覆盖丢行**。
 * 16 位 = 64 bit，日常规模下不可能撞。
 */
function hash16(text: string): string {
    const s = String(text ?? "");
    const fnv = (seed: number): number => {
        let h = seed >>> 0;
        for (let i = 0; i < s.length; i += 1) {
            h ^= s.charCodeAt(i) & 0xff;
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h >>> 0;
    };
    const hex = (n: number) => n.toString(16).padStart(8, "0");
    return hex(fnv(0x811c9dc5)) + hex(fnv(0x9e3779b9));
}

/** 用料表行 id：由「来源核对表节点 id + 来源行 id」确定性派生 */
export function sheetRowIdOf(reviewNodeId: string, sourceRid: string): string {
    return `${SHEET_ROW_PREFIX}${hash16(reviewNodeId)}-${hash16(sourceRid)}`;
}

/**
 * 这一行是不是"派生行"（= 连体行）。复制行 / 人工行都返回 false。
 *
 * ★ 判据是 **"origin + s- 前缀"**，不是"rid 等于派生值"。为什么（2026-11-07 定）：
 *   复制画布时后端会把行 rid 重映射成 `${rid}-${suffix}`（追加后缀，不是替换）——
 *   于是复制出来的派生行 rid 变成了 `s-xxx-yyy-a1b2c3`，**与派生值不再相等**。
 *   如果沿用"等式"判据，它会被当成"用户复制的独立行"保留下来，
 *   而同步又会按新来源派生一份新的 → **同一行出现两份**。
 *   改用前缀判据后：它仍是"派生行" → 同步时按 rid 找来源找不到 → 整行移除，
 *   随后由同步按新来源重建。**不需要后端实现哈希算法，也不需要前端自愈补丁。**
 *
 * 前缀 `s-` 是派生行的约定（人工行是 `r-1-`，用户复制的行也是 `r-1-`），两者一眼可分。
 */
export function isDerivedSheetRow(row: SheetRow): boolean {
    if (!row.origin) return false;
    return String(row.rid).startsWith(SHEET_ROW_PREFIX);
}

/** 连线里指到这张用料表的核对表（按画布顺序，保证每次次序一致） */
export function reviewNodesFeedingSheet(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    sheetNodeId: string,
    isReviewNode: (node: NodeModel) => boolean,
): NodeModel[] {
    if (!sheetNodeId) return [];
    const sourceIds = new Set(connections.filter((c) => c.to === sheetNodeId).map((c) => c.from));
    return nodes.filter((n) => sourceIds.has(n.id) && isReviewNode(n));
}

/**
 * 把"连到本表"的核对表行 → 用料表行（**拼接**，一行对一行，不合并）。
 *
 * 为什么拼接不合并：一行对一行才能"点行精确高亮那一处""改用料表精确回写那一格"。
 * 合并（同材料数量相加）会让一行对应多张核对表，回写与高亮都得再定一套规则 —— 留到按需再做。
 *
 * @param rowsOfReview 读某张核对表的行（由调用方注入，避免本文件依赖表格模型细节）
 */
export function collectSheetRows(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    sheetNodeId: string,
    isReviewNode: (node: NodeModel) => boolean,
    rowsOfReview: (node: NodeModel) => readonly ReviewRow[],
): SheetRow[] {
    const reviews = reviewNodesFeedingSheet(nodes, connections, sheetNodeId, isReviewNode);
    const rows: SheetRow[] = [];
    for (const review of reviews) {
        for (const source of rowsOfReview(review)) {
            const sourceRid = String(source.rid || "");
            // 没有行身份的行不进来：宁可不收，也不乱贴
            if (!sourceRid) continue;
            rows.push({
                rid: sheetRowIdOf(review.id, sourceRid),
                c: Array.isArray(source.c) ? source.c.map((cell) => (cell === null || cell === undefined ? "" : String(cell))) : [],
                ...(source.box ? { box: source.box } : {}),
                origin: { reviewNodeId: review.id, rid: sourceRid },
            });
        }
    }
    return rows;
}

/**
 * 连体同步：把"当前连线接进来的核对表行"合并进"用料表已有行"。
 *
 * 契约（逐条照抄源项目，用户已裁定）：
 *   · 核对表加行 → 用料表跟着加（追加末尾，不插队）
 *   · 核对表删行 → 用料表跟着删
 *   · 核对表改值 → 用料表跟着改（**以核对表为准**）
 *   · 核对表断开连线 → 它的行直接移除
 *   · 人工行 / 复制行 → 原样保留，位置不动
 *   · **顺序不改**（只同步内容）
 *
 * @returns 同步后的行（沿用 current 的既有顺序，新行追加末尾）；无变化时返回同一个引用（调用方据此跳过写入）
 */
export function syncSheetRows(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    sheetNodeId: string,
    current: readonly SheetRow[],
    isReviewNode: (node: NodeModel) => boolean,
    rowsOfReview: (node: NodeModel) => readonly ReviewRow[],
): SheetRow[] {
    const collected = collectSheetRows(nodes, connections, sheetNodeId, isReviewNode, rowsOfReview);
    const sourceByRid = new Map(collected.map((row) => [row.rid, row]));

    const ordered: SheetRow[] = [];
    const usedRids = new Set<string>();
    let changed = false;

    for (const row of current) {
        usedRids.add(row.rid);
        if (!isDerivedSheetRow(row)) {
            // ② 复制行 / ③ 人工行：原样保留，位置不动
            ordered.push(row);
            continue;
        }
        const source = sourceByRid.get(row.rid);
        if (!source) {
            // 来源已删或已断线 → 跟着移除（删一起删）
            changed = true;
            continue;
        }
        // ① 派生行：内容以核对表为准，顺序留在原位
        const sameContent = row.c.length === source.c.length && row.c.every((cell, i) => cell === source.c[i]);
        if (!sameContent) changed = true;
        ordered.push({ ...row, c: source.c, origin: source.origin, ...(source.box ? { box: source.box } : {}) });
    }

    // 来源里新增的行 → 追加到末尾（不插队，不动已有顺序）
    for (const source of collected) {
        if (usedRids.has(source.rid)) continue;
        ordered.push(source);
        changed = true;
    }

    // 无变化就返回原引用：调用方据此跳过 setState（避免自激）
    return changed ? ordered : (current as SheetRow[]);
}

/**
 * 来源指纹：用于判断"要不要同步"。
 *
 * 为什么不直接"每次 nodes 变就同步"：nodes 变化的原因很多（拖动/改标题/改宽高），
 * 每次都全量重算纯属浪费；而且容易踩"看起来没来源就清空"的坑。
 * 指纹只关心"来源集合 + 各来源的行内容"有没有变 —— 没变就完全不动。
 */
export function sheetSourceFingerprint(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    sheetNodeId: string,
    isReviewNode: (node: NodeModel) => boolean,
    rowsOfReview: (node: NodeModel) => readonly ReviewRow[],
): string {
    const reviews = reviewNodesFeedingSheet(nodes, connections, sheetNodeId, isReviewNode);
    const parts: string[] = [];
    for (const review of reviews) {
        parts.push(review.id);
        for (const row of rowsOfReview(review)) parts.push(`${row.rid}:${row.c.join("\u0001")}`);
    }
    return hash16(parts.join("\u0002")) + String(parts.length);
}

/**
 * 复制一行为"全新独立行"（连体契约：新身份，改副本不影响原件）。
 * 保留 origin（它是副本的来历，便于将来追溯），但 rid 不是派生值 → 同步时被视为独立行。
 */
export function duplicateSheetRow(
    current: readonly SheetRow[],
    rowIndex: number,
    makeRid: (existing: Iterable<string>) => string,
): SheetRow[] {
    const source = current[rowIndex];
    if (!source) return [...current];
    const copy: SheetRow = {
        rid: makeRid(current.map((row) => row.rid)),
        c: [...source.c],
        ...(source.box ? { box: source.box } : {}),
        ...(source.origin ? { origin: { ...source.origin } } : {}),
    };
    const next = [...current];
    next.splice(rowIndex + 1, 0, copy);
    return next;
}

/**
 * 建用料表时，规划"来源核对表 → 新用料表"的连线。
 * 第一版只处理"选中的是核对表"；组批量连线在下一版（组只是快捷键，不影响连体语义）。
 */
export function planSheetSourceConnections(
    sheetNodeId: string,
    selectedIds: ReadonlySet<string>,
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    isReviewNode: (node: NodeModel) => boolean,
    makeConnection: (from: string, to: string) => ConnectionModel,
): ConnectionModel[] {
    if (!sheetNodeId) return [];
    const existing = new Set(connections.filter((c) => c.to === sheetNodeId).map((c) => c.from));
    return nodes
        .filter((n) => selectedIds.has(n.id) && isReviewNode(n) && !existing.has(n.id))
        .map((n) => makeConnection(n.id, sheetNodeId));
}

/**
 * 回写计划：用料表改完 → 算出"要写回来源核对表的哪些格"。
 *
 * 契约（源项目 business-sheet-node 亲读，逐条照抄）：
 *   · 只回写**有 origin 的行**（人工行没有来源，回写会污染原件）；
 *   · 只回写**已存在的行**（新行来源那边本来就有，值由同步来，这里不回写）；
 *   · **只回写真的变了的格**（逐格比对，没变不写 —— 否则会覆盖别人刚改的值）。
 *
 * @returns 每条 = 写哪张核对表、哪一行、哪一列、什么值
 */
export function sheetWriteBacks(
    previous: readonly SheetRow[],
    next: readonly SheetRow[],
): { reviewNodeId: string; rid: string; col: number; value: string }[] {
    const prevByRid = new Map(previous.map((row) => [row.rid, row]));
    const writes: { reviewNodeId: string; rid: string; col: number; value: string }[] = [];
    for (const row of next) {
        const origin = row.origin;
        if (!origin) continue; // 人工行：没有来源
        const prev = prevByRid.get(row.rid);
        if (!prev) continue; // 新行：值由同步来
        const max = Math.max(prev.c.length, row.c.length);
        for (let col = 0; col < max; col += 1) {
            const nextValue = String(row.c[col] ?? "");
            if (nextValue === String(prev.c[col] ?? "")) continue;
            writes.push({ reviewNodeId: origin.reviewNodeId, rid: origin.rid, col, value: nextValue });
        }
    }
    return writes;
}
