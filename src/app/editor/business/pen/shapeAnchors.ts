/**
 * shapeAnchors.ts —— 把「形状」变成「锚点」（层 L1，纯函数）
 *
 * 【为什么形状要产出锚点，而不是复用 shapes.ts 的 path 字符串】
 *   `ContourData._pathContent` 只支持 move-to / line-to / curve-to（三次贝塞尔）。
 *   而 shapes.ts 里：
 *     · `roundedRectPathD` 用 `Q`（**二次**贝塞尔）
 *     · `arcPathD` 用弧（A 命令）
 *   两者都表达不成我们的命令模型（除非新增 Q/A 分支，那会牵动 pathModel 与渲染）。
 *
 *   所以改成**形状直接产出锚点**，再走已有的 `anchorsToCommands`：
 *     · 矩形 / 三角形 / 多边形 / 星形 / 线：本来就是顶点，直接用
 *     · 椭圆：4 个锚点 + KAPPA 控制柄 —— **精确**，不是近似
 *   这样形状与钢笔走**同一条落库路径**（commitPenContour），不需要第二套。
 *
 * 【范围】
 *   对齐研森形状表的 **5 种**（rect / ellipse / triangle / star / line）：
 *   矩形/三角形/星形本来就是顶点；椭圆用 4 锚点 + KAPPA 精确表达。
 *   气泡与左右箭头需要弧线，暂不做（它们要 Q/A 支撑，属后续）。
 *
 * 【坐标】
 *   入参 rect 是**图像像素绝对坐标**（与 ContourData.points 同一空间），
 *   产出的锚点也是绝对坐标。不做任何局部/世界换算 —— 那是调用方的事。
 */
import { KAPPA, type Anchor } from "./geometry";
import { polygonVertices, starVertices } from "./shapes";

/**
 * 一期的形状种类 —— **完全对齐研森的形状表**。
 * 源码：board.js L28368-28394 `export const e9 = [...]`，只有这 5 种：
 *   rect(矩形) / ellipse(圆形) / triangle(三角形) / star(星形) / line(直线)
 *
 * ★我第一版自作主张加过 polygon（五边形）并平铺成 7 个文字按钮，
 *   用户指出"不要平铺，和研森做法一样" —— 已按源码收敛为 5 种。
 *   （shapes.ts 里 polygon 的几何仍在，那是源码的几何能力，不等于 UI 入口。）
 */
export const SHAPE_ANCHOR_TYPES = ["rect", "ellipse", "triangle", "star", "line"] as const;
export type ShapeAnchorType = (typeof SHAPE_ANCHOR_TYPES)[number];

/**
 * 形状选项表（类型 + 名称）—— 名称照源码原文：
 *   L28371 "矩形" / L28376 "圆形" / L28381 "三角形" / L28386 "星形" / L28391 "直线"
 * ★注意 ellipse 的中文是"**圆形**"（源码就这么写的），不是"椭圆"。
 * 图标不在这里（渲染层的事），见 shared/penShapeIcons.ts。
 */
export const SHAPE_OPTIONS: { type: ShapeAnchorType; label: string }[] = [
    { type: "rect", label: "矩形" },
    { type: "ellipse", label: "圆形" },
    { type: "triangle", label: "三角形" },
    { type: "star", label: "星形" },
    { type: "line", label: "直线" },
];

/** 拖拽出来的矩形（图像像素绝对坐标）*/
export type ShapeRect = { x: number; y: number; width: number; height: number };

export type ShapeAnchorOptions = {
    /** polygon / star / triangle 的边数（triangle 固定 3，忽略此项）*/
    sides?: number;
    /** star 内径比（源码默认 0.45，见 buildShapeSnapshot L417）*/
    starInnerRatio?: number;
};

/** 该形状是否闭合（line 不闭合）*/
export function shapeIsClosed(type: ShapeAnchorType): boolean {
    return type !== "line";
}

/**
 * 形状 → 锚点。
 *
 * @param type 形状种类
 * @param rect 绝对坐标矩形（宽高可为负 —— 拖拽方向不同，这里会先规范化）
 * @param opts 边数/内径比
 */
