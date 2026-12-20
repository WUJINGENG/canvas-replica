/**
 * 业务线 = **一个画布插件**（`infinite-canvas`）。
 *
 * 【为什么必须这样（架构依据，不是风格偏好）】
 *   标的注册表 `canvasNodeRegistry.ts` 有命名空间硬校验：
 *     内置节点必须使用 `builtin.*` 命名空间
 *     插件节点必须使用 `<pluginId>.*` 命名空间
 *   我们的业务节点类型是 `infinite-canvas.*`，**只能是插件**。
 *   之前注册成 `{ kind: "builtin" }` 违反契约 → 端口渲染、端口标签、连线校验全都接不上，
 *   只能一处一处打补丁（实测踩过：DXF 卡一个端口都没有）。
 *
 * 【owner 决定什么】
 *   `pluginDefinition(card)` 有值 → portsForCard 走「插件端口分支」（带 title 标签）、
 *   `acceptsInput` / `producesOutput` 按声明的 inputs/outputs 判定。
 *
 * 本文件是**插件身份与类型常量的唯一来源**：别处一律 import，不再手写字符串。
 */
import type { CanvasNodeOwner } from "../canvasNodeRegistry";

/** 插件 id —— 同时也是业务节点类型的命名空间前缀 */
export const BUSINESS_PLUGIN_ID = "infinite-canvas";

/** 发布标识（标的每个插件都有；本地实现用固定串，避免版本漂移） */
export const BUSINESS_PLUGIN_RELEASE_KEY = "local";

/** 业务节点的注册归属 */
export const BUSINESS_NODE_OWNER: CanvasNodeOwner = {
    kind: "plugin",
    pluginId: BUSINESS_PLUGIN_ID,
    releaseKey: BUSINESS_PLUGIN_RELEASE_KEY,
};

/** 业务节点类型常量（唯一来源；节点定义与联动逻辑都用它，禁止手写拼接） */
export const BUSINESS_NODE_TYPES = {
    productImage: `${BUSINESS_PLUGIN_ID}.product-image`,
    templateImage: `${BUSINESS_PLUGIN_ID}.template-image`,
    dxf: `${BUSINESS_PLUGIN_ID}.dxf`,
    review: `${BUSINESS_PLUGIN_ID}.review`,
    /** 用料表：多张核对表的汇总（拼接，一行对一行；行带 origin 回指来源） */
    sheet: `${BUSINESS_PLUGIN_ID}.sheet`,
    /**
     * 轮廓（**自动提取专用**）。
     * 用户 2026-11-08 裁定拆成两个节点：
     *   · 轮廓节点 = 机器从图纸提轮廓（本类型）
     *   · 手绘轮廓 = 钢笔工具画（另一个节点类型，本轮不做）
     * 所以本节点**不带任何手绘/挖孔/矩形/布尔能力**。
     */
    contour: `${BUSINESS_PLUGIN_ID}.contour`,
    /**
     * 排版（排样工作台）。
     * 接两条线：核对表（数据：分类/数量/rid）+ DXF 或轮廓（几何）。
     * 一次排一组（按核对表「类别」列分组）；结果可反写利用率到用料表。
     * 连线规则见 businessFlow.ts（dxf/sheet/contour → nesting → costing）。
     */
    nesting: `${BUSINESS_PLUGIN_ID}.nesting`,
    /**
     * 变换（改规格 / 尺寸 / 单价 / 利用率）。
     * 用户 2026-11-10 定稿：独立业务节点，连线 用料表 → 变换 → BOM。
     * 算法逐字移植自 CostPro-AI/src/labor-test/costingTransform.js。
     */
    transform: `${BUSINESS_PLUGIN_ID}.transform`,
    /**
     * Agent image-generate node (added 2026-12-20).
     * User types a prompt and picks a generation model on this card; it calls the
     * backend image-gen API and writes the result into its own business.attachment,
     * so it can reuse the existing sourceKind:"image" producer as-is (no 7th
     * SourceKind — confirmed constraint). Input: template-image / product-image
     * (roles template/product). Output: can feed the contour card's "image" port
     * (contourNodes.tsx accepts list includes "image-generate"). Connecting this
     * card is optional — the existing template-image -> contour flow is unaffected
     * (see BUSINESS_FLOW in businessFlow.ts).
     */
    imageGenerate: `${BUSINESS_PLUGIN_ID}.image-generate`,
} as const;

/** 判断一张卡是不是业务插件节点（按命名空间，不看 kind） */
export function isBusinessNodeType(nodeType: string | undefined): boolean {
    return typeof nodeType === "string" && nodeType.startsWith(`${BUSINESS_PLUGIN_ID}.`);
}
