/**
 * 卡片投影 —— 「完整节点 → 某个下游消费者要的卡片形状」的**唯一实现处**。
 *
 * 【为什么单独一个文件、一个消费者一个函数】
 *   画布的真实节点（NodeModel）字段很多；连线几何、一键整理等子系统各自只需要其中几个。
 *   以前这些「挑字段拼一份小卡」的代码**在 EditorStage 里手抄字面量**，同一件事抄了三遍，
 *   结果连踩两次同款事故：
 *     · 连线投影漏 pluginDefinition → 业务卡端口判据全瞎（手动连线连不上，实测踩过）
 *     · 布局投影漏 groupId/connections → 一键整理永远走网格回退（本轮刚对齐）
 *   教训：字段清单只许写一次。加新字段/新消费者，只改这个文件。
 *
 * 【规矩】
 *   · 每个消费者一个 toXxxCard 函数，缺哪个字段会在这里当场显形，不会散落到调用点
 *   · 函数只做「搬运」不做「判断」——判断逻辑留在各自的子系统里
 */
import type { GeoCard } from "./connectionGeometry";
import type { OrganizeCard } from "./organize";
import type { NodeModel } from "./nodes/nodeModel";
import { definitionOfNode } from "./nodeDefinition";

/**
 * 节点 → 连线几何卡（源码 Et.value 里的 card 形状）。
 *
 * ⚠ pluginDefinition 必须带：业务卡（infinite-canvas.*）的端口有无/类型
 *   全靠它判（connectionGeometry 的 acceptsInput/producesOutput、
 *   useConnectionDrag 的建线校验都读它）。漏传 = 端口画得出但拖不动、连不上。
 */
export function toGeoCard(node: NodeModel | undefined | null): GeoCard | null {
    if (!node) return null;
    return {
        id: node.id,
        kind: node.kind,
        nodeType: node.nodeType,
        appId: node.appId,
        x: node.x,
        y: node.y,
        w: node.w,
        h: node.h,
        inputs: node.inputs,
        result: node.result,
        /*
         * ★ 2026-12-09 改从**注册表当前定义**投影（不再复制节点上持久化的快照）。
         *
         * connectionGeometry 的 acceptsInput/producesOutput 读的就是这个字段；
         * 让它每次都拿到**当前**端口形状，改端口立刻对所有卡片生效。
         * 老画布里残留的 node.pluginDefinition 字段不再被任何人读取，自然失效。
         */
        pluginDefinition: definitionOfNode(node),
    };
}

/**
 * 节点 → 一键整理卡（标的 Qh 直接吃真卡 C.value.cards，这是等价投影）。
 *
 * ⚠ 两个字段以前被漏掉/写死，各自造成一次「与标的行为不同」：
 *   · groupId —— 标的 L41572/L41589 用它做分组归并、选中单组展开整组；
 *     漏掉 = 分组永远不参与布局。
 *   · params —— 标的 L41590 读 params.protocolParams.generatedFrom 补依赖边；
 *     算法假定 params 一定存在，这里归一化成 {} 兜底。
 *   （connections 不经过卡片投影 —— 它是文档级数据，调用点直接传 doc.connections。）
 */
export function toOrganizeCard(node: NodeModel): OrganizeCard {
    /*
     * fileName 供 `byCategory` 策略推类别（列 = 材料类别）。
     * 这里只做**搬运**（从 params.business.attachment.fileName 取出），
     * 类别判断留给 organizeStrategies 调 detectFromFileName —— 投影不判断。
     */
    const biz = (node.params as { business?: { attachment?: { fileName?: string } } } | undefined)?.business;
    return {
        id: node.id,
        x: node.x,
        y: node.y,
        w: node.w,
        h: node.h,
        kind: node.kind,
        groupId: node.groupId ?? null,
        params: (node.params ?? {}) as { protocolParams?: Record<string, unknown> },
        fileName: biz?.attachment?.fileName,
    };
}

/**
 * 节点 → 吸附对齐卡（useViewportInteraction 的拖拽/框选吸附基准）。
 * 只需要几何 + 分组信息；必须用**实时**节点坐标（历史事故：用过静态 DEMO_NODES，
 * 拖过之后吸附基准就错了 —— 该教训保留在调用点注释里）。
 */
export function toSnapCard(node: NodeModel): {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    kind?: string;
    groupId?: string;
} {
    return {
        id: node.id,
        x: node.x,
        y: node.y,
        w: node.w,
        h: node.h,
        kind: node.kind as string | undefined,
        groupId: node.groupId,
    };
}

/** 节点 → 小地图点（StageMinimap 只需要几何；入参放宽以接受带实时位置的投影节点） */
export function toMinimapNode(node: Pick<NodeModel, "id" | "x" | "y" | "w" | "h">): {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
} {
    return { id: node.id, x: node.x, y: node.y, w: node.w, h: node.h };
}
