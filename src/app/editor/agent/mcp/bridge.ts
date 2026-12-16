/**
 * agent/mcp/bridge.ts — register open canvas with backend MCP gateway; poll & executeTool
 * Only the currently open canvas is registered (D4).
 */
import { requestBase, getToken } from "../../../platform/backend";
import { executeTool } from "../runtime/executeTool";
import { createIdempotencyStore } from "../runtime/idempotency";
import { ALL_TOOLS } from "../orchestrator";
import { toolsFor, toolSpecsOf, type AgentToolContext } from "../tools/registry";

export type McpBridgeHandles = {
    canvasId: string;
    canEdit: boolean;
    getCtx: () => AgentToolContext;
    historySuspend: () => void;
    historyResume: () => void;
};

type PendingCall = { callId: string; name: string; args: Record<string, unknown>; requestId?: string };

let timer: ReturnType<typeof setTimeout> | null = null;
let connectionId = "";
let stopped = true;
let handles: McpBridgeHandles | null = null;
const idempotency = createIdempotencyStore();

async function reregister(): Promise<void> {
    if (stopped || !handles || !getToken()) return;
    try {
        const res = await requestBase<{ success?: boolean; connectionId?: string }>("/api", "/mcp/bridge/register", {
            method: "POST",
            body: JSON.stringify({ canvasId: handles.canvasId, canEdit: handles.canEdit }),
        });
        connectionId = String(res?.connectionId || "");
    } catch {
        connectionId = "";
    }
}

async function tick(): Promise<void> {
    if (stopped || !handles || !getToken()) return;
    try {
        if (!connectionId) await reregister();
        if (!connectionId) return;
        const res = await requestBase<{ success?: boolean; calls?: PendingCall[] }>(
            "/api",
            `/mcp/bridge/poll?connectionId=${encodeURIComponent(connectionId)}&canvasId=${encodeURIComponent(handles.canvasId)}`,,
            { method: "GET" },
        );
        const calls = Array.isArray(res?.calls) ? res.calls : [];
        for (const call of calls) {
            await runOne(call);
        }
    } catch {
        connectionId = "";
    } finally {
        if (!stopped) timer = setTimeout(() => void tick(), 800);
    }
}

async function runOne(call: PendingCall): Promise<void> {
    if (!handles) return;
    const defs = toolsFor("task", handles.canEdit, ALL_TOOLS);
    const requestId = String(call.requestId || call.callId || "");
    let suspended = false;
    try {
        handles.historySuspend();
        suspended = true;
        const { result, confirmation } = await executeTool(
            { id: requestId, name: call.name, args: call.args || {} },
            defs,
            handles.getCtx(),
            { idempotency },
        );
        await requestBase("/api", "/mcp/bridge/result", {
            method: "POST",
            body: JSON.stringify({
                connectionId,
                callId: call.callId,
                ok: result.ok,
                result,
                confirmation: confirmation
                    ? {
                          needsConfirmation: true,
                          kind: confirmation.kind,
                          confirmToken: confirmation.kind === "confirm-risk" ? confirmation.candidates[0]?.nodeId : undefined,
                          selectionArgument: confirmation.selectionArgument,
                          riskSummary: confirmation.riskSummary,
                          candidates: confirmation.candidates,
                          toolName: confirmation.toolName,
                          args: confirmation.args,
                      }
                    : undefined,
            }),
        });
    } catch (e) {
        try {
            await requestBase("/api", "/mcp/bridge/result", {
                method: "POST",
                body: JSON.stringify({
                    connectionId,
                    callId: call.callId,
                    ok: false,
                    result: { ok: false, message: e instanceof Error ? e.message : String(e) },
                }),
            });
        } catch {
            /* ignore */
        }
    } finally {
        if (suspended) handles.historyResume();
    }
}

export async function startMcpBridge(next: McpBridgeHandles): Promise<void> {
    handles = next;
    stopped = false;
    idempotency.clear();
    connectionId = "";
    if (!getToken()) return;
    await reregister();
    if (!connectionId) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void tick(), 200);
}

export function stopMcpBridge(): void {
    stopped = true;
    handles = null;
    connectionId = "";
    if (timer) clearTimeout(timer);
    timer = null;
}

export function mcpToolSpecs(canEdit: boolean) {
    return toolSpecsOf(toolsFor("task", canEdit, ALL_TOOLS));
}
