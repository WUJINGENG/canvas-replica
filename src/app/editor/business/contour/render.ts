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
export function contourStroke(contour: Partial<ContourData> | null | undefined, fallback: string): string {
    const color = String((contour as { color?: unknown })?.color ?? "");
    return color || fallback;
}

/**
 * 填充色。
 * 源项目口径：`fillColor` 缺省 = 不填充（"transparent" 走 none 变体）。
 * **但选中时给一层淡填充** —— 否则一堆同色描边的轮廓叠在一起，用户看不出点了哪条。
 */
export function contourFill(contour: Partial<ContourData> | null | undefined, selected: boolean): string {
    const fill = String((contour as { fillColor?: unknown })?.fillColor ?? "");
    if (fill && fill !== "transparent") return fill;
    if (!selected) return "none";
    const color = String((contour as { color?: unknown })?.color ?? "");
    return color ? `${color}22` : "none";
}

/**
 * 描边屏幕上的一像素宽（`vectorEffect="non-scaling-stroke"` 配合）。
 *
 * 为什么不用数据里的 strokeWidth：那是**图像像素**单位的真实宽度（用于"描边转轮廓"），
 * 直接画在缩放过的预览里会随缩放变粗变细，看不清。预览要的是"看得见边界"，
 * 所以固定屏幕宽度；真实宽度只影响导出几何，不影响这里。
 */
export function contourStrokeWidth(contour: Partial<ContourData> | null | undefined, selected: boolean): number {
    const hidden = (contour as { visible?: unknown })?.visible === false;
    if (hidden) return 0;
    return selected ? 2.4 : 1.2;
}

/** 该不该画（visible:false 的不画；但**仍参与选择列表**，源项目同口径） */
export function contourVisible(contour: Partial<ContourData> | null | undefined): boolean {
    return (contour as { visible?: unknown })?.visible !== false;
}