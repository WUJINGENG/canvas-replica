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
import { healGroupBoundsOf } from "../business/groupRules";
import type { NodeModel } from "../nodes/nodeModel";
import { DEMO_NODES } from "../nodes/demoNodes";
import { DEMO_CONNECTIONS, type ConnectionModel } from "../nodes/demoConnections";
import type { CanvasGraph } from "./canvasDocContract";
import type { CanvasNodeLabelCatalog } from "../business/nodeLabels";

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
    /**
     * 文档级标签目录（对标小云雀 doc.nodeLabels）。
     * 和 cards/connections 一样是文档数据：要进存盘（EditorShell graphRef）和撤销快照（EditorStage）。
     * undefined = 只有预设、没有自定义/改过的标签。
     */
    nodeLabels: CanvasNodeLabelCatalog | undefined;
    setNodeLabels: Dispatch<SetStateAction<CanvasNodeLabelCatalog | undefined>>;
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
        /*
         * ★ 2026-11-21 载入自愈（标的 `zA` L50997 / 调用点 L48207）。
         *
         * 标的在拖拽过程中不重算组框，所以历史数据/异常中断会留下
         * 「组框在这儿、成员在那儿」的脏状态；它在**载入时**兜底修一次。
         * 判据只修【完全不相交】，部分重叠算合法中间态（详见 healGroupBoundsOf）。
         *
         * 放在 useState 初始化里：① 只跑一次（挂载时）② 不产生额外渲染帧。
         */
        healGroupBoundsOf(initial ? initial.cards : DEMO_NODES).cards,
    );
    const [connections, setConnections] = useState<ConnectionModel[]>(() =>
        initial ? initial.connections.slice() : DEMO_CONNECTIONS.slice(),
    );

    /** 标签目录（DEMO 无） */
    const [nodeLabels, setNodeLabels] = useState<CanvasNodeLabelCatalog | undefined>(() => initial?.nodeLabels);

    /** 选中集合（源码 Ve） */
    const [selection, setSelection] = useState<string[]>([]);
    /** llm 实测高度（源码 Ro）：由卡片 ResizeObserver 上报 */
    const [measured, setMeasured] = useState<Record<string, number>>({});

    /** 纯数据层删除：只动 nodes/selection，不碰任何 UI 状态 */
    const removeCards = (ids: string[]) => {
        if (!ids.length) return;
        const idSet = new Set(ids);
        /*
         * ★ 2026-11-17（P6）：删掉分组卡时，成员**出组**（清 groupId）。
         *
         * 为什么必须在这里做（而不是调用方）：
         *   删除是数据层的事，只有一个入口就是本函数。若让调用方各自补一句
         *   "顺便清 groupId"，键盘删除、右键删除、批量删除就会三份实现，
         *   漏一处就留下**孤儿成员**（groupId 指向已删除的组）——
         *   后果是下次载入时自动收纳会往一个不存在的组里塞人，用户也找不到"移出分组"。
         *
         * 语义依据：标的画布上的分组**没有独立删除路径**，只有解散（`KA` L51420）：
         *   组框消失、成员留下。所以删组卡 = 解散，成员保留、只断开关联。
         *   这与 EditorStage.ungroupSelection 的"展开连线"是两回事：
         *   那个是用户主动解散（要把折叠线还原成 N 条），这里是卡被删（线本来就随卡删）。
         *
         * 与删卡**同一次 updater** 完成：拆成两次 setNodes 虽会按序应用，
         *   但中间那一帧会出现"组没了、成员还挂着 groupId"的瞬态，订阅方读到就是脏数据。
         */
        setNodes((prev) => {
            const doomedGroups = new Set(
                prev.filter((n) => idSet.has(n.id) && n.kind === "group").map((n) => n.id),
            );
            const kept = prev.filter((n) => !idSet.has(n.id));
            if (!doomedGroups.size) return kept;
            return kept.map((n) =>
                n.groupId && doomedGroups.has(n.groupId) ? { ...n, groupId: undefined, updatedAt: Date.now() } : n,
            );
        });
        /*
         * ★ 2026-11-20（容器语义）：**删组 = 删这张卡，它的线跟着走**。
         *
         * 用户口径原话：「当组被删除或者组被取消后，连线自然消失，数据也自然消失」。
         *   · 组线（组 → 下游）随组卡删除 → 下游按"断开连线数据消失"收敛
         *   · 成员自己的线**不动**（打组时没折叠走，删组时也不该被牵连）——
         *     成员只是出组，回到"普通节点"状态
         * 旧注释提到的 business/groupLinks.dropOnGroupDelete 已随折叠机制一起删除，
         *   这里就是通用删卡逻辑本身，没有第二套规则。
         */
                /* 组卡的线由通用删卡逻辑一并清掉（这里只清与该 id 相关的所有连线）*/
        setConnections((prev) => prev.filter((c) => !idSet.has(c.from) && !idSet.has(c.to)));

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
        nodeLabels,
        setNodeLabels,
    };
}
