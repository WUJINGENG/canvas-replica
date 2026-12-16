/**
 * agent/tools/canvas.ts —— P1 画布操作工具（2026-12-16）
 *
 * 每个工具只做两件事：① 按参数定位（locate.resolveNode，实时 nodes）② 调 StageAgentApi 的对应方法。
 * 规则全部在 EditorStage 的唯一实现里（端口契约 / 单值口 / 成环 / 组框 / 停排样 / 新卡重算），这里不重写。
 *
 * 工具说明照标的 L19600–20900 的写法（含"仅当用户明确要求时"等约束），换成本项目业务口径。
 * 高风险（删除）在执行前要求用户确认：第一次调用返回 requiresConfirmation + 候选"确认删除"，
 *   用户点了才真正执行（复用面板的候选确认 UI；设计 v3 B8）。
 */
import type { AgentToolDef, AgentToolContext } from "./registry";
import { resolveNode } from "../locate";
import { titleOfCard, roleOfCard, summarizeCard, ROLE_LABEL } from "../snapshot";
import { CanvasNodeAmbiguityError } from "../types";
import { requireRiskConfirm, RISK_CONFIRM_ARG, RISK_CONFIRM_TOKEN } from "../runtime/confirmation";
import { BUSINESS_NODE_TYPES } from "../../business/plugin";


const ROLE_ENUM = Object.keys(ROLE_LABEL).concat(["group"]);
const LOCATE_PROPS = {
    nodeId: { type: "string" },
    currentTitle: { type: "string", description: "没有 nodeId 时按当前标题定位（候选必须唯一）" },
    role: { type: "string", enum: ROLE_ENUM },
    selected: { type: "boolean", description: "true = 当前在画布上选中的那张" },
} as const;

/** 业务卡类型：中文名 / 角色 → 注册类型（模型可以用任一种写法）*/
const TYPE_BY_ROLE: Record<string, string> = {
    product: BUSINESS_NODE_TYPES.productImage,
    template: BUSINESS_NODE_TYPES.templateImage,
    dxf: BUSINESS_NODE_TYPES.dxf,
    review: BUSINESS_NODE_TYPES.review,
    sheet: BUSINESS_NODE_TYPES.sheet,
    contour: BUSINESS_NODE_TYPES.contour,
    nesting: BUSINESS_NODE_TYPES.nesting,
    transform: BUSINESS_NODE_TYPES.transform,
    bom: "infinite-canvas.bom",
};
/** 允许 Agent 新建的卡（图片 / DXF 卡要有文件才有意义 → 走"添加文件"，不给空建）*/
export const CREATABLE_ROLES = ["review", "sheet", "contour", "nesting", "transform", "bom"] as const;

export function nodeTypeOfInput(v: unknown): string | null {
    const s = String(v ?? "").trim();
    if (!s) return null;
    if (TYPE_BY_ROLE[s]) return TYPE_BY_ROLE[s];
    const byLabel = Object.entries(ROLE_LABEL).find(([, label]) => label === s)?.[0];
    if (byLabel && TYPE_BY_ROLE[byLabel]) return TYPE_BY_ROLE[byLabel];
    if (Object.values(TYPE_BY_ROLE).includes(s)) return s;
    return null;
}

const needStage = (ctx: AgentToolContext) => {
    const st = ctx.stage;
    if (!st) throw new Error("画布还没有准备好（编辑器未就绪），请稍后重试。");
    return st;
};
const live = (ctx: AgentToolContext) => ({ nodes: ctx.getNodes(), sel: ctx.getSelection() });
/** 操作后的卡片摘要（写工具返回里带上，模型不必再读一次 —— 设计 v3 建议）*/
const afterOf = (ctx: AgentToolContext, ids: readonly string[] | undefined) =>
    (ids ?? []).map((id) => ctx.getNodes().find((n) => n.id === id)).filter(Boolean).map((n) => ({
        nodeId: n!.id,
        title: titleOfCard(n!),
        role: roleOfCard(n!),
        summary: summarizeCard(n!),
        ...(n!.groupId ? { groupId: n!.groupId } : {}),
    }));

/** 一组 id 里逐个定位（id 直接认；不存在报错）*/
function idsOf(ctx: AgentToolContext, raw: unknown, field: string): string[] {
    const list = Array.isArray(raw) ? [...new Set(raw.map(String).filter(Boolean))] : [];
    if (!list.length) throw new Error(`${field} 不能为空。`);
    const nodes = ctx.getNodes();
    const missing = list.filter((id) => !nodes.some((n) => n.id === id));
    if (missing.length) throw new Error(`这些 nodeId 不存在：${missing.join("、")}。请先用 canvas_find_nodes 重新查找。`);
    return list;
}

