/**
 * organizeStrategies.ts —— 一键整理的「排布策略」（纯函数，不碰 React / 不碰 store）
 *
 * 【来源】策略与公式逐条对应源项目 `CanvasStudio/src/lib/canvas/node-arrange.ts`
 *   （L655-706 的分派与三种基础布局、L643-644 的排序器）。
 *
 * 【为什么单独成文件】
 *   我们原来的 `organize.js` 是标的 `Qh`（app-deobfuscated.js L41556-42045）的**逐字移植**，
 *   只有一种策略（按连线分层，等价于这里的 `directed`）。
 *   这份文件只做**位置计算**，不碰权限/范围/分组/文案 ——
 *   那些口径的 owner 仍然是 `organizeCanvas`（避免同一件事两处判断）。
 *
 * 【默认值即行为保证】`directed` 不在这里实现，直接交回 `organizeCanvas` 的原算法，
 *   所以不加策略时表现与以前**完全一致**。
 */

/** 排布策略。`directed` = 标的原算法（按连线分层）；其余三种是补充的整齐排布 */
export type OrganizeStrategy = "directed" | "horizontal" | "vertical" | "grid";

/** 策略参数（默认值全部取自源项目） */
export type OrganizeOptions = {
    /** 横向间距，默认 120 */
    horizontalGap?: number;
    /** 纵向间距，默认 80 */
    verticalGap?: number;
    /** 网格列数，默认 ceil(√n) */
    gridColumns?: number;
};

/** 参与排布的卡（只需要几何） */
export type ArrangeCard = { id: string; x: number; y: number; w: number; h: number };

/**
 * 点击循环顺序（UI 每点一次换一种，四种循环）。
 * 顺序把标的原算法放第一位：第一次点 = 与以前完全一样，用户不用怕点坏。
 */
export const STRATEGY_CYCLE: readonly OrganizeStrategy[] = ["directed", "horizontal", "vertical", "grid"];

/** 策略的中文名（按钮/提示用） */
export const STRATEGY_LABEL: Record<OrganizeStrategy, string> = {
    directed: "按连线分层",
    horizontal: "水平一排",
    vertical: "纵向一列",
    grid: "网格排列",
};

const DEFAULT_GAP_X = 120;
const DEFAULT_GAP_Y = 80;

/** 排序：x → y → id（源项目 byXOrder L643） */
const byXOrder = (a: ArrangeCard, b: ArrangeCard) =>
    a.x - b.x || a.y - b.y || a.id.localeCompare(b.id);

/** 排序：y → x → id（源项目 byYOrder L644） */
const byYOrder = (a: ArrangeCard, b: ArrangeCard) =>
    a.y - b.y || a.x - b.x || a.id.localeCompare(b.id);

const gapOf = (value: number | undefined, fallback: number) =>
    Number(value) > 0 ? Number(value) : fallback;

/**
 * 算出每张卡的新坐标。
 *
 * @returns `null` 表示"这个策略不归我算"（`directed` → 由 organizeCanvas 的原算法处理）；
 *          否则返回 id → 新坐标（未移动的卡也会返回值，由调用方决定是否写入）。
 */
export function arrangeByStrategy(
    cards: readonly ArrangeCard[],
    strategy: OrganizeStrategy,
    options: OrganizeOptions = {},
): Map<string, { x: number; y: number }> | null {
    if (strategy === "directed") return null;
    const result = new Map<string, { x: number; y: number }>();
    if (cards.length < 2) return result;

    const gapX = gapOf(options.horizontalGap, DEFAULT_GAP_X);
    const gapY = gapOf(options.verticalGap, DEFAULT_GAP_Y);
    const minX = Math.min(...cards.map((c) => c.x));
    const minY = Math.min(...cards.map((c) => c.y));

    /* ── 横向一排：按 x 排序，逐个往右推，竖直方向对齐 minY ── */
    if (strategy === "horizontal") {
        let x = minX;
        for (const c of [...cards].sort(byXOrder)) {
            result.set(c.id, { x, y: minY });
            x += c.w + gapX;
        }
        return result;
    }

    /* ── 纵向一列：按 y 排序，逐个往下推，水平方向对齐 minX ── */
    if (strategy === "vertical") {
        let y = minY;
        for (const c of [...cards].sort(byYOrder)) {
            result.set(c.id, { x: minX, y });
            y += c.h + gapY;
        }
        return result;
    }

    /* ── 网格：列 = ceil(√n)（可用 gridColumns 覆盖），格子按最大宽高留间距 ── */
    const maxW = Math.max(...cards.map((c) => c.w));
    const maxH = Math.max(...cards.map((c) => c.h));
    const columns = Math.max(
        1,
        Math.floor(Number(options.gridColumns) || Math.ceil(Math.sqrt(cards.length))),
    );
    [...cards].sort(byXOrder).forEach((c, index) => {
        result.set(c.id, {
            x: minX + (index % columns) * (maxW + gapX),
            y: minY + Math.floor(index / columns) * (maxH + gapY),
        });
    });
    return result;
}
