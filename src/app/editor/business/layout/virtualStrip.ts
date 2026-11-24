/**
 * 排版 · 虚拟条带换算（= 源项目 `solver.worker.ts:212-260` 的 `buildVirtualStrip`）
 *
 * ══════════ 这一层做什么（数据层，不是画布）══════════
 *   后端有两种坐标口径：
 *     · 条带模式：坐标已是"条带绝对坐标"（x 沿总长）
 *     · 板材模式：坐标是"每张板内局部坐标"
 *   统一成**一种**：把多张板沿 **X 方向并排**拼成一条"虚拟条带"，
 *   所有零件的坐标都变成"这条虚拟条带上的绝对坐标"。
 *
 * ══════════ 为什么要这一层（源项目原话）══════════
 *   solver.worker.ts:8 ——「漏掉 buildVirtualStrip（多张板没拼成虚拟条带、出了结果画布也画不出来）」
 *   solver.worker.ts:141 ——「绝不能把多张板往"宽度方向"堆叠」
 *   solver.worker.ts:218 ——「**y 不加位移**（证据：官方 refY 不参与零件定位）」
 *
 * ══════════ 输出是 mm 坐标（y 向上），不是画布坐标 ══════════
 *   画布的"世界坐标"（y 取负）由 LayoutStage 算。
 *   这样导出/校验/统计都能直接复用这份 placements。
 */
import type { NestingMode, NestingPlacementOut } from "./types";
import { sheetDisplayOrder } from "./metrics";

/** 画布上两张板之间的视觉间隙（mm）。源项目 solver.worker.ts:52 原文值 */
export const SHEET_GAP_MM = 100;

/** 该板在虚拟条带上的位置（mm，画布据此画板框）*/
export type StripPlate = {
    /** 板序号（0 基）*/
    index: number;
    /** 该板 X 起点（mm）*/
    x: number;
    /** 板宽（沿 x，mm）*/
    w: number;
    /** 板高（沿 y，mm）*/
    h: number;
};


/**
 * 容器轮廓 → SVG path（**照 Workspace.tsx:29-37 逐行**）。
 *
 * 坐标契约（Workspace.tsx:26-27 原文）：零件组是 `translate(x,-y) rotate(-a) scale(1,-1)`，
 *   所以轮廓的 y 要**取负号**，否则轮廓与零件错开一张皮。
 * 点可能上万（实测 7178）→ 按步长抽样，视觉无差别但不拖慢每帧重画。
 */
export function outlinePathOf(points: ReadonlyArray<readonly [number, number]>): string {
    const stride = Math.max(1, Math.floor(points.length / 800));
    let d = "";
    for (let i = 0; i < points.length; i += stride) {
        const q = points[i];
        d += (d ? "L" : "M") + q[0].toFixed(2) + "," + (-q[1]).toFixed(2);
    }
    return d ? d + "Z" : "";
}

/**
 * 容器轮廓规范化：**平移到左下角 (0,0)**（照后端 normalizeToOrigin，sparrowNativeService.js:238-242）。
 *
 * 为什么必须做（这是画布"零件与轮廓整体错开"的根因）：
 *   后端把容器轮廓 normalize 到 minX=0/minY=0 之后才交给引擎，零件坐标就落在这个原点坐标系里。
 *   前端若照原始点串（DXF 里可能是 x=1000..4000）画轮廓，就会跟零件差一个偏移量。
 * 在**导入时**规范化并存库，画布就能直接照点串画（与源项目 Workspace 的简单画法一致）。
 */
