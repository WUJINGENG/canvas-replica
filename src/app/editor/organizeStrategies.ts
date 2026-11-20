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
 *
 * 【依赖】只引 `name-category.detectFromFileName`（同为纯函数，类别 owner 在那边）——
 *   本文件不重写类别规则，只消费。方向单向：策略层 → 类别层。
 */
import { detectFromFileName } from "./business/dxf/name-category.js";

/** 排布策略。`directed` = 标的原算法（按连线分层）；其余是补充的整齐排布 */
export type OrganizeStrategy = "directed" | "horizontal" | "vertical" | "grid" | "byCategory";

/** 策略参数（默认值全部取自源项目） */
export type OrganizeOptions = {
    /** 横向间距，默认 120 */
    horizontalGap?: number;
    /** 纵向间距，默认 80 */
    verticalGap?: number;
    /** 网格列数，默认 ceil(√n) */
    gridColumns?: number;
};

/**
 * 参与排布的卡（只需要几何 + 文件名）。
 * fileName 只给 `byCategory` 用（→ 类别）；其余策略不读它。
 * 由 cardProjections.toOrganizeCard 从 params.business.attachment.fileName 搬运进来。
 */
export type ArrangeCard = { id: string; x: number; y: number; w: number; h: number; fileName?: string };

/**
 * 点击循环顺序（UI 每点一次换一种）。
 * 顺序把标的原算法放第一位：第一次点 = 与以前完全一样，用户不用怕点坏。
 * byCategory 放最后（新增，用户 2026-11-20：图片多时按材料类别竖向聚拢）。
 */
export const STRATEGY_CYCLE: readonly OrganizeStrategy[] = ["directed", "horizontal", "vertical", "grid", "byCategory"];

/** 策略的中文名（按钮/提示用） */
export const STRATEGY_LABEL: Record<OrganizeStrategy, string> = {
    directed: "按连线分层",
    horizontal: "水平一排",
    vertical: "纵向一列",
    grid: "网格排列",
    byCategory: "按类别聚拢",
};

/** 认不出类别的卡归到这一列，且永远排在最后（用户口径：不丢任何卡）*/
const UNCATEGORIZED = "未分类";

/**
 * 按类别聚拢时的"空道"尺寸 = 一张核对表的默认尺寸。
 *
 * ★ 2026-11-20 用户口径：「每个类别排成一列，不同列类别中间隔一个核对表空间，
 *   高度也要放下一个核对表」—— 目的是每张图右边正好摆得下它的核对表、
 *   上下两张图之间也留得出核对表高度，列与列彻底分开（不再是挤在一起的网格）。
 *
 * owner 是 tableNodes.tsx 的核对表 defaultSize { width: 1000, height: 560 }
 *   （recognition.ts 建核对表也用同一尺寸）。这里取同值，改那边须同步这边。
 */
const REVIEW_SLOT_W = 1000;
const REVIEW_SLOT_H = 560;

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

    /*
     * ── 按类别聚拢（用户 2026-11-20：图片多就乱，按材料类别竖向成列归拢）──
     *   · 每个类别 = 一**列**；列内按原始 y 从上往下排（竖向，用户明确要竖向）
     *   · 列与列之间按该列第一张卡的**原始 x** 从左往右排 —— 保持用户原有的左右顺序，
     *     不让整理把"本来在左边的类别"随机甩到右边
     *   · 认不出类别的卡归「未分类」，且**永远排最后一列**（用户口径：不丢任何卡）
     *   · 类别判断只用 name-category 的 detectFromFileName（唯一 owner），这里不重写规则
     */
    if (strategy === "byCategory") {
        const groups = new Map<string, ArrangeCard[]>();
        for (const c of cards) {
            const cat = detectFromFileName(c.fileName ?? "").category || UNCATEGORIZED;
            const bucket = groups.get(cat);
            if (bucket) bucket.push(c);
            else groups.set(cat, [c]);
        }
        /* 列顺序：未分类垫底；其余按"该列最小原始 x"从左往右 */
        const orderedCats = [...groups.keys()].sort((a, b) => {
            if (a === UNCATEGORIZED) return 1;
            if (b === UNCATEGORIZED) return -1;
            const ax = Math.min(...(groups.get(a) as ArrangeCard[]).map((c) => c.x));
            const bx = Math.min(...(groups.get(b) as ArrangeCard[]).map((c) => c.x));
            return ax - bx || a.localeCompare(b);
        });
        let x = minX;
        for (const cat of orderedCats) {
            const members = groups.get(cat) as ArrangeCard[];
            /* 列内竖向：图与图之间空一张核对表的高（用户：高度也要放下一个核对表）*/
            const colW = Math.max(...members.map((c) => c.w));
            let yy = minY;
            for (const c of [...members].sort(byYOrder)) {
                result.set(c.id, { x, y: yy });
                yy += c.h + REVIEW_SLOT_H;
            }
            /* 列与列之间：空一张核对表的宽（用户：不同列类别中间隔一个核对表空间）*/
            x += colW + REVIEW_SLOT_W;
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
