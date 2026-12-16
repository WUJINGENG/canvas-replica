/**
 * agent/client.ts —— 画布 Agent 的后端调用（唯一入口；走 requestBase 统一鉴权/错误口径）
 *
 *   POST /api/agent/step   一步：{ system, messages, tools } → { content, toolCalls }
 *   POST /api/agent/step/stream  同一步，SSE 流式（delta 文字边生成边推 / done 终帧 / error）
 *   POST /api/agent/probe  能力检测：当前文本模型是否支持 function calling
 *
 * requestBase 不收 AbortSignal 以外的东西 —— 中止通过 RequestInit.signal 传下去。
 */
import { backendFetch, CanvasApiError, getBackendUrl, getToken, requestBase } from "../../platform/backend";
import type { AgentStepResult, AgentToolSpec, AgentWireMessage } from "./types";

type StepResponse = {
    success: boolean;
    message?: string;
    content?: string;
    toolCalls?: { id: string; name: string; arguments: string }[];
    finishReason?: string;
    model?: string;
};

export async function agentStep(
    req: { system: string; messages: AgentWireMessage[]; tools: AgentToolSpec[] },
    signal?: AbortSignal,
): Promise<AgentStepResult> {
    const res = await requestBase<StepResponse>("/api", "/agent/step", {
        method: "POST",
        body: JSON.stringify(req),
        ...(signal ? { signal } : {}),
    });
    if (!res?.success) throw new Error(res?.message || "模型没有返回结果");
    return {
        content: String(res.content ?? ""),
        toolCalls: Array.isArray(res.toolCalls) ? res.toolCalls : [],
        finishReason: res.finishReason,
        model: res.model,
    };
}

export type ProbeResult = { supportsTools: boolean; model?: string; reason?: string };

export async function agentProbe(): Promise<ProbeResult> {
    const res = await requestBase<{ success: boolean; supportsTools?: boolean; model?: string; reason?: string; message?: string }>(
        "/api",
        "/agent/probe",
        { method: "POST", body: "{}" },
    );
    if (!res?.success) return { supportsTools: false, reason: res?.message || "检测失败" };
    return { supportsTools: !!res.supportsTools, model: res.model, reason: res.reason };
}

/**
 * 流式一步：文字每到一段调一次 onDelta(本段文字)，返回值与 agentStep 完全相同（终帧 done）。
 *
 * 后端老版本没有 /agent/step/stream（404）→ 本次退回非流式，并记住不再尝试（本页面生命周期内）。
 * SSE over fetch（与识别进度同一做法：EventSource 带不了 Authorization 头）。
 */
let streamUnsupported = false;

export async function agentStepStream(
    req: { system: string; messages: AgentWireMessage[]; tools: AgentToolSpec[] },
    signal?: AbortSignal,
    onDelta?: (text: string) => void,
): Promise<AgentStepResult> {
    if (streamUnsupported) {
        const r = await agentStep(req, signal);
        if (r.content) onDelta?.(r.content);
        return r;
    }
    const token = getToken();
    if (!token) throw new CanvasApiError("未登录：请先登录", 401);
    const res = await backendFetch(`${getBackendUrl()}/api/agent/step/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream", Authorization: `Bearer ${token}` },
        body: JSON.stringify(req),
        ...(signal ? { signal } : {}),
    });
    if (res.status === 404) {
        streamUnsupported = true;
        return agentStepStream(req, signal, onDelta);
    }
    if (!res.ok || !res.body) {
        /* 校验失败（400/413）是 JSON */
        let msg = `请求失败（HTTP ${res.status}）`;
        try {
            const j = (await res.json()) as { message?: string };
            if (j?.message) msg = j.message;
        } catch {
            /* 非 JSON */
        }
        throw new CanvasApiError(msg, res.status);
    }
    return readStepStream(res.body, onDelta);
}

/** 解析 SSE 帧（纯函数式读流，供断言直接喂 ReadableStream）*/
export async function readStepStream(body: ReadableStream<Uint8Array>, onDelta?: (text: string) => void): Promise<AgentStepResult> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    const handle = (frame: string): AgentStepResult | null => {
        if (!frame || frame.startsWith(":")) return null;
        let name = "message";
        const data: string[] = [];
        for (const line of frame.split("\n")) {
            if (line.startsWith("event:")) name = line.slice(6).trim();
            else if (line.startsWith("data:")) data.push(line.slice(5).trim());
        }
        if (!data.length) return null;
        let payload: StepResponse & { text?: string };
        try {
            payload = JSON.parse(data.join("\n"));
        } catch {
            return null;
        }
        if (name === "delta") {
            if (payload.text) onDelta?.(String(payload.text));
            return null;
        }
        if (name === "error") throw new Error(payload.message || "模型没有返回结果");
        if (name === "done") {
            return {
                content: String(payload.content ?? ""),
                toolCalls: Array.isArray(payload.toolCalls) ? payload.toolCalls : [],
                finishReason: payload.finishReason,
                model: payload.model,
            };
        }
        return null;
    };
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (value) buf += decoder.decode(value, { stream: true });
            let cut = buf.indexOf("\n\n");
            while (cut >= 0) {
                const frame = buf.slice(0, cut);
                buf = buf.slice(cut + 2);
                cut = buf.indexOf("\n\n");
                const r = handle(frame);
                if (r) return r;
            }
            if (done) break;
        }
        const r = handle(buf.trim());
        if (r) return r;
        throw new Error("模型连接中断（没有收到结束帧）");
    } finally {
        reader.releaseLock();
    }
}
