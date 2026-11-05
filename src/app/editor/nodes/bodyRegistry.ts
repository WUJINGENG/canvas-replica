/**
 * 卡片正文注册表 —— 一种 kind 对应一个正文组件。
 *
 * 为什么要有注册表（而不是在 NodeCard 里写 if/else）：
 *   1. 标的是 11 种 kind，逐个进来时不能反复改 NodeCard（避免"改一处牵全身"）
 *   2. 后续要加新卡片类型（插件节点）时，只需注册，不用动容器
 *   3. 容器的职责固定：几何 + 端口；正文的职责归各 kind 模块
 *
 * 未注册的 kind 只渲染卡壳与端口（不臆造正文）。
 */
import type { ComponentType, ReactNode } from "react";
import type { NodeKind, NodeModel } from "./nodeModel";
import { LlmNode } from "./LlmNode";
import { AssetNode } from "./AssetNode";
import { TableNode } from "./TableNode";
import { ToneRestoreNode } from "./ToneRestoreNode";
import { GeneratorNode } from "./GeneratorNode";
import { PromptNode } from "./PromptNode";
import { ImageNode } from "./ImageNode";
import { ImageCompareNode } from "./ImageCompareNode";
import { GroupNode } from "./GroupNode";
import { StickyNode } from "./StickyNode";

export type NodeBodyProps = {
    /** 卡片模型（正文需要的一切都从这里取：kind / flags / data） */
    node: NodeModel;
    /** 端口节点：只有声明 handlesPorts 的正文才会用到（asset 要把端口夹在正文中间） */
    ports?: ReactNode;
};

const registry = new Map<NodeKind, ComponentType<NodeBodyProps>>();
/**
 * nodeType 级覆盖：同 kind 不同 nodeType 的正文不同（例：kind=image）
 *   · nodeType === "builtin.color-restore" → 修复色调（ToneRestoreNode）
 *   · 其它 builtin.image-asset → 图片/上传卡正文（尚未实现）
 * 依据：源码 QS 把两种都归到 kind=image 家族，但模板分支不同（Gi(l) vs 普通图片）。
 */
const nodeTypeRegistry = new Map<string, ComponentType<NodeBodyProps>>();
const handlesPorts = new Set<NodeKind>();

export function registerNodeBody(kind: NodeKind, component: ComponentType<NodeBodyProps>, opts?: { handlesPorts?: boolean }): void {
    registry.set(kind, component);
    if (opts?.handlesPorts) handlesPorts.add(kind);
}

export function registerNodeBodyByType(nodeType: string, component: ComponentType<NodeBodyProps>, opts?: { handlesPorts?: boolean }): void {
    nodeTypeRegistry.set(nodeType, component);
    if (opts?.handlesPorts) handlesPortsByType.add(nodeType);
}

const handlesPortsByType = new Set<string>();

export function bodyHandlesPorts(kind: NodeKind): boolean {
    return handlesPorts.has(kind);
}

export function getNodeBody(kind: NodeKind, nodeType?: string): ComponentType<NodeBodyProps> | undefined {
    if (nodeType && nodeTypeRegistry.has(nodeType)) return nodeTypeRegistry.get(nodeType);
    return registry.get(kind);
}

/** 内置卡片正文注册（新增一种 kind 就在这里加一行） */
registerNodeBody("llm", LlmNode);
registerNodeBody("asset", AssetNode, { handlesPorts: true });
registerNodeBody("table", TableNode);
// 修复色调：kind=image 但 nodeType=builtin.color-restore（源码 Gi(l) 分支）
registerNodeBodyByType("builtin.color-restore", ToneRestoreNode);
registerNodeBody("image", ImageNode);
registerNodeBody("image-compare", ImageCompareNode);
registerNodeBody("group", GroupNode);
registerNodeBody("sticky", StickyNode);
registerNodeBody("generator", GeneratorNode);
registerNodeBody("prompt", PromptNode);
