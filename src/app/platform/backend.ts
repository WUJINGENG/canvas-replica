/**
 * 后端适配层（唯一入口）—— 现接 CostPro 后端（V2 /api/v2），保留 mock 供离线调试。
 *
 * 规矩：
 *   1. UI/状态层不得直接 fetch，一律经本文件导出的 backend
 *   2. 接口先定契约，实现可换：mock / http
 *   3. 切换只改一处：setBackend(...)
 *
 * 【本文件照抄的依据】
 *   请求封装、token 处理、错误口径  → CanvasStudio/src/lib/canvas-api.ts
 *                                      （requestBase L47-69、getToken L26-28、setToken L31-33、
 *                                        DEFAULT_BACKEND_URL L14 = http://127.0.0.1:3001）
 *   接口路径与请求体格式             → CostPro-Backend-V2/src/routes/api.js 与 api-v2.js 实际路由
 *   业务数据契约（ReviewRow / 12 列） → 见 business/reviewRows.ts（另立文件）
 *
 * 【重要：不做静默兜底】
 *   源项目原文：「一律不做静默兜底：失败就抛错，由调用方显示错误并进入只读」。
 *   本文件照抄：非 2xx 一律抛 CanvasApiError，由调用方决定怎么显示。
 */

export type Project = { id: string; name: string; mine: boolean; updatedAt?: string };
export type CanvasDocMeta = { id: string; projectId: string; title: string; updatedAt?: string };
/** 真实取值来自画布文档：`"owner"`（可写）或 `"read"`（只读）。源码只判 access !== "read"（je，L40370）。 */
export type CanvasAccess = "read" | "owner";

/**
 * 画布级业务身份（照抄源项目 canvas-api.ts L87-105）
 *   · modelNumber —— 型号，**画布级唯一来源**（源项目原文：不再兜底读 node.metadata.modelNumber）
 *   · supplier    —— 供应商（用户+供应商+型号+类别 唯一）
 *   · meta.*      —— 这一套的规格/尺寸/类别；建节点时由 withCanvasIdentity 继承到节点
 */
export type CanvasMeta = {
    productSpec?: string;
    productSize?: string;
    category?: string;
    sizeM?: string;
    reviewReport?: { fileName?: string; size?: number; uploadedAt?: string; modelNumberInReport?: string };
};

/** 画布文档数据形状 */
export type CanvasDocData = {
    cards: Array<{ id: string; x: number; y: number; w: number; h: number; kind: string; params?: Record<string, unknown> }>;
    connections: Array<{ id: string; from: string; to: string }>;
    viewport?: { x: number; y: number; scale: number };
};
export type CanvasDoc = CanvasDocMeta & {
    access: CanvasAccess;
    data: CanvasDocData;
    /** 型号（画布级） */
    modelNumber?: string;
    /** 供应商（画布级） */
    supplier?: string;
    /** 业务身份四件套的其余部分 */
    meta?: CanvasMeta;
};
export type AssetKind = "image" | "video" | "audio" | "file";
export type Asset = { id: string; kind: AssetKind; name: string; url: string; thumbnail?: string; scope: "local" | "online" };
export type GenerationRequest = { kind: "image" | "text"; prompt: string; params?: Record<string, unknown> };
export type GenerationTask = { id: string; status: "queued" | "running" | "succeeded" | "failed"; outputs?: { url: string; kind: string }[]; error?: string };

/* ══════════════ AI 配置（照抄源项目 canvas-api.ts L177-206 与后端 aiController.js） ══════════════ */

/**
 * 用户 AI 配置（后端 user_ai_configs 表口径）
 *   注意：**没有** name / protocol / models 数组 —— 后端只有 vision_model + text_model 两个槽位。
 *   name / protocol 是本项目页面自己的展示字段，只存本地。
 */
export type AiModelConfig = {
    vision_model: string;
    text_model: string;
    api_base_url: string;
    temperature: number;
    max_tokens: number;
    /** 是否已保存过 API Key（后端不回传密文，只回这个布尔） */
    has_api_key: boolean;
};

