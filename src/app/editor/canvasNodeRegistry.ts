/**
 * 画布节点类型登记表 —— **唯一登记处**（新增一种节点 = 在这里加一条）。
 *
 * 【标的是怎么做的】标的后端有可读 TS 源码，节点类型就是一张登记表：
 *   `01-可读源码-TS/builtinCanvasNodes.ts` **L14–L153**  `BUILTIN_CANVAS_NODES: CanvasNodeDefinition[]`（16 条）
 *   **L155–L158** `registerBuiltinCanvasNodes(registry)` → 逐条 `registry.register(def, { kind: "builtin" })`
 *   注册表类：反编译 `class aX` **L30153–L30193**（register/get/list + owner 校验）
 *             实例 `ud = nX(new aX)` **L30194**，`nX` **L30052–L30059** 把内置描述符数组 `tX` 全部注册
 *   类型推导：`QS` **L30060–L30115**（无 nodeType 时按 kind/appId/媒体推导）→ 复刻版 `nodeRegistry.deriveNodeType`
 *   规范化：`Ak` **L30276–L30299**（补 nodeType / nodeVersion / stateVersion / plugin 快照）
 *
 * 【为什么要有这张表】
 *   以前复刻版把每种卡的默认尺寸/标题分别写死在 `creation.ts` 的 CREATE_SPEC 里，
 *   想加一种新节点要改好几处、还会和版本号表对不上。
 *   标的是「先登记定义，工厂再按定义建卡」—— 本文件把这层补回来：
 *     · 登记处唯一：`CANVAS_NODE_DEFINITIONS`
 *     · 版本号唯一：`nodeRegistry` 从这张表读，不再自己维护一份
 *     · 建卡唯一：`creation.createCardFromDefinition()` 也走同一个工厂 buildCard
 *
 * 【本文件的偏差（如实登记）】
 *   标的定义里的 `operations`（6 条表格操作、4 条文本操作）与 `agent.actions` 是给 Agent 工具链用的，
 *   画布渲染不读；本版只搬画布要用的字段（type/version/stateVersion/title/category/defaultSize/inputs/outputs/executor/capabilityVersion/semanticRoles/agent.aliases）。
 *   需要 Agent 能力时再按原文补齐，不在此处造形状。
 */
import type { NodeKind } from "./nodes/nodeModel";

/** 输入/输出槽（标的 `CanvasNodeDefinition` 的同名字段） */
export type CanvasPortDef = {
    id: string;
    title: string;
    /** 'text' | 'media.image[]' | 'table' | 'artifact' | 'json' … */
    type: string;
    required?: boolean;
    multiple?: boolean;
};

/** 节点定义（标的那张表的形状，按画布实际读到的字段裁剪） */
export type CanvasNodeDefinition = {
    /** 规范类型 id，形如 `builtin.llm` —— 卡片的 nodeType 就是它 */
    type: string;
    /**
     * 这个类型用**哪种卡**（渲染家族）。
     * 【为什么加】本项目里业务节点走「按定义建卡」（cardFromDefinition），
     *   而那条路径原本**不设置 kind** —— 结果业务卡拿不到卡种（实测 classes 变成 kind-asset）。
     *   标的内置类型不声明它，因为标的是走工具型工厂（buildCard 用 ToolId 带出 kind）。
     *   本项目把「用哪种卡」上升为定义的一部分：**一处声明，建卡时直接采用**。
     * 内置的 18 个定义一律不填 → 建卡行为与改动前逐字一致。
     */
    kind?: NodeKind;
    version: number;
    stateVersion: number;
    title: string;
    /** asset / generation / ai / data / image / layout / text / flow */
    category: string;
    defaultSize: { width: number; height: number };
    inputs: CanvasPortDef[];
    outputs: CanvasPortDef[];
    executor?: { type: string; id: string };
    capabilityVersion?: number;
    semanticRoles?: string[];
    agent?: { aliases: string[] };
};

const textInput: CanvasPortDef = { id: "prompt", title: "文本", type: "text", required: false, multiple: true };
const mediaInputs: CanvasPortDef[] = [
    { id: "images", title: "图片", type: "media.image[]", multiple: true },
    { id: "videos", title: "视频", type: "media.video[]", multiple: true },
    { id: "audios", title: "音频", type: "media.audio[]", multiple: true },
];
const generationInputs: CanvasPortDef[] = [
    textInput,
    ...mediaInputs,
    { id: "table", title: "表格", type: "table" },
    { id: "artifacts", title: "通用输入", type: "artifact", multiple: true },
];

