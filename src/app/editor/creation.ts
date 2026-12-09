/**
 * 卡片创建 —— 逐字对应反编译源码（每个默认值都有出处）。
 *
 * 入口：`fC`（L64510-64610，101 行，已用括号配平完整读过）
 *   工具 → 创建函数：
 *     sticky/prompt → n4（L51313）      image → s4（L51449）
 *     image-compare → f4（L52640）      mosaic → v4（L52674）
 *     group → GA（L51352）              junction → m4（L52455）
 *     generator → $a("image")（L51677） llm → Ip（L52528）   table → tc（L52573）
 *
 * 工厂：`Bn`（L50501-50565）
 *   w = o.w || 300;  h = o.h || (result ? Pl(w) : 340)
 *   x = t - w/2;  y = e - 120      ← 注意：工厂里 y 固定 -120
 *   最后各创建函数又统一改成 x = t-w/2、y = e-h/2（居中）
 *   params 默认：{prompt:"",mode:inputs.length?"i2i":"t2i",platform:"api",engine:"",model:"",
 *                 sizeMode:"system",ratio:"1:1",resolution:"1k"(视频/音频除外),quality:"auto", ...o.params}
 *   其余默认：inputs:[], result:null, history:[], run:{status:"idle"}, createdAt/updatedAt=Date.now()
 *   创建后：cards.push → 选中新卡（Ve.value=[id]）→ ke() 重渲染
 */

import type { NodeModel, NodePort } from "./nodes/nodeModel";
import { Pl } from "./resize";
import { deriveNodeType, normalizeNode } from "./nodeRegistry";
import { defaultPortsFor } from "./ports";
import type { ToolId } from "./CanvasTools";
import { canvasNodeRegistry, type CanvasNodeDefinition } from "./canvasNodeRegistry";

/** Bn 的 params 默认值（L50525-50540） */
const BN_PARAMS = {
    prompt: "",
    mode: "t2i",
    platform: "api",
    engine: "",
    model: "",
    sizeMode: "system",
    ratio: "1:1",
    resolution: "1k",
    quality: "auto",
} as const;

export type CreateSpec = {
    /**
     * 源码工厂（Bn L50524 / Tk L30488）都是 `...r.kind ? { kind: r.kind } : {}` ——
     * **不传就没有该字段**。真实文档里 builtin.image-asset 卡同样没有 kind（60 文档第七节）。
     * 例：DJ（L33268）建导演台卡时不传 kind。
     */
    kind?: string;
    /**
     * 是否居中落点。源码两条路径不同：
     *   · h4（L52768）用 Bn 的默认 `x = t - w/2, y = e - 120`，**不再改回居中**
     *   · Jg（L51776）/ DJ（L33268）建卡后显式 `c.x = s.x - c.w/2; c.y = s.y - c.h/2`
     * 缺省 true（与现有 10 个创建函数一致）。
     */
    center?: boolean;
    nodeType?: string;
    appId?: string;
    title: string;
    w: number;
    h: number;
    params?: Record<string, unknown>;
    hub?: { kind: string; outputCardIds: string[] };
};