export function shapeAnchors(type: ShapeAnchorType, rect: ShapeRect, opts: ShapeAnchorOptions = {}): Anchor[] {
    /* 拖拽可能从右下往左上，宽高会是负数 —— 先规范化成正的矩形 */
    const x = rect.width < 0 ? rect.x + rect.width : rect.x;
    const y = rect.height < 0 ? rect.y + rect.height : rect.y;
    const w = Math.abs(rect.width);
    const h = Math.abs(rect.height);

    switch (type) {
        case "line":
            /* 线：左上 → 右下（源项目线形状就是两点，不闭合）*/
            return [
                { x, y },
                { x: x + w, y: y + h },
            ];

        case "rect":
            /* 矩形：4 个尖角锚点，顺时针 */
            return [
                { x, y },
                { x: x + w, y },
                { x: x + w, y: y + h },
                { x, y: y + h },
            ];

        case "ellipse": {
            /* 椭圆：4 个锚点 + KAPPA 控制柄（**精确**表达四段圆弧的三次近似）*/
            const rx = w / 2;
            const ry = h / 2;
            const cx = x + rx;
            const cy = y + ry;
            const kx = KAPPA * rx;
            const ky = KAPPA * ry;
            /* 从上顶点开始顺时针：上 → 右 → 下 → 左 */
            return [
                { x: cx, y, cpIn: { x: -kx, y: 0 }, cpOut: { x: kx, y: 0 } },
                { x: cx + rx, y: cy, cpIn: { x: 0, y: -ky }, cpOut: { x: 0, y: ky } },
                { x: cx, y: y + h, cpIn: { x: kx, y: 0 }, cpOut: { x: -kx, y: 0 } },
                { x, y: cy, cpIn: { x: 0, y: ky }, cpOut: { x: 0, y: -ky } },
            ];
        }

        case "triangle":
            /* 三角形：复用既有顶点函数（源码 O0 L29432），它给出 0..w / 0..h 内的顶点 */
            return polygonVertices(w, h, 3).map((p) => ({ x: x + p.x, y: y + p.y }));

        case "star": {
            const points = Math.max(3, Math.round(opts.sides ?? 5));
            const ratio = Math.max(0.01, Math.min(0.99, opts.starInnerRatio ?? 0.45));
            return starVertices(w, h, points, ratio).map((p) => ({ x: x + p.x, y: y + p.y }));
        }

        default:
            return [];
    }
}

/**
 * 拖拽起点/终点 → 规范化矩形。
 * 与 `shapeAnchors` 里的规范化保持一致（两处用同一个算法）。
 */
export function rectFromDrag(start: { x: number; y: number }, end: { x: number; y: number }): ShapeRect {
    return {
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        width: Math.abs(end.x - start.x),
        height: Math.abs(end.y - start.y),
    };
}

/**
 * 拖得太小 → 视为"点一下"，给默认尺寸。
 * 源码：L182462 `getDefaultShapeSize(shapeType)`（点一下不拖也要出形状）
 *
 * 默认值照源码量级（宽 > 高，方形状 120×90 一类），
 * 以**点击点为中心**展开，不是以左上角 —— 否则点哪儿形状都往右下跑。
 */
export const MIN_DRAG_PX = 4;

export function defaultShapeSize(type: ShapeAnchorType): { width: number; height: number } {
    switch (type) {
        case "line":
            return { width: 120, height: 0 };
        case "ellipse":
        case "rect":
            return { width: 120, height: 90 };
        case "triangle":
            return { width: 110, height: 96 };
        case "star":
            return { width: 110, height: 104 };
        default:
            return { width: 120, height: 90 };
    }
}

/**
 * 一次拖拽 → 最终矩形（含"太小就按默认尺寸并以点击点为中心"的兜底）。
 *
 * @param unitPerScreenPx 1 屏幕像素 = 多少图像单位（用于判定"太小"）
 */
export function resolveDragRect(
    type: ShapeAnchorType,
    start: { x: number; y: number },
    end: { x: number; y: number },
    unitPerScreenPx = 1,
    sizePx?: { width: number; height: number } | null,
): ShapeRect {
    const min = MIN_DRAG_PX * unitPerScreenPx;
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    if (w < min && h < min) {
        /* 点一下：以点击点为中心展开默认尺寸 */
        const d = sizePx && sizePx.width > 0 && sizePx.height >= 0 ? sizePx : defaultShapeSize(type);
        return { x: start.x - d.width / 2, y: start.y - d.height / 2, width: d.width, height: d.height };
    }
    return rectFromDrag(start, end);
}