/** 标的 `BUILTIN_CANVAS_NODES`（builtinCanvasNodes.ts L14–L153，逐条照抄；顺序也照抄） */
export const CANVAS_NODE_DEFINITIONS: CanvasNodeDefinition[] = [
    // L16–L21 图片
    {
        type: "builtin.image-asset", version: 1, stateVersion: 1, title: "图片", category: "asset",
        defaultSize: { width: 500, height: 500 }, inputs: [],
        outputs: [{ id: "image", title: "图片", type: "media.image" }],
        executor: { type: "builtin", id: "canvas.asset.image" },
    },
    // L22–L27 视频
    {
        type: "builtin.video-asset", version: 1, stateVersion: 1, title: "视频", category: "asset",
        defaultSize: { width: 600, height: 338 }, inputs: [],
        outputs: [{ id: "video", title: "视频", type: "media.video" }],
        executor: { type: "builtin", id: "canvas.asset.video" },
    },
    // L28–L33 音频
    {
        type: "builtin.audio-asset", version: 1, stateVersion: 1, title: "音频", category: "asset",
        defaultSize: { width: 500, height: 180 }, inputs: [],
        outputs: [{ id: "audio", title: "音频", type: "media.audio" }],
        executor: { type: "builtin", id: "canvas.asset.audio" },
    },
    // L34–L39 文件
    {
        type: "builtin.file-asset", version: 1, stateVersion: 1, title: "文件", category: "asset",
        defaultSize: { width: 360, height: 180 }, inputs: [],
        outputs: [{ id: "file", title: "文件", type: "file" }],
        executor: { type: "builtin", id: "canvas.asset.file" },
    },
    // L40–L47 图片生成
    {
        type: "builtin.image-generator", version: 1, stateVersion: 1, title: "图片生成", category: "generation",
        capabilityVersion: 2, semanticRoles: ["generator"],
        defaultSize: { width: 300, height: 380 }, inputs: generationInputs,
        outputs: [{ id: "images", title: "图片结果", type: "media.image[]", multiple: true }],
        executor: { type: "builtin", id: "canvas.generate.image" },
        agent: { aliases: ["图片生成器", "文生图", "图生图"] },
    },
    // L48–L54 Midjourney
    {
        type: "builtin.midjourney-generator", version: 1, stateVersion: 1, title: "Midjourney", category: "generation",
        defaultSize: { width: 360, height: 420 },
        inputs: [textInput, { id: "images", title: "参考图片 / 遮罩", type: "media.image[]", multiple: true }],
        outputs: [{ id: "images", title: "Midjourney 图片", type: "media.image[]", multiple: true }],
        executor: { type: "builtin", id: "canvas.generate.midjourney" },
        agent: { aliases: ["Midjourney", "MJ"] },
    },
    // L55–L62 视频生成
    {
        type: "builtin.video-generator", version: 1, stateVersion: 1, title: "视频生成", category: "generation",
        capabilityVersion: 2, semanticRoles: ["generator"],
        defaultSize: { width: 360, height: 380 }, inputs: generationInputs,
        outputs: [{ id: "videos", title: "视频结果", type: "media.video[]", multiple: true }],
        executor: { type: "builtin", id: "canvas.generate.video" },
        agent: { aliases: ["视频生成器", "文生视频", "图生视频"] },
    },
    // L63–L69 音频生成
    {
        type: "builtin.audio-generator", version: 1, stateVersion: 1, title: "音频生成", category: "generation",
        defaultSize: { width: 360, height: 380 }, inputs: generationInputs,
        outputs: [{ id: "audios", title: "音频结果", type: "media.audio[]", multiple: true }],
        executor: { type: "builtin", id: "canvas.generate.audio" },
        agent: { aliases: ["音频生成器", "语音生成", "音乐生成"] },
    },
    // L70–L76 Agent / LLM
    {
        type: "builtin.llm", version: 1, stateVersion: 1, title: "Agent", category: "ai",
        defaultSize: { width: 360, height: 310 }, inputs: generationInputs,
        outputs: [{ id: "text", title: "文本", type: "text" }, { id: "table", title: "表格", type: "table" }],
        executor: { type: "builtin", id: "canvas.llm" },
        agent: { aliases: ["Agent", "LLM", "语言模型"] },
    },
    // L77–L93 多维表格
    {
        type: "builtin.table", version: 1, stateVersion: 1, title: "多维表格", category: "data",
        capabilityVersion: 2, semanticRoles: ["data"],
        defaultSize: { width: 520, height: 320 },
        inputs: [{ id: "rows", title: "输入", type: "artifact", multiple: true }],
        outputs: [{ id: "table", title: "表格", type: "table" }, { id: "rows", title: "行", type: "json", multiple: true }],
        executor: { type: "builtin", id: "canvas.table" },
        agent: { aliases: ["多维表格", "表格"] },
    },
    // L94–L100 图像对比
    {
        type: "builtin.image-compare", version: 1, stateVersion: 1, title: "图像对比", category: "image",
        defaultSize: { width: 520, height: 340 },
        inputs: [{ id: "images", title: "图片输入", type: "media.image[]", multiple: true }],
        outputs: [],
        executor: { type: "builtin", id: "canvas.image.compare" },
    },
    // L101–L107 图片拼接
    {
        type: "builtin.mosaic", version: 1, stateVersion: 1, title: "图片拼接", category: "image",
        defaultSize: { width: 380, height: 300 },
        inputs: [{ id: "images", title: "图片", type: "media.image[]", multiple: true }, { id: "texts", title: "逐图文字", type: "text", multiple: true }],
        outputs: [{ id: "image", title: "拼接图片", type: "media.image" }],
        executor: { type: "builtin", id: "canvas.image.mosaic" },
    },
    // L108–L114 修复色调
    {
        type: "builtin.color-restore", version: 1, stateVersion: 1, title: "修复色调", category: "image",
        defaultSize: { width: 400, height: 440 },
        inputs: [{ id: "images", title: "图片 A / B", type: "media.image[]", multiple: true }],
        outputs: [{ id: "image", title: "修复结果", type: "media.image" }],
        executor: { type: "builtin", id: "canvas.image.color-restore" },
    },
    // L115–L119 分组
    {
        type: "builtin.group", version: 1, stateVersion: 1, title: "分组", category: "layout",
        defaultSize: { width: 560, height: 380 }, inputs: [], outputs: [],
        executor: { type: "builtin", id: "canvas.group" },
    },
    // L120–L132 提示词
    {
        type: "builtin.prompt", version: 1, stateVersion: 1, title: "提示词", category: "text",
        capabilityVersion: 2, semanticRoles: ["source"],
        defaultSize: { width: 300, height: 180 }, inputs: [{ id: "text", title: "文本输入", type: "text" }],
        outputs: [{ id: "text", title: "文本", type: "text" }],
        executor: { type: "builtin", id: "canvas.prompt" },
    },
    // L133–L145 便签
    {
        type: "builtin.sticky", version: 1, stateVersion: 1, title: "便签", category: "text",
        capabilityVersion: 2, semanticRoles: ["source"],
        defaultSize: { width: 240, height: 220 }, inputs: [],
        outputs: [{ id: "text", title: "文本", type: "text" }],
        executor: { type: "builtin", id: "canvas.sticky" },
    },
    // L146–L152 转接点
    {
        type: "builtin.junction", version: 1, stateVersion: 1, title: "转接点", category: "flow",
        defaultSize: { width: 68, height: 42 },
        inputs: [{ id: "in", title: "输入", type: "artifact", multiple: true }],
        outputs: [{ id: "out", title: "输出", type: "artifact", multiple: true }],
        executor: { type: "builtin", id: "canvas.junction" },
    },
    // 3D 导演台：标的另有一份定义文件 nodes/director3d/definition.ts（builtinCanvasNodes.ts L15 引用），
    // 该文件不在「可读源码」抽出的目录里 → 这里按反编译侧实测补：Jp.defaultSize = {350,350}（L29052），title「3D 导演台」
    // 登记为「定义来源不同，已注明」，不当成同源抄写。
    {
        type: "builtin.director-3d", version: 1, stateVersion: 1, title: "3D 导演台", category: "generation",
        defaultSize: { width: 350, height: 350 }, inputs: [], outputs: [],
    },
];