/** 工具 → 创建规格（全部来自各创建函数原文） */
export const CREATE_SPEC: Partial<Record<ToolId, CreateSpec>> = {
    // n4：sticky/prompt
    sticky: { kind: "sticky", title: "便签", w: 240, h: 220, params: { ...BN_PARAMS } },
    prompt: { kind: "prompt", title: "文本", w: 300, h: 180, params: { ...BN_PARAMS } },
    // s4
    image: { kind: "image", title: "上传文件", w: 300, h: 220, params: { ...BN_PARAMS } },
    // f4
    "image-compare": {
        kind: "image-compare",
        nodeType: "builtin.image-compare",
        title: "图像对比",
        w: 520,
        h: 340,
        params: {
            prompt: "",
            mode: "i2i",
            platform: "api",
            engine: "",
            model: "",
            protocolParams: { imageComparePercent: 50, imageCompareSlots: {} },
        },
    },
    // v4
    mosaic: {
        kind: "mosaic",
        nodeType: "builtin.mosaic",
        title: "图片拼接",
        w: 380,
        h: 300,
        params: {
            prompt: "",
            mode: "i2i",
            platform: "api",
            engine: "",
            model: "",
            protocolParams: { mosaicLayout: { rows: 3, columns: 3, position: "none", order: [], captions: {} } },
        },
    },
    // GA
    group: { kind: "group", title: "新建分组", w: 560, h: 380, params: { ...BN_PARAMS } },
    // m4
    junction: {
        kind: "junction",
        title: "转接点",
        w: 68,
        h: 42,
        params: { ...BN_PARAMS },
        hub: { kind: "junction", outputCardIds: [] },
    },
    // $a("image")：生成卡片实际是 kind generator + appId
    generator: {
        kind: "generator",
        appId: "canvas.generate.image",
        title: "生成卡片",
        w: 300,
        h: 380,
        params: { ...BN_PARAMS },
    },
    // Ip
    llm: {
        kind: "llm",
        appId: "llm.text-generate",
        title: "Agent",
        w: 360,
        h: 310,
        params: {
            prompt: "",
            mode: "t2i",
            platform: "api",
            engine: "",
            model: "",
            protocolParams: { llmMode: "agent", llmOutputMode: "text" },
        },
    },
    // tc
    table: {
        kind: "table",
        title: "多维表格",
        w: 520,
        h: 320,
        params: {
            prompt: "",
            mode: "t2i",
            platform: "api",
            engine: "",
            model: "",
            protocolParams: {
                table: {
                    kind: "table",
                    version: 1,
                    columns: ["输入 1", "字段 2", "字段 3"],
                    /**
                     * ★ 2026-11-07 卡片化：默认模板**不再预置行**。
                     * 为什么：行必须"出生地发号"（每行一个唯一 rid），而这里是**模块级常量**
                     * ——只能算一次，所有新建表格会共用同一批 rid → 跨表撞号。
                     * 所以新建的多维表格是空表，加行时由 tableOps.addRow 正常发号。
                     */
                    rowCards: [],
                    selectedRows: [],
                    mergedGroups: [],
                },
                tableInputColumn: true,
                tableInputChannels: [{ id: "input-1", items: [] }],
            },
        },
    },
};

/**
 * 源码 `Ap(t)`（L57526，11 行）：生成类卡片写入媒体默认键。
 *   key = pL(t) = `${an(t)}:${Gt(t)}:${engine||""}:${model||""}`
 *     an(t) = platform==="comfy" ? "comfy" : "api"（L61758）
 *     Gt(t) = appId audio→audio；appId video→video；否则 fi(t)（L56492 起）
 *     fi(t) = params.mode ∈ {t2v,i2v,v2v,ia2v} ? "video" : "image"（L62383）
 *   publicMediaEnabled = an(t)==="api" && Gt(t)==="video" && !mL(t)
 *     mL(t) = engine==="dxos" 或协议属 CLI（L57522；ua(t) 查引擎描述符，我们无引擎列表 → false）
 */
function applyPublicMediaDefault(node: NodeModel): void {
    const params = (node.params ?? {}) as Record<string, unknown>;
    const platform = String(params.platform ?? "api");
    const mode = String(params.mode ?? "");
    const engine = String(params.engine ?? "");
    const model = String(params.model ?? "");
    const an = platform === "comfy" ? "comfy" : "api";
    const appId = node.appId ?? "";
    const gt = appId === "canvas.generate.audio" ? "audio" : appId === "canvas.generate.video" ? "video" : ["t2v", "i2v", "v2v", "ia2v"].includes(mode) ? "video" : "image";
    const key = `${an}:${gt}:${engine}:${model}`;
    const prev = (params.protocolParams ?? {}) as Record<string, unknown>;
    if (prev.publicMediaDefaultKey === key) return;
    const mL = engine === "dxos"; // CLI 协议分支依赖 ua(t) 引擎描述符，我们无引擎列表 → 只判 dxos
    params.protocolParams = { ...prev, publicMediaDefaultKey: key, publicMediaEnabled: an === "api" && gt === "video" && !mL };
    node.params = params;
}

