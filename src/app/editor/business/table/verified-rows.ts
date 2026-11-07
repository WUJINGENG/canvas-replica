/**
 * verified-rows.ts — 「行已标记（=锁定）」的唯一实现（纯函数）。
 *
 * 规则逐字抄自源项目 `lib/table/verified-rows.ts`；存储位置按我们项目落地：
 *   源项目存 `node.metadata.reviewVerifiedRows`，我们存 `params.business.verifiedRids`
 *   （业务数据统一在 params.business 一个命名空间里 —— 这是本项目的存储口径，
 *    规则本身一个字没改）。
 *
 * 语义（源项目用户口径 2026-11-02）：
 *   · 标记 = 锁定。标记过的行：**不可编辑**、字体变色、侧栏圆点显示。
 *   · 核对表与用料表共用同一套规则 —— 判定/切换/颜色全在这里，别处不许各写一份。
 *   · 粒度是行（按 rid），不是整表。
 *
 * 为什么用 rid 当身份而不是行号：行会被删、被复制、被排序。
 *   用行号标记，删一行后标记就错位到别的行上。行 id 怎么改怎么挪都不会认错。
 */

/**
 * 标记行的字体颜色：走源项目同值 `--status-ok`（#52992e）。
 * 为什么不用紫（源项目用户口径 2026-11-02："紫色整体效果不好"）：
 *   "已核对"= 确认通过 → 成功色；紫是"中间态"（侧栏圆点用），用在整行文字上太跳。
 */
export const VERIFIED_ROW_COLOR = "#52992e"; // --status-ok

/** 某一行是否已标记 */
export function isRowVerified(verifiedRids: readonly string[], rid: string): boolean {
    return Boolean(rid) && verifiedRids.includes(rid);
}

/**
 * 切换一批行的标记状态（右键"标记/取消标记"都走这里）。
 *
 * 规则：按"第一个选中行"的当前状态决定整批是标记还是取消 ——
 *   多选后点一次菜单，结果必然统一（不会一半标一半不标）。
 */
export function toggleRowsVerified(verifiedRids: readonly string[], rids: readonly string[]): string[] {
    const targets = rids.filter((rid) => typeof rid === "string" && rid.length > 0);
    if (targets.length === 0) return [...verifiedRids];
    const shouldMark = !verifiedRids.includes(targets[0]);
    const set = new Set(verifiedRids);
    for (const rid of targets) {
        if (shouldMark) set.add(rid);
        else set.delete(rid);
    }
    return [...set];
}