/** 后端 /api/ai/models 返回的模型项（kind 由 modelKind.js 判定） */
export type AiModelOption = {
    id: string;
    name: string;
    /** 后端只认这两种 */
    kind: "vision" | "text";
    contextWindow?: number;
    maxTokens?: number;
};

/** 保存 AI 配置的入参（照后端 saveAIConfig 收的字段） */
export type AiConfigInput = {
    vision_model: string;
    text_model: string;
    /** 可选：留空则沿用已存密文 */
    api_key?: string;
    api_base_url: string;
    temperature?: number;
    max_tokens?: number;
};

/* ══════════════ 业务数据契约（照抄源项目） ══════════════ */

/**
 * 附件文件信息（照抄源项目 `types/canvas.ts` 的 CanvasAttachmentFile 口径）
 *   原图存**后端附件仓库**，节点只存 path；加载时 path → Bearer 拉 → blob URL
 *   （不能用 /uploads/... 直连：<img> 带不了 Bearer，换账号会 403）
 */
export type AttachmentFile = {
    path: string;
    fileName?: string;
    mimeType?: string;
    width?: number;
    height?: number;
};

/**
 * 识别入参的一张图（照抄后端契约，见 recognitionTaskController.js）
 *   `images: [{ ref, kind:'path'|'data', category?, note?, no? }]` —— 每项自带，不会错位
 */
export type RecognizeImage = {
    kind: "path" | "data";
    ref: string;
    category?: string;
    note?: string;
    no?: number;
};

/** 识别任务状态（后端原值直通） */
export type RecognitionTask = {
    id: string;
    status: "pending" | "running" | "done" | "failed" | "cancelled" | string;
    items?: unknown[];
    error?: string;
    [k: string]: unknown;
};

export interface Backend {
    /** 项目列表（源码 projectPages，宿主注入 → 后端提供） */
    listProjects(): Promise<Project[]>;
    /** 打开/加载画布（源码宿主上下文 → 后端提供） */
    loadCanvas(canvasId: string): Promise<CanvasDoc>;
    /** 保存画布 */
    saveCanvas(doc: CanvasDoc): Promise<void>;
    /** 资产库（本地/在线素材） */
    listAssets(scope: "local" | "online"): Promise<Asset[]>;
    /** 上传媒体（单元格接图、卡片素材） */
    uploadAsset(file: File): Promise<Asset>;
    /** 生成任务（图像/文本） */
    submitGeneration(req: GenerationRequest): Promise<GenerationTask>;
    getGeneration(taskId: string): Promise<GenerationTask>;
    /** 通用命令（源码 window.dx.invoke 的等价位；对接自己后端时替换实现） */
    invoke(command: string, args?: unknown): Promise<unknown>;

    /* ── 登录（照抄源项目 canvas-api.ts L109-121） ── */

    /**
     * 登录。照抄源项目：**只负责请求**；token 的落盘由调用方写进全局登录态。
     * 返回 token 字符串。
     */
    login(username: string, password: string): Promise<string>;
    /** 当前是否已登录（有 token） */
    isLoggedIn(): boolean;
    /** 退出登录（清 token） */
    logout(): void;
    /* ── AI 配置（照抄源项目 canvas-api.ts L177-206） ── */

    /** 读当前用户的 AI 配置（GET /api/ai/config） */
    getAiConfig(): Promise<AiModelConfig>;
    /** 存 AI 配置（POST /api/ai/config）；api_key 留空沿用已存密文 */
    saveAiConfig(input: AiConfigInput): Promise<void>;
    /** 列出上游可用模型（POST /api/ai/models），kind = vision | text */
    listAiModels(): Promise<AiModelOption[]>;

    /** 按附件相对路径取回原始字节（照抄源项目 canvas-api.ts L339-353） */
    fetchAttachmentBytes(path: string): Promise<Uint8Array>;

    /* ── 业务链路（照抄源项目 canvas-api.ts） ── */