let seq = 1;

/**
 * 卡片 id —— 源码 `zg("c")`（L50497，4 行，已读闭合）：
 *   const e = globalThis.crypto?.randomUUID?.();
 *   return e || `${prefix}_${Date.now()}_${counter36}_${random}`;
 */
function nextId(): string {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return uuid;
    seq = (seq + 1) % 2147483647;
    return `c_${Date.now()}_${seq.toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * 动作型条目（源码：面板按钮的 onClick 不是 Ki(tool)，而是直接建卡的函数）
 *   · 修复色调节点 → h4（L52760–52795）：onClick: h4（L74616 / L74662 两处）
 *   · Midjourney   → Jg（L51776–51800）：onClick: (l)=>Jg()（L74705）
 *   · 3D 导演台    → y4（L52876）→ DJ（L33268）：onClick: (l)=>y4()（L74624 / L74732）
 *   · 从历史资产选择 → e9（L74758）：打开资产选择面板，**不建卡** → 不在这里
 */
export const MENU_ACTION: Record<string, CreateSpec> = {
    // h4：Bn(x, y, { kind:"image", nodeType:"builtin.color-restore", w:400, h:440,
    //   params:{prompt:"",mode:"i2i",platform:"api",engine:"",model:"",
    //     protocolParams:{mediaFrameLocked:true, toneStrength:80, toneMatchLightness:true}}})
    //   之后 Ve=[新卡]，并对选中里前 2 张有图的调 Xi(源, 新卡, "images")
    修复色调节点: {
        kind: "image",
        nodeType: "builtin.color-restore",
        title: "修复色调",
        w: 400,
        h: 440,
        center: false, // h4 不居中（y = e - 120）
        params: {
            prompt: "",
            mode: "i2i",
            platform: "api",
            engine: "",
            model: "",
            protocolParams: { mediaFrameLocked: true, toneStrength: 80, toneMatchLightness: true },
        },
    },
    // Jg：Bn(s.x, s.y, { kind:"generator", appId:"canvas.generate.midjourney", w:430, h:470, params:{...} })
    //   再 c.nodeType = "builtin.midjourney-generator"; c.nodeVersion = 1; c.stateVersion = 1;
    //   再居中 x = s.x - c.w/2, y = s.y - c.h/2
    Midjourney: {
        kind: "generator",
        nodeType: "builtin.midjourney-generator",
        appId: "canvas.generate.midjourney",
        title: "Midjourney",
        w: 430,
        h: 470,
        params: {
            prompt: "",
            mode: "t2i",
            platform: "api",
            engine: "",
            model: "",
            sizeMode: "system",
            ratio: "1:1",
            resolution: "1k",
            quality: "auto",
            count: 4,
            protocolParams: { mjMode: "imagine", mjSize: "1:1", mjVersion: "6.1", mjSpeed: "relax", mjIndex: 1, mjDirection: "left", mjZoomRatio: 2 },
        },
    },
    // DJ（L33268）：Jp.defaultSize = {width:350, height:350}（L29052），title "3D 导演台"
    //   params.protocolParams = { directorProjectVersion: 1 }
    "3D 导演台": {
        // DJ 不传 kind（源码 Tk 的 ...r.kind 分支不成立）
        nodeType: "builtin.director-3d",
        title: "3D 导演台",
        w: 350,
        h: 350,
        params: { protocolParams: { directorProjectVersion: 1 } },
    },
};

/** 该条目是否为动作型 */
export function isMenuAction(label: string): boolean {
    return Object.prototype.hasOwnProperty.call(MENU_ACTION, label);
}

/** 按条目建卡（与 createCardAt 共用 buildCard，保持单一建卡路径） */
export function createCardByMenu(label: string, worldX: number, worldY: number): NodeModel | null {
    const spec = MENU_ACTION[label];
    if (!spec) return null;
    return buildCard(spec, worldX, worldY);
}

/**
 * 在落点创建卡片（落点为世界坐标）。
 * 源码工厂 Bn 里 `y = e - 120`，但各创建函数都会改回居中 → 最终 `x = t-w/2, y = e-h/2`。
 */
/**
 * 源码 L68085 的 kind 类优先级链（逐字）：
 *   Ii(l) ? "kind-image-compare" : Ss(l) ? "kind-mosaic" : l.kind ? `kind-${l.kind}` : Nt(l) ? "kind-generator" : "kind-asset"
 */
function kindClassFor(spec: CreateSpec): string {
    if (spec.nodeType === "builtin.image-compare") return "kind-image-compare";
    if (spec.nodeType === "builtin.mosaic") return "kind-mosaic";
    if (spec.kind) return `kind-${spec.kind}`;
    if (spec.kind === "generator" || spec.appId?.startsWith("canvas.generate.")) return "kind-generator";
    return "kind-asset";
}

/** 工厂核心：一个 spec → 一张卡（唯一建卡路径，工具型与动作型共用） */
function buildCard(spec: CreateSpec, worldX: number, worldY: number): NodeModel {
    const center = spec.center !== false;
    const w = spec.w;
    const h = spec.h;

    const now = Date.now();
    // 端口推导需要 nodeType（源码 II/Lp 里都查 definition.inputs/outputs）→ 先按 QS 推导
    const nodeTypeForPorts =
        spec.nodeType ?? deriveNodeType({ kind: spec.kind as NodeModel["kind"], appId: spec.appId, params: spec.params });
    // 新卡端口：按模板渲染条件 + 定义表归纳（ports.ts，每条带源码行号）
    const ports: NodePort[] = defaultPortsFor({ kind: spec.kind as NodeModel["kind"], nodeType: nodeTypeForPorts });

    const node: NodeModel = {
        id: nextId(),
        // 源码工厂 `...r.kind ? {kind} : {}`：不传即无该字段（DJ 建导演台卡就不传）。
        // 这里让运行时值为 undefined，等价于"字段不存在"（所有 `l.kind ? … : …` 判断同样为假）。
        // ⚠ NodeModel.kind 目前仍是必填类型 —— 与真实契约不符，登记为 F4 待办，不在本轮扩大改动面。
        kind: spec.kind as NodeModel["kind"],
        nodeType: spec.nodeType,
        appId: spec.appId,
        title: spec.title,
        // 源码两条路径的 x 相同（都是 t - w/2），只有 y 不同：
        //   · Bn 工厂默认（L50530-50531）：x = t - g/2, y = e - 120 —— h4 建卡后不再改
        //   · Jg（L51776）/ DJ（L33268）建卡后显式改：y = e - h/2（居中）
        x: worldX - w / 2,
        y: center ? worldY - h / 2 : worldY - 120,
        w,
        h,
        visualH: h,
        // 源码 L68085 优先级链：Ii→kind-image-compare / Ss→kind-mosaic / kind→kind-${kind} / Nt→kind-generator / 否则 kind-asset
        classes: ["node", kindClassFor(spec)],
        ports,
        params: spec.params,
        hub: spec.hub,
        createdAt: now,
        updatedAt: now,
    };
    // 源码 $a：BN 之后立刻 Ap(T)（只对生成类；其它创建函数没有这一步）
    if (spec.kind === "generator") applyPublicMediaDefault(node);

    // 源码 Bn 末尾调用 Ak(k)：补 nodeType / nodeVersion / stateVersion
    return normalizeNode(node);
}

export function createCardAt(tool: ToolId, worldX: number, worldY: number): NodeModel | null {
    const spec = CREATE_SPEC[tool];
    if (!spec) return null;
    return buildCard(spec, worldX, worldY);
}

/** 供外部查默认高度（工厂里 result 存在时用 Pl） */
export function defaultHeightFor(w: number, resultW?: number, resultH?: number): number {
    return resultW && resultH ? Pl(w, resultW, resultH) : 340;
}

/* ══════════════════════════════════════════════════════════════════════════
 * 按「节点定义」建卡 —— 标的的三段原文，**新增节点类型的唯一创建路径**。
 *
 * 【为什么单开这三段】标的有两个建卡工厂，职责不同，不能合成一个：
 *   · Bn（L50501）：菜单里的工具型创建（便签/文本/表格…），每个工具自带默认值 → 本文件 buildCard
 *   · Tk（L30463）：通用工厂，按「节点定义 + 参数」建卡 → 本段 tkCard
 *   · P3（L32725）：把一条节点定义变成卡（补 nodeType/nodeVersion/stateVersion/plugin 快照/title/默认尺寸）→ cardFromDefinition
 *   · Qg（L52237）：按 type 找到定义再建卡（找不到就提示「插件节点未注册或当前不可用」）→ createCanvasNodeByType
 * 所以「以后新增一种节点」的做法和标的一致：登记定义（canvasNodeRegistry）+ 调 Qg 等价函数。
 * ══════════════════════════════════════════════════════════════════════════ */

/** 建卡可选参数（= 源码 Tk 的 r） */
export type TkOptions = {
    kind?: string;
    appId?: string;
    nodeType?: string;
    nodeVersion?: number;
    stateVersion?: number;
    pluginState?: Record<string, unknown>;
    nodeSnapshot?: unknown;
    title?: string;
    w?: number;
    h?: number;
    inputs?: unknown[];
    params?: Record<string, unknown>;
    result?: { w?: number; h?: number; [key: string]: unknown } | null;
    textResult?: unknown;
    textHistory?: unknown[];
    workflow?: unknown;
    hub?: unknown;
};

/**
 * Tk(n, a, r = {}) L30463–30524（62 行，整块照抄）
 *   w = r.w || 300；h = r.h || (result 有宽高 ? Pl(w, result.w, result.h) : 340)
 *   x = n - w/2；y = a - 120（**不居中**，这是 Tk 与 Bn 的差别）
 *   params 默认 9 键 + r.params；title = r.title || QY(mode).name
 * ⚠ QY L29048 = JY[mode]，JY L29043 由模式描述表 dm 生成，该表未抽到「可读源码」目录 → **未定位**。
 *   本实现：调用方必须给 title（P3 一定给）；没给时留空串，不编造中文名。
 */
export function tkCard(worldX: number, worldY: number, options: TkOptions = {}): NodeModel {
    const now = Date.now();
    const inputs = options.inputs || [];
    const visual = (options.result || inputs[0] || null) as { w?: number; h?: number } | null;
    const w = options.w || 300;
    const h = options.h || (visual && visual.w && visual.h ? Pl(w, visual.w, visual.h) : 340);
    const mode = (options.params as { mode?: string } | undefined)?.mode || (inputs.length ? "i2i" : "t2i");

    const node = {
        id: nextId(),
        ...(options.nodeType ? { nodeType: options.nodeType } : {}),
        ...(options.nodeVersion ? { nodeVersion: options.nodeVersion } : {}),
        ...(options.stateVersion ? { stateVersion: options.stateVersion } : {}),
        ...(options.pluginState ? { pluginState: options.pluginState } : {}),
        ...(options.nodeSnapshot ? { nodeSnapshot: options.nodeSnapshot } : {}),
        ...(options.kind ? { kind: options.kind } : {}),
        appId: options.appId,
        x: worldX - w / 2,
        y: worldY - 120,
        w,
        h,
        inputs,
        params: {
            prompt: "",
            mode,
            platform: "api",
            engine: "",
            model: "",
            sizeMode: "system",
            ratio: "1:1",
            resolution: "1k",
            quality: "auto",
            ...(options.params || {}),
        },
        result: options.result ?? null,
        history: [],
        textResult: options.textResult ?? null,
        textHistory: options.textHistory || [],
        workflow: options.workflow ?? null,
        hub: options.hub ?? null,
        run: { status: "idle" },
        createdAt: now,
        updatedAt: now,
        title: options.title ?? "",
    } as unknown as NodeModel;
    // 源码工厂不写 classes/ports/visualH（那是渲染层算的），复刻版 NodeCard 需要 → 这里补齐
    node.classes = ["node", kindClassFor({ kind: options.kind, nodeType: options.nodeType, appId: options.appId } as CreateSpec)];
    node.ports = defaultPortsFor({ kind: options.kind as NodeModel["kind"], nodeType: options.nodeType });
    node.visualH = h;
    // 源码 Tk 末尾 Ak(R)
    return normalizeNode(node);
}

/** eP(n) L30300–30323：插件定义的「缺失节点快照」。内置定义调用会抛错（源码同样）。 */
export function pluginSnapshot(definition: CanvasNodeDefinition, pluginId: string): Record<string, unknown> {
    return {
        pluginId,
        nodeType: definition.type,
        nodeVersion: definition.version,
        stateVersion: definition.stateVersion,
        title: definition.title,
        category: definition.category,
        defaultSize: { ...definition.defaultSize },
        inputs: definition.inputs.map((item) => ({ ...item })),
        outputs: definition.outputs.map((item) => ({ ...item })),
    };
}

/**
 * P3(n, a, r, pluginState = {}) L32725–32755（30 行，整块照抄）
 *   image-compare 补 kind="image-compare"；color-restore 补 kind="image" + 三个色调参数；
 *   其它类型不补 kind（真实文档里 asset 卡本来就没有 kind 字段）
 *   内置定义 → 不带 pluginState/nodeSnapshot；插件定义 → 两者都带
 */
export function cardFromDefinition(
    entry: { definition: CanvasNodeDefinition; owner: { kind: "builtin" } | { kind: "plugin"; pluginId: string } },
    worldX: number,
    worldY: number,
    pluginState: Record<string, unknown> = {},
): NodeModel {
    const definition = entry.definition;
    return tkCard(worldX, worldY, {
        nodeType: definition.type,
        // 定义声明的卡种（可选）：业务节点在这里声明「我用哪种卡」。
        // 放在两个内置特判**之后** —— 显式声明优先；内置定义不声明 → 不传 kind，
        // 与改动前逐字一致（内置类型的 kind 由工具型工厂 buildCard 带出，不走这条路）。
        ...(definition.kind ? { kind: definition.kind } : {}),
        ...(definition.type === "builtin.image-compare" ? { kind: "image-compare" } : {}),
        ...(definition.type === "builtin.color-restore"
            ? {
                  kind: "image",
                  params: {
                      prompt: "",
                      mode: "i2i",
                      engine: "",
                      model: "",
                      protocolParams: { mediaFrameLocked: true, toneStrength: 80, toneMatchLightness: true },
                  },
              }
            : {}),
        nodeVersion: definition.version,
        stateVersion: definition.stateVersion,
        ...(entry.owner.kind === "plugin" ? { pluginState, nodeSnapshot: pluginSnapshot(definition, entry.owner.pluginId) } : {}),
        title: definition.title,
        w: definition.defaultSize.width,
        h: definition.defaultSize.height,
    });
}

/**
 * Qg(t, e, o) L52237–52255 —— 按 type 建卡（**「以后新增节点」的创建入口**）
 *
 * ⚠ 重要边界（源码就是这么分的，别混）：
 *   Qg 查的是 `mn.value?.nodes.find(g => g.type === t)` —— **插件节点清单**，不是内置登记表。
 *   内置类型（便签/文本/表格/Agent…）在标的里另有各创建函数（n4/Ip/tc…），走主菜单，不经过 Qg。
 *   所以本函数只接受 owner.kind === "plugin" 的定义；内置类型返回 null，请用 createCardAt(tool, x, y)。
 *
 * 找不到定义 → 源码 `h.notify("插件节点未注册或当前不可用")`；本函数返回 null，由调用方提示。
 * o = 来源卡 id（有则调 Xi 绑定 —— Xi 未定位，本版忽略并登记）。
 */
export function createCanvasNodeByType(type: string, worldX: number, worldY: number): NodeModel | null {
    const entry = canvasNodeRegistry.entry(type);
    // 未注册 → 保持标的语义：返回 null，由调用方提示（这是「数据里出现了不存在的类型」）
    if (!entry) return null;
    /**
     * 内置类型 → **抛错而不是返回 null**。
     *
     * 【为什么改这个】原来静默返回 null，调用方写 `if (!node) throw`
     * 才在运行时发现，而**写代码的时候毫无提示** —— Agent 面板图片/DXF 两条路径
     * 就是因此各踩一次（「画布不支持图片节点/文件节点」）。
     * 内置类型要用 createCardOfRegisteredType；用错就当场炸，不再留坑。
     */
    if (entry.owner.kind !== "plugin") {
        throw new Error(
            `[建卡] "${type}" 是内置节点，不能用 createCanvasNodeByType（它等价标的 Qg，只收 plugin 节点）。` +
                `请改用 createCardOfRegisteredType(type, x, y, patch)。`,
        );
    }
    return cardFromDefinition(entry, worldX, worldY);
}

/**
 * 按**已注册的节点类型**建卡 —— 内置与插件都支持。
 *
 * 【为什么要加这一条】
 *   上面 `createCanvasNodeByType` 照标的是 Qg 的语义：**只收 plugin**，内置类型返回 null
 *   （标的的内置类型在源码里各有各的创建函数，走主菜单，不经过 Qg）。
 *   但本项目里**全部 18 个定义都登记在 canvasNodeRegistry**（owner 全是 builtin），
 *   而 `cardFromDefinition` 本身对 builtin 完全可用（它只在 plugin 分支加插件快照）。
 *   结果：想「我知道 type，给我建一张卡」的调用方**无路可走** ——
 *     · createCardAt 只认 ToolId 白名单（12 个工具）
 *     · createCanvasNodeByType 只认 plugin
 *     · cardFromDefinition 能用但要自己查表，是底层实现不是对外入口
 *   （Agent 面板曾因此拿到 null，报「画布不支持图片节点」。）
 *
 * 【与其它入口的边界（不重叠）】
 *   · createCardAt / createCardByMenu —— 工具栏与菜单的**工具型**创建，走 buildCard（Bn），保持不动
 *   · createCanvasNodeByType —— 照标的 Qg，**plugin only**，保持不动
 *   · 本函数 —— 「按 type 建卡」的**唯一对外入口**；内部仍走唯一工厂链
 *     cardFromDefinition → tkCard，**不新增第二套工厂**
 *
 * 【落点语义】沿用 tkCard（标的 Tk）：`x = worldX - w/2`、`y = worldY - 120`（不居中）。
 *   需要精确落点时用 patch 覆盖 x/y（例如想按左上角定位）。
 *
 * @param type   节点类型（nodeType，如 "builtin.image-asset"）
 * @param patch  建卡后要覆盖的字段（位置/尺寸/params/result 等）
 * @returns      建好的节点；**类型未注册时返回 null**（不猜、不兜底，由调用方提示）
 */
export function createCardOfRegisteredType(
    type: string,
    worldX: number,
    worldY: number,
    patch?: Partial<NodeModel>,
): NodeModel | null {
    const entry = canvasNodeRegistry.entry(type);
    if (!entry) return null;
    const node = cardFromDefinition(entry, worldX, worldY);
    /*
     * ★ 2026-12-09 **不再把定义快照写进节点**（原第 579 行 `pluginDefinition: entry.definition`）。
     *
     * 为什么删：那是"端口契约的第二份真相"——建卡时抄一份、随画布存库、之后永不更新。
     *   端口一改，所有历史卡片永远停在建卡那天的形状（实测：产品主图加了 spec 出口，
     *   8 张历史主图卡副本里仍只有 image；重新上传图片也不会刷新副本）→
     *   拖线报「没有合法端口」，而文案指向类型兼容，与真实原因无关。
     *
     * 现在端口定义统一由 `nodeDefinition.definitionOfNode` 查注册表（唯一 owner），
     *   卡片上不持久化任何端口信息 —— 改端口对全部卡片立刻生效、不需要迁移。
     */
    return patch ? { ...node, ...patch } : node;
}
