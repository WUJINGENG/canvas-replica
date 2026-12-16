/**
 * agent/loop.ts —— Agent 执行循环（复刻标的 `OS()` L19041–19136）
 *
 *   发一步（system + messages + tools）→ 模型返回 toolCalls
 *   → 前端逐个执行（本项目 parallelTools:false，见设计 v3 B17）
 *   → 把结果作为 tool 消息追加 → 再发一步 … 直到模型不再要工具 / 步数用尽 / 中止
 *
 * 纯逻辑：网络调用（step）和工具执行（executeTool）都由调用方注入 → 可在 Node 里直接断言。
 * 中止：每一步前后都检查 signal；执行中的工具由调用方自己看 signal。
 */
import type { AgentStepResult, AgentToolCall, AgentToolResult, AgentToolSpec, AgentWireMessage } from "./types";

export const DEFAULT_MAX_STEPS = 40; // 标的 maxSteps: 40（vG L21598）

export type LoopDeps = {
    /** onDelta：流式时每到一段文字调一次（非流式实现可以不调）*/
    step: (req: { system: string; messages: AgentWireMessage[]; tools: AgentToolSpec[] }, signal?: AbortSignal, onDelta?: (text: string) => void) => Promise<AgentStepResult>;
    executeTool: (call: AgentToolCall, signal?: AbortSignal) => Promise<AgentToolResult>;
};

export type LoopInput = {
    system: string;
    messages: AgentWireMessage[];
    tools: AgentToolSpec[];
    maxSteps?: number;
    signal?: AbortSignal;
    /**
     * 每个工具执行完后问一次"要不要停下"（定位不唯一 / 需要确认时返回 true）。
     * 标的做法：一旦出现待确认，本轮后续工具全部挂起（vG L21629 `if (q)`）。
     */
    shouldPause?: () => boolean;
    /**
     * 流式文字（每一步重新开始）：stepNo = 第几步、text = 这一步到目前为止的全部文字。
     *   只用于显示；最终结果仍以 step 的返回值为准（与非流式完全一致）。
     */
    onText?: (stepNo: number, text: string) => void;
};

export type LoopOutput = {
    /** 模型最后一段文字 */
    content: string;
    /** 一共执行了几次工具 */
    toolCalls: number;
    /** 结束原因 */
    reason: "done" | "paused" | "max-steps";
    /** 完整消息（含 tool 往返），供调试 */
    messages: AgentWireMessage[];
};

const abortError = () => new DOMException("Agent run aborted", "AbortError");

/** 结果 → 回给模型的文本（截断 12000 字，与面板 ln() 同口径）*/
export function toolResultText(result: AgentToolResult | { ok: false; message: string }): string {
    let text: string;
    try {
        text = JSON.stringify(result);
    } catch {
        text = String((result as { message?: string }).message ?? "");
    }
    return text.length > 12000 ? `${text.slice(0, 12000)}…（结果过长，已截断）` : text;
}

export async function runAgentLoop(deps: LoopDeps, input: LoopInput): Promise<LoopOutput> {
    const maxSteps = Math.max(1, Math.floor(input.maxSteps ?? DEFAULT_MAX_STEPS));
    const messages: AgentWireMessage[] = input.messages.slice();
    let content = "";
    let toolCalls = 0;

    for (let stepNo = 0; stepNo < maxSteps; stepNo += 1) {
        if (input.signal?.aborted) throw abortError();
        let streamed = "";
        const onDelta = input.onText
            ? (t: string) => {
                  streamed += t;
                  input.onText!(stepNo, streamed);
              }
            : undefined;
        const res = await deps.step({ system: input.system, messages, tools: input.tools }, input.signal, onDelta);
        if (input.signal?.aborted) throw abortError();
        content = res.content || content;

        if (!res.toolCalls.length) return { content, toolCalls, reason: "done", messages };

        messages.push({
            role: "assistant",
            content: res.content || "",
            tool_calls: res.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.arguments } })),
        });

        for (const call of res.toolCalls) {
            if (input.signal?.aborted) throw abortError();
            let result: AgentToolResult;
            try {
                result = await deps.executeTool(call, input.signal);
            } catch (error) {
                if ((error as { name?: string })?.name === "AbortError") throw error;
                /* 工具报错 → 原样告诉模型（让它修正参数），不中断循环（标的 G() 返回 failed observation）*/
                result = { ok: false, message: String((error as Error)?.message ?? error) };
            }
            toolCalls += 1;
            messages.push({ role: "tool", tool_call_id: call.id, content: toolResultText(result) });
        }

        if (input.shouldPause?.()) return { content, toolCalls, reason: "paused", messages };
    }
    return { content, toolCalls, reason: "max-steps", messages };
}
