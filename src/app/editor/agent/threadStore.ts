/**
 * agent/threadStore.ts —— 画布 Agent 线程存后端（2026-12-16）
 *
 * 后端复用 /api/ai/sessions（会话一行 + 消息一行一条，按消息 id upsert）：
 *   会话   scope = "canvas-agent"、canvasId = 本画布；sessionId = 线程 id
 *   消息   body = AgentMessage 原样（id 即 message.id）
 *
 * 口径：
 *   · 后端是权威；localStorage 只当离线缓存（后端不可达时照常能用、能看本机历史）
 *   · 增量写：只写内容变了的消息（按消息签名比对），不整会话覆盖 → 两个标签页不会互相盖掉
 *   · 本机旧线程（只在 localStorage 里）首次连上后端时上传一次
 *   · 失败不打断对话：同步失败只记在 lastError，下一轮再试
 *
 * 纯逻辑 + 注入 request（测试直接喂假后端）。
 */
import type { AgentMessage, AgentThread } from "./types";
import { THREAD_LIMIT, threadTitleOf } from "./threads";

export const AGENT_SCOPE = "canvas-agent";

/** 与 requestBase 同签名的最小子集（测试注入假实现）*/
export type RequestFn = <T>(path: string, init?: { method?: string; body?: string }) => Promise<T>;

type SessionRow = { sessionId: string; title: string; updatedAt: string; messageCount: number };

/** 消息签名：内容变了才重写（活动卡状态、确认、文字都算内容）*/
export const messageSig = (m: AgentMessage): string => JSON.stringify(m);

export function createThreadStore(request: RequestFn, canvasId: string) {
    /** 已同步到后端的消息签名：threadId → (messageId → sig) */
    const synced = new Map<string, Map<string, string>>();
    /** 后端已存在的会话 */
    const known = new Set<string>();
    /** 后端记录的标题（变了才 PATCH）*/
    const titles = new Map<string, string>();
    let lastError = "";

    const ensureSession = async (id: string, title: string) => {
        if (known.has(id)) return;
        try {
            await request("/ai/sessions", { method: "POST", body: JSON.stringify({ sessionId: id, title, scope: AGENT_SCOPE, canvasId }) });
        } catch (e) {
            /* 409 = 已存在（别的标签页建过）→ 当作成功 */
            if ((e as { status?: number })?.status !== 409) throw e;
        }
        known.add(id);
        titles.set(id, title);
    };

    return {
        get lastError() {
            return lastError;
        },

        /** 列本画布的线程（只元数据；消息点开时再取）*/
        async list(): Promise<AgentThread[]> {
            const res = await request<{ data?: { items?: SessionRow[] } }>(
                `/ai/sessions?scope=${AGENT_SCOPE}&canvasId=${encodeURIComponent(canvasId)}&pageSize=${THREAD_LIMIT}`,
            );
            const items = res?.data?.items ?? [];
            for (const it of items) {
                known.add(it.sessionId);
                titles.set(it.sessionId, it.title || "");
            }
            return items.map((it) => ({
                id: it.sessionId,
                title: it.title || "新对话",
                messages: [],
                updatedAt: Date.parse(it.updatedAt) || 0,
                remoteCount: Number(it.messageCount) || 0,
            }));
        },

        /** 取一个线程的全部消息（分页拉完；上限 400 条）*/
        async messages(id: string): Promise<AgentMessage[]> {
            const out: AgentMessage[] = [];
            let before: number | null = null;
            for (let guard = 0; guard < 4; guard += 1) {
                const q: string = before === null ? "" : `&before=${before}`;
                const res = await request<{ data?: { items?: { seq: number; message: AgentMessage }[]; hasMore?: boolean; nextBefore?: number | null } }>(
                    `/ai/sessions/${encodeURIComponent(id)}/messages?limit=100${q}`,
                );
                const items = res?.data?.items ?? [];
                out.unshift(...items.map((x) => x.message).filter((m) => m && typeof m.id === "string"));
                if (!res?.data?.hasMore || res.data.nextBefore == null) break;
                before = res.data.nextBefore;
            }
            const sigs = new Map<string, string>();
            for (const m of out) sigs.set(m.id, messageSig(m));
            synced.set(id, sigs);
            known.add(id);
            return out;
        },

        /** 增量保存：建会话（必要时）→ 只写变了的消息 → 标题变了改标题 */
        async save(id: string, list: readonly AgentMessage[]): Promise<void> {
            if (!id || !list.length) return;
            try {
                const title = threadTitleOf(list);
                await ensureSession(id, title);
                const sigs = synced.get(id) ?? new Map<string, string>();
                for (const m of list) {
                    const sig = messageSig(m);
                    if (sigs.get(m.id) === sig) continue;
                    await request(`/ai/sessions/${encodeURIComponent(id)}/messages`, { method: "POST", body: JSON.stringify({ message: m }) });
                    sigs.set(m.id, sig);
                }
                synced.set(id, sigs);
                /* 标题跟第一条用户消息走；与后端记录不同才改（新会话建时已带标题）*/
                if (titles.get(id) !== title) {
                    await request(`/ai/sessions/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ title }) });
                    titles.set(id, title);
                }
                lastError = "";
            } catch (e) {
                lastError = e instanceof Error ? e.message : String(e);
            }
        },

        async remove(id: string): Promise<void> {
            try {
                await request(`/ai/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
            } catch (e) {
                if ((e as { status?: number })?.status !== 404) {
                    lastError = e instanceof Error ? e.message : String(e);
                    return;
                }
            }
            known.delete(id);
            synced.delete(id);
            titles.delete(id);
        },

        /**
         * 本机旧线程上传（只上传后端没有的；已存在的不覆盖）。返回上传了几个。
         * 有消息才上传；失败的留到下次。
         */
        async migrateLocal(local: readonly AgentThread[]): Promise<number> {
            let n = 0;
            for (const t of local) {
                if (known.has(t.id) || !t.messages.length) continue;
                await this.save(t.id, t.messages);
                if (known.has(t.id)) n += 1;
            }
            return n;
        },
    };
}

export type ThreadStore = ReturnType<typeof createThreadStore>;

/**
 * 合并后端列表与本机缓存：后端为准；本机有、后端没有的保留（还没上传 / 离线时建的）。
 * 同 id：取后端元数据，消息用本机缓存（打开时再从后端拉最新）。
 */
export function mergeThreads(remote: readonly AgentThread[], local: readonly AgentThread[]): AgentThread[] {
    const byId = new Map(local.map((t) => [t.id, t] as const));
    const merged: AgentThread[] = remote.map((r) => {
        const l = byId.get(r.id);
        return l ? { ...r, messages: l.messages, updatedAt: Math.max(r.updatedAt, l.updatedAt) } : r;
    });
    const seen = new Set(remote.map((r) => r.id));
    for (const l of local) if (!seen.has(l.id)) merged.push(l);
    return merged.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, THREAD_LIMIT);
}