export function normalizePolygonToOrigin(
    points: ReadonlyArray<readonly [number, number]>,
): Array<[number, number]> {
    if (!points.length) return [];
    let minX = Infinity;
    let minY = Infinity;
    for (const [x, y] of points) {
        if (Number.isFinite(x) && x < minX) minX = x;
        if (Number.isFinite(y) && y < minY) minY = y;
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return [];
    return points.map(([x, y]) => [x - minX, y - minY] as [number, number]);
}

export type VerticalStrip = {
    /** 统一后的零件坐标（虚拟条带 mm）*/
    placements: NestingPlacementOut[];
    /** 每张板的位置（板材模式 N 个；条带模式 1 个）*/
    plates: StripPlate[];
    /** 整条虚拟条带的宽度（x 方向，mm）*/
    width: number;
    /** 板高（y 方向，mm）*/
    height: number;
    /** 每张板的 X 起点（= 官方 offsets 或兜底 `i*(宽+gap)`）——画布轮廓/标注要用同一套 */
    offsets: number[];
};

/**
 * 把 placements 统一成虚拟条带坐标。
 *
 * @param placements 已归一化的摆放（xMm/yMm 是**后端原样**坐标，缩圈坐标系）
 * @param mode       'strip'=条带绝对坐标 / 'sheets'=每张板内坐标
 * @param plateL     板长（沿 x，mm）= 参数里的"长"
 * @param plateW     材料宽度（沿 y，mm）= 参数里的"宽"
 * @param edge       板边距（mm）—— 后端在缩圈后，前端**两种模式都 +edge** 加回
 * @param sheetCount 板数（至少 1）
 * @param perContainerW 不规则容器：各张容器外接框宽（worker 的 perContainerW，solver.worker.ts:246）
 * @param offsets    官方 X 起点（worker 的 offsets：NestFab refX 归一；sparrow 无 → 走兜底）
 * @param nestOrders 逐板实际出板位次（下标 = 板下标；来自后端 nestStats）→ 兜底摆位按它从左到右排
 */
export function buildVirtualStrip(
    placements: ReadonlyArray<NestingPlacementOut>,
    mode: NestingMode,
    plateL: number,
    plateW: number,
    edge: number,
    sheetCount: number,
    perContainerW?: number[] | null,
    offsets?: number[] | null,
    nestOrders?: ReadonlyArray<number | null | undefined> | null,
): VerticalStrip {
    const L = Math.max(1, plateL);
    const W = Math.max(1, plateW);
    const e = Math.max(0, edge);
    const isSheets = mode === "sheets";

    /* 板数：至少 1，且要覆盖实际用到的板号（否则零件会画到板外）*/
    const usedMaxBin = placements.length ? Math.max(...placements.map((p) => p.bin)) : 0;
    const count = Math.max(1, sheetCount, usedMaxBin + 1);

    /**
     * 每张板的 X 起点。**照 solver.worker.ts:219-221 逐行**：
     *   ① 有官方 offsets（长度对得上）→ 直接用
     *   ② 否则兜底：按**显示顺序**（metrics.sheetDisplayOrder：实际出板顺序，旧结果=原顺序）
     *      逐张累加「该张宽 + gap」（每张皮宽度可以不同 → 用 perContainerW[i]）。
     *      ★ 2026-11-24 由 `i * (该张宽 + gap)` 改为累加：皮宽不同时旧式会让相邻皮重叠/留空，
     *        且与 LayoutStage 轮廓兜底（累加）不是同一套 —— 现在两处同源（轮廓直接用这里的 x）。
     *   ③ 都没有（矩形板材/条带）→ 同一板长 L
     * 条带模式只有 1 个"框"，起点 0。
     */
    const g = SHEET_GAP_MM;
    const srcW = (i: number): number => {
        const w = perContainerW?.[i];
        return Number.isFinite(Number(w)) && Number(w) > 0 ? Number(w) : L;
    };
    const offs: number[] = isSheets
        ? Array.isArray(offsets) && offsets.length === count && offsets.every((v) => Number.isFinite(Number(v)))
            ? offsets.map(Number)
            : (() => {
                  const out = new Array<number>(count).fill(0);
                  let cursor = 0;
                  for (const i of sheetDisplayOrder(nestOrders, count)) {
                      out[i] = cursor;
                      cursor += srcW(i) + g;
                  }
                  return out;
              })()
        : [0];

    const plates: StripPlate[] = isSheets
        ? Array.from({ length: count }, (_, i) => ({ index: i, x: offs[i], w: srcW(i), h: W }))
        : [{ index: 0, x: 0, w: L, h: W }];

    /* 零件坐标（照 solver.worker.ts:222-240）：
         板材模式：x = 板内 x + 本板 X 起点 + edge；y = 板内 y + edge（**y 不加板位移**）
         条带模式：x = 条带 x + edge；            y = 条带 y + edge */
    const out = placements.map((p) => {
        const plateX = isSheets ? offs[Math.min(Math.max(0, p.bin), offs.length - 1)] : 0;
        return {
            ...p,
            xMm: p.xMm + plateX + e,
            yMm: p.yMm + e,
        };
    });

    /* 整条宽度：覆盖**实际摆到的最右边界**（solver.worker.ts:247-249 同口径）：
         板材 = max(offs[i] + 该张宽)；条带 = 材料长度（框宽，用户填的"长"）*/
    const width = isSheets
        ? Math.max(1, ...plates.map((p) => p.x + p.w), (count - 1) * (L + g) + L)
        : L;

    return { placements: out, plates, width, height: W, offsets: offs };
}

/**
 * 每张板的"已排长度"（**画布可视口径** = 板内零件最右缘，含 edge）。
 *
 * 输入是 buildVirtualStrip **之后**的坐标：
 *   板材模式 xMm = 板内 x + plate.x + edge → xMm − plate.x = 板内 + edge ✓
 *   （与 solver.worker.ts:563 `usedMm = 板内已排 + EDGE` 同口径）
 * 条带模式只有 1 个框（plate.x=0），返回 [条带上最右缘]；
 *   ⚠ 源项目条带虚线画在 usedLengthMm（后端 strip_width 原值，useSolver.ts:21），
 *     零件右缘会比它多一个 edge —— 这是源项目的既有行为，照抄不"修"。
 * @returns 每板一个数（mm，保留 2 位）
 */
export function platesUsedMm(
    placements: ReadonlyArray<{ xMm: number; bin: number }>,
    plates: ReadonlyArray<{ index: number; x: number }>,
): number[] {
    const out = plates.map(() => 0);
    for (const p of placements) {
        const i = Math.min(Math.max(0, p.bin), plates.length - 1);
        const right = p.xMm - plates[i].x;
        if (right > out[i]) out[i] = right;
    }
    return out.map((v) => Math.round(v * 100) / 100);
}

/**
 * 画布视口（纯函数，**可断言** —— 用来证明"框不会歪"）。
 *
 * 不变量：
 *   ① 框的宽高**恒等于板尺寸**（板就是板，不因零件溢出而变）
 *   ② 视口等比包含"框 ∪ 内容"的并集 → 框在屏幕上一定是正矩形
 *      （SVG 的 <rect> 本身不可能歪；看起来歪只可能是留白不对称造成的错觉）
 *   ③ 顶部/底部留白**对称**（顶部放 2 行文字，底部给同量级呼吸）
 *
 * @param plateW   板总宽（N 张并排后，mm）
 * @param plateH   板高（mm）
 * @param contentW 内容外接宽（含溢出，mm）
 * @param contentH 内容外接高（含溢出，mm）
 * @param pad      四周留白（mm）
 * @param textH    顶部文字区高度（mm）
 */
export function viewportOf(
    plateW: number,
    plateH: number,
    contentW: number,
    contentH: number,
    pad: number,
    textH: number,
): { x: number; y: number; w: number; h: number; plateW: number; plateH: number } {
    const maxW = Math.max(1, plateW, contentW);
    const maxH = Math.max(1, plateH, contentH);
    return {
        /* 左侧从 0 退 pad；y 从内容最高点再往上 文字区 + pad */
        x: -pad,
        y: -maxH - textH - pad,
        w: maxW + pad * 2,
        h: maxH + textH + pad + pad,
        plateW: Math.max(1, plateW),
        plateH: Math.max(1, plateH),
    };
}
