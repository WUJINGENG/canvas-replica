/**
 * layout/mergeOutcome.ts —— 排版结果统计补齐（纯函数）
 *
 * 【为什么需要】
 *   后端 sparrow 的最终 result **不带统计**（place.ts:301 注释：
 *   「nestSummary 恒为 null，所以这里从 bins 汇总」），而 bins（逐板 nestStats）
 *   **只有 candidate 帧带**。于是落库的最终结果里：
 *     nestSummary = undefined、costproPlates[].utilization = undefined
 *   → 利用率算不出来 → 变换拿不到 layoutUtil（实测数据库里就是这样）。
 *
 *   candidate 帧的 outcome 是**完整的**（它由 resultLikeOfEvent 带 nestStats 归一化而来），
 *   而且一直存在 layout/service 的运行态 best 里（供「当前最优解」用）。落库时把它的统计补进来即可。
 *
 * 【纪律】
 *   · 只补**缺的**字段，已有的绝不覆盖（最终结果优先级更高）
 *   · 绝不编造数据：best 也没有就不补
 *   · 纯函数：不读全局、不写节点
 */
import type { NestingOutcome } from "./types";

/** 该 outcome 的统计是否完整（缺任一即视为不完整）*/
export function lacksStats(o: NestingOutcome | null | undefined): boolean {
    if (!o) return true;
    if (o.nestSummary && Number(o.nestSummary.utilization) > 0) return false;
    const plates = Array.isArray(o.costproPlates) ? o.costproPlates : [];
    return !plates.some((p) => Number(p?.utilization) > 0);
}

/**
 * 用 best（candidate 帧的完整 outcome）补齐 final（最终结果）缺的统计字段。
 *
 * 补哪些：
 *   · nestSummary      —— 整体汇总（利用率在这里）
 *   · costproPlates    —— 逐板元数据（每张板的 utilization / fillDensity / 面积）
 *   · costproStripWidth —— 条带可用宽度
 * 其余字段（placements / sheets / 板框尺寸 …）一律用 final 的：
 *   它们来自最终结果，最权威。
 */
export function mergeOutcomeStats(
    final: NestingOutcome,
    best: NestingOutcome | null | undefined,
): NestingOutcome {
    if (!best) return final;
    const out: NestingOutcome = { ...final };

    /* nestSummary：final 没有或利用率为 0 时才用 best 的 */
    const finalUtil = Number(final.nestSummary?.utilization) || 0;
    if (finalUtil <= 0 && Number(best.nestSummary?.utilization) > 0) {
        out.nestSummary = best.nestSummary;
    }

    /* costproPlates：final 里没有一张带 utilization 才用 best 的整组 */
    const finalPlates = Array.isArray(final.costproPlates) ? final.costproPlates : [];
    const finalHasUtil = finalPlates.some((p) => Number(p?.utilization) > 0);
    if (!finalHasUtil) {
        const bestPlates = Array.isArray(best.costproPlates) ? best.costproPlates : [];
        if (bestPlates.some((p) => Number(p?.utilization) > 0)) out.costproPlates = bestPlates;
    }

    /* costproStripWidth：缺了才补 */
    if (out.costproStripWidth === undefined && best.costproStripWidth !== undefined) {
        out.costproStripWidth = best.costproStripWidth;
    }

    return out;
}
