/**
 * agent/tools/registry.ts —— 工具注册表（P0：只开放只读工具）
 *
 * 每个工具 = 定义（给模型看的 name/description/parameters）+ 元数据（只读? 风险）+ 执行器。
 * 工具清单按 **交互模式** 与 **canEdit** 过滤（设计 B1/B2）：
 *   · 对话模式 → 一个工具都不给
 *   · 只读画布 → 只给 readOnly 工具
 * 执行器里会再判一次 canEdit（双保险）。
 *
 * 标题映射照标的 d3（L21382）：活动卡上显示中文名。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import type { AgentInteractionMode, AgentToolResult, AgentToolSpec } from "../types";
import { findNodes, resolveNode } from "../locate";
import { roleOfCard, summarizeCard, titleOfCard, ROLE_LABEL } from "../snapshot";
import { businessOf } from "../../business/types";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { operationsOf } from "./nodeOps";

/** 工具执行时能拿到的东西（全部是"实时读取"的函数，不是快照）*/
export type AgentToolContext = {
    getNodes: () => readonly NodeModel[];
    getConnections: () => readonly ConnectionModel[];
    getSelection: () => readonly string[];
    canEdit: boolean;
    signal?: AbortSignal;
    /** ★ P1 画布操作能力（EditorStage 上报）；只读工具不用它 */
    stage?: import("../stageApi").StageAgentApi | null;
    /** ★ P2a 函数式批量写节点（= doc.setNodes(prev => …)；卡片内容工具用，必须在最新值上算）*/
    patchNodes?: (fn: (prev: NodeModel[]) => NodeModel[]) => void;
    /** 导入工具：当前画布 id（MCP / 面板共用 importFiles）*/
    canvasId?: string;
    /** 导入识别用的型号（可被工具参数覆盖）*/
    modelNumber?: string;
    /** 函数式写连线（DXF 导入补线）*/
    patchConnections?: (fn: (prev: ConnectionModel[]) => ConnectionModel[]) => void;
    /** 评审报告写入画布级身份 */
    onReportCanvasUpdated?: (u: import("../../business/reviewReport").ReportCanvasUpdate) => void;
};

export type AgentToolDef = {
    name: string;
    title: string;
    readOnly: boolean;
    risk: "none" | "low" | "medium" | "high";
    spec: AgentToolSpec["function"];
    run: (args: Record<string, unknown>, ctx: AgentToolContext) => Promise<AgentToolResult> | AgentToolResult;
};

const ROLE_ENUM = Object.keys(ROLE_LABEL).concat(["group"]);
const ROW_PREVIEW_LIMIT = 50;

/** 读一张卡的详情（只读、O(行数)）*/
function nodeDetail(n: NodeModel, nodes: readonly NodeModel[], conns: readonly ConnectionModel[]) {
    const role = roleOfCard(n);
    const byId = new Map(nodes.map((x) => [x.id, x]));
    const name = (id: string) => (byId.get(id) ? titleOfCard(byId.get(id)!) : id);
    const detail: Record<string, unknown> = {
        nodeId: n.id,
        role,
        roleLabel: ROLE_LABEL[role] ?? role,
        title: titleOfCard(n),
        summary: summarizeCard(n),
        position: { x: Math.round(n.x), y: Math.round(n.y), w: Math.round(n.w), h: Math.round(n.h) },
        ...(n.groupId ? { groupId: n.groupId, groupTitle: name(n.groupId) } : {}),
        inputs: conns.filter((c) => c.to === n.id).map((c) => ({ from: c.from, fromTitle: name(c.from), toPort: c.toPort ?? "" })),
        outputs: conns.filter((c) => c.from === n.id).map((c) => ({ to: c.to, toTitle: name(c.to), toPort: c.toPort ?? "" })),
    };
    if (role === "review" || role === "sheet") {
        const t = tableConfigOf(n);
        detail.columns = t.columns;
        detail.rowCount = t.rowCards.length;
        detail.rowsPreview = t.rowCards.slice(0, ROW_PREVIEW_LIMIT).map((r) => ({ rid: r.rid, c: r.c }));
        if (t.rowCards.length > ROW_PREVIEW_LIMIT) detail.rowsTruncated = `只列出前 ${ROW_PREVIEW_LIMIT} 行`;
    }
    if (role === "transform") {
        detail.ops = ((businessOf(n) as { transform?: { ops?: unknown[] } } | null)?.transform?.ops ?? []).slice(0, 60);
    }
    const ops = operationsOf(n);
    if (ops.length) detail.operations = ops;
    if (role === "product") {
        detail.spec = (businessOf(n) as { spec?: unknown } | null)?.spec ?? null;
    }
    if (role === "bom") {
        const bom = (businessOf(n) as { bom?: { at?: number; scheme?: string; items?: { amount?: unknown }[]; errors?: unknown[] } } | null)?.bom;
        detail.bom = bom
            ? {
                  scheme: bom.scheme,
                  calculatedAt: bom.at ? new Date(bom.at).toISOString() : null,
                  itemCount: (bom.items ?? []).length,
                  total: Math.round((bom.items ?? []).reduce((s, i) => s + (Number(i.amount) || 0), 0) * 100) / 100,
                  errorCount: (bom.errors ?? []).length,
              }
            : null;
    }
    return detail;
}