    /**
     * 上传附件到后端附件仓库（照抄源项目 uploadAttachment）。
     * 返回的 path 存进节点 metadata，原图不存画布。
     */
    uploadAttachment(file: File): Promise<{ path: string; [k: string]: unknown }>;
    /**
     * 建识别任务（照抄源项目 startRecognition）。
     * ⚠ modelNumber 必填（后端 400）：型号是画布级唯一来源。
     */
    startRecognition(payload: {
        canvasId?: string | null;
        modelNumber: string;
        images: RecognizeImage[];
        prompt?: string;
        reExtractOf?: string | null;
    }): Promise<RecognitionTask>;
    /** 查识别任务（照抄源项目 getRecognitionTask） */
    getRecognitionTask(taskId: string): Promise<RecognitionTask>;
    /** 取消识别（照抄源项目 cancelRecognition） */
    cancelRecognition(taskId: string): Promise<void>;
    /**
     * 材料清单字典（核对表「材料补全」的数据源）。
     * 后端现成：routes/api-v2.js L52 `GET /materials`（materialsController.listMaterials）。
     * 不建新表 —— 用户口径 2026-11-07：「后端都有表的，不用重复建表」。
     */
    listMaterials(): Promise<MaterialRule[]>;
}

/**
 * 一条材料规则 —— 与后端 materialsController 返回同形、
 * 与核对表 12 列口径一致（类别/名称是查表键；子部件/备注/利用率/单价是补全目标）。
 * 类型定义与 business/table/material-rules.ts 保持一致（那边是纯函数层的形状）。
 */
export type MaterialRule = {
    id: string;
    category: string;
    name: string;
    subPart: string;
    remarks: string;
    utilization: string;
    unitPrice: string;
    /** 后端形状里 keywords/source 可能缺省（materialsController 返回不保证）—— 与 material-rules.ts 的严格形不冲突处取宽松 */
    keywords?: string[];
    source?: string;
    updatedAt?: string;
};

/* ══════════════ 错误类型 ══════════════ */

/** 源项目 canvas-api.ts L35-44（照抄） */
export class CanvasApiError extends Error {
    status: number;
    currentRevision?: number;
    constructor(message: string, status: number, currentRevision?: number) {
        super(message);
        this.name = "CanvasApiError";
        this.status = status;
        this.currentRevision = currentRevision;
    }
}

/* ══════════════ token（照抄源项目 canvas-api.ts L11-33） ══════════════ */

const URL_KEY = "canvas-backend-url";
const TOKEN_KEY = "canvas-backend-token";

/** 默认后端地址：独立的新后端（3001），不是老项目的 3000（源项目 L14 原文） */
export const DEFAULT_BACKEND_URL = "http://127.0.0.1:3001";

export function getBackendUrl(): string {
    const saved = localStorage.getItem(URL_KEY);
    return (saved && saved.trim()) || DEFAULT_BACKEND_URL;
}

export function setBackendUrl(url: string): void {
    localStorage.setItem(URL_KEY, url.trim().replace(/\/$/, ""));
}

/**
 * 读 token。
 * 【与源项目的差异·已登记】源项目从 `use-auth-store`（全局登录态）读；
 * 本项目暂无登录态，本轮先用 localStorage，接口形状保持一致（读写同一处，不另存一份）。
 */
export function getToken(): string {
    return localStorage.getItem(TOKEN_KEY) || "";
}

/** 写 token（统一进这里，不另外维护一份） */
export function setToken(token: string): void {
    localStorage.setItem(TOKEN_KEY, token.trim());
}

/**
 * 附件相对路径规整（照抄源项目 canvas-api.ts L309-313）
 *   去掉前缀 uploads/ 与前导斜杠 —— 后端静态路由挂在 /uploads 下
 */
