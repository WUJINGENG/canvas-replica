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

/**
 * 画布分组（源项目 projectPages 口径，2026-11-12 接通后端真实表 canvas_groups）。
 *
 * 源项目规则（app-deobfuscated.js L49820-50010）：
 *   · 每个用户有且只有一个 isDefault 的默认分组，不能改名、不能删除
 *   · 删除有画布的分组时后端返回 409，要用户在「移到默认分组 / 一起删除」之间选
 */
export type CanvasGroup = {
    id: string;
    name: string;
    isDefault: boolean;
    /** 该分组下未删除的画布数（后端算好，前端不再数）*/
    canvasCount: number;
};

/**
 * 资产库里的一个文件（用户 2026-11-12：只显示看得懂的 —— 图片 / DXF / 文档）。
 *
 * kind 由后端 services/assetKinds.js 一处判定，前端不再按扩展名重判（避免第二个口径）。
 * relPath 是附件相对路径，取字节走 attachmentPreviewUrl（要带 token，不能直接给 img src）。
 */
export type CanvasAssetFile = {
    id: string;
    name: string;
    ext: string;
    kind: "image" | "dxf" | "document";
    relPath: string;
    bytes: number;
    createdAt?: string;
};

/**
 * 资产库的一个文件夹 = **一张画布**（用户 2026-11-12 二次澄清）。
 *
 * 显示用 canvasTitle（画布名称），不显示 id；名称被重命名后下次拉就是新名字
 * —— 后端每次都从 canvas_documents.title 实时读，前端不存副本。
 */
export type CanvasAssetGroup = {
    /** 画布 id（只作 React key 与跳转用，不给用户看） */
    canvasId: string;
    /** 文件夹显示名 = 画布名称（实时） */
    canvasTitle: string;
    updatedAt?: string;
    files: CanvasAssetFile[];
};

export type Project = {
    id: string;
    name: string;
    mine: boolean;
    updatedAt?: string;
    /**
     * 画布封面图 = 该画布的**产品主图**附件相对路径（用户 2026-11-12 定稿）。
     *
     * 来源：后端列表 `GET /canvas` 的 `thumbnail_path`（库侧从 graph 里捞主图节点的
     *   `params.business.attachment.path`，仍不返回 graph）。
     * 空串/未定义 = 这张画布没有产品主图 → 列表渲染占位，不编图。
     */
    thumbnailPath?: string;
    /**
     * 画布里的节点数（画廊卡片显示「N 张卡片」）。
     * 来源：GET /api/v2/canvas 的 card_count（后端只算数量、不返回 graph）。
     * 缺省 0 = "拿不到数量"，不是"确实是空画布"—— 组件里按 0 显示，与标的"空项目"一致。
     */
    cardCount?: number;
    /**
     * 所属分组 id（源项目 projectId）。
     * 后端 listCanvases 的 group_id；空 = 还没归类（前端按默认分组处理）。
     */
    groupId?: string;
};
export type CanvasDocMeta = {
    id: string;
    projectId: string;
    title: string;
    updatedAt?: string;
    /**
     * 所属分组 id（演示模式内存表用；真实后端从 canvas_documents.group_id 读）。
     * 只有 mock 的 moveCanvases 会写它，真实链路走 /canvas/move。
     */
    groupId?: string;
    /**
     * 乐观锁版本号（后端 canvas_documents.revision）。
     * ★ 保存必须回传它：后端 `saveCanvas` 缺 revision 直接 400，
     *   与库里不一致 → 409（防两个标签页互相覆盖）。
     *   2026-11-07 补：此前 loadCanvas 没取这个字段 → 保存一直失败。
     */
    revision?: number;
};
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
/**
 * 画布文档数据的**唯一契约** = `editor/state/canvasDocContract.ts` 的 CanvasGraph
 * （节点 NodeModel / 连线 ConnectionModel 的严格组合，不含任何宽松形状）。
 *
 * platform 层只做传输，不再自己描述"节点长什么样" —— 那是第二 owner。
 * `import type` 编译后擦除，platform 不会因此产生对 editor 的运行时依赖。
 */
