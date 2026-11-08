/**
 * flow/derive.ts —— 「接收方派生契约」：数据怎么从原始数据变成节点自己的数据。
 *
 * ══════════ 定义 ══════════
 *
 * 【派生数据】接收节点由「上游原始数据集合」算出来的数据（行 / 帧 / 绑定 / 表格）。
 *
 *   派生 = 纯函数 + 可选的"生产请求"：
 *     derive(node, sources, ctx) → { node, tasks? }
 *       · node  ：算完的新节点（**返回同一引用 = 没变化**，引擎据此跳过写入）
 *       · tasks ：同步算不出来的部分（例如"这张图要调后端识别""这张图要解码提轮廓"），
 *                 由引擎统一执行 —— 这样引擎**不需要认识节点类型**
 *
 * 【没有"清理"这回事】
 *   断线 = sources 里少了一项 → 重算 → 该消失的自然消失、该保留的自然保留。
 *   所以本层**不提供 remove/clear 能力**，也不允许别处写"断线清什么"的代码。
 *   人工数据（用户手输/导入）根本不在 sources 里 → 结构上不可能被重算删掉。
 *
 * 【谁实现】每类接收节点一个文件（`nodes/<类型>/derive.ts`），import 时自注册。
 *   加新节点 = 新增一个 derive + 一行注册；引擎与线规则都不用改。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import type { FlowSource } from "./source";
import { nodeTypeOf } from "./source";

/** 派生时的上下文（只给纯数据，不给写能力 —— 写由引擎统一做）*/
export type DeriveContext = {
    /** 当前画布全部节点（跨节点查信息用，例如"这张图的实际像素尺寸"）*/
    nodes: readonly NodeModel[];
    /** 当前全部连线（只读；允许 derive 内部穿透，例如核对表找自己的上游底图）*/
    connections: readonly ConnectionModel[];
};

/**
 * 生产请求 —— 同步算不出来、需要外部动作的部分。
 *
 * 为什么把它做成数据而不是函数：
 *   · 引擎只按 kind 派发给注册的执行器，不认识任何节点类型；
 *   · derive 保持纯函数（可断言），异步副作用全在引擎层。
 */
export type FlowTask =
    /** 让后端识别这张图，结果写进目标核对表 */
    | { kind: "recognize-image"; fromNodeId: string; imagePath: string; targetNodeId: string }
    /** 从这张底图提取轮廓（解码 + 提取），结果写进目标轮廓节点 */
    | { kind: "extract-contours"; fromNodeId: string; imagePath: string; targetNodeId: string };

export type DeriveResult = {
    node: NodeModel;
    /** 需要引擎代为执行的外部动作（没有就不给）*/
    tasks?: FlowTask[];
};

/** 一个节点的派生实现 */
export type Deriver = (
    node: NodeModel,
    sources: readonly FlowSource[],
    ctx: DeriveContext,
) => DeriveResult;

/** 派生实现注册表：节点类型（短名）→ 实现。全项目只有这一处注册 */
const DERIVERS = new Map<string, Deriver>();

/** 注册一个派生实现（各节点模块 import 时自注册，见 nodes/<类型>/derive.ts）*/
export function registerDeriver(nodeType: string, derive: Deriver): void {
    DERIVERS.set(nodeType, derive);
}

/** 这个节点类型有没有派生实现（= 它是不是"接收数据"的节点）*/
export function hasDeriver(node: NodeModel): boolean {
    return DERIVERS.has(nodeTypeOf(node));
}

/** 跑一次派生；没有实现的节点不参与数据流动 */
export function deriveNode(
    node: NodeModel,
    sources: readonly FlowSource[],
    ctx: DeriveContext,
): DeriveResult | null {
    const derive = DERIVERS.get(nodeTypeOf(node));
    if (!derive) return null;
    return derive(node, sources, ctx);
}

/**
 * 生产请求的身份键 —— 同一份原始数据对同一个目标，只该发起一次生产。
 * 引擎用它去重（连线抖动/多次重算时不会重复调后端）。
 */
export function flowTaskKeyOf(task: FlowTask): string {
    return `${task.kind}|${task.fromNodeId}|${task.targetNodeId}|${"imagePath" in task ? task.imagePath : ""}`;
}
