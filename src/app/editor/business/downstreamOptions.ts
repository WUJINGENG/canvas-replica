/**
 * downstreamOptions —— 「选中卡片右键菜单」里的**下游节点选项**（唯一派生处）
 *
 * ══════════ 标的的逻辑（app-deobfuscated.js L74433-74459）══════════
 *   选中单张卡右键 → 菜单里除「分组 / 整理连接节点 / 加入模板库」外，
 *   还会出现**该节点能连的下游节点**：
 *     L74433  Ve.length === 1 → 「连接生成卡片」  onClick = Ki("generator")
 *     L74442  Ve.length === 1 → 「连接 Agent 节点」onClick = Ki("llm")
 *     L74451  Ve.length === 1 → 遍历插件注册表，每个插件一条「连接 {标题}」
 *
 *   即：**菜单内容由「选中节点的定义」决定**，不是一张固定表。
 *   （用户 2026-11-17 口径：「根据每个节点定义，会根据其需求出现不同节点」）
 *
 * ══════════ 我们怎么等价实现 ══════════
 *   标的是插件注册表（每个插件声明 inputs，用它和选中节点的 outputs 比兼容性）。
 *   我们的业务节点没有插件表，但有**唯一的下游规则**：
 *     `business/businessFlow.allowedDownstreamOf(nodeType)` → 允许的下游类型集合
 *   所以这里直接消费它 —— **不再写第二张下游表**。
 *
 *   显示名取 `BUSINESS_NODE_SPECS[].definition.title`（菜单里要显示中文名，
 *   而 allowedDownstreamOf 只给类型 id）。
 */

import { allowedDownstreamOf } from "./businessFlow";
import { BUSINESS_NODE_SPECS } from "./nodes";

export type DownstreamOption = {
    /** 目标节点类型（infinite-canvas.xxx） */
    type: string;
    /** 菜单显示名（业务节点中文名） */
    label: string;
    /**
     * 图标 —— **直接用该节点自己的图标**（`spec.menu.icon`，与创建菜单同一张）。
     *
     * 标的这里是插件项，插件没有图标，所以它用标题首字（L74457 `l.title.slice(0, 1)`）。
     * 我们的业务节点自带图标，按用户口径「图标应该和节点共用」直接复用，
     * 不再手造第二套 —— 同一个节点在创建菜单和右键菜单里长得一样。
     */
    icon: string;
};

/**
 * 选中某个节点后，菜单里应出现哪些「连接 X」项。
 *
 * @param nodeType 选中节点的类型
 * @returns 允许的下游节点（顺序 = BUSINESS_NODE_SPECS 的声明顺序，稳定不抖）
 *
 * 空数组 = 没有下游（例如 BOM 是终点）→ 菜单不显示这一组。
 */
export function downstreamOptionsOf(nodeType: string | null | undefined): DownstreamOption[] {
    const allowed = allowedDownstreamOf(nodeType ?? null);
    if (!allowed || !allowed.size) return [];
    return BUSINESS_NODE_SPECS.filter((spec) => allowed.has(spec.definition.type)).map((spec) => ({
        type: spec.definition.type,
        label: spec.definition.title,
        icon: spec.menu?.icon ?? "",
    }));
}
