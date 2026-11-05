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

export type BodyDoc = {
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
};

const Ctx = createContext<BodyDoc | null>(null);

export function BodyDocProvider({ nodes, scale, editable, onUpdateNode, openTableFullscreen, children }: { nodes: NodeModel[]; scale: number; editable: (nodeId: string) => boolean; onUpdateNode: (id: string, updater: (node: NodeModel) => NodeModel) => void; openTableFullscreen: (nodeId: string) => void; children: ReactNode }) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const doc: BodyDoc = {
        nodeById: (id) => byId.get(id),
        childrenOf: (groupId) => nodes.filter((n) => n.groupId === groupId),
        scale,
        editable,
        openTableFullscreen,
        updateNode: onUpdateNode,
    };
    return <Ctx.Provider value={doc}>{children}</Ctx.Provider>;
}

export function useBodyDoc(): BodyDoc {
    const v = useContext(Ctx);
    if (!v) throw new Error("正文必须放在 BodyDocProvider 内（视图层注入）");
    return v;
}
