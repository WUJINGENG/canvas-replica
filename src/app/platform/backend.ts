/**
 * 后端适配层（唯一入口）—— 目标：现在用 mock，后期接我们自己的后端。
 *
 * 规矩：
 *   1. UI/状态层不得直接 fetch，一律经本文件导出的 backend
 *   2. 接口先定契约，实现可换：mock / http
 *   3. 切换只改一处：setBackend(createHttpBackend(baseUrl))
 *
 * 环境变量：VITE_API_BASE（例：https://api.example.com）；未配置时用 mock。
 */

export type Project = { id: string; name: string; mine: boolean; updatedAt?: string };
export type CanvasDocMeta = { id: string; projectId: string; title: string; updatedAt?: string };
/** 真实取值来自画布文档：`"owner"`（可写）或 `"read"`（只读）。源码只判 access !== "read"（je，L40370）。 */
export type CanvasAccess = "read" | "owner";
/** 画布文档数据形状（接后端时按这个结构存取；整理算法的 connections 也从这里来） */
export type CanvasDocData = {
    cards: Array<{ id: string; x: number; y: number; w: number; h: number; kind: string; params?: Record<string, unknown> }>;
    connections: Array<{ id: string; from: string; to: string }>;
    viewport?: { x: number; y: number; scale: number };
};
/** access 对应源码 je = (access !== "read")：只读画布禁止拖动/整理 */
export type CanvasDoc = CanvasDocMeta & { access: CanvasAccess; data: CanvasDocData };
export type AssetKind = "image" | "video" | "audio" | "file";
export type Asset = { id: string; kind: AssetKind; name: string; url: string; thumbnail?: string; scope: "local" | "online" };
export type GenerationRequest = { kind: "image" | "text"; prompt: string; params?: Record<string, unknown> };
export type GenerationTask = { id: string; status: "queued" | "running" | "succeeded" | "failed"; outputs?: { url: string; kind: string }[]; error?: string };

export interface Backend {
    /** 项目列表（源码 projectPages，宿主注入 → 后端提供） */
    listProjects(): Promise<Project[]>;
    /** 打开/加载画布（源码宿主上下文 → 后端提供） */
    loadCanvas(canvasId: string): Promise<CanvasDoc>;
    /** 保存画布（云同步） */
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
}

/** 开发用 mock：固定数据，不联网；仅用于界面调试，不代表真实功能 */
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
            // mock：owner = 可写（真实文档里 access 就是 "owner"）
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
    };
}

/** HTTP 实现骨架：接我们自己后端时在此填 endpoints（路径待你们定，勿猜） */
export function createHttpBackend(baseUrl: string, fetchImpl: typeof fetch = fetch): Backend {
    const api = (path: string, init?: RequestInit) => fetchImpl(`${baseUrl.replace(/\/$/, "")}${path}`, { headers: { "Content-Type": "application/json" }, ...init });
    return {
        listProjects: async () => (await api("/projects")).json(),
        loadCanvas: async (canvasId) => (await api(`/canvases/${encodeURIComponent(canvasId)}`)).json(),
        saveCanvas: async (doc) => { await api(`/canvases/${encodeURIComponent(doc.id)}`, { method: "PUT", body: JSON.stringify(doc) }); },
        listAssets: async (scope) => (await api(`/assets?scope=${scope}`)).json(),
        uploadAsset: async (file) => {
            const fd = new FormData();
            fd.append("file", file);
            return (await fetchImpl(`${baseUrl.replace(/\/$/, "")}/assets`, { method: "POST", body: fd })).json();
        },
        submitGeneration: async (req) => (await api("/generations", { method: "POST", body: JSON.stringify(req) })).json(),
        getGeneration: async (taskId) => (await api(`/generations/${encodeURIComponent(taskId)}`)).json(),
        invoke: async (command, args) => (await api("/invoke", { method: "POST", body: JSON.stringify({ command, args }) })).json(),
    };
}

let current: Backend | null = null;

/** 取当前后端（未设置时按环境变量决定 mock/http） */
export function getBackend(): Backend {
    if (!current) {
        const base = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE;
        current = base ? createHttpBackend(base) : createMockBackend();
    }
    return current;
}

/** 切换后端（后期接我们自己的后端：在入口处调用一次即可） */
export function setBackend(next: Backend): void {
    current = next;
}