/**
 * 高风险操作的确认：第一次调用抛"需确认"（候选 = 唯一的「确认执行」），
 * 用户点了以后，编排层的确认回放把候选 nodeId 写进 args[CONFIRM_ARG] 再执行一次。
 * 只认这个固定值 —— 模型自己往参数里写 confirmed:true **不算**确认（防止模型绕过）。
 */
export const CONFIRM_ARG = RISK_CONFIRM_ARG;
export const CONFIRM_TOKEN = RISK_CONFIRM_TOKEN;

export const CANVAS_TOOLS: readonly AgentToolDef[] = [
    {
        name: "canvas_create_node",
        title: "创建画布节点",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_create_node",
            description:
                "新建一张业务卡（核对表 / 用料表 / 轮廓 / 排版 / 变换 / BOM）。给 connectFromNodeId 时按业务连线规则自动接在那张卡后面并立即算一次（规则不允许时只建卡、不连线，并在结果里说明）。图片、DXF、评审报告卡需要文件，请让用户用「添加文件」上传，不要用本工具空建。",
            parameters: {
                type: "object",
                properties: {
                    nodeType: { type: "string", enum: [...CREATABLE_ROLES], description: "要建的卡（角色名）" },
                    title: { type: "string" },
                    connectFromNodeId: { type: "string", description: "可选：接在这张卡后面" },
                    x: { type: "number" },
                    y: { type: "number" },
                },
                required: ["nodeType"],
            },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const type = nodeTypeOfInput(args.nodeType);
            const role = type ? Object.entries(TYPE_BY_ROLE).find(([, t]) => t === type)?.[0] ?? "" : "";
            if (!type || !(CREATABLE_ROLES as readonly string[]).includes(role)) {
                return { ok: false, message: `不能新建「${String(args.nodeType ?? "")}」。可新建：${CREATABLE_ROLES.map((r) => `${r}（${ROLE_LABEL[r]}）`).join("、")}。` };
            }
            const from = args.connectFromNodeId ? String(args.connectFromNodeId) : undefined;
            if (from && !ctx.getNodes().some((n) => n.id === from)) return { ok: false, message: `上游节点不存在：${from}` };
            const r = st.createCard({
                nodeType: type,
                ...(args.title ? { title: String(args.title) } : {}),
                ...(Number.isFinite(Number(args.x)) && Number.isFinite(Number(args.y)) ? { x: Number(args.x), y: Number(args.y) } : {}),
                ...(from ? { fromNodeId: from } : {}),
            });
            const ids = r.nodeId ? [r.nodeId, ...(from ? [from] : [])] : [];
            return { ok: r.ok, message: r.message, nodeIds: ids, details: { after: afterOf(ctx, r.nodeId ? [r.nodeId] : []) } };
        },
    },
    {
        name: "canvas_connect_nodes",
        title: "连接节点",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_connect_nodes",
            description:
                "在两张现有卡之间按业务连线规则建立连线（端口自动选择；可用 toPort 指定入口）。规则不允许、入口已被占用（单值入口）、会成环时会拒绝并说明原因；重复连接幂等忽略。",
            parameters: {
                type: "object",
                properties: { from: { type: "string" }, to: { type: "string" }, toPort: { type: "string" } },
                required: ["from", "to"],
            },
        },
        run: async (args, ctx) => {
            const st = needStage(ctx);
            const [from, to] = idsOf(ctx, [args.from, args.to], "from/to");
            const r = await st.connect({ from, to, ...(args.toPort ? { toPort: String(args.toPort) } : {}) });
            return { ok: r.ok, message: r.message, nodeIds: r.nodeIds, details: { after: afterOf(ctx, [to]) } };
        },
    },
    {
        name: "canvas_disconnect_nodes",
        title: "断开连接",
        readOnly: false,
        risk: "medium",
        spec: {
            name: "canvas_disconnect_nodes",
            description: "删除两张卡之间的连线（可指定 toPort）。断开后下游会按「断线数据消失」重算，例如 BOM 的核算结果会被清空。",
            parameters: {
                type: "object",
                properties: { from: { type: "string" }, to: { type: "string" }, toPort: { type: "string" } },
                required: ["from", "to"],
            },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const [from, to] = idsOf(ctx, [args.from, args.to], "from/to");
            const r = st.disconnect({ from, to, ...(args.toPort ? { toPort: String(args.toPort) } : {}) });
            return { ok: r.ok, message: r.message, nodeIds: r.nodeIds };
        },
    },
    {
        name: "canvas_delete_nodes",
        title: "删除节点",
        readOnly: false,
        risk: "high",
        spec: {
            name: "canvas_delete_nodes",
            description:
                "仅当用户明确要求删除或移除时，删除指定 nodeIds（相关连线一并删除；删除分组时成员保留并移出分组；正在排版的会先停止）。执行前系统会请用户确认。",
            parameters: {
                type: "object",
                properties: { nodeIds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 50 } },
                required: ["nodeIds"],
            },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const ids = idsOf(ctx, args.nodeIds, "nodeIds");
            const names = ids.map((id) => titleOfCard(ctx.getNodes().find((n) => n.id === id)!));
                requireRiskConfirm(
                    args,
                    "确认删除 " + ids.length + " 个节点：" + names.slice(0, 6).join("、") + (names.length > 6 ? " 等" : ""),
                );
            return { ...st.deleteCards(ids) };
        },
    },
    {
        name: "canvas_group_nodes",
        title: "创建分组",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_group_nodes",
            description: "把同一层级的业务卡放进一个新分组（只收业务卡；组内卡和组外卡不能混选）。分组不改动任何连线。",
            parameters: {
                type: "object",
                properties: { nodeIds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 60 }, title: { type: "string" } },
                required: ["nodeIds"],
            },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const ids = idsOf(ctx, args.nodeIds, "nodeIds");
            const r = st.group(ids, args.title ? String(args.title) : undefined);
            return { ok: r.ok, message: r.message, nodeIds: r.groupId ? [r.groupId, ...ids] : ids };
        },
    },
    {
        name: "canvas_ungroup_nodes",
        title: "取消分组",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_ungroup_nodes",
            description: "解散分组：成员移到上一层（父组或顶层），分组卡删除；成员原有连线不变。",
            parameters: { type: "object", properties: { groupIds: { type: "array", items: { type: "string" }, minItems: 1 } }, required: ["groupIds"] },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const ids = idsOf(ctx, args.groupIds, "groupIds");
            const r = st.ungroup(ids);
            return { ok: r.ok, message: r.message, nodeIds: ids };
        },
    },
    {
        name: "canvas_move_node",
        title: "移动节点",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_move_node",
            description: "把唯一定位到的卡移动到画布绝对坐标（左上角）。移入/移出分组框时与拖拽一样更新分组归属。",
            parameters: { type: "object", properties: { ...LOCATE_PROPS, x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"] },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const { nodes, sel } = live(ctx);
            const n = resolveNode(nodes, sel, args);
            const r = st.move(n.id, Number(args.x), Number(args.y));
            return { ok: r.ok, message: r.message, nodeIds: r.nodeIds, details: { after: afterOf(ctx, [n.id]) } };
        },
    },
    {
        name: "canvas_resize_node",
        title: "调整节点尺寸",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_resize_node",
            description: "调整唯一定位到的卡的宽高（像素，宽 120–2400，高 80–2400）。",
            parameters: { type: "object", properties: { ...LOCATE_PROPS, width: { type: "number" }, height: { type: "number" } }, required: ["width", "height"] },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const { nodes, sel } = live(ctx);
            const n = resolveNode(nodes, sel, args);
            const r = st.resize(n.id, Number(args.width), Number(args.height));
            return { ok: r.ok, message: r.message, nodeIds: r.nodeIds };
        },
    },
    {
        name: "canvas_rename_node",
        title: "重命名节点",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_rename_node",
            description: "重命名唯一定位到的卡。优先用 nodeId；没有 nodeId 时可用当前标题 / 类型 / 选中状态定位，但目标必须唯一。",
            parameters: { type: "object", properties: { ...LOCATE_PROPS, newTitle: { type: "string" } }, required: ["newTitle"] },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const { nodes, sel } = live(ctx);
            const n = resolveNode(nodes, sel, args);
            const r = st.rename(n.id, String(args.newTitle ?? ""));
            return { ok: r.ok, message: r.message, nodeIds: r.nodeIds };
        },
    },
    {
        name: "canvas_arrange",
        title: "整理画布",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_arrange",
            description: "仅当用户明确要求整理、自动布局或重新排版画布时，按现有连线关系整理。可传 nodeIds 限定范围（不传 = 全画布）。",
            parameters: { type: "object", properties: { nodeIds: { type: "array", items: { type: "string" } } } },
        },
        run: (args, ctx) => {
            const st = needStage(ctx);
            const ids = Array.isArray(args.nodeIds) && args.nodeIds.length ? idsOf(ctx, args.nodeIds, "nodeIds") : undefined;
            const r = st.arrange(ids);
            return { ok: r.ok, message: r.message };
        },
    },
];
