/**
 * render.ts —— 轮廓的**只读渲染数据**（纯函数，无 React）
 *
 * 【为什么单独一层】
 *   卡片（第 6 步）与全屏编辑器（第 7 步）都要把轮廓变成 SVG 路径。
 *   如果把"取哪份几何、怎么闭合、怎么填孔"写在组件里，两处必然各写一遍并逐渐漂移。
 *   这里只回答纯数据问题：一条轮廓的 d 是什么、要不要填充、描边多宽。
 *
 * 【渲染后端的选择（与源项目不同，如实登记）】
 *   源项目 contour-canvas.tsx 用 canvas 2D（getContext("2d")）。
 *   本项目这里用 **SVG**，理由：
 *     · 本工程既有惯例就是 SVG 画矢量几何（DXF 卡 DxfVectorCanvas 用 path d，连线也用 SVG）；
 *     · SVG 天然支持 fillRule="evenodd"（把孔挖掉）与逐条命中测试（点哪条选中哪条），
 *       用 canvas 则要自己写多边形命中矩阵 —— 那是多出来的代码，不是多出来的能力。
 *   偏离的只有"画笔"，几何数据与填充规则完全一致（都读 _pathContent + evenodd）。
 */
import { buildPathContent, type ContourData } from "./algo/contourPipeline";
import { commandsToPathD } from "./algo/pathModel";
import { contourIsClosed } from "./writeback";

/**
 * 一条轮廓 → SVG `d` 属性。
 *
 * ★ 优先读 `_pathContent`（主数据源，与导出/布尔同一份）——
 *   这也是"画面与导出永远一致"的前提：如果这里改用 points 重建，
 *   一旦两者不一致，屏幕上看到的就不是最终导出的形状。
 * 老数据没有命令流时才用 points 兜底重建（源项目同口径的兜底方向）。
 */
export function contourPathD(contour: Partial<ContourData> | null | undefined): string {
    if (!contour) return "";
    const cmds = (contour as { _pathContent?: unknown })._pathContent;
    if (Array.isArray(cmds) && cmds.length > 0) {
        return commandsToPathD(cmds as never, contourIsClosed(contour as ContourData));
    }
    const points = ((contour as { points?: unknown[] }).points ?? []) as never[];
    if (points.length < 2) return "";
    const holes = ((contour as { holes?: unknown[][] }).holes ?? []) as never[][];
    return commandsToPathD(buildPathContent(points, holes, true), true);
}

/** 一条轮廓的描边色（没有就用调色板首色，不返回空——空描边等于看不见） */
export function contourStroke(contour: Partial<ContourData> | null | undefined, fallback = ""): string {
    const color = String((contour as { color?: unknown })?.color ?? "");
    return color || fallback;
}

/**
 * 轮廓默认线色 —— **令牌**（用户 2026-11-08：「颜色对齐我们令牌」）。
 * 用 var() 而不是写死 hex：改令牌一处，所有默认轮廓跟着变。
 * ⚠ 必须通过 style 设置（SVG 的 stroke 属性不支持 var()，只有 CSS 支持）。
 */
export const CONTOUR_DEFAULT_STROKE = "var(--accent)";

/**
 * 部件面板的描边/填充色板 —— 只给**令牌色**，不再给彩虹表。
 * 用户口径：「不要搞花里胡哨的」。空串 = 默认（令牌 accent）。
 */
export const CONTOUR_COLOR_TOKENS: { token: string; label: string }[] = [
    { token: "", label: "默认" },
    { token: "var(--accent)", label: "强调" },
    { token: "var(--ink)", label: "墨" },
    { token: "var(--warn)", label: "警示" },
    { token: "var(--danger)", label: "危险" },
];

/**
 * 填充色。
 * 源项目口径：`fillColor` 缺省 = 不填充（"transparent" 走 none 变体）。
 *
 * ★ 2026-11-08 用户口径：「提取轮廓应该是路径，也就是 SVG 线，不应该是像素」
 *   所以**默认不填充**（fill=none），轮廓就是一条线；
 *   只有用户**显式选了填充色**才填（fillColor 非空且非 transparent）。
 *   选中态不再靠填淡色区分 —— 改由描边加粗区分（见 contourStrokeWidth：0.75 → 1.5）。
 *   理由：填色会让轮廓看起来像"像素块/色块"，而这一列要表达的是"零件的边"。
 */
export function contourFill(contour: Partial<ContourData> | null | undefined, _selected: boolean): string {
    const fill = String((contour as { fillColor?: unknown })?.fillColor ?? "");
    if (fill && fill !== "transparent") return fill;
    return "none";
}

/**
 * 描边屏幕上的一像素宽（`vectorEffect="non-scaling-stroke"` 配合）。
 *
 * 为什么不用数据里的 strokeWidth：那是**图像像素**单位的真实宽度（用于"描边转轮廓"），
 * 直接画在缩放过的预览里会随缩放变粗变细，看不清。预览要的是"看得见边界"，
 * 所以固定屏幕宽度；真实宽度只影响导出几何，不影响这里。
 */
