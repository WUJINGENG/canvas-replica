/**
 * business/repair.ts —— 历史数据自愈：业务表格节点的**卡类型**被旧版 bug 写坏了
 *
 * ══════════ 症状（用户 2026-11-11 实测截图）══════════
 *   一张「用料表」显示成「多维表格」：
 *     · 卡片标题是「多维表格」、摘要「40 × 12 · 1 个输入」
 *     · 左侧多出一列「输入 1」（那是通用多维表格的输入通道列）
 *     · 但表里明明是 12 列业务数据（类别/名称/子部件/尺寸/…）
 *
 * ══════════ 根因（有据可查）══════════
 *   `nodeRegistry.ts` 的 `normalizeNode` 注释写着：
 *     「上一版写成『非 builtin.* 就重新推导』，会把插件/自定义类型覆盖掉，已修正」
 *   在那个版本里，业务类型（`infinite-canvas.sheet` / `infinite-canvas.review`）
 *   因为是 kind="table"，被 `deriveNodeType` 重新推导成 `builtin.table` 并**存进了画布**。
 *   数据里的类型一旦写坏，读取时就只会渲染通用表格卡 —— 数据本身没丢，只是"卡种"记错了。
 *
 * ══════════ 自愈规则（保守，不猜）══════════
 *   只修**同时满足**这三条的节点：
 *     ① nodeType 是 `builtin.table`（就是被写坏的那个值）
 *     ② 节点带业务角色 `params.business.role` = "sheet" / "review"（业务身份是权威）
 *     ③ 注册表里确实有对应的业务类型（不写不存在的类型）
 *   其余一律不动 —— 用户真用通用多维表格时，它没有业务角色，不会被误改。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { canvasNodeRegistry } from "../canvasNodeRegistry";
import { BUSINESS_ROLE_OF_TYPE } from "./businessFlow";
import type { BusinessRole } from "./types";

/** 角色 → 业务 nodeType（BUSINESS_ROLE_OF_TYPE 的反查；一处真相，不另抄表）*/
function typeOfRole(role: BusinessRole): string | null {
    for (const [type, r] of Object.entries(BUSINESS_ROLE_OF_TYPE)) {
        if (r === role) return type;
    }
    return null;
}

/** 这个节点该不该被修（导出便于断言，纯函数）*/
export function repairedTypeOf(node: Pick<NodeModel, "nodeType" | "params">): string | null {
    const nodeType = String(node.nodeType ?? "").trim();
    if (nodeType !== "builtin.table") return null;

    const role = (node.params as { business?: { role?: string } } | undefined)?.business?.role;
    if (role !== "sheet" && role !== "review") return null;

    const target = typeOfRole(role as BusinessRole);
    if (!target) return null;
    if (!canvasNodeRegistry.entry(target)) return null; // 没注册就不写（不造不存在的类型）
    return target;
}

/** 批量自愈（载入时调一次；返回新数组，改过的节点换新引用）*/
export function repairBusinessNodeTypes(nodes: readonly NodeModel[]): NodeModel[] {
    let changed = false;
    const out = nodes.map((n) => {
        const target = repairedTypeOf(n);
        if (!target) return n;
        changed = true;
        return { ...n, nodeType: target };
    });
    return changed ? out : (nodes as NodeModel[]);
}
