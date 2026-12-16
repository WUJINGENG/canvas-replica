/**
 * agent/types.ts —— 画布 Agent 的共享类型（P0，2026-12-16）
 *
 * 形状照标的：
 *   消息 / 活动          ← CanvasAgentPanel L11589-11631、L12013-12048
 *   确认（候选）         ← vG L21407 / u3 L21084（pendingConfirmation / selectionArgument）
 *   一步结果             ← AgentGatewayStepResultV1（04-重建/_verify/shared/agentRequestContract.ts）
 * 设计文档：docs/画布Agent-深度调研与架构设计.md（v3 评审修订优先）
 */

/** 交互模式：任务（可调工具）/ 对话（不给工具、不改画布）—— 标的 `v` */
export type AgentInteractionMode = "task" | "chat";

/** 活动类别（活动卡副标题）—— 标的 Zt() L11494 */
export type AgentActivityKind = "canvas-tool" | "system-capability" | "functional-skill";

/** 活动状态 —— 标的 summary 图标 `···/✓/?/!` L12027 */
export type AgentActivityStatus = "running" | "success" | "needs-confirmation" | "error";

/** 一次工具调用的可视化记录（活动卡）*/
export type AgentActivity = {
    id: string;
    kind: AgentActivityKind;
    name: string;
    title: string;
    status: AgentActivityStatus;
    args?: Record<string, unknown>;
    result?: unknown;
    error?: string;
};

/** 定位不唯一时给用户选的候选（标的 confirmation.candidates）*/
export type AgentCandidate = {
    nodeId: string;
    title: string;
    kind: string;
    summary?: string;
    previewUrl?: string;
};

/** 待确认：pick-node = 选卡；confirm-risk = 高风险确认 */
export type AgentConfirmation = {
    id: string;
    kind?: "pick-node" | "confirm-risk";
    toolName: string;
    args: Record<string, unknown>;
    candidates: AgentCandidate[];
    selectionArgument: string;
    riskSummary?: string;
};

/** 面板里的一条消息 */
export type AgentMessage = {
    id: string;
    role: "user" | "assistant";
    text: string;
    /** 附件标签（文件名 / 节点·名称）*/
    attachments?: string[];
    /** 本轮指定的画布节点（用于"继续/接着"沿用）—— 标的 canvasNodeIds */
    canvasNodeIds?: string[];
    activities?: AgentActivity[];
    confirmation?: AgentConfirmation;
    /** 失败消息（红字）*/
    error?: boolean;
};

/** 一个对话线程（每画布 ≤30 个，localStorage）—— 标的 G.value 元素 */
export type AgentThread = {
    id: string;
    title: string;
    messages: AgentMessage[];
    updatedAt: number;
    /** 后端记录的消息条数（列表只拉元数据；messages 为空而它 > 0 = 还没拉消息）*/
    remoteCount?: number;
};

/** OpenAI 兼容的工具定义 */
export type AgentToolSpec = {
    type: "function";
    function: { name: string; description: string; parameters: Record<string, unknown> };
};

/** 模型返回的一次工具调用 */
export type AgentToolCall = { id: string; name: string; arguments: string };

/** 后端一步的返回 */
export type AgentStepResult = {
    content: string;
    toolCalls: AgentToolCall[];
    finishReason?: string;
    model?: string;
};

/** OpenAI 兼容消息（发给后端）*/
export type AgentWireMessage =
    | { role: "user" | "system"; content: string }
    | { role: "assistant"; content: string; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
    | { role: "tool"; content: string; tool_call_id: string };

/** 工具执行结果（统一回给模型的形状；标的执行器都返回 {ok,message,nodeIds,details}）*/
export type AgentToolResult = {
    ok: boolean;
    message: string;
    nodeIds?: string[];
    details?: unknown;
    /** 定位不唯一 / 高风险 → 需要用户确认 */
    requiresConfirmation?: boolean;
    candidates?: AgentCandidate[];
};

/** 定位不唯一（复刻可读源码 canvasAgentNodeTools.ts 的 CanvasAgentNodeAmbiguityError）*/
export class CanvasNodeAmbiguityError extends Error {
    readonly code = "CANVAS_NODE_AMBIGUOUS";
    constructor(readonly candidates: AgentCandidate[], readonly selectionArgument = "nodeId") {
        super(`节点定位不唯一，共找到 ${candidates.length} 个候选。`);
        this.name = "CanvasNodeAmbiguityError";
    }
}