export function contourStrokeWidth(
    contour: Partial<ContourData> | null | undefined,
    selected: boolean,
    imageWidth = 0,
): number {
    const hidden = (contour as { visible?: unknown })?.visible === false;
    if (hidden) return 0;
    /**
     * 细线口径（用户 2026-11-08：「目前轮廓线太粗，要很细的那种」）。
     * 原来是 1.2 / 2.4，在放大后的预览里像马克笔描边，看不出零件的边。
     * 现在改成发丝级：常态 0.75px、选中 1.5px（屏幕像素，配合 non-scaling-stroke 不随缩放变粗）。
     * 保留"选中比常态粗一倍"的对比 —— 否则选中态在细线下一眼看不出来。
     */
    /**
     * 用户 2026-11-08：「就普通的 SVG 那种细线即可」。
     * 屏幕像素（配 non-scaling-stroke 不随缩放变粗）：常态 1px、选中 1.5px。
     * 之前是 0.75 / 1.5 —— 0.75 在部分缩放下会被舍入成 1~2px 且不均匀，直接用 1 更稳。
     */
    const baseW = contourBaseWidth(imageWidth);
    const w = baseW * CONTOUR_LINE.widthFactor;
    return selected ? w * 1.5 : w;
}

/** 该不该画（visible:false 的不画；但**仍参与选择列表**，源项目同口径） */
export function contourVisible(contour: Partial<ContourData> | null | undefined): boolean {
    return (contour as { visible?: unknown })?.visible !== false;
}
/**
 * 一条轮廓的**缩略图 viewBox**（把这条轮廓自己的包围盒贴合到给定方框里）。
 *
 * 用途：轮廓列表每行左侧画一个小轮廓形状（用户 2026-11-08：「轮廓列表需要显示轮廓」）。
 * 用轮廓自身的包围盒而不是整张底图，否则小零件在整图坐标系里只剩一个点。
 * 退化（点数 < 1 或宽高为 0）返回 null —— 调用方退回画色点，不猜。
 */
