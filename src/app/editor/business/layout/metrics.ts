/**
 * 排版 · 派生指标（纯函数）
 *
 * ══════════ 为什么单独一层 ══════════
 *   利用率**不是后端字段**，是"结果 + 零件需求面积 + 材料宽"算出来的派生值。
 *   源项目 App.tsx:864-872 就是唯一 owner（每次渲染 useMemo 重算，不落库）。
 *   ⚠ 我此前把它塞进 normalizeOutcome 里、还自己发明了 `toRatio(density)` —— 那是错的：
 *     源项目**根本不读** result.utilization / result.density 当利用率。
 *
 * ══════════ 口径（App.tsx:868-872 逐行对照）══════════
 *   utilization =
 *     ① 官方优先：nestSummary.utilization（Σ零件面积 ÷ Σ**已用**板面积，百分数）
 *     ② 回退（条带/无 nestSummary）：totalArea ÷ (材料宽 × 已排长度) × 100
 *   其中 totalArea = Σ(零件净面积 × 数量)（App.tsx:864，**需求**面积，不是已排实例面积）
 */
import type { NestSummary, NestingMode } from "./types";

/**
 * 零件净面积（mm²）= |外轮廓面积| − Σ|孔洞面积|
 * 照源项目 `validate.ts` 末尾的 `netArea`：
 *   `Math.abs(area(part.outer)) - part.holes.reduce((n,h)=>n+Math.abs(area(h)),0)`
 * ⚠ 我们的 `LayoutPart` 只有单轮廓（无孔洞字段）→ 等价于 |面积|。
 *   将来零件带孔时，在这里加 holes 参数即可（消费方不用改）。
 */
export function netAreaOf(points: ReadonlyArray<readonly [number, number]> | null | undefined): number {
    if (!points || points.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum / 2);
}

/**
 * 需求总面积（mm²）= Σ(净面积 × 件数)
 * 照 App.tsx:864：`doc.parts.reduce((n,p)=>n+netArea(p)*p.quantity,0)`
 * ⚠ 用**数量（需求）**，不是"实际排进去的实例数" —— 后者是容器模式的 placedArea（App.tsx:879-885），
 *   两者语义不同，别混用。
 */
export function totalAreaOf(
    parts: ReadonlyArray<{
        points?: ReadonlyArray<readonly [number, number]> | null;
        qty: number;
    }>,
): number {
    let sum = 0;
    for (const p of parts) {
        const pts = p.points ?? [];
        if (pts.length < 3) continue;
        sum += netAreaOf(pts) * (Number(p.qty) || 0);
    }
    return sum;
}

/** 算利用率需要的"结果"最小形状 */
export type UtilizationSource = {
    mode: NestingMode;
    /** 条带已排长度（mm）= 后端 strip_width 原值 */
    stripWidth: number;
    nestSummary?: NestSummary;
};

/**
 * 材料利用率（**百分数**，与源项目一致 —— 面板显示时再 toFixed）。
 *
 * 照 App.tsx:868-872：
 *   ① `result.nestSummary && nestSummary.utilization > 0` → 直接用官方值
 *   ② 否则 `totalArea / (materialWidthMm × usedLengthMm) × 100`
 *   ③ 没有结果 → 0
 */
export function utilizationOf(
    result: UtilizationSource | null | undefined,
    totalAreaMm2: number,
    materialWidthMm: number,
): number {
    if (!result) return 0;

    /* ① 官方口径优先（固定板材 / 不规则皮）*/
    const official = Number(result.nestSummary?.utilization) || 0;
    if (official > 0) return official;

    /* ② 回退：需求面积 ÷ (材料宽 × 已排长) —— 条带模式走这条 */
    const used = Number(result.stripWidth) || 0;
    const width = Number(materialWidthMm) || 0;
    if (!(used > 0) || !(width > 0)) return 0;
    const ratio = totalAreaMm2 / (width * used);
    return Number.isFinite(ratio) ? ratio * 100 : 0;
}
