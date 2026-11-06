/**
 * API 站点的数据层 —— 内存 + localStorage（本轮只做界面，不接线）。
 *
 * 【字段来源】标的真实存储 `data/providers.json`（已读）：
 *   id / name / base_url / api_key / protocol / models[{model, name, caps[]}] / enabled / sort
 *
 * 【将来接线点】服务端 index.ts（已核对行号）：
 *   GET  /api/providers L2425 · POST /api/providers L2594
 *   POST /api/providers/:id/enabled L2642 · DELETE /api/providers/:id L2646
 *   GET  /api/canvas/engines L3866（画布读引擎列表）
 */
import { useSyncExternalStore } from "react";

/** 模型分类 —— 源码 tc("api.llm"/"api.image"/"api.video"/"api.audio"/"api.other") */
export type ModelCap = "llm" | "image" | "video" | "audio" | "other";

export type SiteModel = { model: string; name?: string; caps: ModelCap[] };

export type ApiSite = {
    id: string;
    name: string;
    base_url: string;
    api_key: string;
    protocol: string;
    enabled: boolean;
    models: SiteModel[];
    sort: number;
};

/**
 * 连接协议选项 —— 源码 `Ls.value`（ApiSettings 的协议列表）。
 * id/label/summary 取自标的 index bundle 内置的协议目录（已读）：
 *   openai / anthropic / gemini / aliyun-bailian / volcengine / minimax / xai
 */
export const SITE_PROTOCOLS: { id: string; label: string; summary: string }[] = [
    { id: "openai", label: "OpenAI 兼容平台", summary: "OpenAI Compatible Bearer 平台连接协议。" },
    { id: "anthropic", label: "Anthropic 兼容平台", summary: "Anthropic Messages 协议。" },
    { id: "gemini", label: "Gemini 官方", summary: "Google AI Studio · Gemini 原生 API" },
    { id: "aliyun-bailian", label: "阿里云百炼", summary: "千问及百炼托管模型 · OpenAI 兼容" },
    { id: "volcengine", label: "火山方舟", summary: "豆包对话、Seedream 图片与 Seedance 视频" },
    { id: "minimax", label: "MiniMax", summary: "MiniMax 官方 · 对话、图片、视频与语音" },
    { id: "xai", label: "Grok 官方", summary: "xAI 官方模型 · Grok API" },
];

const STORAGE_KEY = "canvas-replica.api-sites.v1";

const listeners = new Set<() => void>();
let sites: ApiSite[] = load();
let snapshot = { sites };

function load(): ApiSite[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as ApiSite[]) : [];
    } catch {
        return [];
    }
}

function persist(): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sites));
    } catch {
        /* 存储不可用时只保留内存态 */
    }
}

function publish(): void {
    snapshot = { sites };
    for (const l of listeners) l();
}

export function subscribeSettings(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function getSettingsSnapshot(): { sites: ApiSite[] } {
    return snapshot;
}

export function useApiSites(): ApiSite[] {
    return useSyncExternalStore(subscribeSettings, getSettingsSnapshot, getSettingsSnapshot).sites;
}

function newId(): string {
    return crypto.randomUUID?.() || `site_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function saveSite(input: Omit<ApiSite, "id" | "sort"> & { id?: string }): ApiSite {
    const idx = input.id ? sites.findIndex((s) => s.id === input.id) : -1;
    const site: ApiSite = {
        id: input.id || newId(),
        name: input.name.trim(),
        base_url: input.base_url.trim(),
        api_key: input.api_key,
        protocol: input.protocol,
        enabled: input.enabled,
        models: input.models,
        sort: idx >= 0 ? sites[idx].sort : sites.length,
    };
    sites = idx >= 0 ? sites.map((s) => (s.id === site.id ? site : s)) : [...sites, site];
    persist();
    publish();
    return site;
}

export function removeSite(id: string): void {
    sites = sites.filter((s) => s.id !== id);
    persist();
    publish();
}

export function setSiteEnabled(id: string, enabled: boolean): void {
    sites = sites.map((s) => (s.id === id ? { ...s, enabled } : s));
    persist();
    publish();
}