export function contourThumbViewBox(contour: Partial<ContourData> | null | undefined): string | null {
    const points = (contour?.points ?? []) as { x?: number; y?: number }[];
    if (!points.length) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const point of points) {
        const x = Number(point?.x);
        const y = Number(point?.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
    // 留 6% 内边距，形状别贴边（否则细长件的边会被裁掉）
    const pad = Math.max(w, h) * 0.06;
    return `${round2(minX - pad)} ${round2(minY - pad)} ${round2(w + pad * 2)} ${round2(h + pad * 2)}`;
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}
/**
 * 选中轮廓的**外接矩形**（照源项目 contour-canvas.tsx L447-486 的逻辑，纯几何）。
 *
 * 源项目用 canvas 2d 画：按 `angle` 旋转四角、虚线、中心点、以及「外接矩形」文字。
 * 这里只算几何（四角 + 中心 + 文字位置），画由预览组件做 —— 纯函数才能被断言。
 *
 * @returns null = 没有 rect（老数据 / 退化），调用方不画（不猜矩形）
 */
export type BoundingBoxGeom = {
    corners: { x: number; y: number }[];
    cx: number;
    cy: number;
    /** 文字竖直位置：源项目口径「远离画布中线」——cy 在下半部就往上偏 */
    textY: number;
};

export function contourBoundingBox(
    contour: Partial<ContourData> | null | undefined,
    imageHeight: number,
): BoundingBoxGeom | null {
    const rect = (contour as { rect?: { cx?: number; cy?: number; width?: number; height?: number; angle?: number } | null } | null)?.rect;
    const cx = Number(rect?.cx);
    const cy = Number(rect?.cy);
    const w = Number(rect?.width);
    const h = Number(rect?.height);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !(w > 0) || !(h > 0)) return null;
    const deg = Number(rect?.angle);
    const rad = ((Number.isFinite(deg) ? deg : 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const hw = w / 2;
    const hh = h / 2;
    const corners = [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh],
    ].map(([dx, dy]) => ({ x: dx * cos - dy * sin + cx, y: dx * sin + dy * cos + cy }));
    // 源项目：textOffset = cy > imgH/2 ? -20 : +20
    const textY = cy > Number(imageHeight || 0) / 2 ? cy - 20 : cy + 20;
    return { corners, cx, cy, textY };
}

/**
 * 外接矩形的**线型**：实线（用户 2026-11-08 裁定的**有意偏离**源项目）。
 *
 * 源项目画的是虚线（`setLineDash([baseW*3, baseW*3])`），用户看后要求「用实线，不用虚线」。
 * 用户口径优先于源项目口径 —— 这里显式记成常量而不是散在组件里，
 * 是为了让"这是裁定过的偏离"可被断言、可被后人看见（不然下一个人会以为是漏抄）。
 */
export const BOUNDING_BOX_LINE = {
    /** 虚线 —— **源项目原样**（用户 2026-11-08：「外框矩形之前那个不变」） */
    dashed: true,
    /** 线宽系数：baseW × 0.8（源项目 L472 原值，单位图像像素） */
    widthFactor: 0.8,
} as const;

/**
 * 轮廓线（**实线**）＝ 参照外接矩形那条线的粗细，**再细一点**（用户 2026-11-08）。
 *
 * 为什么也用图像单位：矩形是图像单位（源项目口径）。轮廓若用屏幕像素（non-scaling-stroke），
 * 缩放时两者粗细会脱节，"看着像一个量级"就不成立；统一单位后比例恒定。
 *
 * 0.75 / 0.8 = 0.9375 → 比矩形细约 6%，对应「甚至可以比外框矩形的线再细点」。
 */
export const CONTOUR_LINE = {
    /** 实线（轮廓就是零件的边） */
    dashed: false,
    /** 线宽系数：baseW × 0.75（比矩形 0.8 略细） */
    widthFactor: 0.75,
} as const;

/** 外接矩形的绘制参数（源项目 ImageProcessor L1461-1495 的原值） */
export const BOUNDING_BOX_STYLE = {
    /** 线/中心点（oklch(.54 .01 70 / 0.5)） */
    color: "oklch(54% 0.01 70 / 0.5)",
    /** 文字（oklch(.42 .012 60 / 0.7)） */
    textColor: "oklch(42% 0.012 60 / 0.7)",
    /** 文字内容（源项目 i18n business.contourBoundingBox） */
    text: "外接矩形",
} as const;

/** baseW = max(2, 图像宽/500)（源项目 contourBaseWidth；老项目 baseLineWidth 口径） */
export function contourBaseWidth(imageWidth: number): number {
    return Math.max(2, Number(imageWidth || 0) / 500);
}

/**
 * 钢笔网格参考线（用户 2026-12-19：编辑/绘制时要有网格方便画图，间距按图像像素）。
 *
 * 【只画可见范围】视口缩放很大时整张图可能有成千上万条网格线，全画性能会很差——
 *   只算 `visible`（当前 viewBox）范围内、且落在该范围一定余量内的线，随平移/缩放重算。
 * 【主线】每隔 MAJOR_EVERY 条普通线画一条主线（颜色深一点），方便肉眼数格子，
 *   同一能力常见于 Figma / Illustrator 的网格实现。
 *
 * @param visible 当前可见范围（图像像素坐标系，= ContourPreview 的 view，缺省时用整图 0,0,W,H）
 * @param step    网格间距（图像像素），通常取 pen.gridStep（与吸附用的同一个数）
 */
export type GridLines = {
    /** 竖线：每条的 x 坐标 + 是否为主线 */
    vertical: { x: number; major: boolean }[];
    /** 横线：每条的 y 坐标 + 是否为主线 */
    horizontal: { y: number; major: boolean }[];
};

const GRID_MAJOR_EVERY = 5;

export function gridLinesOf(
    visible: { x: number; y: number; w: number; h: number },
    step: number,
): GridLines {
    if (!(step > 0) || !(visible.w > 0) || !(visible.h > 0)) return { vertical: [], horizontal: [] };
    // 从"可见范围左/上边界往外扩一条网格线"开始，保证边缘贴着视口也有线（不会露出一条没画到的缝）
    const firstCol = Math.floor(visible.x / step) - 1;
    const lastCol = Math.ceil((visible.x + visible.w) / step) + 1;
    const firstRow = Math.floor(visible.y / step) - 1;
    const lastRow = Math.ceil((visible.y + visible.h) / step) + 1;
    // 安全上限：极端情况下（比如 step 算错成极小值）也不生成失控数量的线
    const MAX_LINES = 4000;
    const colCount = Math.min(MAX_LINES, Math.max(0, lastCol - firstCol + 1));
    const rowCount = Math.min(MAX_LINES, Math.max(0, lastRow - firstRow + 1));
    const vertical: { x: number; major: boolean }[] = [];
    for (let i = 0; i < colCount; i++) {
        const col = firstCol + i;
        vertical.push({ x: col * step, major: col % GRID_MAJOR_EVERY === 0 });
    }
    const horizontal: { y: number; major: boolean }[] = [];
    for (let i = 0; i < rowCount; i++) {
        const row = firstRow + i;
        horizontal.push({ y: row * step, major: row % GRID_MAJOR_EVERY === 0 });
    }
    return { vertical, horizontal };
}

/** 网格线样式：浅、细，不与轮廓/外接矩形争视觉焦点 */
export const GRID_STYLE = {
    minor: "oklch(85% 0.004 70 / 0.5)",
    major: "oklch(78% 0.006 70 / 0.6)",
} as const;
