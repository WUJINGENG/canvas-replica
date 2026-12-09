/**
 * productSpecOf.ts —— **产品规格**的读取入口（纯函数，零 React / 零 DOM）。
 *
 * ══════════ 为什么单独一个文件 ══════════
 *
 * 规格数据（规格 / 尺寸 / 米数 / 类别 / 评审报告）原来存在**画布级** meta 里，
 * 由 `doc.canvasIdentity` 一路 props 透传给所有卡片读 —— 那是全局单份，
 * 一个画布只能有一份规格，第二份必然覆盖第一份。
 *
 * 2026-12-09 定稿：规格挂在**产品主图节点**的 `business.spec`，
 * 通过主图卡的 `spec` 出口（type `product.spec`）连给变换卡 / BOM 卡的 `product` 入口。
 *
 * 本文件是这条数据的**唯一读取处**（与 `transformLayoutUtil.readLayoutUtil`
 * 同一套范式：卡片只管显示，取数口径只写一遍）。卡片不许自己扫 payload。
 *
 * ══════════ 口径（写死，调用方不用管） ══════════
 *
 *   · 0 条 spec 源 → null（没连 = 没有规格，**不回退画布级 meta**）
 *   · 1 条        → 用它
 *   · ≥2 条       → 用**第一条**并置 `conflict: true`（端口契约已保证连不上第二根，
 *                   走到这里说明是老数据 / 手工改的图；如实上报，不静默吞掉）
 */
import type { FlowSource } from "./flow/source";
import type { BusinessProductSpec } from "./types";

/** 读到的一份规格 + 是否有多份冲突 */
export type ProductSpecRead = {
    spec: BusinessProductSpec;
    /** 有几条 spec 源（正常是 1；>1 = 用户连了多个主图，需要提示）*/
    sourceCount: number;
    /** true = 有多份，取的是第一条 */
    conflict: boolean;
};

/**
 * 从一组上游数据里抽出产品规格。
 *
 * @param sources 调用方用 `sourcesAtPortOf(nodes, connections, nodeId, "product")` 取的
 *                （**按端口取**是既有口径，见 flow/queries.ts:46-53）
 */
export function productSpecOf(sources: readonly FlowSource[]): ProductSpecRead | null {
    const specs = sources.filter((s) => s.sourceKind === "spec");
    if (!specs.length) return null;

    const first = specs[0];
    const payload = first.payload as { spec?: BusinessProductSpec } | null | undefined;
    const spec = payload?.spec;
    /* payload 形态不对（老数据 / 被手工改坏）→ 当作没读到，不猜 */
    if (!spec || typeof spec !== "object") return null;

    return { spec, sourceCount: specs.length, conflict: specs.length > 1 };
}

/**
 * 只要规格本体（不需要 conflict 信息的调用方用）。
 * 等价于 `productSpecOf(sources)?.spec ?? null`，不另写一套过滤。
 */
export function productSpecValueOf(sources: readonly FlowSource[]): BusinessProductSpec | null {
    return productSpecOf(sources)?.spec ?? null;
}

/**
 * ★ 2026-12-09 从「**产品主图口**」收到的图片源里读规格。
 *
 * 【为什么图片源里会有规格】
 *   产品主图卡的 `image` 出口产出的 payload 除 {path, mimeType} 还带一份 `spec`
 *   （见 producers.productImageProducer）。这样"图片线"本身就带着"这图是哪个产品的"。
 *
 * 【解决什么边界】用户提问：**不接变换卡、直接把用料表连到 BOM** 时怎么办？
 *   那时行里没有规格（用料表不知道规格），抬头会空。
 *   而 BOM 的「产品主图」口连的正是主图卡 —— 图片 payload 里带着原始规格，
 *   所以直连场景也能出抬头，且**不需要多拉一根规格线**。
 *
 * 【与行内规格的优先级】行内（经变换算过）优先：
 *   变换卡改过尺寸，那份值更新；图片里的是主图的原始值，只在没有变换时使用。
 */
export function productSpecFromImage(sources: readonly FlowSource[]): ProductSpecRead | null {
    const carriers = sources.filter((s) => {
        if (s.sourceKind !== "image") return false;
        const p = s.payload as { spec?: unknown } | null | undefined;
        return !!p && typeof p.spec === "object" && p.spec !== null;
    });
    if (!carriers.length) return null;

    const payload = carriers[0].payload as { spec?: BusinessProductSpec };
    const spec = payload.spec;
    if (!spec || typeof spec !== "object") return null;

    return { spec, sourceCount: carriers.length, conflict: carriers.length > 1 };
}

/**
 * ★ 2026-12-09 从「**数据口**」的来源里读规格上下文（行数据自带）。
 *
 * 【为什么规格会跟着行一起走】用户口径：
 *   「变换卡数据端口把变换后的尺寸、规格一起传给 BOM —— 把尺寸和规格当数据的一部分」。
 *   理由：规格/尺寸本来就是**这份数据描述的那个产品**的属性，和明细同源；
 *   而"专门再拉一根规格线"在同两张卡之间拉两根线，别扭且容易漏。
 *
 * 【来源】变换卡（transformProducer）在产出行时把**它算过的**规格挂进每行 payload 的
 *   `spec` 字段。所以这条路径拿到的必然是**加减过尺寸之后**的值。
 *
 * 【与另两个的分工】
 *   · productSpecOf        —— 读 `sourceKind:"spec"` 专用规格源（主图 → 变换卡用这个）
 *   · productSpecFromRows  —— 读行自带规格（变换卡 → BOM，**改后值**）
 *   · productSpecFromImage —— 读图片自带规格（主图 → BOM 直连，**原始值**）
 *   三者读同一个类型 BusinessProductSpec，只是"货在哪"不同。
 */
export function productSpecFromRows(sources: readonly FlowSource[]): ProductSpecRead | null {
    const carriers = sources.filter((s) => {
        if (s.sourceKind !== "rows") return false;
        const p = s.payload as { spec?: unknown } | null | undefined;
        return !!p && typeof p.spec === "object" && p.spec !== null;
    });
    if (!carriers.length) return null;

    const payload = carriers[0].payload as { spec?: BusinessProductSpec };
    const spec = payload.spec;
    if (!spec || typeof spec !== "object") return null;

    return { spec, sourceCount: carriers.length, conflict: carriers.length > 1 };
}

/**
 * 规格显示文案（主图卡底部单行 / 变换卡标题共用，避免两处各拼一遍）。
 *
 * 规则：
 *   · 空字段不显示；全空返回空串
 *   · **规格名与规格原文相同时只显示一次** —— 评审报告解析出的 name 默认就取
 *     productSpec 原文（specFromParsed），不判等会显示成 "左双+右双 · 左双+右双 · …"
 */
export function productSpecTextOf(spec: BusinessProductSpec | null | undefined): string {
    if (!spec) return "";
    const name = String(spec.name || "").trim();
    const productSpec = String(spec.productSpec || "").trim();
    return [
        name && name !== productSpec ? name : "",
        productSpec,
        String(spec.productSize || "").trim(),
        String(spec.sizeM || "").trim(),
    ]
        .filter(Boolean)
        .join(" · ");
}
