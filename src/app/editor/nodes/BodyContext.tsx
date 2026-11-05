/**
 * 正文上下文（BodyContext）—— 解决"正文要读文档"的结构缺口。
 *
 * 源码正文里有些内容依赖文档（例：分组头的 `${子卡数} 张 · ${ux(l)}`，L68958），
 * 但正文组件本身拿不到文档。正确做法是由视图层**只读注入**，而不是让每个正文
 * 各自去 import 文档状态（那会造出多个 owner）。
 *
 * 只提供只读查询：
 *   · childrenOf(groupId)  → 该分组的子卡
 *   · nodeById(id)         → 按 id 取卡
 */
import { createContext, useContext, type ReactNode } from "react";
import type { NodeModel } from "./nodeModel";
import type { Intent } from "../interaction/intents";

export type BodyDoc = {
    /**
     * 只读：当前连线集合（源码 br L60450 需要 C.value.connections 判断输入项是否仍由上游提供）
     */
    connections: () => { from: string; to: string; toPort?: string; kind?: string }[];
    nodeById: (id: string) => NodeModel | undefined;
    childrenOf: (groupId: string) => NodeModel[];
    /** 当前视图缩放（源码 x1 依赖项之一；判据本身见 state/editability） */
    scale: number;
    /** 该卡当前是否可编辑（唯一来源 state/editability.isEditable） */
    editable: (nodeId: string) => boolean;
    /** 打开全屏表格（唯一入口，面板状态由 overlay 层持有） */
    openTableFullscreen: (nodeId: string) => void;
    /** 唯一写入口：正文改数据（行/单元格等）都走它，避免正文各自持有文档 */
    updateNode: (id: string, updater: (node: NodeModel) => NodeModel) => void;
    /**
     * 写意图的唯一入口（源码正文里的 Xg/QA/Hp 等写入函数都落到 protocolParams/params）。
     * 由视图层绑定 dispatchIntent，正文不自持写逻辑（机制十三：单一口径）。
     */
    runIntent: (intent: Intent) => void;
    /**
     * 后端接缝（平台层注入；未注入 = 无后端）：
     *   · midjourneyEngines ← 源码 x.midjourneyEngines（宿主引擎列表，L71564）
     *   · runMidjourney     ← 源码 runMidjourney(l, action?, index?, extra?)（L71709 等）
     *   · openAssetPicker   ← 源码 Lf(t, scope)（L59992，打开资产选择面板）
     */
    midjourneyEngines?: () => { providerId: string; providerName: string; model: string; modelName?: string }[];
    runMidjourney?: (cardId: string, action?: string, index?: number, extra?: Record<string, unknown>) => void;
    openAssetPicker?: (cardId: string, scope: string) => void;
    /**
     * 源码 up(nodeId)（Go L46521 的回落）：把资产 nodeId 拼成可访问 url。
     * 属后端协议 → 未注入时正文直接用 item.url。
     */
    resolveAssetUrl?: (nodeId: string) => string;
    /**
     * 源码 Dp(t, nodeId)（MJ 参考图删除按钮 L71644）：解绑某上游输入。
     * 涉及连线与通道解绑，属文档级写 → 由视图层绑定，正文不自己改。
     */
    unbindInput?: (cardId: string, nodeId: string) => void;
};

const Ctx = createContext<BodyDoc | null>(null);

export function BodyDocProvider({
    nodes,
    scale,
    editable,
    onUpdateNode,
    openTableFullscreen,
    connections,
    runIntent,
    midjourneyEngines,
    runMidjourney,
    openAssetPicker,
    resolveAssetUrl,
    unbindInput,
    children,
}: {
    nodes: NodeModel[];
    scale: number;
    editable: (nodeId: string) => boolean;
    onUpdateNode: (id: string, updater: (node: NodeModel) => NodeModel) => void;
    openTableFullscreen: (nodeId: string) => void;
    connections: () => { from: string; to: string; toPort?: string; kind?: string }[];
    runIntent: (intent: Intent) => void;
    midjourneyEngines?: () => { providerId: string; providerName: string; model: string; modelName?: string }[];
    runMidjourney?: (cardId: string, action?: string, index?: number, extra?: Record<string, unknown>) => void;
    openAssetPicker?: (cardId: string, scope: string) => void;
    /**
     * 源码 up(nodeId)（Go L46521 的回落）：把资产 nodeId 拼成可访问 url。
     * 属后端协议 → 未注入时正文直接用 item.url。
     */
    resolveAssetUrl?: (nodeId: string) => string;
    /**
     * 源码 Dp(t, nodeId)（MJ 参考图删除按钮 L71644）：解绑某上游输入。
     * 涉及连线与通道解绑，属文档级写 → 由视图层绑定，正文不自己改。
     */
    unbindInput?: (cardId: string, nodeId: string) => void;
    children: ReactNode;
}) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const doc: BodyDoc = {
        nodeById: (id) => byId.get(id),
        childrenOf: (groupId) => nodes.filter((n) => n.groupId === groupId),
        scale,
        editable,
        openTableFullscreen,
        updateNode: onUpdateNode,
        connections,
        runIntent,
        midjourneyEngines,
        runMidjourney,
        openAssetPicker,
    resolveAssetUrl,
    unbindInput,
    };
    return <Ctx.Provider value={doc}>{children}</Ctx.Provider>;
}

export function useBodyDoc(): BodyDoc {
    const v = useContext(Ctx);
    if (!v) throw new Error("正文必须放在 BodyDocProvider 内（视图层注入）");
    return v;
}
