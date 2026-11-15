/**
 * sheet.ts —— 用料表**回写计划**（用料表改完 → 写回来源核对表的哪一格）。
 *
 * ══════════ 这里为什么只剩这一件事 ══════════
 * 以前本文件还有一整套"连体同步"（collectSheetRows / syncSheetRows / 来源指纹 /
 * isDerivedSheetRow / 派生行判定 / 复制行 / 人工行三种分支）。
 * 新架构（business/flow/derivers/sheet.ts）里：
 *   用料表的行 = derive(它上游的原始行数据) 的纯函数结果 ——
 *   来源在 → 行在；来源断 → 行自然消失；人工行没有来源 → 永不删。
 * 所以"同步/清理/身份判定"全部不需要了，本文件只剩**回写**（用户改用料表要反映到核对表）。
 *
 * ══════════ 回写契约（源项目 business-sheet-node 亲读，逐条照抄）══════════
 *   · 只回写**有来源**的行（人工行没有来源，回写会污染原件）
 *   · 只回写**已存在的行**（新行的值由来源同步来，这里不回写）
 *   · **只回写真的变了的格**（逐格比对，没变不写 —— 否则会覆盖别人刚改的值）
 */
import type { ReviewRow } from "./reviewRows";
import { rowIdOf } from "../nodes/table/tableModel";

/** 回写一条：写哪个来源核对表、哪一行、哪一列、什么值 */
export type SheetWriteBack = { reviewNodeId: string; rid: string; col: number; value: string };

/**
 * 行的来源拆解：`src.identity` 形如 `<来源核对表id>|<来源行rid>`。
 * 拆不出来（人工行 / 格式不对）→ 返回 null（**不回写**，宁可不写也不写错）。
 *
 * ★ 2026-11-15：反解走唯一实现 `rowIdOf`（优先语义字段 rowId，其次 rowKeyParse），
 *   不再自己 `indexOf("|")`。原先这里、`flow/commit.ts`、`flow/derivers/sheet.ts`
 *   各拆一遍同一个格式 —— 格式一变就有三处理解可能不一致（11-14 丢数据即为此）。
 */
export function sheetSourceOf(row: ReviewRow): { reviewNodeId: string; rid: string } | null {
    const src = row.src;
    if (!src?.nodeId) return null;
    const rowId = rowIdOf(src);
    if (!rowId) return null;
    return { reviewNodeId: src.nodeId, rid: rowId };
}

/** 用料表改完 → 算出"要写回来源核对表的哪些格" */
export function sheetWriteBacks(
    previous: readonly ReviewRow[],
    next: readonly ReviewRow[],
): SheetWriteBack[] {
    const prevByRid = new Map(previous.map((row) => [row.rid, row]));
    const writes: SheetWriteBack[] = [];
    for (const row of next) {
        const source = sheetSourceOf(row);
        if (!source) continue; // 人工行：没有来源
        const prev = prevByRid.get(row.rid);
        if (!prev) continue; // 新行：值由来源同步来，不回写
        const max = Math.max(prev.c.length, row.c.length);
        for (let col = 0; col < max; col += 1) {
            const nextValue = String(row.c[col] ?? "");
            if (nextValue === String(prev.c[col] ?? "")) continue;
            writes.push({ reviewNodeId: source.reviewNodeId, rid: source.rid, col, value: nextValue });
        }
    }
    return writes;
}
