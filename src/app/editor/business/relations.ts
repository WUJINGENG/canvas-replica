/**
 * 业务关系层 —— 「产品主图 ⇄ 模板图片 / DXF」自动连线的**唯一规则文件**。
 *
 * 【逐条抄自源项目】`lib/canvas/attachment-connections.ts`
 *   用户口径（源项目注释原文）：
 *     · 一个画布**只会有一张**产品主图
 *     · 产品主图和模板图片 / DXF **一上传就自动连上线**，不分先后（谁后到就连谁）
 *     · 方向恒为 **产品主图 → 模板图片 / DXF**
 *
 * 【为什么必须单独一个文件】
 *   这条规则有多个触发点（上传模板图、上传 DXF、创建产品主图），
 *   各写一遍必然有一处漏改。源项目也是为此单独建文件，照做。
 *
 * 【为什么不走端口拖拽校验】
 *   源项目用 `connect_nodes` 这个**数据操作**直接建连，不经过拖拽的端口判定。
 *   所以 DXF 的 `inputs: []` 不影响这条线（端口是给用户手动连的，自动连线是业务关系）。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { businessOf } from "./types";

/** 需要与产品主图发生自动连线的节点类型（源项目 LINKABLE_TYPES） */
const LINKABLE_TYPES = new Set<string>([BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf]);

/** 画布上唯一的产品主图节点；没有则 null（不造、不猜） */
export function findProductImageNode(nodes: NodeModel[]): NodeModel | null {
    return (Array.isArray(nodes) ? nodes : []).find((n) => n.nodeType === BUSINESS_NODE_TYPES.productImage) || null;
}

/** 画布上所有产品主图（用来发现「违规的第二张」） */
export function findAllProductImages(nodes: NodeModel[]): NodeModel[] {
    return (Array.isArray(nodes) ? nodes : []).filter((n) => n.nodeType === BUSINESS_NODE_TYPES.productImage);
}

function connectionId(fromId: string, toId: string): string {
    return `auto-link:${fromId}->${toId}`;
}

/**
 * 业务关系线的**唯一构造器**（图片/DXF → 核对表）。
 * 端口 id 是必填字段：业务线用语义化占位（真实数据读取走 business()，不依赖这两个字段，
 * 它们只用于连线渲染与去重 —— 与规则 2 保持同一写法）。
 */
export function businessLink(fromId: string, toId: string): ConnectionModel {
    return {
        id: connectionId(fromId, toId),
        from: fromId,
        to: toId,
        kind: "ref",
        fromPort: "rows",
        toPort: "rows",
    };
}

/**
 * ★ 2026-11-17（S3 解散分组还原连线）：**通用连线构造器**。
 *
 * 【为什么不复用 businessLink】
 *   上面那个是"自动补线规则"专用的：端口写死 `rows`、id 用 `auto-link:from->to` 幂等键
 *   （同一对卡重复调用只该有一条）。而解散分组要还原的是**用户原来那条线的端口**
 *   （可能接 rows，也可能接 parts / util / sheet 旧口），幂等键也会和已有线冲突。
 *   所以另开一个入口，但仍在同一个文件 —— 连线构造的 owner 就该只有 relations.ts。
 *
 * 【纪律】新代码一律走这里，不要再内联 `crypto.randomUUID?.() || conn_…`。
 *   现状另有 6 处内联（EditorStage:1273/1650/1651/2081、useConnectionDrag:438、本文件 :50），
 *   那是历史欠账，**收敛它属于独立任务**，不在本次范围（本次只保证不再加第 7 处）。
 */
