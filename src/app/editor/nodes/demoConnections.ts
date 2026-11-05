/**
 * 演示连线 —— 数据形状按**真实画布文档**（60-画布文档-真实数据.json，宿主 API 缓存）：
 *   { id, from, to, kind, fromPort, toPort, hub }
 *
 * 【来源与验证方式（不含推算）】
 *   1. 连接 id 与真实文档逐条相同（6/6 命中）；
 *   2. 用连接 id 关联真实文档 → 得到权威 fromPort/toPort/kind/hub；
 *   3. 真实卡 id ↔ 我们 demo id 的映射由该关联反查得到（6 条线两端全部自洽）。
 *   校验脚本：_tools/verify-conn-geometry.mjs（对照基线快照里真实渲染的 path d）。
 *
 * 【注意】路径 d 不在这里存，由 connectionGeometry.js 按源码公式实时算（TC L66701）。
 */
export type ConnectionModel = {
    id: string;
    from: string;
    to: string;
    /** 真实文档里每条线都有显式源端口（不是可选） */
    fromPort: string;
    /** 真实文档里每条线都有显式目标端口 */
    toPort: string;
    /** "ref" | "flow"（源码 Tf 按 flow 过滤 llm→table） */
    kind: "ref" | "flow";
    /** 转接点信息（源码 L52426 插入 hub 时写入；本份全为 null） */
    hub?: { kind: string; sourceCardId?: string; outputCardIds?: string[] } | null;
};

export const DEMO_CONNECTIONS: ConnectionModel[] = [
    { id: "28ed0c29-cad0-4d9b-ba4d-68d9d54d00d4", from: "n0", to: "n1", fromPort: "image", toPort: "images", kind: "ref", hub: null },
    { id: "a8b5f714-7907-4451-bedd-70821058e289", from: "n1", to: "n2", fromPort: "text", toPort: "input-1", kind: "ref", hub: null },
    { id: "516376f0-f79b-45b1-bc63-597cadd9bd14", from: "n4", to: "n5", fromPort: "image", toPort: "images", kind: "ref", hub: null },
    { id: "b504031d-8ef4-4d3c-8809-55049867c5e8", from: "n5", to: "n6", fromPort: "text", toPort: "input-1", kind: "ref", hub: null },
    { id: "d077dfbd-c773-4ee6-8c4c-6ba5feb043fa", from: "n2", to: "n7", fromPort: "table", toPort: "table", kind: "ref", hub: null },
    { id: "6c4393b8-eaf7-4c21-b537-10bb21c830fa", from: "n7", to: "n8", fromPort: "text", toPort: "prompt", kind: "ref", hub: null },
];
