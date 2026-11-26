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
 * 本文件现在只做一件事：从 flow 的 layoutUtil 源里抽出建议列表 + 算不出的原因，
 * 按三段身份去重。渲染层（变换卡）拿它显示 + 提供「采用」。
 *
 * ★ 2026-11-24 用户定稿（第 1 步：原因看得见）：
 *   修前：上游算不出就不产出、算出离谱值（如 KS1315 的 31.35 = 3135%）在这里被静默丢掉，
 *   变换卡只显示"0 条建议"。现在两类都进 issues，变换卡逐桶写明原因。
 */
import type { FlowSource, LayoutUtilIssueCode, LayoutUtilPayload } from "../flow/source";

/**
 * 一条上游建议（name/desc 空串 = 该维度不限定；util 是小数，0.79 = 79%）
 *
 * usage = 排版用量（**采购单位**：一维=条、二维按口径=张/米/SF）。
 *   用户 2026-11-12：变换卡的建议列表要在利用率前面显示这个数 ——
 *   利用率是它反推出来的，只给百分比不给用量，人没法判断这个率是不是合理。
 *   ⚠ 单位**不显示**（用户明确"只要数值，不要单位"），单位含义在 formula 里，悬停可见。
 * formula = 那笔账怎么算的（悬停 title）。
 */
export type LayoutUtilSuggestion = {
    category: string;
    name: string;
    desc: string;
    util: number;
    usage: number;
    formula: string;
    /** 备注规格（板规格 / 卷材门幅）与排版所用不一致时的提示文案（采用后 BOM 会与排版用量对不上）；一致 = 空串 */
    specWarning: string;
};

/** 一桶算不出利用率的原因（producer 的 issue，或这里判出的 outOfRange）*/
export type LayoutUtilIssue = {
    category: string;
    name: string;
    desc: string;
    code: LayoutUtilIssueCode | "outOfRange";
    reason: string;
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
 * 从上游来源里抽出排版利用率建议 + 算不出的原因（`sourceKind === "layoutUtil"`）。
 *
 * 顺序 = 来源顺序（排版产出顺序），同三段身份只认第一份（建议与原因共用一个去重集合）。
 * 0 / 非法值不进建议（0% 会把用量算成 0 —— 宁缺勿错），而是进 issues 并写明原因。
 * 缺类别的源无从对齐，直接忽略。
 */
export function readLayoutUtil(sources: readonly FlowSource[]): {
    suggestions: LayoutUtilSuggestion[];
    issues: LayoutUtilIssue[];
} {
    const suggestions: LayoutUtilSuggestion[] = [];
    const issues: LayoutUtilIssue[] = [];
    const seen = new Set<string>();
    for (const s of sources) {
        if (s.sourceKind !== "layoutUtil") continue;
        const p = s.payload as Partial<LayoutUtilPayload> | undefined;
        const category = String(p?.category ?? "").trim();
        const name = String(p?.name ?? "").trim();
        const desc = String(p?.desc ?? "").trim();
        if (!category) continue;
        /* 三段身份去重：identity 就是 utilIdentityKey 的产物，直接用（不再自拼）*/
        const k = s.identity || `${category}\0${name}\0${desc}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const formula = String(p?.usageFormula ?? "").trim();
        if (p?.issue) {
            issues.push({ category, name, desc, code: p.issue.code, reason: String(p.issue.reason ?? "").trim() || "算不出利用率" });
            continue;
        }
        const util = Number(p?.util);
        if (!isPlausibleUtil(util)) {
            issues.push({
                category,
                name,
                desc,
                code: "outOfRange",
                reason:
                    `反推出 ${Number.isFinite(util) ? `${Number((util * 100).toFixed(2))}%` : "非数字"}，` +
                    `超出合理范围（0–${MAX_PLAUSIBLE_UTIL * 100}%），多半是排版用量和实际用量单位对不上，没作为建议` +
                    (formula ? `｜用量算式：${formula}` : ""),
            });
            continue;
        }
        /*
         * 用量：**不参与合法性校验**。利用率合法但用量缺失（旧数据、或算量程序没跑）时，
         * 建议仍然显示，只是那一位留空 —— 不能因为少个用量就把整条利用率建议丢掉。
         */
        const usage = Number(p?.usage);
        const mm = p?.specMismatch;
        const rowsText = mm && Array.isArray(mm.rows)
            ? (mm.rows.length <= 6 ? `第 ${mm.rows.join("、")} 行` : `第 ${mm.rows.slice(0, 6).join("、")} 行等 ${mm.rows.length} 行`)
            : "";
        const pct = mm && Number(mm.bomRatio) > 0 ? Math.abs(Number(mm.bomRatio) - 1) * 100 : 0;
        suggestions.push({
            category,
            name,
            desc,
            util,
            usage: Number.isFinite(usage) && usage > 0 ? usage : 0,
            formula,
            specWarning: mm
                ? `${rowsText}备注规格 ${mm.remark} 与排版所用 ${mm.sheet} 不一致，采用后 BOM 会与排版用量相差 ${Number(pct.toFixed(2))}%（${Number(mm.bomRatio) > 1 ? "偏多" : "偏少"}）。请把备注改成排版所用规格后重新排版`
                : "",
        });
    }
    return { suggestions, issues };
}

/** 只要建议列表的调用方用（= readLayoutUtil(...).suggestions，不另写一套过滤）*/
export function layoutSuggestionsOf(sources: readonly FlowSource[]): LayoutUtilSuggestion[] {
    return readLayoutUtil(sources).suggestions;
}

/**
 * 排版用量的显示文本（用户 2026-11-12：只要数值、不要单位）。
 *
 * 规则：最多两位小数，末尾的 0 去掉 ——
 *   3.4200 → "3.42"｜12.500 → "12.5"｜4 → "4"｜0.0833 → "0.08"
 * ⚠ 小于 0.01 的用量会显示成 "0.01" 而不是 "0"：显示 0 会让人以为"没用料"，
 *   而实际是量很小（比如一套只用 0.004 张板）。宁显示下限也不显示成 0。
 */
export function usageText(value: number): string {
    if (!Number.isFinite(value) || value <= 0) return "";
    /*
     * ★ 2026-11-14 去掉四舍五入（用户要求：反写利用率显示不要圆整）。
     *   原来是 `Math.round(value * 100) / 100` + `toFixed(2)` → 0.4857 显示成 0.49，
     *   与真实排版用量对不上，用户拿它对账会以为算错。
     *   现在只裁浮点尾巴（最多 4 位小数）：既不圆整、也不会出现 0.4900000000000001。
     * ⚠ 保留下限保护：value>0 但四舍五入后为 0 时显示 0.01（见上方注释，不能显示成"没用料"）。
     */
    const shown = Number(value.toFixed(4)) === 0 ? 0.01 : value;
    return String(Number(shown.toFixed(4)));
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
