/**
 * transformLayoutUtil.ts —— 排版利用率 → 变换操作（纯函数）
 *
 * ★ 2026-11-11 用户定稿（反写改**手动**）：
 *   排版节点只产出**用户在排版卡点过「写回利用率」**的条目（登记在 business.layout.utilWritten）。
 *   本文件职责不变：把收到的 layoutUtil 源转成带 fromLayout 标记的 setUtil 操作并合并。
 *   变化的是**源头** —— 不再"排版一算完就自动生效"，而是用户确认过才进来。
 *
 * 三条规则：
 *   ① 排版来的操作带 `fromLayout: true` —— 胶囊上能看出"这条来自排版写回"
 *   ② 排版重排 → 只刷新带 `fromLayout` 的那几条，用户手工加的 setUtil 一根不动
 *   ③ 用户手工给**同一规格**设过利用率 → 手工优先（不插入自动那条）
 *
 * 对齐粒度 = 类别 + 规格名（name）：
 *   一维排版一个类别下有多个原料规格（2000*17*27 / 2500*20*30…），各自利用率不同，
 *   必须分开对齐；二维按类别整体写，name 为空 → 代表整类别。
 *
 * 为什么不直接写回用料表（源项目的做法）：
 *   跨节点写会污染上游、断线不撤销、也没法单独撤销某一条。
 *   做成变换操作后：用料表保持原样、断线即失效、每条可单独撤销。
 */
import type { FlowSource } from "../flow/source";
import type { TransformOp } from "./transformModel";

/** 一条排版来源的利用率（name 空 = 整类别）*/
export type LayoutUtilItem = { category: string; name: string; util: number };

/** 一条自动操作的完整形状（带来源标记）*/
export type LayoutUtilOp = Extract<TransformOp, { type: "setUtil" }> & { fromLayout: true };

/** 对齐键 = 类别 + 规格名（不可见字符连接，不会撞键）*/
function itemKey(category: string, name: string): string {
    return `${category}${String.fromCharCode(0)}${name}`;
}

/**
 * 排版利用率的**合法范围**（唯一判据，三处共用：抽取 / 合并 / 是否一致）。
 *
 * 为什么需要上限：>100% 是**合法**的（源码 materialUsage.js:193-196 不设上限 ——
 *   排版比估算更省时，利用率就会超过 1）。但若有人把百分数直接写进小数位（87 而不是 0.87），
 *   拿它去除用量会把材料算成原来的 1/87 —— 所以要拦"大到不像比率"的值。
 *   10 是宽松上界：真实比值不会到 10，而百分数误写通常 ≥ 10。
 */
const MAX_PLAUSIBLE_UTIL = 10;
function isPlausibleUtil(u: number): boolean {
    return Number.isFinite(u) && u > 0 && u < MAX_PLAUSIBLE_UTIL;
}

/** 从上游来源里挑出排版利用率（`sourceKind === "layoutUtil"`）*/
export function layoutUtilsOf(sources: readonly FlowSource[]): LayoutUtilItem[] {
    const out: LayoutUtilItem[] = [];
    const seen = new Set<string>();
    for (const s of sources) {
        if (s.sourceKind !== "layoutUtil") continue;
        const p = s.payload as { category?: string; name?: string; util?: number } | undefined;
        const category = String(p?.category ?? "").trim();
        const name = String(p?.name ?? "").trim();
        const util = Number(p?.util);
        if (!category || !isPlausibleUtil(util)) continue;   // 0 / 非法值一律不收（0% 会把用量算成 0）
        /*
         * ★ 2026-11-11 改：**允许 >100%**，只拦"百分数当小数"的单位错误。
         *
         * 原判据是 `util >= 1 → 丢掉`，理由是"利用率是小数（0.82）"。
         * 但源码口径明确允许 >100%（materialUsage.js:193-196：排版比估算更省时利用率就超过 1，
         * 故意不设上限）—— 这条守卫会**静默丢掉合法的 2D 结果**，表现就是"二维数据过不去"。
         *
         * 现在：>1 照收；只有大到不像比率的（≥ 10，典型是有人写了 87 而不是 0.87）
         * 才当单位错误丢掉。真正的百分比换算不该在这里猜（猜错会把用量算坏）。
         */
        if (util >= 10) continue;
        const k = itemKey(category, name);
        if (seen.has(k)) continue;                   // 同一"类别+规格"只认第一份
        seen.add(k);
        out.push({ category, name, util });
    }
    return out;
}

