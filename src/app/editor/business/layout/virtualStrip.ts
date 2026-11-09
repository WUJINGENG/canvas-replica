/**
 * 排版画布 · 布局换算（**纯函数，可断言**）
 *
 * ══════════ 这个文件存在的理由 ══════════
 *   后端有两种坐标口径（条带绝对 / 板材板内），如果让画布组件分别处理，
 *   就会出现"两种模式两套 if/else"——改一种必漏另一种（这就是上一版画错的根源）。
 *
 *   源项目（studio/src/workers/solver.worker.ts）的做法是：**先归一成一条"虚拟条带"**，
 *   画布只认一种坐标系。本文件照抄这个架构。
 *
 * ══════════ 源项目依据（逐条可核）══════════
 *   · buildVirtualStrip（L212-260）：板材模式把每张板沿 **X** 并排拼成一条
 *       L229 「x = 本张容器在画布上的起点 + 段内偏移（+EDGE_SPACING_MM 把缩圈的可用区坐标加回整板坐标系）」
 *       L218 「**y 不加位移**（证据：官方 refY 不参与零件定位）」
 *   · offsetSolution（L263-285）：条带模式只把 x/y 都 + edge
 *   · L50-52 常量：MATERIAL_LENGTH_MM=2440、EDGE_SPACING_MM、SHEET_GAP_MM=100
 *       SHEET_GAP_MM 是「画布上两张板之间的**视觉间隙**（只为一眼分清是两张板，不进后端求解）」
 *
 * ══════════ 两种模式的本质差异 ══════════
 *   strip （条带）：一条**连续**材料，后端按 binLength 切成若干"张"（虚拟的，没有间隙）
 *                   件的 x 已经是条带绝对坐标（沿总长），只需 +edge
 *   sheets（板材）：真正**独立**的板，板与板之间有视觉间隙
 *                   件的 x/y 是板内坐标，要 + 本板 X 起点，再 +edge
 */
import type { NestingMode, NestingPlacementOut } from "./types";

/** 画布上两张板之间的视觉间隙（mm）。源项目 solver.worker.ts:52 原文值 */
export const SHEET_GAP_MM = 100;

/** 一张板在虚拟条带上的位置 */
export type StripPlate = {
    /** 板序号（0 基；显示时 +1）*/
    index: number;
    /** 该板在条带上的 X 起点（mm）*/
    x: number;
    /** 板宽 = binLength（x 方向，mm）*/
    w: number;
    /** 板高 = binWidth（y 方向，mm）*/
    h: number;
};

/** 一件零件在虚拟条带上的位置 */
export type StripItem = {
    rid: string;
    copyIndex: number;
    /** 条带坐标（已含板位移与 edge，mm）*/
    x: number;
    y: number;
    /** 角度（**度**）*/
    angle: number;
};

/** 虚拟条带：画布唯一需要的形态 */
export type VirtualStrip = {
    /** 总长（x 方向，mm）*/
    stripWidth: number;
    /** 板宽（y 方向，mm）*/
    stripHeight: number;
    /** 每张板的位置（画布据此画边界虚线）*/
    plates: StripPlate[];
    /** 全部零件（条带坐标）*/
    items: StripItem[];
};

/**
 * 把归一化后的 placements 换算成虚拟条带。
 *
 * @param placements 已归一化的摆放（x/y 是**后端原样**坐标）
 * @param mode       'strip' = 条带绝对坐标；'sheets' = 每张板内坐标
 * @param binLength  板长 = 板宽方向（x），mm
 * @param binWidth   材料宽度 = 板高方向（y），mm
 * @param edge       板边距（mm）；后端在 strip_height 里预先扣掉了 2*edge，这里加回
 * @param sheetCount 板数（至少 1）
 */
export function buildVirtualStrip(
    placements: ReadonlyArray<NestingPlacementOut>,
    mode: NestingMode,
    binLength: number,
    binWidth: number,
    edge: number,
    sheetCount: number,
): VirtualStrip {
    const plateW = Math.max(1, binLength); /* 板宽（x）*/
    const plateH = Math.max(1, binWidth); /* 板高（y）*/
    const e = Math.max(0, edge);
    const isSheets = mode === "sheets";

    /* 板数：至少 1，且要覆盖实际用到的板号 */
    const usedMaxBin = placements.length ? Math.max(...placements.map((p) => p.bin)) : 0;
    const count = Math.max(1, sheetCount, usedMaxBin + 1);

    /* ── 每张板的 X 起点 ──
       sheets 模式：板与板之间有视觉间隙（源项目 SHEET_GAP_MM）
       strip 模式：板是**连续切分**的，没有间隙 → 起点 = i * plateW */
    const plates: StripPlate[] = Array.from({ length: count }, (_, i) => ({
        index: i,
        x: isSheets ? i * (plateW + SHEET_GAP_MM) : i * plateW,
        w: plateW,
        h: plateH,
    }));

    /* ── 零件坐标 ──
       strip  : 后端 x 已是条带绝对坐标 → x + edge，y + edge
       sheets : 后端 x/y 是板内坐标 → x + 本板起点 + edge，y + edge
       （照源项目：L229 x 加偏移、L232 y 只加 edge；L218「y 不加位移」）*/
    const items: StripItem[] = placements.map((p) => {
        const plate = plates[Math.min(Math.max(0, p.bin), plates.length - 1)];
        return {
            rid: p.rid,
            copyIndex: p.copyIndex,
            x: isSheets ? p.x + plate.x + e : p.x + e,
            y: p.y + e,
            angle: p.angle,
        };
    });

    /* ── 总长：必须是"板覆盖范围"与"零件最右边界"的较大者 ──
       照源项目 L246-250（要覆盖实际摆到的右边界，否则导出会报"边界超出"）*/
    const platesRight = count * plateW + (isSheets ? (count - 1) * SHEET_GAP_MM : 0);
    const itemsRight = items.length ? Math.max(...items.map((it) => it.x)) : 0;
    const stripWidth = Math.max(platesRight, itemsRight) + e;

    /* 总高同理（正常不会超，留兜底）*/
    const itemsTop = items.length ? Math.max(...items.map((it) => it.y)) : 0;
    const stripHeight = Math.max(plateH + 2 * e, itemsTop + e);

    return { stripWidth, stripHeight, plates, items };
}

/* ══════════════ 小工具（画布与断言共用）══════════════ */

/** 条带包围盒（画布 fit 用）*/
export function stripBounds(strip: VirtualStrip): { w: number; h: number } {
    return { w: Math.max(1, strip.stripWidth), h: Math.max(1, strip.stripHeight) };
}
