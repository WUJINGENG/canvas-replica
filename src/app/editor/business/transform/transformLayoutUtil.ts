/**
 * transformLayoutUtil.ts —— 排版利用率「上游建议」的抽取（纯函数）
 *
 * ★ 2026-11-12 用户定稿（两条，本文件按第①条重写）：
 *   ① 排版利用率**不再自动变成变换操作**。上游只把数据传到变换卡**展示**，
 *      要不要用、用哪条，由用户点「采用」决定。
 *      → 旧版的 mergeLayoutUtils / sameLayoutUtils（自动合并 + 防死循环判等）已删除；
 *        它们存在的唯一理由是"自动生效"，机制没了，结构就删，不留"能跑但没用"的层。
 *   ② 利用率一律按 **类别 + 名称 + 描述** 对齐（描述=备注解析的物料描述）。
 *      → 键的唯一实现仍在 layout/metrics.utilIdentityKey（三段），这里只消费。
 *
 * 本文件现在只做一件事：从 flow 的 layoutUtil 源里抽出建议列表，
 * 过滤非法值，按三段身份去重。渲染层（变换卡）拿它显示 + 提供「采用」。
 */
import type { FlowSource } from "../flow/source";

/** 一条上游建议（name/desc 空串 = 该维度不限定；util 是小数，0.79 = 79%）*/
export type LayoutUtilSuggestion = {
    category: string;
    name: string;
    desc: string;
    util: number;
};

/**
 * 利用率的合法范围（唯一判据）。
 *
 * 允许 >100%（源码 materialUsage.js:193-196：排版比估算更省时利用率就超过 1，
 * 故意不设上限）。只拦"百分数当小数写"的单位错误（≥10，典型 87 而不是 0.87）——
 * 拿它去除用量会把材料算成原来的 1/87。
 */
const MAX_PLAUSIBLE_UTIL = 10;
function isPlausibleUtil(u: number): boolean {
    return Number.isFinite(u) && u > 0 && u < MAX_PLAUSIBLE_UTIL;
}

/**
 * 从上游来源里抽出排版利用率建议（`sourceKind === "layoutUtil"`）。
 *
 * 顺序 = 来源顺序（排版产出顺序），同三段身份只认第一份。
 * 0 / 非法值 / 缺类别一律不收（0% 会把用量算成 0 —— 宁缺勿错）。
 */
export function layoutSuggestionsOf(sources: readonly FlowSource[]): LayoutUtilSuggestion[] {
    const out: LayoutUtilSuggestion[] = [];
    const seen = new Set<string>();
    for (const s of sources) {
        if (s.sourceKind !== "layoutUtil") continue;
        const p = s.payload as { category?: string; name?: string; desc?: string; util?: number } | undefined;
        const category = String(p?.category ?? "").trim();
        const name = String(p?.name ?? "").trim();
        const desc = String(p?.desc ?? "").trim();
        const util = Number(p?.util);
        if (!category || !isPlausibleUtil(util)) continue;
        /* 三段身份去重：identity 就是 utilIdentityKey 的产物，直接用（不再自拼）*/
        const k = s.identity || `${category}\0${name}\0${desc}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ category, name, desc, util });
    }
    return out;
}

/**
 * 一条建议 → 一条可采用的变换操作（写入口在调用方，这里只造形状）。
 * 采用后它就是**普通的手工 setUtil**（没有 fromLayout 标记 —— 自动条目已不存在），
 * 可以撤销、参与去重/覆盖（transformOps.opKey 按三段身份）。
 */
export function suggestionToOp(s: LayoutUtilSuggestion): {
    type: "setUtil";
    category: string;
    name?: string;
    desc?: string;
    util: number;
} {
    return {
        type: "setUtil",
        category: s.category,
        ...(s.name ? { name: s.name } : {}),
        ...(s.desc ? { desc: s.desc } : {}),
        util: s.util,
    };
}
