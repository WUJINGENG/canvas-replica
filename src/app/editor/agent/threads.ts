/**
 * agent/threads.ts —— 对话线程的本地持久化（纯函数 + 一个 storage 参数，便于测试）
 *
 * 照标的 CanvasAgentPanel：
 *   键      `dxos:canvas-agent:threads:{canvasId}` → 本项目前缀 `costpro:`（L11297）
 *   上限    30 个，按 updatedAt 新→旧（L11325 / L11340）
 *   标题    第一条用户消息前 32 字，否则「新对话」（Vt L11300）
 * 用户 2026-12-16 定：首版存本地；字段形状对齐后端 /ai/sessions（id/title/messages/updatedAt），以后可迁。
 */
import type { AgentMessage, AgentThread } from "./types";

export const THREAD_LIMIT = 30;
export const TITLE_LIMIT = 32;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export const threadsKeyOf = (canvasId: string): string => `costpro:canvas-agent:threads:${canvasId || "unknown"}`;

/** 线程标题（标的 Vt）*/
export function threadTitleOf(messages: readonly AgentMessage[]): string {
    const first = messages.find((m) => m.role === "user")?.text.trim();
    return first ? first.slice(0, TITLE_LIMIT) : "新对话";
}

/** 读：坏数据 / 非数组 → 空（不抛）*/
export function loadThreads(storage: StorageLike | null | undefined, canvasId: string): AgentThread[] {
    if (!storage) return [];
    try {
        const raw = JSON.parse(storage.getItem(threadsKeyOf(canvasId)) || "[]");
        if (!Array.isArray(raw)) return [];
        return raw
            .filter((t) => t && typeof t.id === "string" && Array.isArray(t.messages))
            .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
            .slice(0, THREAD_LIMIT);
    } catch {
        return [];
    }
}

/** 写：配额满 / 隐私模式 → 静默（与标的 Dt 同口径，不因存不上而打断对话）*/
export function saveThreads(storage: StorageLike | null | undefined, canvasId: string, threads: readonly AgentThread[]): void {
    if (!storage) return;
    try {
        storage.setItem(threadsKeyOf(canvasId), JSON.stringify(threads.slice(0, THREAD_LIMIT)));
    } catch {
        /* 存不上不影响当前对话 */
    }
}

/**
 * 把当前线程并入列表（标的 $t）：没有消息不存；同 id 替换并移到最前；超限截断。
 * 运行中的活动卡状态原样存（重开时能看到"上次停在哪"）。
 */
export function upsertThread(
    threads: readonly AgentThread[],
    id: string,
    messages: readonly AgentMessage[],
    now = Date.now(),
): AgentThread[] {
    if (!id || !messages.length) return threads.slice();
    const current: AgentThread = { id, title: threadTitleOf(messages), messages: messages.map((m) => ({ ...m })), updatedAt: now };
    return [current, ...threads.filter((t) => t.id !== id)].slice(0, THREAD_LIMIT);
}

export function removeThread(threads: readonly AgentThread[], id: string): AgentThread[] {
    return threads.filter((t) => t.id !== id);
}
