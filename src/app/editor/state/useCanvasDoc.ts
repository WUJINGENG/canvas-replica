/**
 * 画布文档状态（CanvasDoc）—— 源码 `C.value`（卡片/连线）+ `Ve`（选中）+ `Ro`（llm 实测高）。
 *
 * 职责边界（结构规矩：数据层不碰 UI）：
 *   · 只持"文档数据"：卡片数组、选中集合、llm 实测高度
 *   · 只提供纯数据操作：`removeCards(ids)`、`updateNode(id, patch)`、`setMeasured`
 *   · **不**知道菜单、设置面板、工具、放置点等 UI 状态（那些在 useOverlayState / useCanvasToolState）
 *
 * 说明：源码里"删除卡片"的完整逻辑是 `K9`（L56347，76 行），包含取消生成任务、清连线、
 * 转接点重排等；我们模型暂无连线/生成任务，所以这里只做数据层部分，
 * 删除后的 UI 收尾（清图片设置面板）留在视图层的 `deleteCards` 包装里。
 */
import { useState } from "react";
import type { NodeModel } from "../nodes/nodeModel";
import { DEMO_NODES } from "../nodes/demoNodes";

export function useCanvasDoc() {
    /** 卡片集合（源码 C.value.cards）：拖卡改 x/y、落卡追加都在这里 */
    const [nodes, setNodes] = useState<NodeModel[]>(() => DEMO_NODES.slice());
    /** 选中集合（源码 Ve） */
    const [selection, setSelection] = useState<string[]>([]);
    /** llm 实测高度（源码 Ro）：由卡片 ResizeObserver 上报 */
    const [measured, setMeasured] = useState<Record<string, number>>({});

    /** 纯数据层删除：只动 nodes/selection，不碰任何 UI 状态 */
    const removeCards = (ids: string[]) => {
        if (!ids.length) return;
        const idSet = new Set(ids);
        setNodes((prev) => prev.filter((n) => !idSet.has(n.id)));
        setSelection((prev) => prev.filter((id) => !idSet.has(id)));
    };

    return {
        nodes,
        setNodes,
        selection,
        setSelection,
        measured,
        setMeasured,
        removeCards,
    };
}
