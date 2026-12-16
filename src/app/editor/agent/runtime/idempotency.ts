/**
 * agent/runtime/idempotency.ts — write-tool replay cache by requestId (B9)
 */
import type { AgentToolResult } from "../types";

export type IdempotencyStore = {
    get(requestId: string): AgentToolResult | undefined;
    setSuccess(requestId: string, result: AgentToolResult): void;
    clear(): void;
};

export function createIdempotencyStore(): IdempotencyStore {
    const map = new Map<string, AgentToolResult>();
    return {
        get: (requestId) => {
            const id = String(requestId || "").trim();
            if (!id) return undefined;
            return map.get(id);
        },
        setSuccess: (requestId, result) => {
            const id = String(requestId || "").trim();
            if (!id || !result?.ok) return;
            if (result.requiresConfirmation) return;
            map.set(id, result);
        },
        clear: () => map.clear(),
    };
}

export function asReplay(result: AgentToolResult): AgentToolResult {
    const details = typeof result.details === "object" && result.details ? { ...(result.details as Record<string, unknown>) } : {};
    return {
        ...result,
        message: result.message || "已按相同 requestId 返回上次结果（未重复执行）。",
        details: { ...details, replayed: true },
    };
}
