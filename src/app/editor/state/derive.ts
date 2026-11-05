/**
 * 派生层（Derived）—— 源码里 `L8`（单选那张）、`Ag`（多选包围盒）、`rn`（视觉高）这类**计算值**。
 *
 * 结构规矩：派生值不落 state，只从源状态算；集中在本模块，避免散落在渲染函数里各算一份。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { visualHeightOf } from "../nodes/visualHeight";
import { selectionBounds, type Bounds, type ResizeItem } from "../multiResize";

/** 按 id 取坐标（拖卡基准用） */
export function derivePositions(nodes: NodeModel[]): Record<string, { x: number; y: number }> {
    return Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
}

/** 选中卡的几何（含视觉高）—— 源码 Ag 的输入 */
export function deriveSelectedItems(nodes: NodeModel[], selection: string[], measured: Record<string, number>): ResizeItem[] {
    return nodes
        .filter((n) => selection.includes(n.id))
        .map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: visualHeightOf(n, measured[n.id] ?? null) }));
}

/** 多选包围盒（>=2 张才有）—— 源码 Ag */
export function deriveMultiBounds(items: ResizeItem[]): Bounds | null {
    return selectionBounds(items);
}
