/**
 * API 站点的本地缓存 —— 内存 + localStorage。
 *
 * ★ 2026-12-17：网关真相在后端 user_ai_providers（密钥只在服务端）。
 *   本层只缓存 name / base_url / protocol / models，便于「新建 API」表单回显，
 *   以及把曾存过的站点 import 到服务端（同 URL 不覆盖 Key）。
 *   保存成功后应清空 api_key 字段，避免明文留在浏览器。
 */
import { useSyncExternalStore } from "react";

/**
 * 模型分类 —— 源码 tc("api.llm"/"api.image"/"api.video"/"api.audio"/"api.other")。
 * ★ 2026-12-20 扩展（模型识别修复 + 新建 API 页重做）：新增 "vision"/"image-gen"/
 *   "video-gen" 三个更细的值，和后端 services/modelKind.js 的 inferModelCaps() 输出
 *   对齐，也是 imageGenNode.tsx 已经在用的标记（caps.includes("image-gen")）——
 *   不是新概念，只是把之前只在后端/Agent 生图节点里出现的值补进前端这个联合类型，
 *   省得到处用裸字符串。
 *   "image" 仍然保留：表示"这个模型能处理图片"的宽口径（看图或生图都算），
 *   "image-gen"/"video-gen" 是更强的"确认能生成"信号。
 */
export type ModelCap = "llm" | "image" | "video" | "audio" | "other" | "vision" | "image-gen" | "video-gen";

/**
 * ★ 2026-12-20 模型识别修复 + 新建 API 页重做：
 *   userConfirmed —— 这个模型的 caps 是否被用户在页面上手动确认/修改过（或手动添加）。
 *     true  = 「重新拉取模型」合并时保留原样，不被自动识别结果覆盖。
 *     false/未设 = 自动识别得到的"默认建议值"，下次拉取可以被新的识别结果刷新。
 *   protocolOverride —— 该模型的独立协议（占位：目前只有 "default" 一个选项）。
 *   pricingEnabled —— 「输出规格与价格」区的计价开关占位，不做真实计价逻辑。
 */
export type SiteModel = {
    model: string;
    name?: string;
    caps: ModelCap[];
    userConfirmed?: boolean;
    protocolOverride?: string;
    pricingEnabled?: boolean;
};

export type ApiSite = {
    id: string;
    name: string;
    base_url: string;
    api_key: string;
    protocol: string;
    enabled: boolean;
    models: SiteModel[];
    sort: number;
    /**
     * ★ 2026-12-20 新建 API 页重做：站点 Logo 的本地预览（data URL）。
     * 后端 user_ai_providers 表目前没有 logo 字段，这里只做前端本地缓存
     * （和本文件头部注释里"只缓存展示用数据"的既有原则一致）——换一台设备/
     * 清空 localStorage 会丢失，这是已知的简化点，不是数据丢失风险（Logo 本身
     * 不是业务数据）。
     */
    logo?: string;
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
        logo: input.logo ?? (idx >= 0 ? sites[idx].logo : undefined),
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

/** 只更新某站点的本地 Logo 预览，不动其他字段（上传 Logo 按钮用） */
export function setSiteLogo(id: string, logo: string): void {
    sites = sites.map((s) => (s.id === id ? { ...s, logo } : s));
    persist();
    publish();
}

/** 按 base_url 找本地缓存的 Logo（保存/编辑时站点 id 还没定下来也能查） */
export function findSiteLogoByBaseUrl(baseUrl: string): string | undefined {
    const target = baseUrl.trim().replace(/\/+$/, "");
    return sites.find((s) => s.base_url.trim().replace(/\/+$/, "") === target)?.logo;
}
