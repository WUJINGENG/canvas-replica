/**
 * transformLayoutUtil.ts —— 排版利用率 → 变换操作（纯函数）
 *
 * 用户 2026-11-10 定稿（甲·自动）：
 *   排版算出的材料利用率，**自动**进入变换操作列表，成为一条普通的 `setUtil`。
 *
 * 三条规则（用户确认）：
 *   ① 自动操作带 `fromLayout: true` 标记 —— 胶囊上能看出"这条是排版给的"
 *   ② 排版重跑 → **只刷新带 `fromLayout` 的那几条**，用户手工加的 setUtil 一根不动
 *   ③ 用户手工给同一类别设了利用率 → **覆盖**自动那条（同类别以手工为准，覆盖后即视为手工）
 *
 * 为什么不直接写回用料表（源项目的做法）：
 *   跨节点写会污染上游、断线不撤销、也没法单独撤销某一类。
 *   做成变换操作后：用料表保持原样、断线即失效、每一类可单独撤销。
 */
import type { FlowSource } from "../flow/source";
import type { TransformOp } from "./transformModel";

/** 一条自动操作的完整形状（带来源标记）*/
export type LayoutUtilOp = Extract<TransformOp, { type: "setUtil" }> & { fromLayout: true };

/** 从上游来源里挑出排版利用率（`sourceKind === "layoutUtil"`）*/
export function layoutUtilsOf(sources: readonly FlowSource[]): Array<{ category: string; util: number }> {
    const out: Array<{ category: string; util: number }> = [];
    const seen = new Set<string>();
    for (const s of sources) {
        if (s.sourceKind !== "layoutUtil") continue;
        const p = s.payload as { category?: string; util?: number } | undefined;
        const category = String(p?.category ?? s.identity ?? "").trim();
        const util = Number(p?.util);
        if (!category || !(util > 0)) continue;      // 0 / 非法值一律不收（0% 会把用量算成 0）
        if (util >= 1) continue;                     // 利用率是小数（0.82），>=1 说明上游给错了单位
        if (seen.has(category)) continue;            // 同一类别只认第一份（身份 = 类别，天然唯一）
        seen.add(category);
        out.push({ category, util });
    }
    return out;
}

/** 排版利用率 → 一组自动 setUtil 操作（保持传入顺序）*/
export function layoutUtilOpsOf(sources: readonly FlowSource[]): LayoutUtilOp[] {
    return layoutUtilsOf(sources).map((u) => ({ type: "setUtil", category: u.category, util: u.util, fromLayout: true }));
}

/** 判断一条操作是不是「排版给的」*/
export function isFromLayout(op: TransformOp): boolean {
    return op.type === "setUtil" && op.fromLayout === true;
}

/**
 * 把排版利用率合并进现有操作列表（**唯一入口**）。
 *
 * 规则（对应上面三条）：
 *   1. 先删掉所有旧的 `fromLayout` 操作（排版重跑 = 换一批新的）
 *   2. 手工的 `setUtil` 优先：某类别已被手工设过 → 不再插入自动的那条
 *   3. 其余类别按排版顺序追加自动操作（追加在末尾，不影响既有执行顺序）
 *
 * @param current 现有操作列表（含手工 + 上一轮自动）
 * @param layoutUtils 本次排版算出的利用率
 */
export function mergeLayoutUtils(
    current: readonly TransformOp[],
    layoutUtils: ReadonlyArray<{ category: string; util: number }>,
): TransformOp[] {
    /* ① 清掉旧的自动操作，保留手工操作（含手工 setUtil）*/
    const manual = current.filter((t) => !isFromLayout(t));

    /* ② 手工已设过的类别（手工 setUtil 一律优先）*/
    const manualCats = new Set(
        manual.filter((t): t is Extract<TransformOp, { type: "setUtil" }> => t.type === "setUtil").map((t) => t.category),
    );

    /* ③ 追加排版给的新操作 */
    const fresh: LayoutUtilOp[] = [];
    for (const u of layoutUtils) {
        if (!u.category || !(u.util > 0) || u.util >= 1) continue;
        if (manualCats.has(u.category)) continue; // 手工优先
        fresh.push({ type: "setUtil", category: u.category, util: u.util, fromLayout: true });
    }

    return [...manual, ...fresh];
}

/**
 * 判断现有列表与排版利用率是否**已经一致**（避免每次渲染都写节点 → 死循环）。
 * 判据：自动操作的数量与每条的类别/数值都对得上，且顺序一致。
 */
export function sameLayoutUtils(
    current: readonly TransformOp[],
    layoutUtils: ReadonlyArray<{ category: string; util: number }>,
): boolean {
    const auto = current.filter(isFromLayout) as LayoutUtilOp[];
    const manualCats = new Set(
        current
            .filter((t): t is Extract<TransformOp, { type: "setUtil" }> => t.type === "setUtil" && !isFromLayout(t))
            .map((t) => t.category),
    );
    const expected = layoutUtils.filter((u) => u.util > 0 && u.util < 1 && !manualCats.has(u.category));
    if (auto.length !== expected.length) return false;
    for (let i = 0; i < auto.length; i += 1) {
        if (auto[i].category !== expected[i].category) return false;
        if (Math.abs(auto[i].util - expected[i].util) > 1e-9) return false;
    }
    return true;
}