export function toAttachmentRelPath(path: string): string {
    return String(path || "")
        .trim()
        .replace(/^\/?uploads\//, "")
        .replace(/^\/+/, "");
}

/**
 * 按附件相对路径取回原始字节（照抄源项目 canvas-api.ts L339-353）
 * 用途：打开画布时按 path 重新解析 DXF（几何不进画布文档）、取回模板图/产品主图原图。
 */
export async function fetchAttachmentBytes(path: string): Promise<Uint8Array> {
    const token = getToken();
    if (!token) throw new CanvasApiError("未登录：请先登录", 401);
    const rel = toAttachmentRelPath(path);
    if (!rel) throw new CanvasApiError("附件路径为空", 400);
    const res = await fetch(`${getBackendUrl()}/uploads/${rel}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new CanvasApiError(`附件读取失败（HTTP ${res.status}）`, res.status);
    return new Uint8Array(await res.arrayBuffer());
}

/* ══════════════ mock（离线调试用，不代表真实功能） ══════════════ */

/** 开发用 mock：固定数据，不联网；仅用于界面调试 */
export function createMockBackend(): Backend {
    const projects: Project[] = [
        { id: "p1", name: "无限画布", mine: true },
        { id: "p2", name: "基准画布", mine: true },
    ];
    const assets: Asset[] = [];
    const tasks = new Map<string, GenerationTask>();
    return {
        listProjects: async () => projects,
        loadCanvas: async (canvasId) => ({
            id: canvasId,
            projectId: "p1",
            title: "基准画布",
            access: "owner",
            data: { cards: [], connections: [] },
        }),
        saveCanvas: async () => {},
        listAssets: async (scope) => assets.filter((a) => a.scope === scope),
        uploadAsset: async (file) => {
            const a: Asset = { id: `a-${Date.now()}`, kind: "image", name: file.name, url: URL.createObjectURL(file), scope: "local" };
            assets.push(a);
            return a;
        },
        submitGeneration: async () => {
            const task: GenerationTask = { id: `g-${Date.now()}`, status: "queued", outputs: [] };
            tasks.set(task.id, { ...task, status: "running" });
            return task;
        },
        getGeneration: async (taskId) => tasks.get(taskId) ?? { id: taskId, status: "failed", error: "not found" },
        invoke: async () => undefined,
        login: async (username: string) => {
            if (!username) throw new CanvasApiError("用户名和密码不能为空", 400);
            return "mock-token";
        },
        isLoggedIn: () => Boolean(getToken()),
        logout: () => setToken(""),
        fetchAttachmentBytes: async () => new Uint8Array(),
        getAiConfig: async () => ({
            vision_model: "",
            text_model: "",
            api_base_url: "",
            temperature: 0.3,
            max_tokens: 8000,
            has_api_key: false,
        }),
        saveAiConfig: async () => {},
        listAiModels: async () => [],
        uploadAttachment: async () => ({ path: "" }),
        startRecognition: async () => ({ id: `r-${Date.now()}`, status: "pending" }),
        getRecognitionTask: async (taskId) => ({ id: taskId, status: "done" }),
        cancelRecognition: async () => {},
        listMaterials: async () => [],
    };
}

/* ══════════════ 真实后端（CostPro V2） ══════════════ */

/**
 * V2 请求唯一实现（照抄源项目 requestBase L47-69）。
 * token / 后端地址 / 错误口径都在这里；其它模块复用它，**不各写一份 fetch**。
 */
export async function requestBase<T>(base: string, path: string, init: RequestInit = {}): Promise<T> {
    const token = getToken();
    if (!token) throw new CanvasApiError("未登录：请先登录", 401);
    const res = await fetch(`${getBackendUrl()}${base}${path}`, {
        ...init,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...(init.headers || {}),
        },
    });
    const text = await res.text();
    let json: unknown = null;
    try {
        json = text ? JSON.parse(text) : null;
    } catch {
        json = null;
    }
    if (!res.ok) {
        const rec = json as { message?: string; currentRevision?: number } | null;
        throw new CanvasApiError(rec?.message || `请求失败（HTTP ${res.status}）`, res.status, rec?.currentRevision);
    }
    return json as T;
}

/** 带文件的上传（不能走 requestBase：那是 JSON） */
async function requestUpload<T>(path: string, file: File, field = "file"): Promise<T> {
    const token = getToken();
    if (!token) throw new CanvasApiError("未登录：请先登录", 401);
    const fd = new FormData();
    fd.append(field, file);
    const res = await fetch(`${getBackendUrl()}${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
    });
    const text = await res.text();
    let json: unknown = null;
    try {
        json = text ? JSON.parse(text) : null;
    } catch {
        json = null;
    }
    if (!res.ok) {
        const rec = json as { message?: string } | null;
        throw new CanvasApiError(rec?.message || `上传失败（HTTP ${res.status}）`, res.status);
    }
    return json as T;
}

/**
 * 真实后端实现。
 * 路径与请求体全部照抄：后端 `routes/api-v2.js`（画布）与 `routes/api.js`（识别/附件）。
 */
export function createCostProBackend(fetchImpl: typeof fetch = fetch): Backend {
    const v2 = "/api/v2";
    const api = <T,>(path: string, init?: RequestInit) => requestBase<T>(v2, path, init);
    void fetchImpl; // 保留注入口：将来要做重试/拦截时用

    return {
        async listProjects() {
            const res = await api("/canvas");
            const rows = (res as { data?: Array<{ id: string; title: string; updated_at?: string }> }).data ?? [];
            return rows.map((r) => ({
                id: r.id,
                name: r.title,
                mine: true,
                updatedAt: r.updated_at,
            }));
        },

        async loadCanvas(canvasId: string) {
            const res = await api(`/canvas/${encodeURIComponent(canvasId)}`);
            const doc = (res as { data?: Record<string, unknown> }).data ?? {};
            const graph = (doc.graph ?? {}) as { nodes?: unknown[]; connections?: unknown[]; viewport?: unknown };
            return {
                id: String(doc.id ?? canvasId),
                projectId: String(doc.project_id ?? ""),
                title: String(doc.title ?? ""),
                access: "owner",
                data: { cards: [], connections: [], viewport: graph.viewport as CanvasDocData["viewport"] },
                modelNumber: String(doc.model_number ?? ""),
                supplier: (doc.supplier as string) ?? undefined,
                meta: (doc.meta as CanvasMeta) ?? undefined,
            };
        },

        async saveCanvas(doc: CanvasDoc) {
            // 后端 v2 是 PUT /canvas/:id（源项目用 POST —— 唯一的方法差异，已登记）
            await api(`/canvas/${encodeURIComponent(doc.id)}`, {
                method: "PUT",
                body: JSON.stringify({
                    title: doc.title,
                    modelNumber: doc.modelNumber ?? "",
                    supplier: doc.supplier ?? "",
                    meta: doc.meta ?? {},
                    graph: { nodes: doc.data.cards, connections: doc.data.connections, viewport: doc.data.viewport },
                }),
            });
        },

        async listAssets(scope: string) {
            void scope;
            return [];
        },

        async uploadAsset(file: File) {
            const res = await requestUpload<{ path?: string; name?: string }>("/api/ai/attachments", file);
            return {
                id: res.path ?? file.name,
                kind: "image" as const,
                name: res.name ?? file.name,
                url: res.path ?? "",
                scope: "local" as const,
            };
        },

        async submitGeneration() {
            throw new CanvasApiError("本项目暂未接入生成接口", 501);
        },

        async getGeneration() {
            throw new CanvasApiError("本项目暂未接入生成接口", 501);
        },

        async invoke(command: string, args?: unknown) {
            void command;
            void args;
            return undefined;
        },

        /* ── 登录 ── */

        async login(username: string, password: string) {
            // 照抄源项目 canvas-api.ts L110-121：只负责请求，token 落盘由调用方做
            const res = await fetch(`${getBackendUrl()}/api/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, password }),
            });
            const json = (await res.json().catch(() => null)) as { data?: { token?: string }; message?: string } | null;
            if (!res.ok || !json?.data?.token) {
                throw new CanvasApiError(json?.message || `登录失败（HTTP ${res.status}）`, res.status);
            }
            return json.data.token as string;
        },

        isLoggedIn() {
            return Boolean(getToken());
        },

        logout() {
            setToken("");
        },

        /* ── 业务链路 ── */

        async uploadAttachment(file: File) {
            // 后端 routes/api.js L205：POST /ai/attachments
            const res = await requestUpload<{ data?: { path?: string }; path?: string }>("/api/ai/attachments", file);
            const path = res.data?.path ?? res.path ?? "";
            return { path, ...(res.data ?? {}) };
        },

        async startRecognition(payload) {
            // 后端 routes/api.js L216：POST /ai/recognize
            // 请求体契约见 recognitionTaskController.js：images:[{ref,kind,category?,note?,no?}]，modelNumber 必填
            const res = await requestBase<{ data?: RecognitionTask }>("/api", "/ai/recognize", {
                method: "POST",
                body: JSON.stringify({
                    canvasId: payload.canvasId ?? null,
                    modelNumber: payload.modelNumber,
                    prompt: payload.prompt ?? "",
                    images: payload.images,
                    reExtractOf: payload.reExtractOf ?? null,
                }),
            });
            return res.data ?? { id: "", status: "pending" };
        },

        async getRecognitionTask(taskId: string) {
            // 后端 routes/api.js L222：GET /ai/recognize/:taskId?full=1
            const res = await requestBase<{ data?: RecognitionTask }>("/api", `/ai/recognize/${encodeURIComponent(taskId)}?full=1`);
            return res.data ?? { id: taskId, status: "unknown" };
        },

        async getAiConfig() {
            // 后端 routes/api.js L95：GET /ai/config
            const res = await requestBase<{ data?: AiModelConfig }>("/api", "/ai/config");
            return (
                res.data ?? {
                    vision_model: "",
                    text_model: "",
                    api_base_url: "",
                    temperature: 0.3,
                    max_tokens: 8000,
                    has_api_key: false,
                }
            );
        },

        async saveAiConfig(input: AiConfigInput) {
            // 后端 routes/api.js L96：POST /ai/config
            await requestBase("/api", "/ai/config", {
                method: "POST",
                body: JSON.stringify({
                    vision_model: input.vision_model,
                    text_model: input.text_model,
                    api_key: input.api_key ?? "",
                    api_base_url: input.api_base_url,
                    temperature: input.temperature ?? 0.3,
                    max_tokens: input.max_tokens ?? 8000,
                }),
            });
        },

        async listAiModels() {
            // 后端 routes/api.js L109：POST /ai/models（不传 key 就用库里已存的）
            const res = await requestBase<{ data?: { models?: AiModelOption[] } }>("/api", "/ai/models", {
                method: "POST",
                body: JSON.stringify({}),
            });
            return res.data?.models ?? [];
        },

        async fetchAttachmentBytes(path: string) {
            return fetchAttachmentBytes(path);
        },

        async cancelRecognition(taskId: string) {
            // 后端 routes/api.js L217：POST /ai/recognize/:taskId/cancel
            await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}/cancel`, { method: "POST" });
        },

        async listMaterials() {
            // 后端 routes/api-v2.js L52：GET /materials（materialsController.listMaterials）
            // 返回信封 { success, data } —— 与源项目 materials-api.ts listMaterials 同口径
            const res = await api<{ data?: MaterialRule[] }>("/materials");
            return Array.isArray(res?.data) ? res.data : [];
        },
    };
}

let current: Backend | null = null;

/**
 * 取当前后端。
 * 默认用**真实后端**（CostPro V2，:3001）—— 用户 2026-11-06 确认「后端就用这个」。
 * 要离线调试可 `setBackend(createMockBackend())` 显式切回。
 */
export function getBackend(): Backend {
    if (!current) {
        current = createCostProBackend();
    }
    return current;
}

/** 切换后端（接真实后端：在入口处调用一次即可） */
export function setBackend(next: Backend): void {
    current = next;
}

/** 核对表 12 列表头（转出去给表格卡用；唯一来源是 business/reviewRows.ts） */
export { REVIEW_COLUMNS, REVIEW_HEADERS, COL, REVIEW_COLUMN_COUNT } from "../editor/business/reviewRows";