export type { CanvasGraph } from "../editor/state/canvasDocContract";
import { graphFromUnknown, graphToWire as toWireGraph, type CanvasGraph } from "../editor/state/canvasDocContract";
import type { ImageGenTraceStep } from "../editor/business/types";
export type CanvasDoc = CanvasDocMeta & {
    access: CanvasAccess;
    /** 画布图（严格契约：见 editor/state/canvasDocContract.ts） */
    data: CanvasGraph;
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
 * 用户 AI 配置（当前选用：模型 + 所属网关）
 *   ★ 2026-12-17 多网关：text_provider_id / vision_provider_id 指向 user_ai_providers。
 *   旧字段 api_base_url / has_api_key 仍返回，兼容只读单行配置的旧逻辑。
 */
export type AiModelConfig = {
    vision_model: string;
    text_model: string;
    api_base_url: string;
    temperature: number;
    max_tokens: number;
    /** 是否已保存过 API Key（后端不回传密文，只回这个布尔） */
    has_api_key: boolean;
    /** 当前对话模型所属网关（可空） */
    text_provider_id?: string | null;
    /** 当前识别模型所属网关（可空） */
    vision_provider_id?: string | null;
};

/** 后端 /api/ai/models 返回的模型项（kind 由 modelKind.js 判定） */
export type AiModelOption = {
    id: string;
    name: string;
    /** 后端只认这两种 */
    kind: "vision" | "text";
    contextWindow?: number;
    maxTokens?: number;
    /**
     * 更细的能力数组（2026-12-20 模型识别修复新增）——后端 services/modelKind.js 的
     * inferModelCaps() 给出的"默认建议值"，形状与 AiProvider.models[].caps 一致
     * （比如 ["image-gen","image"]、["video-gen","video"]、["vision","image"]、["llm"]）。
     * 前端拉取模型时优先用这个字段，而不是只靠 kind 做二选一映射。
     */
    caps?: string[];
};

/** 一个已保存的模型网关（密钥只在服务端，前端只有 has_api_key） */
export type AiProvider = {
    id: string;
    name: string;
    api_base_url: string;
    protocol: string;
    enabled: boolean;
    models: { model: string; name?: string; caps?: string[]; userConfirmed?: boolean; protocolOverride?: string; pricingEnabled?: boolean }[];
    sort: number;
    has_api_key: boolean;
};

/** 保存「当前选用」的入参。选模型时传 provider id，不要传其他网关的 url/key。 */
export type AiConfigInput = {
    vision_model: string;
    text_model: string;
    /** 可选：留空则沿用已存密文（旧单行写法） */
    api_key?: string;
    /** 可选：与 text/vision_provider_id 二选一场景下可不传 */
    api_base_url?: string;
    temperature?: number;
    max_tokens?: number;
    text_provider_id?: string | null;
    vision_provider_id?: string | null;
};

/** 新建网关（不切换当前选用） */
export type AiProviderInput = {
    name: string;
    api_base_url: string;
    api_key: string;
    protocol?: string;
    enabled?: boolean;
    models?: { model: string; name?: string; caps?: string[]; userConfirmed?: boolean; protocolOverride?: string; pricingEnabled?: boolean }[];
};

/**
 * 更新已存在网关的入参（新建 API 页面重做新增，2026-12-20）。所有字段可选——
 * 留空/不传＝沿用服务端已存值，和后端 updateProviderForUser 的部分更新语义一致
 * （尤其 api_key：留空就不改密文，不是"清空密钥"）。
 */
export type AiProviderUpdateInput = {
    name?: string;
    api_base_url?: string;
    api_key?: string;
    protocol?: string;
    enabled?: boolean;
    models?: { model: string; name?: string; caps?: string[]; userConfirmed?: boolean; protocolOverride?: string; pricingEnabled?: boolean }[];
};

/* ========== Agent image-generate node (added 2026-12-20) ========== */

/**
 * Input for POST /api/ai/image-gen.
 * providerId/modelId: pick a provider + one of its models tagged with
 * caps including "image-gen" (see AiProvider.models[].caps) — there is no
 * stored "default image-gen model", every call must pass these explicitly
 * (mirrors the backend's aiModelMeta.js image-gen branch).
 * inputPaths: attachment-relative paths of the upstream images this node is
 * connected to (same shape as business.attachment.path); omit/empty = pure
 * text-to-image.
 */
export type ImageGenRequest = {
    prompt: string;
    providerId: string;
    modelId: string;
    inputPaths?: string[];
    size?: string;
};
/**
 * Success shape mirrors uploadAttachment's return — caller can drop it straight into business.attachment.
 * 2026-12-21：附带后端真实执行过程 trace 与模型改写提示词 revisedPrompt（两者都可能没有）。
 */
export type ImageGenResult = {
    path: string;
    mimeType?: string;
    trace?: ImageGenTraceStep[];
    revisedPrompt?: string;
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

/**
 * 评审报告解析结果（后端 uploadReviewReport 的 data 原样，字段与 canvasController.js L357-366 对齐）。
 * canvas = 更新后的画布行（**revision 已 +1**，调用方必须把它同步进本地版本，否则下次自动保存 409）；
 * image = 报告里"主图"内嵌图（dataUrl），可能没有。
 */
/** 类别 → 所属系统（后端 category_systems；matchMode exact=类别名全等，includes=包含即可） */
export type CategorySystem = { category: string; system: string; matchMode?: "exact" | "includes" };

export type ReviewReportResult = {
    canvas: {
        id: string;
        title: string;
        model_number: string;
        supplier: string;
        meta: Record<string, unknown>;
        revision: number;
        updated_at?: string;
    };
    parsed: {
        modelNumber: string;
        productSpec: string;
        productSize: string;
        supplier: string;
        category: string;
        sizeM: string;
    };
    image: { dataUrl: string; bytes: number } | null;
    modelConflict: boolean;
    lockedModel: string;
};

/** 识别任务状态（后端原值直通） */
export type RecognitionTask = {
    id: string;
    status: "pending" | "running" | "done" | "failed" | "cancelled" | string;
    items?: unknown[];
    error?: string;
    [k: string]: unknown;
};

/**
 * ★ 2026-11-19 刷新接管用的轻量行（只读后端已有的 recognition_tasks）。
 *   · id           —— 接上既有 SSE 用的同一个任务号（不新建任务、不重复扣模型调用）
 *   · source_paths —— 映射键，与图片节点 params.business.attachment.path 是同一字符串
 *   · server_age_ms—— 服务端算的"距今多少毫秒"，用于判断任务是否已死（免疫时区）
 */
export type ActiveRecognitionTask = {
    id: string;
    status: string;
    done?: number;
    total?: number;
    failed?: number;
    error?: string;
    canvas_id?: string | null;
    source_paths?: string[] | string | null;
    created_at?: string;
    updated_at?: string;
    server_age_ms?: number;
};

export interface Backend {
    /** 项目列表（源码 projectPages，宿主注入 → 后端提供） */
    listProjects(): Promise<Project[]>;
    /**
     * 新建画布（POST /canvas）。后端 body 支持 title/modelNumber/supplier。
     * 返回的 CanvasDoc 带真实 id —— 调用方拿它当 canvasId 进编辑器。
     */
    createCanvas(input: { title?: string; modelNumber?: string; supplier?: string }): Promise<CanvasDoc>;
    /** 打开/加载画布（源码宿主上下文 → 后端提供） */
    loadCanvas(canvasId: string): Promise<CanvasDoc>;
    /**
     * 保存画布。后端用 revision 做乐观锁：缺了 400，与库里不一致 409。
     * 返回**新的 revision** —— 调用方必须用它更新本地版本，否则下次保存必然 409。
     */
    saveCanvas(doc: CanvasDoc): Promise<{ revision: number }>;
    /**
     * 复制整张画布（POST /canvas/:id/clone）。
     * 后端做深复制 + 身份重映射（节点 id / 行 rid / origin / 连线端点 / groupId），
     * 数据一字不变。**前端不要自己深拷贝整张画布** —— 那是第二份实现。
     */
    cloneCanvas(canvasId: string): Promise<CanvasDoc>;
    /**
     * 删除画布 = **移入回收站**（DELETE /canvas/:id，软删除，可恢复）。
     * 对齐源项目口径（app-deobfuscated.js L9173-9178）：之后仍可恢复，不是真删。
     * 要真删请用 purgeCanvas（只在回收站里的画布上生效）。
     */
    deleteCanvas(canvasId: string): Promise<void>;
    /** 回收站列表（GET /canvas/trash）：只含已软删的画布 */
    listTrash(): Promise<Project[]>;
    /** 从回收站恢复（POST /canvas/:id/restore） */
    restoreCanvas(canvasId: string): Promise<void>;
    /** 永久删除（DELETE /canvas/:id/purge）—— 这一步才真的删数据，不可恢复 */
    purgeCanvas(canvasId: string): Promise<void>;
    /**
     * 重命名画布。
     * 实现方式：后端「保存」接口强制要求 graph + revision（不能只传 title），
     * 所以这里 = 读一次 → 用原 graph/revision 存回只改标题。
     * 别处要改名请调这里，不要自己拼 PUT。
     */
    renameCanvas(canvasId: string, title: string): Promise<void>;
    /** 分组列表（GET /canvas/groups）：后端保证默认分组存在 */
    listGroups(): Promise<CanvasGroup[]>;
    /** 新建分组（POST /canvas/groups） */
    createGroup(name: string): Promise<CanvasGroup>;
    /** 重命名分组（PUT /canvas/groups/:id）；默认分组后端会拒 */
    renameGroup(groupId: string, name: string): Promise<void>;
    /**
     * 删除分组（DELETE /canvas/groups/:id?mode=）。
     * mode 省略且分组里有画布 → 后端 409（GroupHasCanvasesError），调用方要弹二选一。
     * mode=move 把画布移到默认分组；mode=delete 连画布一起进回收站。
     */
    deleteGroup(groupId: string, mode?: "move" | "delete"): Promise<void>;
    /** 批量移动画布到分组（POST /canvas/move）；返回真正改归属的数量 */
    moveCanvases(canvasIds: string[], groupId: string): Promise<{ moved: number }>;
    /**
     * 资产库：按画布（型号）分组的文件清单（GET /canvas/assets）。
     * 后端已按「看得懂的类型」过滤（services/assetKinds.js 是唯一白名单实现）。
     */
    listCanvasAssets(): Promise<CanvasAssetGroup[]>;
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
    /** 存当前选用（POST /api/ai/config）；选模型时带 provider id，不覆盖其他网关 */
    saveAiConfig(input: AiConfigInput): Promise<void>;
    /** 列出上游可用模型（POST /api/ai/models），kind = vision | text */
    listAiModels(input?: { apiBaseUrl?: string; apiKey?: string; providerId?: string }): Promise<AiModelOption[]>;
    /** 列出已保存网关（GET /api/ai/providers），不含密钥 */
    listAiProviders(): Promise<AiProvider[]>;
    /** 新建网关（POST /api/ai/providers），不切换当前选用 */
    createAiProvider(input: AiProviderInput): Promise<AiProvider>;
    /** 更新已存在网关（PUT /api/ai/providers/:id）——重做「新建 API」页新增的增删改查之一 */
    updateAiProvider(id: string, input: AiProviderUpdateInput): Promise<AiProvider>;
    /** 删除网关（DELETE /api/ai/providers/:id） */
    deleteAiProvider(id: string): Promise<void>;
    /** 把本地曾存的站点导入为网关（同 URL 不改 Key） */
    importLocalAiProviders(sites: { name?: string; base_url: string; api_key?: string; protocol?: string; enabled?: boolean; models?: { model: string; name?: string; caps?: string[] }[] }[]): Promise<{ created: number; skipped: number; providers: AiProvider[] }>;

    /** 按附件相对路径取回原始字节（照抄源项目 canvas-api.ts L339-353） */
    fetchAttachmentBytes(path: string): Promise<Uint8Array>;

    generateImage(input: ImageGenRequest): Promise<ImageGenResult>;
    /**
     * 删除一张生图结果（"像抽卡"口径：生成新图后清掉节点之前绑定的旧图）。
     * 调用方应当把这个当成"尽力而为"的清理——失败不应阻挡新图的显示，只是磁盘没清干净，不是功能性问题。
     */
    deleteGeneratedImage(path: string): Promise<void>;



    /**
     * 上传附件到后端附件仓库（照抄源项目 uploadAttachment）。
     * 返回的 path 存进节点 metadata，原图不存画布。
     */
    uploadAttachment(file: File): Promise<{ path: string; [k: string]: unknown }>;
    /**
     * 上传评审报告（.xlsx）→ 后端解析 型号/供应商/规格/尺寸/类别/米数/产品主图，写画布级。
     * 后端 routes/api-v2.js L49：POST /canvas/:id/review-report（multipart，字段名 file）。
     * 身份三项（供应商+型号+类别）一经锁定不可覆盖 → 冲突时后端抛 409（CanvasApiError，
     * message 是原话"这份评审报告不属于本画布…"），调用方直接展示即可。
     */
    uploadReviewReport(canvasId: string, file: File): Promise<ReviewReportResult>;
    /**
     * 上传一个表格文件 → 制表符文本（后端 routes/api-v2.js L68：POST /sheet/parse-file）。
     * 支持 xlsx / xls / csv / txt / tsv。前端只负责"文本 → 12 列行"的列语义，
     * 文件解析放后端（复用已有 xlsx 依赖，不新增依赖）。
     */
    parseSheetFile(file: File): Promise<string>;
    /** 类别 → 所属系统（后端 category_systems 表，用户可维护；智能排序段 3 用） */
    listCategorySystems(): Promise<CategorySystem[]>;
    /**
     * 只取消某一张图的识别（删掉它的连线时调用）。
     * 排队中的直接跳过（省调用）；在途的跑完丢弃结果；同批其他图不受影响。
     */
    cancelRecognitionItem(taskId: string, itemId: string): Promise<void>;
    /**
     * 建识别任务（照抄源项目 startRecognition）。
     * modelNumber **可选**（2026-11-07 定稿）：任务归属由 canvasId 决定，型号只是文档标签。
     */
    startRecognition(payload: {
        canvasId?: string | null;
        /** 型号：只作文档标签（可空）—— 识别任务归属由 canvasId 决定，不参与行身份 */
        modelNumber?: string;
        images: RecognizeImage[];
        prompt?: string;
        reExtractOf?: string | null;
    }): Promise<RecognitionTask>;
    /** 查识别任务（照抄源项目 getRecognitionTask） */
    getRecognitionTask(taskId: string): Promise<RecognitionTask>;
    /**
     * ★ 2026-11-19 边出边写：只取**已完成项的轻量条目**（不含 image）。
     * 后端 ?partial=1；每张完成后端就 append 进 items，前端据此立刻写回节点。
     */
    getRecognitionTaskPartial(taskId: string): Promise<RecognitionTask>;
    /**
     * ★ 2026-11-19 刷新接管：列出本画布还在跑的识别任务。
     * 后端 GET /ai/recognize/tasks?canvasId=&status=pending,running
     * ⚠ 语义：**读已有真相**，不是前端自己记状态。
     */
    listActiveRecognitionTasks(opts: { canvasId: string; statuses?: string[] }): Promise<ActiveRecognitionTask[]>;
    /** 取消识别（照抄源项目 cancelRecognition） */
    cancelRecognition(taskId: string): Promise<void>;
    /**
     * 材料清单字典（核对表「材料补全」的数据源）。
     * 后端：routes/api-v2.js `GET /materials`（materialsController.listMaterials）。
     * 不建新表 —— 用户口径 2026-11-07：「后端都有表的，不用重复建表」。
     *
     * ★2026-11-13 更新口径：字典已改成**全局共享一份**，并且要能在页面上维护，
     *   所以补了 create / update / delete 三个方法（后端早就有这四条接口，
     *   当时只是前端没做编辑界面）。
     */
    listMaterials(): Promise<MaterialRule[]>;
    /** 新增一条材料；同「类别 + 名称」已存在 → 后端 409，message 可直接展示 */
    createMaterial(rule: MaterialRuleInput): Promise<MaterialRule>;
    /** 修改一条（按 id；类别/名称也可以改，改成已存在的组合同样 409） */
    updateMaterial(id: string, rule: MaterialRuleInput): Promise<MaterialRule>;
    /** 删除一条（按 id） */
    deleteMaterial(id: string): Promise<void>;

    /* ══════════════ 类别计算规则（用量/单价算法）══════════════
     * 后端：routes/api-v2.js `/category-rules*`（categoryRulesController）
     * 与 listMaterials 的区别：那个是"材料清单字典"（按型号补全用），
     * 这个是"某个类别怎么算"（用量/单价算法），全局生效、改完立即影响核算。
     */
    /** 生效中的全部类别（内置 + 自定义），带 custom 标记 */
    listCategoryRules(): Promise<CategoryRuleRow[]>;
    /** 下拉选项：算子中文标签（人话）+ 系统/单位候选 */
    getCategoryRulesCatalog(): Promise<OperatorCatalog>;
    /** 覆盖式保存自定义规则（同名覆盖内置），返回保存条数 */
    saveCategoryRules(rules: CategoryRuleSaveItem[]): Promise<{ count: number }>;

    /* ══════════════ 候选词（核对表打字时的候选）══════════════
     * 两件事分开，别混：
     *   · 语料：跨画布的历史用词 → GET /api/v2/canvas-vocab-rows（服务端聚合，只认 rowCards）
     *   · 人工覆盖：你明确"要 / 不要"哪个词 → /api/ai/review-vocab-edits（云端唯一权威）
     */
    /** 取当前用户所有画布里的表格行（12 列原样），用于跨画布学候选词 */
    getCanvasVocabRows(): Promise<CanvasVocabPayload>;
    /** 取人工覆盖（{ add, del }，按列存） */
    getVocabEdits(): Promise<VocabEditsShape>;
    /** 整份覆盖式保存（后端就是整份替换 → 必须提交完整覆盖，不能只提交改动那一条） */
    saveVocabEdits(data: VocabEditsShape): Promise<VocabEditsShape>;
    /** 清空覆盖，回到"纯学习"状态 */
    clearVocabEdits(): Promise<void>;

    /* ══════════════ 通用物料（用户级"用料行库"）══════════════
     * 后端：routes/api-v2.js `/general-materials*`（generalMaterialsController）
     * 数据 = 各画布用料表里的**人工行**，**按画布名称分组**；
     * 用料表点「导入」时挑一组灌进来。source 两类互不覆盖：
     *   pulled（拉取来的，重新拉取只替换这类）／manual（手工加或手工改过的，拉取永远不动）。
     */
    /** 按画布分组返回 */
    listGeneralMaterials(): Promise<GeneralMaterialGroup[]>;
    /**
     * 可拉取的「供应商 + 型号（画布标题）」组合 —— 只列真能拉出人工行的。
     * 与 pullGeneralMaterials 用后端同一套判定，所以选项里有的点下去一定有结果。
     */
    listGeneralMaterialSources(): Promise<GeneralMaterialSource[]>;
    /**
     * 拉取人工行。
     * @param scope 给了 { supplier, title } → **只替换这一组**，其它组一行不动；
     *              不给 → 全量重收（内部维护用）。
     * 一行都没收到 → 后端 400 且不动库里数据。
     */
    pullGeneralMaterials(scope?: GeneralMaterialScope): Promise<{ inserted: number; canvases: number; canvasesWithRows: number; sheets: number; skippedNoIdentity: number; scoped: boolean; supplier?: string; title?: string }>;
    /** 手工新增一行（source=manual） */
    createGeneralMaterial(input: GeneralMaterialInput): Promise<GeneralMaterialRow>;
    /** 编辑一行（改后转 manual，重新拉取不会冲掉手工修正） */
    updateGeneralMaterial(id: string, input: GeneralMaterialInput): Promise<GeneralMaterialRow>;
    /** 删一行 */
    deleteGeneralMaterial(id: string): Promise<void>;
    /** 删整组（按画布名称 = 下拉里那一项） */
    deleteGeneralMaterialGroup(label: string): Promise<{ deleted: number }>;
}

/** 通用物料的一行（12 列 + 归属信息） */
export type GeneralMaterialRow = {
    id: string;
    canvasId: string;
    /** 分组名 = 画布名称（手工行则是用户填的组名） */
    canvasTitle: string;
    supplier: string;
    productSpec: string;
    sizeM: number | null;
    category: string;
    /** 12 列内容，与核对表/用料表同序 */
    cells: string[];
    /** pulled = 拉取来的；manual = 手工加或手工改过的 */
    source: string;
    updatedAt?: string;
};

/** 分组（下拉里一项 = 一个画布/一个手工组） */
export type GeneralMaterialGroup = {
    key: string;
    canvasId: string;
    /** 显示名：画布名称 */
    label: string;
    supplier: string;
    productSpec: string;
    sizeM: number | null;
    category: string;
    rows: GeneralMaterialRow[];
};

/** 可拉取的一个组合（供应商 + 型号）；rowCount = 点下去会收进多少行 */
export type GeneralMaterialSource = {
    canvasId: string;
    /** 型号 = 画布标题（用户手填的那一个） */
    label: string;
    supplier: string;
    productSpec: string;
    sizeM: number | null;
    category: string;
    rowCount: number;
};

/** 定向拉取的选择：两个一起给才算定向（后端口径：供应商 + 型号共同定键） */
export type GeneralMaterialScope = { supplier: string; title: string };

/** 新增/修改提交的形状（cells 必给，其余用于归属与展示） */
export type GeneralMaterialInput = {
    canvasTitle: string;
    cells: string[];
    canvasId?: string;
    supplier?: string;
    productSpec?: string;
    sizeM?: string | number | null;
    category?: string;
};

/**
 * 跨画布语料的返回形状（后端 services/canvasVocabRows.js 定义）：
 *   rows 是完整 12 列字符串数组；哪几列给候选由前端 vocab.ts 的 COL 决定。
 *   meta 给词汇表面板显示"来源几个画布 · 多少行"，truncated 必须如实透出来。
 */
export type CanvasVocabPayload = {
    canvases: { id: string; title: string; rowCount: number; fallbackTables: number }[];
    rows: string[][];
    truncated: boolean;
    meta: { canvasTotal: number; canvasWithRows: number; rowCount: number; fallbackTables: number; truncated: boolean };
};

/** 人工覆盖的形状（与后端 normalize 一致：按列号存字符串数组） */
export type VocabEditsShape = { add: Record<string, string[]>; del: Record<string, string[]> };

/** 一条类别计算规则（后端 listCategoryRules 返回的同形结构） */
export type CategoryRuleRow = {
    category: string;
    system: string;
    unit: string;
    /** 工序（裁工/车工/扪工/开料…），决定工时怎么分摊；空串=未指定 */
    process: string;
    /** exact = 精确匹配；includes = 按包含匹配 */
    matchMode: string;
    /** 用量/实际用量/单价算法 id；空串表示"没有行级算法" */
    netUsage: string;
    actualUsage: string;
    unitPrice: string;
    /** 只有 'zero'（行级人工恒 0）或空 */
    labor: string;
    /** 描述规则 id（descBeforeStar/remark/remarkRaw/board/wood/sponge）；空=按备注原样 */
    descriptionRule: string;
    /** 备注默认值键（如海绵门幅参数）；值本体仍在内置配置里 */
    remarkDefaultsKey: string;
    /** 是否是用户自定义（含覆盖内置） */
    custom: boolean;
    note: string;
};

/** 一个算子选项的"人话"描述 */
export type OperatorOption = {
    name: string;
    say: string;
    basic?: boolean;
    example?: string;
};

/** 下拉选项清单（后端 OPERATOR_LABELS + 系统/单位/工序候选） */
export type OperatorCatalog = {
    labels: {
        netUsage: Record<string, OperatorOption>;
        actualUsage: Record<string, OperatorOption>;
        unitPrice: Record<string, OperatorOption>;
    };
    crossRow: OperatorOption;
    /** 描述规则：物料描述怎么生成（descBeforeStar/remark/...） */
    descriptionRules: Record<string, OperatorOption>;
    systems: string[];
    units: string[];
    processes: string[];
};

/** 保存时提交的一条（字段可省，后端有默认：actualUsage=netDivUtil、unitPrice=asIs） */
export type CategoryRuleSaveItem = {
    category: string;
    system?: string;
    unit?: string;
    process?: string;
    matchMode?: "exact" | "includes";
    descriptionRule?: string;
    remarkDefaultsKey?: string;
    operators: {
        netUsage?: string;
        actualUsage?: string;
        unitPrice?: string;
        labor?: "zero";
    };
    note?: string;
};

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

/**
 * 新增/修改时提交的形状（不含 id / updatedAt —— 那两个由后端决定）。
 * 与后端 materialsController.normalizeInput 接受的字段一一对应。
 */
export type MaterialRuleInput = {
    category: string;
    name: string;
    subPart?: string;
    remarks?: string;
    utilization?: string;
    unitPrice?: string;
    keywords?: string[];
};

/* ══════════════ 错误类型 ══════════════ */

/** 源项目 canvas-api.ts L35-44（照抄） */
export class CanvasApiError extends Error {
    status: number;
    currentRevision?: number;
    /**
     * 出错响应的原始 JSON 体（2026-12-21）。requestBase 出错时只把 message 放进 Error，
     * 其余字段会丢；需要读错误体里附加信息（如生图失败的 trace）的调用方从这里取。
     */
    payload?: unknown;
    constructor(message: string, status: number, currentRevision?: number, payload?: unknown) {
        super(message);
        this.name = "CanvasApiError";
        this.status = status;
        this.currentRevision = currentRevision;
        this.payload = payload;
    }
}

/**
 * 生图失败：message/status 与原来的 CanvasApiError 完全一致（调用方照旧读 message），
 * 额外带上后端失败响应里的 trace / revisedPrompt / code，供生图卡展示「生成过程」。
 * 早期校验失败（HTTP 400）后端不返回 trace，此时 trace 为 undefined。
 */
export class ImageGenError extends CanvasApiError {
    code?: string;
    trace?: ImageGenTraceStep[];
    revisedPrompt?: string;
    constructor(message: string, status: number, extra: { code?: string; trace?: ImageGenTraceStep[]; revisedPrompt?: string } = {}) {
        super(message, status);
        this.name = "ImageGenError";
        this.code = extra.code;
        this.trace = extra.trace;
        this.revisedPrompt = extra.revisedPrompt;
    }
}

/** 只保留形状合法的步骤，防止旧后端/异常响应把脏数据写进节点。 */
function parseImageGenTrace(value: unknown): ImageGenTraceStep[] | undefined {
    if (!Array.isArray(value)) return undefined;
    const out: ImageGenTraceStep[] = [];
    for (const raw of value) {
        if (!raw || typeof raw !== "object") continue;
        const r = raw as Record<string, unknown>;
        if (typeof r.id !== "string" || typeof r.label !== "string") continue;
        if (r.status !== "done" && r.status !== "error" && r.status !== "skipped") continue;
        const step: ImageGenTraceStep = {
            id: r.id,
            label: r.label,
            status: r.status,
            at: typeof r.at === "string" ? r.at : "",
        };
        if (typeof r.detail === "string" && r.detail) step.detail = r.detail;
        if (typeof r.durationMs === "number" && Number.isFinite(r.durationMs)) step.durationMs = r.durationMs;
        out.push(step);
    }
    return out.length ? out : undefined;
}

/** 从成功或失败响应体里取出 trace / revisedPrompt / code（revisedPrompt 顶层优先，其次 data 内）。 */
function imageGenExtrasOf(body: unknown): { code?: string; message?: string; trace?: ImageGenTraceStep[]; revisedPrompt?: string } {
    const rec = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const data = rec.data && typeof rec.data === "object" ? (rec.data as Record<string, unknown>) : {};
    const pick = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
    return {
        code: typeof rec.code === "string" ? rec.code : undefined,
        message: typeof rec.message === "string" && rec.message ? rec.message : undefined,
        trace: parseImageGenTrace(rec.trace),
        revisedPrompt: pick(rec.revisedPrompt) ?? pick(data.revisedPrompt),
    };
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

/**
 * 访问后端的**唯一 fetch 入口**（requestBase / 登录 / 附件 / SSE / 排样 / 上传都走它）。
 *
 * 为什么要包一层（实测 2026-12-15）：后端没启动 / 端口不通时，浏览器的 fetch 抛的是
 *   `TypeError: Failed to fetch`，登录页直接把这句英文原样显示，用户看不出是"后端没开"。
 *   这里把"网络层失败"统一翻成明确的中文提示；HTTP 错误（4xx/5xx）不经过这里，口径不变。
 *
 * ⚠ 只转换 TypeError（fetch 连不上的唯一形态；Firefox 的 NetworkError、Safari 的 Load failed 也是 TypeError）。
 *   主动取消（AbortError，SSE 订阅 / 排样中止）和其它错误**原样抛出**，不被误报成"后端没开"。
 *   status 记 0：没有任何 HTTP 响应（调用方里只有 409/401 有特殊分支，0 不会命中）。
 */
export async function backendFetch(input: string, init?: RequestInit): Promise<Response> {
    try {
        return await fetch(input, init);
    } catch (reason) {
        if (reason instanceof TypeError) {
            throw new CanvasApiError(`无法连接后端（${describeBackendHost()}），请确认后端已启动`, 0);
        }
        throw reason;
    }
}

/** 提示里显示的后端地址：只要 host:port（取不出来就原样显示） */
function describeBackendHost(): string {
    const url = getBackendUrl();
    try {
        return new URL(url).host || url;
    } catch {
        return url;
    }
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
    const res = await backendFetch(`${getBackendUrl()}/uploads/${rel}`, {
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
    /**
     * 材料字典的离线副本：mock 也实现同一套增删改语义（含「类别+名称」重复 → 409），
     * 避免离线调试时"能看不能改"、与真实后端行为不一致。
     */
    const mockMaterials: MaterialRule[] = [];
    /** 人工覆盖的离线副本（真实实现存云端 review_vocab_edits 表，这里只在内存）*/
    const mockVocabEdits: VocabEditsShape = { add: {}, del: {} };
    /** 通用物料的离线副本（真实实现存 general_materials 表，按画布分组由 list 现算）*/
    const mockGeneralMaterials: GeneralMaterialRow[] = [];
    const tasks = new Map<string, GenerationTask>();
    /** 离线 mock 的画布表（与真实后端同构：id → 文档） */
    const mockCanvasDocs = new Map<string, CanvasDoc>();
    /** 离线 mock 的分组表（与真实后端同构：默认分组永远存在且不可删/不可改名） */
    const mockGroups: CanvasGroup[] = [{ id: "g-default", name: "默认分组", isDefault: true, canvasCount: 2 }];
    return {
        listProjects: async () => projects,
        /** 离线 mock：内存里维护画布表，行为与真实后端同构（新建/复制/删除/改名都能走通） */
        createCanvas: async (input) => {
            const doc: CanvasDoc = {
                id: `mock-${Date.now().toString(36)}`,
                projectId: "",
                title: input.title ?? "",
                revision: 0,
                access: "owner",
                data: { cards: [], connections: [], viewport: { x: 0, y: 0, scale: 1 } },
                modelNumber: input.modelNumber ?? "",
                supplier: input.supplier || undefined,
            };
            mockCanvasDocs.set(doc.id, doc);
            return doc;
        },
        loadCanvas: async (canvasId) => {
            const found = mockCanvasDocs.get(canvasId);
            if (found) return found;
            const doc: CanvasDoc = {
                id: canvasId,
                projectId: "p1",
                title: "基准画布",
                revision: 0,
                access: "owner",
                data: { cards: [], connections: [], viewport: { x: 0, y: 0, scale: 1 } },
            };
            mockCanvasDocs.set(canvasId, doc);
            return doc;
        },
        saveCanvas: async (doc) => {
            const nextRev = (mockCanvasDocs.get(doc.id)?.revision ?? doc.revision ?? 0) + 1;
            mockCanvasDocs.set(doc.id, { ...doc, revision: nextRev });
            return { revision: nextRev };
        },
        cloneCanvas: async (canvasId) => {
            const src = mockCanvasDocs.get(canvasId);
            const copy: CanvasDoc = {
                ...(src ?? {
                    id: canvasId,
                    projectId: "",
                    title: "基准画布",
                    revision: 0,
                    access: "owner" as const,
                    data: { cards: [], connections: [] },
                }),
                id: `mock-${Date.now().toString(36)}`,
                title: `${src?.title ?? "基准画布"}（副本）`,
                revision: 0,
                supplier: undefined,
            };
            mockCanvasDocs.set(copy.id, copy);
            return copy;
        },
        deleteCanvas: async (canvasId) => {
            /* 演示模式：直接删（没有回收站持久层）*/
            mockCanvasDocs.delete(canvasId);
        },
        listTrash: async () => [],
        restoreCanvas: async () => {},
        purgeCanvas: async (canvasId) => {
            mockCanvasDocs.delete(canvasId);
        },
        /*
         * 演示模式分组：只有一个默认分组，新建/改名/删除都在内存里走一遍，
         * 保证界面在没后端时也不报错（演示数据本来就不持久化）。
         */
        listGroups: async () => mockGroups.slice(),
        createGroup: async (name) => {
            const g = { id: `g-${Date.now()}`, name, isDefault: false, canvasCount: 0 };
            mockGroups.push(g);
            return g;
        },
        renameGroup: async (groupId, name) => {
            const g = mockGroups.find((x) => x.id === groupId);
            if (!g) throw new CanvasApiError("分组不存在", 404);
            if (g.isDefault) throw new CanvasApiError("默认分组不能改名", 400);
            g.name = name;
        },
        deleteGroup: async (groupId) => {
            const g = mockGroups.find((x) => x.id === groupId);
            if (g?.isDefault) throw new CanvasApiError("默认分组不能删除", 400);
            const at = mockGroups.findIndex((x) => x.id === groupId);
            if (at >= 0) mockGroups.splice(at, 1);
        },
        moveCanvases: async (canvasIds, groupId) => {
            canvasIds.forEach((id) => {
                const doc = mockCanvasDocs.get(id);
                if (doc) mockCanvasDocs.set(id, { ...doc, groupId });
            });
            return { moved: canvasIds.length };
        },
        /* 演示模式：没有附件账可查，返回空列表（页面显示"还没有文件"，不编假数据） */
        listCanvasAssets: async () => [],
        renameCanvas: async (canvasId, title) => {
            const cur = mockCanvasDocs.get(canvasId);
            if (!cur) throw new CanvasApiError("画布不存在", 404);
            mockCanvasDocs.set(canvasId, { ...cur, title, revision: (cur.revision ?? 0) + 1 });
        },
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
        generateImage: async () => {
            throw new CanvasApiError("mock backend: image-gen not implemented", 501);
        },
        deleteGeneratedImage: async () => {},
        getAiConfig: async () => ({
            vision_model: "",
            text_model: "",
            api_base_url: "",
            temperature: 0.3,
            max_tokens: 8000,
            has_api_key: false,
            text_provider_id: null,
            vision_provider_id: null,
        }),
        saveAiConfig: async () => {},
        listAiModels: async () => [],
        listAiProviders: async () => [],
        createAiProvider: async () => ({
            id: "mock",
            name: "",
            api_base_url: "",
            protocol: "openai",
            enabled: true,
            models: [],
            sort: 0,
            has_api_key: false,
        }),
        updateAiProvider: async () => ({
            id: "mock",
            name: "",
            api_base_url: "",
            protocol: "openai",
            enabled: true,
            models: [],
            sort: 0,
            has_api_key: false,
        }),
        deleteAiProvider: async () => {},
        importLocalAiProviders: async () => ({ created: 0, skipped: 0, providers: [] }),
        uploadAttachment: async () => ({ path: "" }),
        uploadReviewReport: async () => {
            throw new Error("演示模式没有评审报告解析");
        },
        parseSheetFile: async () => "",
        listCategorySystems: async () => [],
        cancelRecognitionItem: async () => {},
        startRecognition: async () => ({ id: `r-${Date.now()}`, status: "pending" }),
        getRecognitionTask: async (taskId) => ({ id: taskId, status: "done" }),
        getRecognitionTaskPartial: async (taskId) => ({ id: taskId, status: "done", items: [] }),
        /* 演示模式没有真任务：返回空 = 没有需要接管的东西（不是"接管失败"）*/
        listActiveRecognitionTasks: async () => [],
        cancelRecognition: async () => {},
        listMaterials: async () => mockMaterials.slice(),
        createMaterial: async (rule) => {
            if (mockMaterials.some((x) => x.category === rule.category && x.name === rule.name)) {
                throw new CanvasApiError(`「${rule.category} / ${rule.name}」已经存在，请直接编辑那条`, 409);
            }
            const row: MaterialRule = {
                id: `m-${mockMaterials.length + 1}`,
                category: rule.category,
                name: rule.name,
                subPart: rule.subPart ?? "",
                remarks: rule.remarks ?? "",
                utilization: rule.utilization ?? "",
                unitPrice: rule.unitPrice ?? "",
                keywords: rule.keywords ?? [],
                source: "manual",
            };
            mockMaterials.push(row);
            return row;
        },
        updateMaterial: async (id, rule) => {
            const at = mockMaterials.findIndex((x) => x.id === id);
            if (at < 0) throw new CanvasApiError("规则不存在", 404);
            if (mockMaterials.some((x, i) => i !== at && x.category === rule.category && x.name === rule.name)) {
                throw new CanvasApiError("改成「类别 + 名称」后与另一条重复了", 409);
            }
            const next: MaterialRule = {
                ...mockMaterials[at],
                category: rule.category,
                name: rule.name,
                subPart: rule.subPart ?? "",
                remarks: rule.remarks ?? "",
                utilization: rule.utilization ?? "",
                unitPrice: rule.unitPrice ?? "",
                keywords: rule.keywords ?? [],
            };
            mockMaterials[at] = next;
            return next;
        },
        deleteMaterial: async (id) => {
            const at = mockMaterials.findIndex((x) => x.id === id);
            if (at < 0) throw new CanvasApiError("规则不存在", 404);
            mockMaterials.splice(at, 1);
        },
        listCategoryRules: async () => [],
        getCategoryRulesCatalog: async () => ({ labels: { netUsage: {}, actualUsage: {}, unitPrice: {} }, crossRow: { name: "", say: "" }, descriptionRules: {}, systems: [], units: [], processes: [] }),
        saveCategoryRules: async () => ({ count: 0 }),
        /* 候选词：离线调试没有画布可扫，返回空语料 + 空覆盖（界面据此显示"还没有语料"，不编假数据）*/
        getCanvasVocabRows: async () => ({
            canvases: [],
            rows: [],
            truncated: false,
            meta: { canvasTotal: 0, canvasWithRows: 0, rowCount: 0, fallbackTables: 0, truncated: false },
        }),
        getVocabEdits: async () => ({ ...mockVocabEdits }),
        saveVocabEdits: async (data) => {
            mockVocabEdits.add = { ...(data?.add || {}) };
            mockVocabEdits.del = { ...(data?.del || {}) };
            return { add: { ...mockVocabEdits.add }, del: { ...mockVocabEdits.del } };
        },
        clearVocabEdits: async () => {
            mockVocabEdits.add = {};
            mockVocabEdits.del = {};
        },
        /* 通用物料：离线也用同一套增删改语义（空库起步，不编假数据）*/
        listGeneralMaterials: async () => {
            const index = new Map<string, GeneralMaterialGroup>();
            for (const row of mockGeneralMaterials) {
                const key = row.canvasId || `title:${row.canvasTitle}`;
                let g = index.get(key);
                if (!g) {
                    g = { key, canvasId: row.canvasId, label: row.canvasTitle, supplier: row.supplier, productSpec: row.productSpec, sizeM: row.sizeM, category: row.category, rows: [] };
                    index.set(key, g);
                }
                g.rows.push(row);
            }
            return [...index.values()];
        },
        listGeneralMaterialSources: async () => {
            /* 离线模式没有画布文档可扫描 → 没有可拉取组合（不编假数据）*/
            return [];
        },
        pullGeneralMaterials: async () => {
            throw new CanvasApiError("离线模式没有画布可扫描", 400);
        },
        createGeneralMaterial: async (input) => {
            const row: GeneralMaterialRow = {
                id: `gm-${mockGeneralMaterials.length + 1}`,
                canvasId: input.canvasId ?? "",
                canvasTitle: input.canvasTitle,
                supplier: input.supplier ?? "",
                productSpec: input.productSpec ?? "",
                sizeM: input.sizeM == null || input.sizeM === "" ? null : Number(input.sizeM),
                category: input.category ?? "",
                cells: input.cells,
                source: "manual",
            };
            mockGeneralMaterials.push(row);
            return row;
        },
        updateGeneralMaterial: async (id, input) => {
            const at = mockGeneralMaterials.findIndex((x) => x.id === id);
            if (at < 0) throw new CanvasApiError("记录不存在", 404);
            const next: GeneralMaterialRow = { ...mockGeneralMaterials[at], ...input, sizeM: input.sizeM == null || input.sizeM === "" ? null : Number(input.sizeM), source: "manual" };
            mockGeneralMaterials[at] = next;
            return next;
        },
        deleteGeneralMaterial: async (id) => {
            const at = mockGeneralMaterials.findIndex((x) => x.id === id);
            if (at < 0) throw new CanvasApiError("记录不存在", 404);
            mockGeneralMaterials.splice(at, 1);
        },
        deleteGeneralMaterialGroup: async (label) => {
            const before = mockGeneralMaterials.length;
            for (let i = mockGeneralMaterials.length - 1; i >= 0; i -= 1) {
                if (mockGeneralMaterials[i].canvasTitle === label) mockGeneralMaterials.splice(i, 1);
            }
            return { deleted: before - mockGeneralMaterials.length };
        },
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
    const res = await backendFetch(`${getBackendUrl()}${base}${path}`, {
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
        throw new CanvasApiError(rec?.message || `请求失败（HTTP ${res.status}）`, res.status, rec?.currentRevision, json);
    }
    return json as T;
}

/* ══════════════ 识别任务进度（SSE） ══════════════ */

/**
 * 后端推送的一帧（契约照抄后端 recognitionStreamController）：
 *   progress → 状态/进度变化；done → 终态 + items（结果）；error → 异常
 * 心跳帧（以 ':' 开头的注释）不产生事件，仅用于证明连接还活着。
 */
export type RecognitionStreamEvent =
    | {
          type: "progress";
          id: string;
          status: string;
          done: number;
          total: number;
          failed: number;
          error: string;
          serverAgeMs: number;
      }
    | {
          type: "done";
          id: string;
          status: string;
          done: number;
          total: number;
          failed: number;
          error: string;
          serverAgeMs: number;
          items: unknown[];
      }
    | { type: "error"; message: string };

/**
 * 订阅识别任务（SSE over fetch）。
 *
 * 为什么不用 EventSource：它无法携带 Authorization 头（后端这套是全接口鉴权）。
 * 为什么不用轮询：后端早就为"进度"专门做了这个推送流（只在变化时推 + 心跳），
 *   轮询会让前端被迫自己维护"任务状态"，于是要恢复、要判僵尸、要兜底收尾 ——
 *   那些状态本该由后端持有（任务表就是唯一真相）。
 *
 * 生命周期：终态（done）或 error 之后后端主动关连接，函数返回。
 * 断开方式：传 signal（刷新/切页时中止），或后端关流。
 */
export async function subscribeRecognitionTask(
    taskId: string,
    onEvent: (event: RecognitionStreamEvent) => void,
    signal?: AbortSignal,
): Promise<void> {
    const token = getToken();
    if (!token) throw new CanvasApiError("未登录：请先登录", 401);
    const res = await backendFetch(`${getBackendUrl()}/api/ai/recognize/${encodeURIComponent(taskId)}/events`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
        ...(signal ? { signal } : {}),
    });
    if (!res.ok || !res.body) {
        throw new CanvasApiError(`订阅识别进度失败（HTTP ${res.status}）`, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            /* SSE 以空行分帧 */
            let cut = buf.indexOf("\n\n");
            while (cut >= 0) {
                const frame = buf.slice(0, cut);
                buf = buf.slice(cut + 2);
                cut = buf.indexOf("\n\n");
                /* 心跳/注释帧（以 ':' 开头）→ 只证明连接还在，不产生事件 */
                if (!frame || frame.startsWith(":")) continue;
                let name = "message";
                const dataLines: string[] = [];
                for (const line of frame.split("\n")) {
                    if (line.startsWith("event:")) name = line.slice(6).trim();
                    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
                }
                if (!dataLines.length) continue;
                let payload: Record<string, unknown>;
                try {
                    payload = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
                } catch {
                    continue; // 半帧/非法 JSON → 跳过（不猜）
                }
                const common = {
                    id: String(payload.id ?? taskId),
                    status: String(payload.status ?? ""),
                    done: Number(payload.done ?? 0),
                    total: Number(payload.total ?? 0),
                    failed: Number(payload.failed ?? 0),
                    error: String(payload.error ?? ""),
                    serverAgeMs: Number(payload.server_age_ms ?? 0),
                };
                if (name === "progress") onEvent({ type: "progress", ...common });
                else if (name === "done") {
                    onEvent({
                        type: "done",
                        ...common,
                        items: Array.isArray(payload.items) ? (payload.items as unknown[]) : [],
                    });
                } else if (name === "error") {
                    onEvent({ type: "error", message: String(payload.message ?? "识别进度连接出错") });
                }
            }
        }
    } finally {
        try {
            reader.releaseLock();
        } catch {
            /* 已释放 */
        }
    }
}

/**
 * 二维排样 · 流式接口（NDJSON，POST /api/nesting-stream）。
 *
 * 【为什么是流】nestingStreamController.js 头注释：同步版 `/api/nesting` 要跑完才返回
 *   （30 秒干等）；流式版边算边推，前端能把"探索过程"画出来。
 *
 * 【为什么 POST 不用 EventSource】源项目原文：SSE 原生只能 GET，塞不下零件数据；
 *   所以前端必须 fetch + response.body.getReader()（与 subscribeRecognitionTask 同一套）。
 *
 * 【分帧】NDJSON = 每行一条 JSON（不是 SSE 的空行分帧）。同一行可能被拆在两个 chunk 里，
 *   所以要留缓冲区，按 \n 切。
 *
 * @param body    排样请求体（字段见 business/layout/types.ts 的 NestingRequest）
 * @param onRecord 每解析出一条 JSON 调用一次
 * @param signal  中止信号（用户点「停止」或组件销毁时 abort）
 */
export async function streamNesting(
    body: unknown,
    onRecord: (record: Record<string, unknown>) => void,
    signal?: AbortSignal,
): Promise<void> {
    const token = getToken();
    if (!token) throw new CanvasApiError("未登录：请先登录", 401);
    const res = await backendFetch(`${getBackendUrl()}/api/nesting-stream`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/x-ndjson",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
    });
    if (!res.ok || !res.body) {
        throw new CanvasApiError(`排样请求失败（HTTP ${res.status}）`, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            /* 按换行切成完整行；最后一个不完整片段留在 buf 里等下一个 chunk */
            let cut = buf.indexOf("\n");
            while (cut >= 0) {
                const line = buf.slice(0, cut).trim();
                buf = buf.slice(cut + 1);
                cut = buf.indexOf("\n");
                if (!line) continue;
                let record: Record<string, unknown>;
                try {
                    record = JSON.parse(line) as Record<string, unknown>;
                } catch {
                    continue; /* 单行坏掉不影响后续 */
                }
                onRecord(record);
            }
        }
        /* 收尾：最后一行可能没有换行符 */
        const tail = buf.trim();
        if (tail) {
            try {
                onRecord(JSON.parse(tail) as Record<string, unknown>);
            } catch {
                /* 忽略 */
            }
        }
    } finally {
        try {
            reader.releaseLock();
        } catch {
            /* 已释放 */
        }
    }
}

/** 带文件的上传（不能走 requestBase：那是 JSON） */
async function requestUpload<T>(path: string, file: File, field = "file"): Promise<T> {
    const token = getToken();
    if (!token) throw new CanvasApiError("未登录：请先登录", 401);
    const fd = new FormData();
    fd.append(field, file);
    const res = await backendFetch(`${getBackendUrl()}${path}`, {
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
            const rows = (res as {
                data?: Array<{ id: string; title: string; updated_at?: string; card_count?: number; thumbnail_path?: string | null; group_id?: string | null }>
            }).data ?? [];
            return rows.map((r) => ({
                id: r.id,
                name: r.title,
                mine: true,
                updatedAt: r.updated_at,
                // 后端只给数量（不含 graph）；拿不到就当 0，不猜
                cardCount: Number(r.card_count) || 0,
                // 封面 = 该画布的产品主图路径；没有就是空（列表渲染占位）
                thumbnailPath: String(r.thumbnail_path ?? ""),
                groupId: String(r.group_id ?? ""),
            }));
        },

        /* ── 画布分组（后端表 canvas_groups；口径见 controllers/v2/canvasController.js）── */
        async listGroups() {
            const res = await api<{
                data?: Array<{ id: string; name: string; is_default?: boolean; canvas_count?: number }>;
            }>("/canvas/groups");
            return (res?.data ?? []).map((g) => ({
                id: g.id,
                name: g.name,
                isDefault: Boolean(g.is_default),
                canvasCount: Number(g.canvas_count) || 0,
            }));
        },

        async createGroup(name: string) {
            const res = await api<{
                data?: { id: string; name: string; is_default?: boolean; canvas_count?: number };
            }>("/canvas/groups", { method: "POST", body: JSON.stringify({ name }) });
            const g = res?.data;
            if (!g?.id) throw new CanvasApiError("新建分组没拿到 id", 500);
            return {
                id: g.id,
                name: g.name,
                isDefault: Boolean(g.is_default),
                canvasCount: Number(g.canvas_count) || 0,
            };
        },

        async renameGroup(groupId: string, name: string) {
            await api(`/canvas/groups/${encodeURIComponent(groupId)}`, {
                method: "PUT",
                body: JSON.stringify({ name }),
            });
        },

        async deleteGroup(groupId: string, mode?: "move" | "delete") {
            /*
             * 分组里有画布且没给 mode → 后端 409。
             * 这里把它原样抛出（CanvasApiError），调用方按 status===409 弹「怎么处理这些画布」。
             */
            const q = mode ? `?mode=${mode}` : "";
            await api(`/canvas/groups/${encodeURIComponent(groupId)}${q}`, { method: "DELETE" });
        },

        async moveCanvases(canvasIds: string[], groupId: string) {
            const res = await api<{ data?: { moved?: number } }>("/canvas/move", {
                method: "POST",
                body: JSON.stringify({ ids: canvasIds, groupId }),
            });
            return { moved: Number(res?.data?.moved) || 0 };
        },

        async listCanvasAssets() {
            const res = await api<{
                data?: Array<{
                    canvasId: string;
                    canvasTitle: string;
                    updatedAt?: string;
                    files?: Array<{
                        id: string;
                        name: string;
                        ext: string;
                        kind: "image" | "dxf" | "document";
                        relPath: string;
                        bytes: number;
                        createdAt?: string;
                    }>;
                }>;
            }>("/canvas/assets");
            /* 后端已按白名单过滤、按画布去重 —— 这里只补默认值，不再判类型（避免第二个口径） */
            return (res?.data ?? []).map((g) => ({
                canvasId: g.canvasId,
                canvasTitle: g.canvasTitle || "未命名画布",
                updatedAt: g.updatedAt,
                files: g.files ?? [],
            }));
        },

        async createCanvas(input) {
            const res = await api<{ data?: Record<string, unknown> }>("/canvas", {
                method: "POST",
                body: JSON.stringify({
                    title: input.title ?? "",
                    modelNumber: input.modelNumber ?? "",
                    supplier: input.supplier ?? "",
                }),
            });
            const doc = res?.data ?? {};
            // 后端新建时写入 DEFAULT_GRAPH（或空图）→ 统一走契约转换
            return {
                id: String(doc.id ?? ""),
                projectId: "",
                title: String(doc.title ?? ""),
                revision: Number(doc.revision) || 0,
                access: "owner" as const,
                data: graphFromUnknown(doc.graph),
                modelNumber: String(doc.model_number ?? ""),
                supplier: (doc.supplier as string) || undefined,
                meta: (doc.meta as CanvasMeta) ?? undefined,
            };
        },

        async loadCanvas(canvasId: string) {
            const res = await api<{ data?: Record<string, unknown> }>(`/canvas/${encodeURIComponent(canvasId)}`);
            const doc = res?.data ?? {};
            /**
             * ★ 两处曾经导致"存了读不回来 / 保存被拒"的 bug，都在这一行里修掉：
             *   ① 旧实现把 graph.nodes 丢掉（cards 硬编码空数组）→ 刷新永远空画布；
             *   ② 旧实现没取 revision → saveCanvas 缺乐观锁必被后端 400。
             * 图的搬运统一走 shared 的唯一转换点（cards ↔ nodes）。
             */
            return {
                id: String(doc.id ?? canvasId),
                projectId: String(doc.project_id ?? ""),
                title: String(doc.title ?? ""),
                revision: Number(doc.revision) || 0,
                access: "owner" as const,
                data: graphFromUnknown(doc.graph),
                modelNumber: String(doc.model_number ?? ""),
                supplier: (doc.supplier as string) || undefined,
                meta: (doc.meta as CanvasMeta) ?? undefined,
            };
        },

        async saveCanvas(doc: CanvasDoc) {
            // 后端 v2 是 PUT /canvas/:id（源项目用 POST —— 唯一的方法差异，已登记）
            const res = await api<{ data?: { revision?: unknown } }>(`/canvas/${encodeURIComponent(doc.id)}`, {
                method: "PUT",
                body: JSON.stringify({
                    // ★ 乐观锁：后端缺这个字段直接 400，与库里不一致 409
                    revision: doc.revision ?? 0,
                    title: doc.title,
                    modelNumber: doc.modelNumber ?? "",
                    supplier: doc.supplier ?? "",
                    meta: doc.meta ?? {},
                    graph: toWireGraph(doc.data),
                }),
            });
            // 回传新 revision：调用方据此更新本地版本，否则下一次保存必然 409
            return { revision: Number(res?.data?.revision) || (doc.revision ?? 0) + 1 };
        },

        async cloneCanvas(canvasId: string) {
            /**
             * 后端 clone 只 RETURNING 摘要（不含 graph），所以这里补一次 load
             * 才能给调用方完整文档；否则调用方拿到的是一张"没有内容的画布"。
             */
            await api(`/canvas/${encodeURIComponent(canvasId)}/clone`, { method: "POST" });
            const list = await api<{ data?: Array<{ id?: string }> }>("/canvas");
            const rows = Array.isArray(list?.data) ? list.data : [];
            // 列表按 updated_at DESC，刚克隆的必在首位
            const newId = String(rows[0]?.id ?? "");
            if (!newId) throw new CanvasApiError("复制成功但拿不到新画布 id", 500);
            const self = this as unknown as Backend;
            return self.loadCanvas(newId);
        },

        async deleteCanvas(canvasId: string) {
            /* 软删除：后端只打 deleted_at，画布还在库里（可恢复） */
            await api(`/canvas/${encodeURIComponent(canvasId)}`, { method: "DELETE" });
        },

        async listTrash() {
            /*
             * 源项目返回 { canvases: [...] }（app-deobfuscated.js L9043），
             * 后端两种形状都给了，这里按 canvases 优先、data 兜底。
             */
            const res = await api<{
                data?: Array<{ id: string; title: string; updated_at?: string; card_count?: number }>;
                canvases?: Array<{ id: string; title: string; updated_at?: string; card_count?: number }>;
            }>("/canvas/trash");
            const rows = (res?.canvases ?? res?.data ?? []) as Array<{
                id: string;
                title: string;
                updated_at?: string;
                card_count?: number;
            }>;
            return rows.map((r) => ({
                id: r.id,
                name: r.title,
                mine: true,
                updatedAt: r.updated_at,
                cardCount: Number(r.card_count) || 0,
                thumbnailPath: "",
            }));
        },

        async restoreCanvas(canvasId: string) {
            await api(`/canvas/${encodeURIComponent(canvasId)}/restore`, { method: "POST" });
        },

        async purgeCanvas(canvasId: string) {
            await api(`/canvas/${encodeURIComponent(canvasId)}/purge`, { method: "DELETE" });
        },

        async renameCanvas(canvasId: string, title: string) {
            /**
             * 后端「保存」强制要求 graph + revision（不能只传 title），
             * 所以改名 = 读一次 → 用原图/原版本只改标题存回。
             * 这样乐观锁仍在（期间别人改过会 409，不会静默覆盖）。
             */
            const self = this as unknown as Backend;
            const doc = await self.loadCanvas(canvasId);
            await self.saveCanvas({ ...doc, title });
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
            const res = await backendFetch(`${getBackendUrl()}/api/auth/login`, {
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

        async uploadReviewReport(canvasId: string, file: File) {
            // 后端 routes/api-v2.js L49：POST /canvas/:id/review-report（multipart 字段名 file）
            // 409（身份冲突）由 requestUpload 抛 CanvasApiError(后端原话, 409)，调用方直接展示
            const res = await requestUpload<{ success?: boolean; data?: ReviewReportResult }>(
                `${v2}/canvas/${encodeURIComponent(canvasId)}/review-report`,
                file,
            );
            if (!res?.data?.canvas) throw new Error("评审报告接口没有返回画布数据");
            return res.data;
        },

        async parseSheetFile(file: File) {
            // 后端 routes/api-v2.js L68：POST /sheet/parse-file（multipart 字段名 file）
            const res = await requestUpload<{ success?: boolean; data?: { text?: string } }>(`${v2}/sheet/parse-file`, file);
            if (!res?.success) throw new Error("表格解析失败（后端未返回 success）");
            return String(res.data?.text ?? "");
        },

        async listCategorySystems() {
            // 后端 routes/api-v2.js L71：GET /category-systems
            const res = await api<{ data?: CategorySystem[] }>("/category-systems");
            return Array.isArray(res?.data) ? res.data : [];
        },

        async cancelRecognitionItem(taskId: string, itemId: string) {
            // 后端 routes/api.js：POST /ai/recognize/:taskId/cancel-item
            await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}/cancel-item`, {
                method: "POST",
                body: JSON.stringify({ itemId }),
            });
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
            // 后端 routes/api.js：GET /ai/recognize/:taskId?full=1
            const res = await requestBase<{ data?: RecognitionTask }>("/api", `/ai/recognize/${encodeURIComponent(taskId)}?full=1`);
            return res.data ?? { id: taskId, status: "unknown" };
        },

        /**
         * ★ 2026-11-19 **边出边写**用的轻量查询（用户口径：每张完成就要看得见，不等到整批结束）。
         *
         * 后端：GET /ai/recognize/:taskId?partial=1
         *   —— 后端每张图完成就把轻量条目 append 进 items（recognitionTaskController
         *      的 appendPartialItem，只放 rawText/error/reasoning，**不放 image**，
         *      避免一张几 MB 把数据库压垮 —— 那是踩过的坑）。
         *
         * 为什么必须用它：终态 SSE 才带完整 items，若只在终态写回，
         *   跑到 16/17 时节点里**一条结果都没有** → 此时刷新，17 张全被判"需要识别"→ 从头重跑。
         */
        async getRecognitionTaskPartial(taskId: string) {
            const res = await requestBase<{ data?: RecognitionTask }>(
                "/api",
                `/ai/recognize/${encodeURIComponent(taskId)}?partial=1`,
            );
            return res.data ?? { id: taskId, status: "unknown", items: [] };
        },
        /**
         * ★ 2026-11-19 刷新接管：列出本画布还在跑的识别任务。
         * 后端 GET /ai/recognize/tasks?canvasId=&status=pending,running
         * 路由已注册在 /:taskId 之前，不会被当成 taskId 匹配。
         */
        async listActiveRecognitionTasks(opts) {
            const status = (opts.statuses ?? ["pending", "running"]).join(",");
            const qs = `?canvasId=${encodeURIComponent(opts.canvasId)}&status=${encodeURIComponent(status)}`;
            const res = await requestBase<{ data?: ActiveRecognitionTask[] }>("/api", `/ai/recognize/tasks${qs}`);
            return res.data ?? [];
        },

        async getAiConfig() {
            // 后端 routes/api.js：GET /ai/config
            const res = await requestBase<{ data?: AiModelConfig }>("/api", "/ai/config");
            return (
                res.data ?? {
                    vision_model: "",
                    text_model: "",
                    api_base_url: "",
                    temperature: 0.3,
                    max_tokens: 8000,
                    has_api_key: false,
                    text_provider_id: null,
                    vision_provider_id: null,
                }
            );
        },

        async saveAiConfig(input: AiConfigInput) {
            // 后端 routes/api.js：POST /ai/config（选模型带 provider id，不覆盖其他网关）
            await requestBase("/api", "/ai/config", {
                method: "POST",
                body: JSON.stringify({
                    vision_model: input.vision_model,
                    text_model: input.text_model,
                    api_key: input.api_key ?? "",
                    api_base_url: input.api_base_url,
                    temperature: input.temperature ?? 0.3,
                    max_tokens: input.max_tokens ?? 8000,
                    text_provider_id: input.text_provider_id,
                    vision_provider_id: input.vision_provider_id,
                }),
            });
        },

        async listAiModels(input) {
            // 后端 routes/api.js：POST /ai/models；可带 providerId 或草稿凭证
            const res = await requestBase<{ data?: { models?: AiModelOption[] } }>("/api", "/ai/models", {
                method: "POST",
                body: JSON.stringify({
                    apiBaseUrl: input?.apiBaseUrl,
                    apiKey: input?.apiKey,
                    providerId: input?.providerId,
                }),
            });
            return res.data?.models ?? [];
        },

        async listAiProviders() {
            const res = await requestBase<{ data?: AiProvider[] }>("/api", "/ai/providers");
            return Array.isArray(res.data) ? res.data : [];
        },

        async createAiProvider(input: AiProviderInput) {
            const res = await requestBase<{ data?: AiProvider }>("/api", "/ai/providers", {
                method: "POST",
                body: JSON.stringify({
                    name: input.name,
                    api_base_url: input.api_base_url,
                    api_key: input.api_key,
                    protocol: input.protocol ?? "openai",
                    enabled: input.enabled !== false,
                    models: input.models ?? [],
                }),
            });
            if (!res.data) throw new CanvasApiError("创建网关失败", 500);
            return res.data;
        },

        async updateAiProvider(id: string, input: AiProviderUpdateInput) {
            const res = await requestBase<{ data?: AiProvider }>("/api", `/ai/providers/${id}`, {
                method: "PUT",
                body: JSON.stringify({
                    name: input.name,
                    api_base_url: input.api_base_url,
                    api_key: input.api_key,
                    protocol: input.protocol,
                    enabled: input.enabled,
                    models: input.models,
                }),
            });
            if (!res.data) throw new CanvasApiError("更新网关失败", 500);
            return res.data;
        },

        async deleteAiProvider(id: string) {
            await requestBase<{ data?: { id: string } }>("/api", `/ai/providers/${id}`, { method: "DELETE" });
        },

        async importLocalAiProviders(sites) {
            const res = await requestBase<{ data?: { created: number; skipped: number; providers: AiProvider[] } }>(
                "/api",
                "/ai/providers/import-local",
                { method: "POST", body: JSON.stringify({ sites }) },
            );
            return res.data ?? { created: 0, skipped: 0, providers: [] };
        },

        async fetchAttachmentBytes(path: string) {
            return fetchAttachmentBytes(path);
        },

        async generateImage(input: ImageGenRequest) {
            let res: { success?: boolean; data?: ImageGenResult; message?: string; code?: string; trace?: unknown; revisedPrompt?: string };
            try {
                res = await requestBase<typeof res>("/api", "/ai/image-gen", { method: "POST", body: JSON.stringify(input) });
            } catch (e) {
                // HTTP 非 2xx（如下载/保存失败的 500、校验失败的 400）：错误体在 CanvasApiError.payload 里。
                if (e instanceof CanvasApiError) {
                    const extra = imageGenExtrasOf(e.payload);
                    throw new ImageGenError(e.message, e.status, extra);
                }
                throw e;
            }
            const extra = imageGenExtrasOf(res);
            // HTTP 200 但 success:false（模型调用失败）：原来就抛错，这里保持同样的 message 与 status。
            if (!res?.success || !res.data?.path) throw new ImageGenError(res?.message || "generate failed", 200, extra);
            return {
                ...res.data,
                ...(extra.trace ? { trace: extra.trace } : {}),
                ...(extra.revisedPrompt ? { revisedPrompt: extra.revisedPrompt } : {}),
            };
        },

        async deleteGeneratedImage(path: string) {
            // 尽力而为：后端删不掉（路径过期/权限问题/网络抖动）只是磁盘没清理干净，
            // 不应让调用方（生图节点的重新生成流程）因此报错或卡住。
            try {
                await requestBase("/api", "/ai/image-gen/attachment", { method: "DELETE", body: JSON.stringify({ path }) });
            } catch (e) {
                console.warn("[image-gen] 清理旧生图失败（不影响新图显示）:", path, e);
            }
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

        /* ── 材料字典的维护接口（后端一直有，2026-11-13 才补上前端调用）──
         * 出错时 requestBase 会抛 CanvasApiError(message, status)，
         * message 直接来自后端（如"这个类别 + 名称字典里已经有了一条…"），界面可直接显示。 */
        async createMaterial(rule: MaterialRuleInput) {
            const res = await api<{ data?: MaterialRule }>("/materials", {
                method: "POST",
                body: JSON.stringify(rule),
            });
            if (!res?.data) throw new CanvasApiError("新增材料没有返回数据", 500);
            return res.data;
        },
        async updateMaterial(id: string, rule: MaterialRuleInput) {
            const res = await api<{ data?: MaterialRule }>(`/materials/${encodeURIComponent(id)}`, {
                method: "PUT",
                body: JSON.stringify(rule),
            });
            if (!res?.data) throw new CanvasApiError("修改材料没有返回数据", 500);
            return res.data;
        },
        async deleteMaterial(id: string) {
            await api(`/materials/${encodeURIComponent(id)}`, { method: "DELETE" });
        },

        /* ── 类别计算规则：GET/PUT /category-rules*（categoryRulesController）──
         * 注意：保存是**覆盖式**（把整份自定义列表替换掉），所以前端必须提交完整列表，
         * 不能只提交改动的那一条。 */
        async listCategoryRules() {
            const res = await api<{ data?: CategoryRuleRow[] }>("/category-rules");
            return Array.isArray(res?.data) ? res.data : [];
        },

        async getCategoryRulesCatalog() {
            const res = await api<{ data?: OperatorCatalog }>("/category-rules/catalog");
            if (!res?.data) throw new CanvasApiError("后端未返回算子清单", 500);
            return res.data;
        },

        async saveCategoryRules(rules) {
            // 400 的校验错误由 requestBase 抛 CanvasApiError（message 就是后端原文），调用方直接显示
            const res = await api<{ data?: { count?: number } }>("/category-rules", {
                method: "PUT",
                body: JSON.stringify({ rules }),
            });
            return { count: res?.data?.count ?? 0 };
        },

        /* ── 候选词：语料走 /api/v2，人工覆盖走 /api（后端就注册在这两个前缀下）──
         * ⚠ 覆盖层是**整份替换**语义（PUT body {data} → 后端 normalize 后 UPSERT 一行），
         *   所以调用方必须提交完整覆盖，不能只提交改动的那一条。 */
        async getCanvasVocabRows() {
            const res = await api<{ data?: CanvasVocabPayload }>("/canvas-vocab-rows");
            const d = res?.data;
            return {
                canvases: Array.isArray(d?.canvases) ? d.canvases : [],
                rows: Array.isArray(d?.rows) ? d.rows : [],
                truncated: Boolean(d?.truncated),
                meta: d?.meta ?? { canvasTotal: 0, canvasWithRows: 0, rowCount: 0, fallbackTables: 0, truncated: false },
            };
        },

        async getVocabEdits() {
            const res = await requestBase<{ data?: VocabEditsShape }>("/api", "/ai/review-vocab-edits");
            return { add: res?.data?.add ?? {}, del: res?.data?.del ?? {} };
        },

        async saveVocabEdits(data) {
            const res = await requestBase<{ data?: VocabEditsShape }>("/api", "/ai/review-vocab-edits", {
                method: "PUT",
                body: JSON.stringify({ data }),
            });
            return { add: res?.data?.add ?? {}, del: res?.data?.del ?? {} };
        },

        async clearVocabEdits() {
            await requestBase("/api", "/ai/review-vocab-edits", { method: "DELETE" });
        },

        /* ── 通用物料：/general-materials*（generalMaterialsController）──
         * 分组在后端算（按画布），前端不再自己 group 一遍 —— 避免两处分组口径漂移。 */
        async listGeneralMaterials() {
            const res = await api<{ data?: { groups?: GeneralMaterialGroup[] } }>("/general-materials");
            return Array.isArray(res?.data?.groups) ? res.data.groups : [];
        },
        async listGeneralMaterialSources() {
            const res = await api<{ data?: { sources?: GeneralMaterialSource[] } }>("/general-materials/sources");
            return Array.isArray(res?.data?.sources) ? res.data.sources : [];
        },
        async pullGeneralMaterials(scope?: GeneralMaterialScope) {
            /* 一行都没收到时后端回 400（且不动库里数据）—— requestBase 会把后端原文
               message 抛上来，界面直接显示，不要在这里吞掉 */
            const body = scope?.supplier && scope?.title ? { supplier: scope.supplier, title: scope.title } : undefined;
            const res = await api<{ data?: { inserted: number; canvases: number; canvasesWithRows: number; sheets: number; skippedNoIdentity: number; scoped: boolean; supplier?: string; title?: string } }>(
                "/general-materials/pull",
                { method: "POST", ...(body ? { body: JSON.stringify(body) } : null) },
            );
            return res?.data ?? { inserted: 0, canvases: 0, canvasesWithRows: 0, sheets: 0, skippedNoIdentity: 0, scoped: false };
        },
        async createGeneralMaterial(input: GeneralMaterialInput) {
            const res = await api<{ data?: GeneralMaterialRow }>("/general-materials", {
                method: "POST",
                body: JSON.stringify(input),
            });
            if (!res?.data) throw new CanvasApiError("新增通用物料没有返回数据", 500);
            return res.data;
        },
        async updateGeneralMaterial(id: string, input: GeneralMaterialInput) {
            const res = await api<{ data?: GeneralMaterialRow }>(`/general-materials/${encodeURIComponent(id)}`, {
                method: "PUT",
                body: JSON.stringify(input),
            });
            if (!res?.data) throw new CanvasApiError("修改通用物料没有返回数据", 500);
            return res.data;
        },
        async deleteGeneralMaterial(id: string) {
            await api(`/general-materials/${encodeURIComponent(id)}`, { method: "DELETE" });
        },
        async deleteGeneralMaterialGroup(label: string) {
            const res = await api<{ data?: { deleted?: number } }>(`/general-materials/group/${encodeURIComponent(label)}`, {
                method: "DELETE",
            });
            return { deleted: res?.data?.deleted ?? 0 };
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