/* ══════ P0 工具：只读 ══════ */

export const AGENT_TOOLS: readonly AgentToolDef[] = [
    {
        name: "canvas_find_nodes",
        title: "查找画布节点",
        readOnly: true,
        risk: "none",
        spec: {
            name: "canvas_find_nodes",
            description:
                "按标题、文件名或业务摘要搜索整个画布（不受快照截断限制）。用户用名称指代卡片但快照里无法确定 nodeId 时先调用本工具；多个结果时让用户选择。",
            parameters: {
                type: "object",
                properties: {
                    query: { type: "string", description: "关键词；留空 = 按 role 列出" },
                    role: { type: "string", enum: ROLE_ENUM, description: "可选：只找这一类卡" },
                },
            },
        },
        run: (args, ctx) => {
            const list = findNodes(ctx.getNodes(), String(args.query ?? ""), args.role ? String(args.role) : undefined);
            return {
                ok: true,
                message: list.length ? `找到 ${list.length} 个节点。` : "没有找到匹配的节点。",
                nodeIds: list.map((c) => c.nodeId),
                details: { candidates: list },
            };
        },
    },
    {
        name: "canvas_get_nodes",
        title: "读取画布节点",
        readOnly: true,
        risk: "none",
        spec: {
            name: "canvas_get_nodes",
            description:
                "按 nodeId 从完整画布读取节点详情：标题、类型、业务摘要、上下游连线；表格卡附列名与前 50 行（含 rid），变换卡附操作列表，BOM 卡附核算摘要，产品主图附规格。",
            parameters: {
                type: "object",
                properties: { nodeIds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 30 } },
                required: ["nodeIds"],
            },
        },
        run: (args, ctx) => {
            const ids = Array.isArray(args.nodeIds) ? [...new Set(args.nodeIds.map(String))].slice(0, 30) : [];
            if (!ids.length) return { ok: false, message: "nodeIds 不能为空。" };
            const nodes = ctx.getNodes();
            const conns = ctx.getConnections();
            const found: unknown[] = [];
            const missing: string[] = [];
            for (const id of ids) {
                const n = nodes.find((x) => x.id === id);
                if (n) found.push(nodeDetail(n, nodes, conns));
                else missing.push(id);
            }
            return {
                ok: found.length > 0,
                message: `读取 ${found.length} 个节点${missing.length ? `，${missing.length} 个不存在：${missing.join("、")}` : ""}。`,
                nodeIds: ids.filter((id) => !missing.includes(id)),
                details: { nodes: found },
            };
        },
    },
    {
        name: "canvas_describe_node",
        title: "读取节点（按名称）",
        readOnly: true,
        risk: "none",
        spec: {
            name: "canvas_describe_node",
            description:
                "没有 nodeId 时按当前标题 / 类型 / 是否选中定位**唯一**一张卡并读取详情；找到多个会让用户选择。",
            parameters: {
                type: "object",
                properties: {
                    nodeId: { type: "string" },
                    currentTitle: { type: "string" },
                    role: { type: "string", enum: ROLE_ENUM },
                    selected: { type: "boolean", description: "true = 当前在画布上选中的那张" },
                },
            },
        },
        run: (args, ctx) => {
            const nodes = ctx.getNodes();
            const n = resolveNode(nodes, ctx.getSelection(), args);
            return { ok: true, message: `已读取「${titleOfCard(n)}」。`, nodeIds: [n.id], details: nodeDetail(n, nodes, ctx.getConnections()) };
        },
    },
];

export const TOOL_TITLES: Record<string, string> = Object.fromEntries(AGENT_TOOLS.map((t) => [t.name, t.title]));

/** 本轮可用工具（设计 B1/B2）*/
export function toolsFor(mode: AgentInteractionMode, canEdit: boolean, all: readonly AgentToolDef[] = AGENT_TOOLS): AgentToolDef[] {
    if (mode === "chat") return [];
    return all.filter((t) => t.readOnly || canEdit);
}

export function toolSpecsOf(defs: readonly AgentToolDef[]): AgentToolSpec[] {
    return defs.map((t) => ({ type: "function", function: t.spec }));
}

/** 解析模型给的参数：坏 JSON → 抛错（让模型自己修）*/
export function parseToolArgs(raw: string): Record<string, unknown> {
    if (!raw || !raw.trim()) return {};
    let v: unknown;
    try {
        v = JSON.parse(raw);
    } catch {
        throw new Error("工具参数不是合法 JSON。");
    }
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("工具参数必须是对象。");
    return v as Record<string, unknown>;
}
