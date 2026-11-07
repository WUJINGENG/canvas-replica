/**
 * placement.ts —— 画布「自动放节点」的**落点规则唯一实现**（纯函数，不碰 React / 不碰 store）。
 *
 * 为什么单独一个文件（对应源项目 lib/canvas/node-placement.ts）：
 *   "和已有节点重叠就往下让"这条规则，只要有两处各写一遍，步长/边界/有没有循环上限
 *   就会慢慢分叉 —— 源项目就是因为散在 4 个地方，改一处漏三处。
 *
 * 几何约定（我们项目只有一套，别再引入第二套）：
 *   · 节点坐标 x/y 是**左上角**（渲染直接用）
 *   · 本文件入参 centerX/centerY 也是**左上角**换算来的位置 —— 保持和 NodeModel 一致，
 *     不做"中心点"再换算一次（源项目那样两套语义是它自己的历史包袱）。
 */
import type { NodeModel } from "../nodes/nodeModel";

/** 上下让位步长（节点高 + 间距） */
export const NODE_VERTICAL_GAP = 24;
/** 业务流横向间距：图片 → 核对表 / 轮廓（与源项目同值） */
export const BUSINESS_FLOW_GAP_X = 96;
/** 往下让位的次数上限：防坐标异常时卡死主线程（宁可叠着，也不卡死画布） */
export const MAX_PLACEMENT_ATTEMPTS = 200;

type Rect = { x: number; y: number; w: number; h: number };

/** 这个矩形是否和画布上任意已有节点相交 */
export function overlapsAnyNode(nodes: readonly Rect[], x: number, y: number, w: number, h: number): boolean {
    return nodes.some((n) => n.x < x + w && n.x + n.w > x && n.y < y + h && n.y + n.h > y);
}

/** 从 startY 开始往下让，直到放得下 w×h；最多让 200 次 */
export function findFreeY(nodes: readonly Rect[], x: number, startY: number, w: number, h: number): number {
    const step = h + NODE_VERTICAL_GAP;
    let y = startY;
    for (let attempt = 0; attempt < MAX_PLACEMENT_ATTEMPTS; attempt += 1) {
        if (!overlapsAnyNode(nodes, x, y, w, h)) return y;
        y += step;
    }
    return y;
}

/**
 * 业务流「右侧一环」的落点：给定上游节点，算出它右边那个节点的**左上角**。
 * 图片 → 核对表、DXF → 核对表 都是这一条规则（右边 + 96，冲突往下让）。
 */
export function placeRightOf(
    input: Rect,
    nodes: readonly Rect[],
    size: { w: number; h: number },
    gap: number = BUSINESS_FLOW_GAP_X,
): { x: number; y: number } {
    const x = input.x + input.w + gap;
    const y = findFreeY(nodes, x, input.y, size.w, size.h);
    return { x, y };
}

/** 核对表标题（唯一命名规则）：`<上游节点标题> 核对表` */
export function reviewTitleFor(upstreamTitle: string | undefined, suffix = "核对表"): string {
    const t = String(upstreamTitle || "").trim();
    return t ? `${t} ${suffix}` : suffix;
}

/** 取画布上全部节点的矩形（供落点计算） */
export function rectsOf(nodes: readonly NodeModel[]): Rect[] {
    return nodes.map((n) => ({ x: n.x, y: n.y, w: n.w ?? 340, h: n.h ?? 240 }));
}