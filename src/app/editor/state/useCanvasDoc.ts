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
import { useState, type Dispatch, type SetStateAction } from "react";
import type { NodeModel } from "../nodes/nodeModel";
import { DEMO_NODES } from "../nodes/demoNodes";
import { DEMO_CONNECTIONS, type ConnectionModel } from "../nodes/demoConnections";

/**
 * useCanvasDoc 的返回值类型。
 * 【为什么要导出】Agent 面板与 EditorStage 是兄弟节点，画布状态从这里提升到 EditorShell，
 * 两边都要引这个类型（props 传递），所以必须导出而不是各自推导。
 */
export type CanvasDocState = {
    nodes: NodeModel[];
    setNodes: Dispatch<SetStateAction<NodeModel[]>>;
    /**
     * 连线集合（源码 C.value.connections）。
     *
     * 【为什么放在文档层而不是视图层】连线是**文档数据**，不是 UI 状态：
     *   ① 撤销/重做要连它一起快照（源码 takeSnapshot = cards + connections）
     *   ② 业务语义挂在它上面 —— 连线 = 解析开关（连上才解析、删线数据消失）
     *   ③ Agent 面板与 EditorStage 是兄弟，上传时要**一次性建「卡 + 卡 + 连线」三件套**，
     *      连线不在文档层，面板就写不进去（实测踩过：自动连线只能做成视图层每帧补，
     *      结果用户删不掉线）。
     */
    connections: ConnectionModel[];
    setConnections: Dispatch<SetStateAction<ConnectionModel[]>>;
    selection: string[];
    setSelection: Dispatch<SetStateAction<string[]>>;
    measured: Record<string, number>;
    setMeasured: Dispatch<SetStateAction<Record<string, number>>>;
    removeCards: (ids: string[]) => void;
};

export function useCanvasDoc(): CanvasDocState {    /** 卡片集合（源码 C.value.cards）：拖卡改 x/y、落卡追加都在这里 */
    const [nodes, setNodes] = useState<NodeModel[]>(() => DEMO_NODES.slice());
    const [connections, setConnections] = useState<ConnectionModel[]>(() => DEMO_CONNECTIONS.slice());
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
        connections,
        setConnections,
        selection,
        setSelection,
        measured,
        setMeasured,
        removeCards,
    };
}