/** 排版利用率 → 一组自动 setUtil 操作（保持传入顺序）*/
export function layoutUtilOpsOf(sources: readonly FlowSource[]): LayoutUtilOp[] {
    return layoutUtilsOf(sources).map((u) => ({
        type: "setUtil",
        category: u.category,
        ...(u.name ? { name: u.name } : {}),
        util: u.util,
        fromLayout: true,
    }));
}

/** 判断一条操作是不是「排版给的」*/
export function isFromLayout(op: TransformOp): boolean {
    return op.type === "setUtil" && op.fromLayout === true;
}

/** 取一条 setUtil 操作的对齐键（类别+规格名）*/
function utilKeyOf(op: Extract<TransformOp, { type: "setUtil" }>): string {
    return itemKey(op.category, String(op.name ?? "").trim());
}

/**
 * 把排版利用率合并进现有操作列表（**唯一入口**）。
 *
 * 规则：
 *   1. 先删掉所有旧的 `fromLayout` 操作（写回内容变了 = 换一批新的）
 *   2. 手工的 `setUtil` 优先：同一"类别+规格"已被手工设过 → 不插入自动那条
 *   3. 其余按排版顺序追加（追加在末尾，不影响既有执行顺序）
 *
 * @param current 现有操作列表（含手工 + 上一轮自动）
 * @param layoutUtils 本次收到的排版利用率（只含用户写回过的）
 */
export function mergeLayoutUtils(
    current: readonly TransformOp[],
    layoutUtils: ReadonlyArray<{ category: string; name?: string; util: number }>,
): TransformOp[] {
    /* ① 清掉旧的自动操作，保留手工操作（含手工 setUtil）*/
    const manual = current.filter((t) => !isFromLayout(t));

    /* ② 手工已设过的"类别+规格"（手工一律优先）*/
    const manualKeys = new Set(
        manual
            .filter((t): t is Extract<TransformOp, { type: "setUtil" }> => t.type === "setUtil")
            .map(utilKeyOf),
    );

    /* ③ 追加排版给的新操作 */
    const fresh: LayoutUtilOp[] = [];
    for (const u of layoutUtils) {
        const name = String(u.name ?? "").trim();
        if (!u.category || !isPlausibleUtil(u.util)) continue;
        if (manualKeys.has(itemKey(u.category, name))) continue; // 手工优先
        fresh.push({ type: "setUtil", category: u.category, ...(name ? { name } : {}), util: u.util, fromLayout: true });
    }

    return [...manual, ...fresh];
}

/**
 * 判断现有列表与排版利用率是否**已经一致**（避免每次渲染都写节点 → 死循环）。
 * 判据：自动操作的数量与每条的"类别+规格名+数值"都对得上，且顺序一致。
 */
export function sameLayoutUtils(
    current: readonly TransformOp[],
    layoutUtils: ReadonlyArray<{ category: string; name?: string; util: number }>,
): boolean {
    const auto = current.filter(isFromLayout) as LayoutUtilOp[];
    const manualKeys = new Set(
        current
            .filter((t): t is Extract<TransformOp, { type: "setUtil" }> => t.type === "setUtil" && !isFromLayout(t))
            .map(utilKeyOf),
    );
    const expected = layoutUtils.filter(
        (u) =>
            isPlausibleUtil(u.util) &&
            !manualKeys.has(itemKey(u.category, String(u.name ?? "").trim())),
    );
    if (auto.length !== expected.length) return false;
    for (let i = 0; i < auto.length; i += 1) {
        if (utilKeyOf(auto[i]) !== itemKey(expected[i].category, String(expected[i].name ?? "").trim())) return false;
        if (Math.abs(auto[i].util - expected[i].util) > 1e-9) return false;
    }
    return true;
}
