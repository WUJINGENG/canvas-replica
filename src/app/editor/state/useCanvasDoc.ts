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
import type { CanvasGraph } from "./canvasDocContract";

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

export function useCanvasDoc(initial?: CanvasGraph | null): CanvasDocState {
    /**
     * 初始节点/连线来自**后端加载的文档**（`initial`），没有则退回 DEMO。
     *
     * 为什么用 useState 初始值而不是 useEffect 同步：
     *   切换画布时由调用方给 `<EditorShell key={canvasId}>` —— key 变 → 组件重挂载
     *   → 初始值天然是新的。用 effect 同步会多一帧"旧画布闪现"，且容易和撤销栈打架。
     *
     * `initial` 为 undefined = 没有画布上下文（调试 / 纯前端演示）→ 用 DEMO 垫着；
     * `initial` 是空图（cards: []）= 真的新建画布 → 必须是空的（不能垫 DEMO）。
     */
    const [nodes, setNodes] = useState<NodeModel[]>(() =>
        initial ? initial.cards.slice() : DEMO_NODES.slice(),
    );
    const [connections, setConnections] = useState<ConnectionModel[]>(() =>
        initial ? initial.connections.slice() : DEMO_CONNECTIONS.slice(),
    );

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

    /* ⚠ 临时诊断出口（测完删）：让外部能看到"内存里到底有几条线" */
    if (typeof window !== "undefined") {
        (window as unknown as { __canvasState?: unknown }).__canvasState = {
            nodes,
            connections,
            nodeCount: nodes.length,
            connCount: connections.length,
            conns: connections.map((c) => ({ from: c.from, to: c.to, fromPort: c.fromPort, toPort: c.toPort })),
        };
    }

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
