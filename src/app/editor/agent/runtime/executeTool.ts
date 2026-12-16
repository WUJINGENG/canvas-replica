/**
 * agent/runtime/executeTool.ts — shared executor for sidebar Agent and MCP
 */
import { TOOL_TITLES, type AgentToolContext, type AgentToolDef } from "../tools/registry";
import { CanvasNodeAmbiguityError, type AgentActivity, type AgentConfirmation, type AgentToolResult } from "../types";
import { asReplay, type IdempotencyStore } from "./idempotency";
import {
    CanvasRiskConfirmError,
    confirmationFromAmbiguity,
    confirmationFromRisk,
} from "./confirmation";

export type ExecuteToolCall = {
    id: string;
    name: string;
    args: Record<string, unknown>;
};

export type ExecuteToolOutput = {
    result: AgentToolResult;
    confirmation?: AgentConfirmation;
};

const newId = () => globalThis.crypto?.randomUUID?.() || `agent_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

export async function executeTool(
    call: ExecuteToolCall,
    defs: readonly AgentToolDef[],
    ctx: AgentToolContext,
    opts?: {
        onActivity?: (a: AgentActivity) => void;
        idempotency?: IdempotencyStore;
        requireRequestIdForWrites?: boolean;
    },
): Promise<ExecuteToolOutput> {
    const onActivity = opts?.onActivity;
    const def = defs.find((t) => t.name === call.name);
    const base: AgentActivity = {
        id: call.id,
        kind: "canvas-tool",
        name: call.name,
        title: TOOL_TITLES[call.name] || call.name,
        status: "running",
        args: call.args,
    };
    onActivity?.({ ...base });

    if (!def) {
        const msg = `未知工具：${call.name}`;
        onActivity?.({ ...base, status: "error", error: msg });
        return { result: { ok: false, message: msg } };
    }

    if (!def.readOnly && !ctx.canEdit) {
        const msg = "当前画布为只读，不能执行修改。";
        onActivity?.({ ...base, status: "error", error: msg });
        return { result: { ok: false, message: msg } };
    }

    const requestId = String(call.id || "").trim();
    if (!def.readOnly && opts?.requireRequestIdForWrites && !requestId) {
        const msg = "写工具缺少 requestId。";
        onActivity?.({ ...base, status: "error", error: msg });
        return { result: { ok: false, message: msg } };
    }

    if (!def.readOnly && requestId && opts?.idempotency) {
        const hit = opts.idempotency.get(requestId);
        if (hit) {
            const replayed = asReplay(hit);
            onActivity?.({ ...base, status: "success", result: replayed });
            return { result: replayed };
        }
    }

    /* 确认标记只在编排层对「模型自写」剥离；用户确认回放与 MCP confirmToken 必须保留 */
    const args = { ...call.args };

    try {
        const result = await def.run(args, ctx);
        if (result.ok && !result.requiresConfirmation && !def.readOnly && requestId && opts?.idempotency) {
            opts.idempotency.setSuccess(requestId, result);
        }
        onActivity?.({
            ...base,
            status: result.requiresConfirmation ? "needs-confirmation" : result.ok ? "success" : "error",
            result,
            ...(result.ok || result.requiresConfirmation ? {} : { error: result.message }),
        });
        return { result };
    } catch (error) {
        if (error instanceof CanvasNodeAmbiguityError) {
            const confirmation = confirmationFromAmbiguity(newId(), call.name, args, error);
            onActivity?.({ ...base, status: "needs-confirmation", result: { candidates: error.candidates } });
            return {
                result: { ok: false, message: error.message, requiresConfirmation: true, candidates: error.candidates },
                confirmation,
            };
        }
        if (error instanceof CanvasRiskConfirmError) {
            const confirmation = confirmationFromRisk(newId(), call.name, args, error);
            onActivity?.({ ...base, status: "needs-confirmation", result: { risk: error.message } });
            return {
                result: { ok: false, message: error.message, requiresConfirmation: true, candidates: confirmation.candidates },
                confirmation,
            };
        }
        if ((error as { name?: string })?.name === "AbortError") throw error;
        const msg = String((error as Error)?.message ?? error);
        onActivity?.({ ...base, status: "error", error: msg });
        return { result: { ok: false, message: msg } };
    }
}
