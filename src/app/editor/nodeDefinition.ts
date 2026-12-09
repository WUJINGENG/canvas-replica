/**
 * nodeDefinition.ts —— **节点定义的唯一解析入口**（2026-12-09）。
 *
 * ══════════ 这个文件解决什么 ══════════
 *
 * 【曾经的错误结构：两份真相】
 *   建卡时把注册表里的定义**抄一份**塞进节点字段 `node.pluginDefinition`，
 *   随画布存进数据库。之后所有读端口的地方（渲染端口 / 连线判定 / 数据流挑端口）
 *   都读这份**副本**，不再看代码里的定义。
 *
 *   后果（2026-12-09 实测暴露，KS1319）：
 *     · 端口一改，历史卡片永远停在建卡那天的形状
 *     · 产品主图卡新增 `spec` 出口后，画布上那张卡副本里仍只有 `image`
 *     · 用户重新上传图片也**不会**更新副本（上传只改 business.attachment）
 *     · 拖线时"一头有新口、一头没新口" → 报「没有合法端口」
 *     · 而报错文案指向"类型不兼容"，与真实原因（副本过期）无关 → 排查被误导
 *
 * 【现在的结构：一个 owner】
 *   节点定义的唯一来源 = **`BUSINESS_NODE_SPECS`（业务节点的声明清单）**。
 *   卡片上不持久化任何端口信息；需要定义时一律问本文件。
 *
 *   为什么不查 `canvasNodeRegistry`（运行时索引）：它是本清单经
 *   `bootstrapBusinessNodes()` 注册后的**派生索引**，存在"注册尚未执行"的时序前置。
 *   而端口解析一旦在注册前被调用就会返回 null —— 表现恰好是"卡片没有端口、连不上"，
 *   与这次要修的故障一模一样，等于把同类隐患换个地方留着。
 *   直接读声明源 → **与注册时序无关**，任何时刻结果都正确。
 *   （两者指向同一批对象：register.ts 是把 definition 原引用登记进索引，不是复制。）
 *
 * ══════════ 边界（为什么不是无脑返回定义）══════════
 *
 * 只有**业务卡**（`infinite-canvas.*`）参与端口契约体系。
 * 内置卡（`builtin.*`：表格/图片/LLM/分组…）**从来不参与**：
 *   实测全库 48 张内置卡，带定义快照的 **0 张**；它们的端口由各自渲染分支生成。
 *   若在这里给内置卡返回定义，会凭空长出"插件端口"，属于改变既有行为。
 *   所以本函数对内置卡**一律返回 null**。
 *
 * 判据用 `businessRoleOfType`（业务角色表的权威实现），不用字符串前缀猜：
 *   角色表增删业务类型时这里自动跟随，不会出现两处各写一份前缀判断。
 */
import { BUSINESS_NODE_SPECS } from "./business/nodes";
import type { CanvasNodeDefinition } from "./canvasNodeRegistry";
import { businessRoleOfType } from "./business/businessFlow";

/** 这个节点类型是不是业务卡（参与端口契约体系）*/
export function isBusinessNodeType(nodeType: string | null | undefined): boolean {
    return businessRoleOfType(nodeType) !== null;
}

/**
 * 按节点类型取**当前**定义；不是业务卡 / 未声明 → null。
 *
 * 「当前」是关键：返回的是代码里的活对象，端口增删立刻反映到所有卡片，
 * 不需要迁移任何已存图的节点数据。
 */
export function definitionOfNodeType(nodeType: string | null | undefined): CanvasNodeDefinition | null {
    if (!isBusinessNodeType(nodeType)) return null;
    const t = String(nodeType);
    return BUSINESS_NODE_SPECS.find((s) => s.definition.type === t)?.definition ?? null;
}

/** 按节点取当前定义（便利重载；与 definitionOfNodeType 同一实现）*/
export function definitionOfNode(
    node: { nodeType?: string | null } | null | undefined,
): CanvasNodeDefinition | null {
    if (!node) return null;
    return definitionOfNodeType(node.nodeType);
}
