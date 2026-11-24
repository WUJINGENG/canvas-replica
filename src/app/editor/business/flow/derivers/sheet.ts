/**
 * flow/derivers/sheet.ts —— 用料表：把多张核对表带来的**行**拼成一张表。
 *
 * ══════════ 定义 ══════════
 *   输入：rows 形态的原始数据（每行一份，identity = 来源行 rid，fromNodeId = 来源核对表）
 *   输出：自己的表格行 —— **一行对一行拼接**，不合并、不改顺序、新行追加末尾
 *
 *   行身份：`s-<hash16(来源表id)>-<hash16(来源行id)>` —— 由来源身份**确定性派生**：
 *     同一来源行永远同一个号 → 重算幂等（不会重复插入），断线也认得出来。
 *
 * ══════════ 断线怎么清（不写清理代码）══════════
 *   重算时只保留：人工行（无 src）+ src 仍在当前来源里的行。
 *   来源核对表断开 → 它的行 identity 不在集合里 → 自然消失。
 *   用户手输/导入的行没有 src → 结构上不可能被删。
 *
 * ══════════ 列定义（用户口径：由角色定义）══════════
 *   用料表与核对表是**同一套 12 列表格**（sheetRowSource 文件头原话），所以列初值取 REVIEW_HEADERS；
 *   用户在用料表里加/删的列属于"它自己的形态"，重算时原样保留。
 */
import type { TableRowCard } from "../../../nodes/table/tableModel";
import { rowIdOf, rowKeyParse, tableConfigOf } from "../../../nodes/table/tableModel";
import { setTableShape } from "../../../nodes/table/tableOps";
import { REVIEW_HEADERS } from "../../reviewRows";
import { registerDeriver, type Deriver } from "../derive";

/** 派生行号前缀（人工行是 `r-1-`，一眼分得开）*/
const SHEET_ROW_PREFIX = "s-";

