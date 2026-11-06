/**
 * 演示画布数据 —— **自动生成，勿手改**。
 * 生成器：canvas-decompiled/_tools/gen-demo-nodes.mjs
 * 数据源：daemon-canvas-cards8.json（单一事实源：几何 / 种类 / 端口都来自同一份快照）
 * 为什么读快照：几何与基线分两次采会漂移（活体会重排卡片），状态戳只比数量看不出来。
 */
import { type NodeModel, type NodePort } from "./nodeModel";

export const DEMO_VIEWPORT = {"x":804.291,"y":51.0322,"scale":0.2};

export const DEMO_NODES: NodeModel[] = [
    {
        id: "n0",
        kind: "asset",
        x: -600.022,
        y: 2380.91,
        w: 220,
        h: 220,
        visualH: 220,
        classes: ["node","media-image","media-thumbnail-only","kind-asset"],
        mediaSize: {"w":3072,"h":3072},
        data: {"name":"IMG_20260928_104343","meta":"3072×3072"},
        ports: [{ className: "node-port port-out ready", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
        inputs: [{"nodeId":"fd9d5b3f-5896-476f-96e0-db5548a48434","url":"/api/fs/raw/fd9d5b3f-5896-476f-96e0-db5548a48434","role":"input","name":"IMG_20260928_104343.jpg","kind":"image","w":3072,"h":3072}],
    },
    {
        id: "n1",
        kind: "llm",
        x: 467,
        y: 1401,
        w: 360,
        h: 310,
        visualH: 310,
        classes: ["node","media-thumbnail-only","kind-llm"],
        // 真实文档口径：执行/输出模式在 params.protocolParams（Yi L58508 / li L58662），
        // 不是快照 flags（de5efbf7 = {llmMode:"llm", llmOutputMode:"text", llmSkillEnabled:false}）
        params: { prompt: "你是专业的视觉提示词反推专家。请仔细分析输入图片的主体、人物或物体特征、环境、构图、镜头、光线、色彩、材质、风格、氛围与关键细节，整理为可直接用于图像生成或图像编辑模型的高质量中文提示词。忠实描述可见内容，不虚构品牌、文字或不可见细节；只输出最终提示词，不要解释分析过程。", protocolParams: { llmMode: "llm", llmOutputMode: "text", llmSkillEnabled: false } },
        // 真实文档 de5efbf7 自带 inputs（同一上游资产的引用），缺它会导致 .llm-input-thumb 不渲染
        inputs: [{ nodeId: "fd9d5b3f-5896-476f-96e0-db5548a48434", url: "/api/fs/raw/fd9d5b3f-5896-476f-96e0-db5548a48434", role: "input", name: "IMG_20260928_104343.jpg", kind: "image", w: 3072, h: 3072 }],

        data: {"title":"LLM","subtitle":"多模态分析"},
        ports: [{ className: "node-port port-in", title: "输入连接", innerClassName: "node-port-plus", hasCardId: true }, { className: "node-port port-out ready", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
    },
    {
        id: "n2",
        kind: "table",
        x: 1717.24,
        y: 2758.16,
        w: 520,
        h: 436,
        visualH: 436,
        classes: ["node","kind-table"],
        params: { protocolParams: { tableInputChannels: [{ id: "input-1", items: [] }] } },
        data: {"columns":["字段 3"],"rows":[["哈哈啊"],["哈哈啊"],["—"],["—"],["—"],["—"],["—"],["—"],["—"]]},
        ports: [{ className: "node-port port-in table-channel-port", title: "输入 1（不可删除）", dataInputPort: "input-1", innerClassName: "table-port-dot", hasCardId: true, offsetY: 0 }, { className: "node-port port-in table-channel-add", title: "创建输入 2", innerClassName: "node-port-plus", hasCardId: false, offsetY: 60 }, { className: "node-port port-out ready", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
    },
    {
        id: "n3",
        kind: "image",
        x: 2669.33,
        y: 545.425,
        w: 400,
        h: 440,
        visualH: 440,
        classes: ["node","kind-image"],
        nodeType: "builtin.color-restore",
        ports: [{ className: "node-port port-in", title: "接入两张图片，按连接顺序作为 A、B", dataInputPort: "images", innerClassName: "node-port-plus", hasCardId: true }, { className: "node-port port-out", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
    },
    {
        id: "n4",
        kind: "asset",
        x: -670.022,
        y: 444.692,
        w: 360,
        h: 240,
        visualH: 240,
        classes: ["node","media-image","media-thumbnail-only","kind-asset"],
        mediaSize: {"w":9216,"h":6144},
        data: {"name":"所选图片-2x3-宫格","meta":"9216×6144"},
        ports: [{ className: "node-port port-out ready", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
        inputs: [{"nodeId":"bbf15a98-2a8e-4e2c-b672-e194ead618c3","url":"/api/fs/raw/bbf15a98-2a8e-4e2c-b672-e194ead618c3","role":"input","name":"所选图片-2x3-宫格.png","kind":"image","w":9216,"h":6144}],
    },
    {
        id: "n5",
        kind: "llm",
        x: 369.124,
        y: 255.692,
        w: 360,
        h: 310,
        visualH: 310,
        classes: ["node","media-thumbnail-only","kind-llm"],
        // 真实文档 67224cbb = {llmMode:"agent", llmOutputMode:"text"}
        params: { prompt: "", protocolParams: { llmMode: "agent", llmOutputMode: "text" } },
        // 真实文档 67224cbb 自带上游资产引用（缺它 .llm-input-thumb 不渲染，类名对照会缺一）
        inputs: [{ nodeId: "bbf15a98-2a8e-4e2c-b672-e194ead618c3", url: "/api/fs/raw/bbf15a98-2a8e-4e2c-b672-e194ead618c3", role: "input", name: "所选图片-2x3-宫格.png", kind: "image", w: 9216, h: 6144 }],
        data: {"title":"Agent","subtitle":"自动执行","prompt":"","agentStatus":"最多并发 5 项 · 自动完成"},
        ports: [{ className: "node-port port-in", title: "输入连接", innerClassName: "node-port-plus", hasCardId: true }, { className: "node-port port-out ready", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
    },
    {
        id: "n6",
        kind: "table",
        x: 1197.24,
        y: 1193,
        w: 520,
        h: 172,
        visualH: 172,
        classes: ["node","kind-table"],
        params: { protocolParams: { tableInputChannels: [{ id: "input-1", items: [] }] } },
        data: {"columns":["字段 2","字段 3"],"rows":[["—","—"],["—","—"],["—","—"]]},
        ports: [{ className: "node-port port-in table-channel-port", title: "输入 1（不可删除）", dataInputPort: "input-1", innerClassName: "table-port-dot", hasCardId: true, offsetY: 0 }, { className: "node-port port-in table-channel-add", title: "创建输入 2", innerClassName: "node-port-plus", hasCardId: false, offsetY: 60 }, { className: "node-port port-out ready", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
    },
    {
        id: "n7",
        kind: "llm",
        x: 2260.73,
        y: 1776,
        w: 360,
        h: 310,
        visualH: 310,
        classes: ["node","kind-llm"],
        // 真实文档 b086ddbb = {llmMode:"agent", llmOutputMode:"text"}
        params: { prompt: "", protocolParams: { llmMode: "agent", llmOutputMode: "text" } },
        // 快照里该卡显示的是「文本输入按钮」（源码 VI(l)=Ef(l) 取**上游文本卡**），
        // 不靠 flags.inputMode 判断 —— 需要真实连线才有按钮，见 DEMO_CONNECTIONS。
        data: {"title":"Agent","subtitle":"自动执行","prompt":"","textInputLabel":"哈哈啊\n哈哈啊","agentStatus":"最多并发 5 项 · 自动完成"},
        ports: [{ className: "node-port port-in", title: "输入连接", innerClassName: "node-port-plus", hasCardId: true }, { className: "node-port port-out", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
    },
    {
        id: "n8",
        kind: "generator",
        x: 2740.63,
        y: 1885.78,
        w: 300,
        h: 380,
        visualH: 380,
        classes: ["node","kind-generator"],
        ports: [{ className: "node-port port-in", title: "添加转接点", innerClassName: "node-port-plus", hasCardId: true }, { className: "node-port port-out", title: "拖拽连接到其他节点", innerClassName: "node-port-plus", hasCardId: true }],
    },
];

export type { NodePort };
