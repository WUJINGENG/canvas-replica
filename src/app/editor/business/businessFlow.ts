/**
 * businessFlow.ts —— 「哪种上游能长出哪种下游」的**唯一规则表**（纯数据）。
 *
 * 来源：源项目 `components/canvas/nodes/business-nodes.tsx` L55-76 的 `BUSINESS_FLOW`（逐条照抄）。
 * 用途（用户口径 2026-11-08）：从节点拉线到空白处弹出的「新建下游节点」菜单，
 *   **只列能接在这条线后面的节点**，不是把所有业务节点都摆出来。
 *
 * ★ 为什么单独一张表：
 *   菜单过滤、端口校验、Agent 的"引用该节点生成"都要问同一个问题——
 *   "这个上游能接什么下游"。三处各写 if 必然漂移，所以规则只在这里定义一次。
 */
import { BUSINESS_NODE_TYPES } from "./plugin";

/**
 * 上游节点类型 → 允许生成的业务节点类型列表。
 * 顺序即菜单里的显示顺序（源项目原顺序）。
 *
 * 逐条对照源项目注释：
 *   Image        → [Review, Contour]        图片进来先出核对表，也可直接做轮廓
 *   Dxf          → [Review, Contour]        同上
 *   TemplateImage→ [Review, Contour]        模板图片同样是"一页图纸"
 *   ProductImage → [TemplateImage, Dxf]     产品主图是流程源头，下游是模板图与 DXF
 *   Review       → [Contour, Sheet]         核对完成后 → 轮廓 / 用料表
 *   Group        → [Sheet]                  组是批量连线的快捷方式（组内每张核对表各连一条）
 *   Sheet        → [Nesting, Costing]       用料表完成 → 排版 / 直接进核算
 *   Nesting      → [Costing]                排版完成 → 核算
 *   Costing      → [Bom]                    核算完成 → BOM
 *   Bom          → []                       终点
 *
 * ⚠ 当前我们已实现的业务节点只有：产品主图 / 模板图片 / DXF / 核对表 / 用料表。
 *   表里出现的 Contour / Nesting / Costing / Bom 是**目标形态**（节点还没建），
 *   菜单按"已注册节点"再过滤一次，所以不会出现点不到的条目。
 */
export const BUSINESS_FLOW: Record<string, readonly string[]> = {
    [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf],
    [BUSINESS_NODE_TYPES.templateImage]: [BUSINESS_NODE_TYPES.review, "infinite-canvas.contour"],
    [BUSINESS_NODE_TYPES.dxf]: [BUSINESS_NODE_TYPES.review, "infinite-canvas.contour"],
    [BUSINESS_NODE_TYPES.review]: ["infinite-canvas.contour", BUSINESS_NODE_TYPES.sheet],
    [BUSINESS_NODE_TYPES.sheet]: ["infinite-canvas.nesting", "infinite-canvas.costing"],
    "infinite-canvas.contour": ["infinite-canvas.nesting"],
    "infinite-canvas.nesting": ["infinite-canvas.costing"],
    "infinite-canvas.costing": ["infinite-canvas.bom"],
    "infinite-canvas.bom": [],
};

/** 编组节点类型（源项目 Group 的下游是用料表：批量连线快捷方式） */
export const GROUP_NODE_TYPE = "builtin.group";

/**
 * 这个上游节点**允许**接哪些下游业务节点。
 *
 * @param upstreamType 上游节点类型；传 null（从空白处新建）→ 返回 null 表示"不限制"
 * @returns 允许的下游类型集合；null 表示没有上游（不过滤）
 */
export function allowedDownstreamOf(upstreamType: string | null | undefined): Set<string> | null {
    if (!upstreamType) return null;
    // 编组比较特殊：源项目 [Group]: [Sheet]
    if (upstreamType === GROUP_NODE_TYPE) return new Set([BUSINESS_NODE_TYPES.sheet]);
    const list = BUSINESS_FLOW[upstreamType];
    return list ? new Set(list) : new Set(); // 表里没有 = 不认识这种上游 → 不让接任何下游
}