/** 16 位十六进制（两段不同初值的 FNV-1a；与既有实现同口径，保证老行号不变）*/
function hash16(text: string): string {
    const s = String(text ?? "");
    const fnv = (seed: number): string => {
        let h = seed >>> 0;
        for (let i = 0; i < s.length; i += 1) {
            h ^= s.charCodeAt(i) & 0xff;
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h.toString(16).padStart(8, "0");
    };
    return fnv(0x811c9dc5) + fnv(0x9e3779b9);
}

/** 用料表行号：由「来源表 + 来源行」确定性派生 */
export function sheetRowIdOf(sourceNodeId: string, sourceRowId: string): string {
    return `${SHEET_ROW_PREFIX}${hash16(sourceNodeId)}-${hash16(sourceRowId)}`;
}

/**
 * ★ 2026-11-24 拆分来源换到用料表的 rid 空间：来源行的 splitOf 是**来源表**的 rid，
 *   用料表里那一行的号是 sheetRowIdOf(来源表, 原行)，所以按同一条公式换算（与 rid 派生同一把尺子）。
 *   来源没有 splitOf → 本行也不带（不留上一轮的旧值）。
 */
function withSplitOf(card: TableRowCard, srcNodeId: string, payload: unknown): TableRowCard {
    const splitOf = String((payload as { splitOf?: string } | undefined)?.splitOf ?? "").trim();
    const { splitOf: _old, ...rest } = card;
    void _old;
    return splitOf ? { ...rest, splitOf: sheetRowIdOf(srcNodeId, splitOf) } : rest;
}

/** 行集合是否一致（判"有没有变化"用）*/
function sameRows(a: readonly TableRowCard[], b: readonly TableRowCard[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
        if (a[i].rid !== b[i].rid) return false;
        if (a[i].src?.nodeId !== b[i].src?.nodeId || a[i].src?.identity !== b[i].src?.identity) return false;
        if (a[i].c.join("\u0001") !== b[i].c.join("\u0001")) return false;
        if ((a[i].splitOf ?? "") !== (b[i].splitOf ?? "")) return false;
    }
    return true;
}

const derive: Deriver = (node, sources, _ctx) => {
    const cfg = tableConfigOf(node);
    /* 列定义：自己已有就沿用（用户可能加过列）；没有就用角色常量补齐 */
    const columns = cfg.columns.length ? cfg.columns : REVIEW_HEADERS.slice();
    const existing = cfg.rowCards;

    /* ① 当前来源集合（只看 rows 形态：用料表的上游是核对表的行）*/
    const rowSources = sources.filter((s) => s.sourceKind === "rows");
    const wanted = new Set<string>(); // 期望存在的派生行号

    /* ② 先按现有顺序保留：人工行 + 仍能对上来源的派生行（**顺序不改**）*/
    const next: TableRowCard[] = [];
    const selfId = node.id;
    for (const card of existing) {
        /* ① 自有行（src 指向自己）= 真身：人工/导入/复制行，**任何重算都不删** */
        if (card.src && card.src.nodeId === selfId) {
            next.push(card);
            continue;
        }
        if (!card.src) {
            /**
             * 没有来源的行分两种：
             *   · rid 以 s- 开头 → **来源不明的派生行**（历史数据里来源身份丢了）：
             *     它一定是"某次派生"产生的，但已无法对上任何来源 → 丢弃，让下面的重建逻辑补一份正确的。
             *   · 其它（r- 前缀）→ 人工行 / 导入行 / 复制行 → **永远保留**（结构上不可能被删）。
             */
            if (String(card.rid).startsWith(SHEET_ROW_PREFIX)) continue;
            next.push(card);
            continue;
        }
        /**
         * 派生行的归属：src.identity 形如 `<来源表id>|<来源行id>`（见 review deriver 的写入口径）。
         * 拆出来重新算行号，和当前来源集合比对：还算得出 → 保留并按来源内容更新；对不上 → 丢弃。
         */
        const parsed = rowKeyParse(String(card.src.identity));
        const srcNodeId = parsed?.nodeId ?? card.src.nodeId;
        /* ★ 2026-11-15：rowId 走唯一实现（优先语义字段，其次反解），不再各处 split("|") */
        const srcRowId = rowIdOf(card.src);
        if (!srcNodeId || !srcRowId) continue;
        const rid = sheetRowIdOf(srcNodeId, srcRowId);
        const hit = rowSources.find((s) => s.fromNodeId === srcNodeId && s.identity === srcRowId);
        if (!hit) continue; // 来源已断开 → 不再保留（= 断线清数据）
        wanted.add(rid);
        next.push(withSplitOf({
            ...card,
            rid,
            c: columns.map((_c, i) => {
                const cells = ((hit.payload as { c?: string[] }).c ?? []) as string[];
                return String(cells[i] ?? "");
            }),
            src: { nodeId: srcNodeId, identity: `${srcNodeId}|${srcRowId}` },
        }, srcNodeId, hit.payload));
    }

    /* ③ 来源里新增的行 → 追加末尾（不插队，不动已有顺序）*/
    for (const source of rowSources) {
        const rid = sheetRowIdOf(source.fromNodeId, source.identity);
        if (wanted.has(rid) || next.some((c) => c.rid === rid)) continue;
        wanted.add(rid);
        const cells = ((source.payload as { c?: string[] }).c ?? []) as string[];
        const card: TableRowCard = {
            rid,
            c: columns.map((_c, i) => String(cells[i] ?? "")),
            src: { nodeId: source.fromNodeId, identity: `${source.fromNodeId}|${source.identity}` },
        };
        const box = (source.payload as { box?: number[] }).box;
        if (Array.isArray(box) && box.length === 4) card.box = box as TableRowCard["box"];
        next.push(withSplitOf(card, source.fromNodeId, source.payload));
    }

    /* 列定义从 0 → 12 也是一次真变化：不能因为行没变就跳过（否则列永远补不上）*/
    const columnsChanged = cfg.columns.length !== columns.length || cfg.columns.some((c, i) => c !== columns[i]);
    if (!columnsChanged && sameRows(existing, next)) return { node };
    return { node: setTableShape(node, columns, next) };
};

registerDeriver("sheet", derive);

export { derive as deriveSheet };
