/**
 * canvasGraphWire.ts — 画布图「内存 ↔ 线上」的**唯一转换实现**（纯函数、零依赖）
 *
 * 【为什么在 shared/ 而不在 editor/】
 *   platform/backend.ts（传输层）与 editor/state（画布域）都要用它。
 *   若放在 editor 域，platform 就得值导入 editor → 运行时循环依赖。
 *   放在 shared 且**不引用任何具体节点类型**（泛型 N/C），两边都单向依赖它。
 *
 * 【为什么必须有这个转换（两层命名不同是事实，不是笔误）】
 *   · 内部文档层叫 `cards` —— 标的活体画布文档就是 cards：
 *       { id, projectId, ownerId, title, ..., **cards**, connections, viewport, ... }
 *     （证据：canvas-decompiled/60-画布文档-真实数据.json 顶层键实测）
 *   · 后端 `canvas_documents.graph` 叫 `nodes` —— 本库既有表结构与
 *       services/canvas-clone.js 都按 nodes 读写，已稳定，不动。
 *   所以只在**这里**做一次字段搬运；别处再写一遍 = 迟早漂移。
 */

/** 画布视口 */
export type WireViewport = { x: number; y: number; scale: number };

/**
 * 文档级标签目录（对标小云雀 doc.nodeLabels = { byId }）。
 * 条目类型 L 由画布域给（shared 不认识具体标签类型）；条目深校验在 editor 层
 * （business/nodeLabels.ts 的 normalizeLabelCatalog），这里只管形状。
 */
export type WireLabelCatalog<L> = { byId: Record<string, L> };

/** 内存形状（文档层）：节点集合叫 cards */
export type DocGraph<N, C, L = unknown> = {
    cards: N[];
    connections: C[];
    viewport?: WireViewport;
    nodeLabels?: WireLabelCatalog<L>;
};

/** 线上形状（后端 graph）：节点集合叫 nodes */
export type WireGraph<N, C, L = unknown> = {
    nodes: N[];
    connections: C[];
    viewport?: WireViewport;
    nodeLabels?: WireLabelCatalog<L>;
};

/** 内存 → 线上（没有标签目录就不写这个键：老画布存回去字节不变） */
export function toWireGraph<N, C, L = unknown>(graph: DocGraph<N, C, L>): WireGraph<N, C, L> {
    const wire: WireGraph<N, C, L> = {
        nodes: graph.cards,
        connections: graph.connections,
        viewport: graph.viewport,
    };
    if (graph.nodeLabels) wire.nodeLabels = graph.nodeLabels;
    return wire;
}

/**
 * 线上 → 内存。
 *
 * 只做**形状兜底**（老数据可能没有 nodes、可能不是数组），不猜字段：
 * 不合法一律空数组 —— 画布打开成空，好过整块崩。
 */
export function fromWireGraph<N, C, L = unknown>(
    wire: Partial<WireGraph<N, C, L>> | null | undefined,
): DocGraph<N, C, L> {
    const w = (wire && typeof wire === "object" ? wire : {}) as Partial<WireGraph<N, C, L>>;
    const vp = w.viewport;
    const validViewport =
        vp && typeof vp === "object" && Number.isFinite(Number(vp.scale))
            ? { x: Number(vp.x) || 0, y: Number(vp.y) || 0, scale: Number(vp.scale) || 1 }
            : undefined;
    const graph: DocGraph<N, C, L> = {
        cards: Array.isArray(w.nodes) ? (w.nodes as N[]) : [],
        connections: Array.isArray(w.connections) ? (w.connections as C[]) : [],
        viewport: validViewport,
    };
    /* 标签目录：只认 { byId: 非数组对象 }，其它形状一律当没有（不深入条目） */
    const labels = w.nodeLabels as unknown;
    const byId = labels && typeof labels === "object" ? (labels as { byId?: unknown }).byId : undefined;
    if (byId && typeof byId === "object" && !Array.isArray(byId)) {
        graph.nodeLabels = { byId: byId as Record<string, L> };
    }
    return graph;
}

/** 默认视口（新建画布 / 无文档时） */
export const DEFAULT_VIEWPORT: WireViewport = { x: 0, y: 0, scale: 1 };