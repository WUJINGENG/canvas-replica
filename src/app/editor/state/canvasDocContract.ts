/**
 * canvasDocContract.ts — 画布文档的**数据契约唯一 owner**
 *
 * 【为什么要这个文件】
 *   之前 platform/backend.ts 自己描述了一份画布数据形状（`CanvasDocData`），
 *   与 editor/nodes/nodeModel.ts 的 NodeModel **各说各话**；类型对不上时只能写
 *   `Record<string, unknown>` 糊过去 —— 那是"什么都装"的类型，NodeModel 改了它不报错，
 *   运行时才丢字段。这就是第二 owner 的开头。
 *   现在：节点形状只有 NodeModel 一处，连线只有 ConnectionModel 一处，
 *   本文件只把它们**组合成画布图**并给出唯一转换。
 *
 * 【两层命名不同是事实，不许"统一"掉】
 *   内部文档层 `cards`（标的活体文档就是 cards，见 60-画布文档-真实数据.json）
 *   后端 graph 层 `nodes`（本库表结构 + canvas-clone.js 已稳定）
 *   转换只在 shared/canvasGraphWire.ts 一处。
 *
 * 【依赖方向】本文件属画布域；platform 层以 `import type` 引用（编译后擦除，无运行时环）。
 */

import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { normalizeLabelCatalog, type CanvasNodeLabel } from "../business/nodeLabels";
import {
    DEFAULT_VIEWPORT,
    fromWireGraph as fromWireGeneric,
    toWireGraph as toWireGeneric,
    type DocGraph,
    type WireGraph,
    type WireViewport,
} from "@/shared/canvasGraphWire";

/** 画布视图（缩放必须 > 0） */
export type CanvasViewport = WireViewport;

/** 画布图 —— 前端内存与后端 graph 的**唯一契约**（严格类型，不许宽松形状） */
export type CanvasGraph = DocGraph<NodeModel, ConnectionModel, CanvasNodeLabel>;

/** 线上形状 —— 后端 `canvas_documents.graph` 的字面结构（只差 nodes ↔ cards 一层） */
export type CanvasGraphWire = WireGraph<NodeModel, ConnectionModel, CanvasNodeLabel>;

/**
 * 内部 → 线上（**具体化**的转换入口）。
 * 为什么要有这层：shared 里是泛型函数，直接调会推断出 unknown；
 * 这里固定 NodeModel/ConnectionModel，调用方拿到的是严格类型 —— 这正是
 * 「backend 不许写宽松类型」的落点。
 */
export function graphToWire(graph: CanvasGraph): CanvasGraphWire {
    return toWireGeneric<NodeModel, ConnectionModel, CanvasNodeLabel>(graph);
}

/**
 * 线上 → 内部（具体化；形状兜底见 shared 注释）。
 * 标签目录在这里做**条目级**规范化（规则唯一 owner：business/nodeLabels.ts），
 * 规范化后为空就不带这个键。
 */
export function graphFromWire(wire: Partial<CanvasGraphWire> | null | undefined): CanvasGraph {
    const graph = fromWireGeneric<NodeModel, ConnectionModel, CanvasNodeLabel>(wire);
    if (graph.nodeLabels === undefined) return graph;
    const nodeLabels = normalizeLabelCatalog(graph.nodeLabels);
    if (nodeLabels) return { ...graph, nodeLabels };
    const { nodeLabels: _dropped, ...rest } = graph;
    return rest;
}

/**
 * 网络/存储来的 raw JSON → 内部图（**断言只在这里出现一次**）。
 *
 * 为什么单独一个入口：HTTP 响应体天然是 unknown，任何调用方都要断言一次；
 * 若让每个调用方各写一次 `as ...`，就等于把"数据契约"散到各处（迟早漂移）。
 * 集中在这里，别处只调函数、不写断言。
 */
export function graphFromUnknown(raw: unknown): CanvasGraph {
    if (!raw || typeof raw !== "object") return emptyCanvasGraph();
    return graphFromWire(raw as Partial<CanvasGraphWire>);
}

/** 空画布图（新建画布用；调用方不要各自写 `{ cards: [], connections: [] }`） */
export function emptyCanvasGraph(): CanvasGraph {
    return { cards: [], connections: [], viewport: { ...DEFAULT_VIEWPORT } };
}

/**
 * 该图的节点数/连线数（列表页摘要用）。
 * 单一实现，避免各处 `.length` 各算一遍。
 */
export function graphSummary(graph: CanvasGraph): { cards: number; connections: number } {
    return { cards: graph.cards.length, connections: graph.connections.length };
}