/** 注册表（标的 `class aX` L30153–L30193 的等价物：register / get / list + owner） */
export type CanvasNodeOwner =
    | { kind: "builtin" }
    /** 插件归属：`pluginId` 同时是类型命名空间前缀；`releaseKey` 是发布标识（标的同形） */
    | { kind: "plugin"; pluginId: string; releaseKey?: string };
type RegisteredNode = { definition: CanvasNodeDefinition; owner: CanvasNodeOwner };

/**
 * 注册前置校验 —— 逐条照标的 `canvasNodeRegistry.ts`：
 *   · 命名空间：内置必须 `builtin.*`；插件必须 `<pluginId>.*`
 *   · version / stateVersion 正整数，title 非空，defaultSize 为有限数
 *   · 端口 id 匹配 `/^[a-z][a-z0-9-]{0,63}$/` 且同一节点内不重复
 *
 * 【为什么要这道闸】没有它，一个类型可以注册成任何名字、任何归属，
 * 于是端口渲染/连线校验全都对不上，只能事后打补丁（本项目实测踩过）。
 */
function assertRegisterable(definition: CanvasNodeDefinition, owner: CanvasNodeOwner): void {
    const { type } = definition;
    if (!/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(type)) {
        throw new Error(`画布节点类型不合法：${type}`);
    }
    if (owner.kind === "builtin" && !type.startsWith("builtin.")) {
        throw new Error(`内置节点必须使用 builtin.* 命名空间：${type}`);
    }
    if (owner.kind === "plugin" && !type.startsWith(`${owner.pluginId}.`)) {
        throw new Error(`插件节点必须使用 ${owner.pluginId}.* 命名空间：${type}`);
    }
    if (!Number.isSafeInteger(definition.version) || definition.version < 1) throw new Error(`${type} 的 version 必须是正整数`);
    if (!Number.isSafeInteger(definition.stateVersion) || definition.stateVersion < 1) throw new Error(`${type} 的 stateVersion 必须是正整数`);
    if (!definition.title?.trim()) throw new Error(`${type} 缺少标题`);
    if (!Number.isFinite(definition.defaultSize?.width) || !Number.isFinite(definition.defaultSize?.height)) {
        throw new Error(`${type} 的默认尺寸无效`);
    }
    for (const ports of [definition.inputs ?? [], definition.outputs ?? []]) {
        const ids = new Set<string>();
        for (const port of ports) {
            if (!/^[a-z][a-z0-9-]{0,63}$/.test(port.id)) throw new Error(`${type} 存在无效端口：${port.id}`);
            if (ids.has(port.id)) throw new Error(`${type} 端口 id 重复：${port.id}`);
            ids.add(port.id);
        }
    }
}