export function makeConnection(input: {
    from: string;
    to: string;
    fromPort: string;
    toPort: string;
    kind?: "ref" | "flow";
}): ConnectionModel {
    const { from, to, fromPort, toPort, kind = "ref" } = input;
    return {
        id: crypto.randomUUID?.() || `conn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        from,
        to,
        fromPort,
        toPort,
        kind,
    };
}

/**
 * 算出还需要补的自动连线。两条规则都收在这一个函数里（唯一判据）：
 *
 * 【规则 1】产品主图 → 模板图片 / DXF
 *   源项目 attachment-connections.ts：一上传就自动连，不分先后，方向恒为产品主图→输入节点。
 * 【规则 2】DXF → 核对表
 *   源项目 dxf-import.ts L150 `connect_nodes(Dxf, Review)`：上传 DXF 自动生成核对表时，
 *   两张卡之间要有那条线。我们建核对表时在 business.sync 里记了 fromCardId
 *   （"这份行数据是谁写的"），线就按这个凭据补 —— 数据关系和图形关系同源，不会漂移。
 *
 * @returns 有新增连线时返回**完整的 connections 数组**；无需改动返回 null
 *          （返回 null 是让调用方能据此跳过 setState，避免自激）
 */
export function autoLinkConnections(nodes: NodeModel[], connections: ConnectionModel[]): ConnectionModel[] | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const existing = new Set(connections.map((c) => `${c.from}->${c.to}`));
    const added: ConnectionModel[] = [];

    // ── 规则 1：产品主图 → 模板图片 / DXF ──
    const productImage = findProductImageNode(nodes);
    if (productImage) {
        for (const node of nodes) {
            if (node.id === productImage.id) continue;
            if (!LINKABLE_TYPES.has(String(node.nodeType))) continue;
            const key = `${productImage.id}->${node.id}`;
            if (existing.has(key)) continue;
            added.push({
                id: connectionId(productImage.id, node.id),
                from: productImage.id,
                to: node.id,
                kind: "ref",
                // 端口 id 是必填字段：业务关系线用语义化占位（不是拖拽产生的真实端口）。
                // 数据读取走 business()，不依赖这两个字段；它们只用于连线渲染与去重。
                fromPort: "image",
                toPort: "product",
            });
        }
    }

    // ── 规则 2：来源输入节点 → 核对表（凭 sync.fromCardId 补线）──
    //   来源可以是 **DXF**（本地解析直接产行）或 **图片**（模型识别后回填）——
    //   两者都是"某张输入节点产出了这张表的行"，图形关系与数据来源同源，所以用同一个凭据补线。
    for (const node of nodes) {
        if (node.nodeType !== BUSINESS_NODE_TYPES.review) continue;
        const sync = businessOf(node)?.sync;
        if (!sync?.fromCardId) continue;
        const source = byId.get(sync.fromCardId);
        if (!source) continue;
        if (source.nodeType !== BUSINESS_NODE_TYPES.dxf && source.nodeType !== BUSINESS_NODE_TYPES.templateImage) continue;
        const key = `${source.id}->${node.id}`;
        if (existing.has(key)) continue;
        added.push(businessLink(source.id, node.id));
    }

    if (!added.length) return null;
    return [...connections, ...added];
}

/**
 * 判断某张卡是否是「需要唯一性约束」的业务节点，以及它是否违规。
 * 用于**创建时拦截**：画布上已有产品主图时，不允许再建第二张。
 *
 * @returns 违规原因文案；合法返回 null
 */
export function checkBusinessUniqueness(nodes: NodeModel[], newNodeType: string): string | null {
    if (newNodeType !== BUSINESS_NODE_TYPES.productImage) return null;
    const existing = findAllProductImages(nodes);
    if (!existing.length) return null;
    return `画布上已经有一张产品主图了（一个画布只允许一张，源项目口径）。请复用它，不要新建。`;
}

/** 给 UI 用：这张卡是不是业务节点（按 plugin 命名空间） */
export function isBusinessCard(node: NodeModel): boolean {
    return !!node.nodeType && String(node.nodeType).startsWith("infinite-canvas.");
}

/** 便利：某个节点是否已有来自产品主图的上游连线 */
export function hasProductImageUpstream(nodes: NodeModel[], connections: ConnectionModel[], nodeId: string): boolean {
    const pi = findProductImageNode(nodes);
    if (!pi) return false;
    return connections.some((c) => c.from === pi.id && c.to === nodeId);
}

/** 便利：某张业务卡的业务角色（没有附件/业务数据时也可能有 role） */
export function businessRoleOf(node: NodeModel): string | null {
    return businessOf(node)?.role ?? null;
}
