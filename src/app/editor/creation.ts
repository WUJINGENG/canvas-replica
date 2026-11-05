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
    kind: string;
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
                    rows: [
                        ["", "", ""],
                        ["", "", ""],
                        ["", "", ""],
                    ],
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
 * 在落点创建卡片（落点为世界坐标）。
 * 源码工厂 Bn 里 `y = e - 120`，但各创建函数都会改回居中 → 最终 `x = t-w/2, y = e-h/2`。
 */
export function createCardAt(tool: ToolId, worldX: number, worldY: number): NodeModel | null {
    const spec = CREATE_SPEC[tool];
    if (!spec) return null;

    const w = spec.w;
    const h = spec.h;
    const now = Date.now();
    // 端口推导需要 nodeType（源码 II/Lp 里都查 definition.inputs/outputs）→ 先按 QS 推导
    const nodeTypeForPorts =
        spec.nodeType ?? deriveNodeType({ kind: spec.kind as NodeModel["kind"], appId: spec.appId, params: spec.params });
    // 新卡端口：按模板渲染条件 + 定义表归纳（ports.ts，每条带源码行号）
    const ports: NodePort[] = defaultPortsFor({ kind: spec.kind, nodeType: nodeTypeForPorts });

    const node: NodeModel = {
        id: nextId(),
        kind: spec.kind as NodeModel["kind"],
        nodeType: spec.nodeType,
        appId: spec.appId,
        title: spec.title,
        // 源码各创建函数：c.x = s.x - c.w/2（**不取整**，浮点保留）
        x: worldX - w / 2,
        y: worldY - h / 2,
        w,
        h,
        visualH: h,
        classes: ["node", `kind-${spec.kind}`],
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

/** 供外部查默认高度（工厂里 result 存在时用 Pl） */
export function defaultHeightFor(w: number, resultW?: number, resultH?: number): number {
    return resultW && resultH ? Pl(w, resultW, resultH) : 340;
}