class CanvasNodeRegistry {
    private readonly table = new Map<string, RegisteredNode>();

    register(definition: CanvasNodeDefinition, owner: CanvasNodeOwner): void {
        if (!definition?.type) throw new Error("节点定义缺少 type");
        // 命名空间 + 定义校验（照标的 canvasNodeRegistry.ts 的 assertNodeType / assertDefinition）
        assertRegisterable(definition, owner);
        const existing = this.table.get(definition.type);
        // 源码 owner 校验：内置定义不允许被插件覆盖，重复登记直接报错（不静默覆盖）
        if (existing && existing.owner.kind === "builtin" && owner.kind !== "builtin") {
            throw new Error(`节点类型 ${definition.type} 已被内置类型占用`);
        }
        this.table.set(definition.type, { definition, owner });
    }

    get(type: string | undefined): CanvasNodeDefinition | undefined {
        return type ? this.table.get(type)?.definition : undefined;
    }

    /** 取「定义 + owner」—— P3 需要 owner 才能决定是否写 pluginState/nodeSnapshot */
    entry(type: string | undefined): RegisteredNode | undefined {
        return type ? this.table.get(type) : undefined;
    }

    list(): CanvasNodeDefinition[] {
        return [...this.table.values()].map((entry) => entry.definition);
    }

    has(type: string): boolean {
        return this.table.has(type);
    }
}

export const canvasNodeRegistry = new CanvasNodeRegistry();

/** 标的 `registerBuiltinCanvasNodes` L155–L158 */
for (const definition of CANVAS_NODE_DEFINITIONS) canvasNodeRegistry.register(definition, { kind: "builtin" });

/**
 * 新增一种节点 —— **只需要调这一个函数**（标的 `registry.register` 的同法）。
 * 例：registerCanvasNode({ type: "myapp.ocr", version: 1, stateVersion: 1, title: "OCR",
 *        category: "ai", defaultSize: { width: 360, height: 320 }, inputs: [], outputs: [] })
 */
export function registerCanvasNode(definition: CanvasNodeDefinition, owner: CanvasNodeOwner = { kind: "plugin", pluginId: "local" }): void {
    canvasNodeRegistry.register(definition, owner);
}
