/**
 * 卡片标题图标 —— **唯一取法**
 *
 * ══════════ 为什么有这个文件 ══════════
 *   用户口径：「折叠里面图标用我们直接的，每个卡片标题都有一个图标」。
 *   项目里"卡片图标"的**权威来源**是业务节点定义上的 `menu.icon`
 *   （`BUSINESS_NODE_SPECS[].menu.icon`）：
 *     · 创建菜单用它
 *     · 右键「连接 X」也用它（downstreamOptions.ts 的注释写得很明白：
 *       「直接用该节点自己的图标，与创建菜单同一张」）
 *   所以折叠态的预览块必须走同一个来源，**不能另画一套**。
 *
 * ══════════ 为什么单独成文件，不塞进 groupRules ══════════
 *   groupRules 是**规则层**（纯判定，不碰渲染资源）。
 *   `menu.icon` 是渲染资源（SVG 字符串），属于业务节点定义的消费方。
 *   同类消费方已有 `downstreamOptions.ts`（同一层、同一 import 方向）。
 *   放规则层会让"规则"依赖"图标"，分层就糊了。
 */

import { BUSINESS_NODE_SPECS } from "./nodes";

/**
 * 按节点类型取标题图标（SVG 字符串）。
 *
 * @param nodeType 形如 `infinite-canvas.review`；缺省/未注册 → 空串（调用方回退到通用图标）
 *
 * ⚠ 只查 `BUSINESS_NODE_SPECS`，不猜、不按 kind 兜底：
 *   `builtin.group` / `junction` 这类不是业务节点，本来就没有 menu.icon，
 *   返回空串让调用方显式处理，比乱给一个图标诚实。
 */
export function titleIconOf(nodeType: string | null | undefined): string {
    if (!nodeType) return "";
    return BUSINESS_NODE_SPECS.find((spec) => spec.definition.type === nodeType)?.menu?.icon ?? "";
}

/**
 * 按节点类型取中文名（`spec.definition.title`）。
 * 折叠态预览块的 title 提示用它 —— 与 icons 同源，不另写一份。
 */
export function titleLabelOf(nodeType: string | null | undefined): string {
    if (!nodeType) return "";
    return BUSINESS_NODE_SPECS.find((spec) => spec.definition.type === nodeType)?.definition.title ?? "";
}
