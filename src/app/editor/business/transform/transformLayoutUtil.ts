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
        if (!category || !(util > 0)) continue;      // 0 / 非法值一律不收（0% 会把用量算成 0）
        if (util >= 1) continue;                     // 利用率是小数（0.82），>=1 说明上游给错了单位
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
        if (!u.category || !(u.util > 0) || u.util >= 1) continue;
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
        (u) => u.util > 0 && u.util < 1 && !manualKeys.has(itemKey(u.category, String(u.name ?? "").trim())),
    );
    if (auto.length !== expected.length) return false;
    for (let i = 0; i < auto.length; i += 1) {
        if (utilKeyOf(auto[i]) !== itemKey(expected[i].category, String(expected[i].name ?? "").trim())) return false;
        if (Math.abs(auto[i].util - expected[i].util) > 1e-9) return false;
    }
    return true;
}
