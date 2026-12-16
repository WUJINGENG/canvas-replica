/**
 * bom/bomBusiness.ts —— BOM 节点业务数据的**唯一写入口**
 *
 * ══════════ 为什么必须有这个文件（真实故障根因）══════════
 *   `types.ts:276-283` 的 businessOf() 有一条铁律：
 *     没有 role 字段的 params.business 一律当作「不是业务数据」→ 返回 null。
 *
 *   而本卡最初是直接 `withBusiness(cur, { bom: ... })` —— 不带 role。
 *   于是第一次写入产生 `{ bom: ... }`（无 role）→ businessOf 从此永远返回 null
 *   → 卡片读不到自己刚存的结果 → **请求发了、库也写了、界面毫无变化**（用户实测"点核算没结果"）。
 *   而且 withBusiness 是浅合并且 prev 来自 businessOf（null），role 永远补不上，不会自愈。
 *
 *   ⚠ 为什么不靠"每次记得多传一个字段"：那正是漏掉的原因。
 *     收成一处后，卡里任何写操作都不可能再忘。
 *   ⚠ 既有代码里 `layoutNode` / `contourNode` 的写入恰好都不带 role，
 *     照抄它们就照抄了这个坑（它们的 business 同样读不出来，只因靠派生模型 + 默认值工作而未暴露）。
 */
import { withBusiness, type BusinessBom, type BusinessData, type BusinessRole } from "../types";
import type { NodeModel } from "../../nodes/nodeModel";

/** BOM 节点的业务角色（BusinessRole 里的 "bom"）*/
export const BOM_ROLE: BusinessRole = "bom";

/**
 * 写 BOM 业务数据（唯一入口）。
 * @param node 当前节点
 * @param patch 只传要改的键；role 由本函数补上，调用方不许再传
 */
export function withBom(node: NodeModel, patch: Omit<Partial<BusinessData>, "role">): NodeModel {
    return withBusiness(node, { role: BOM_ROLE, ...patch });
}

/** 空 BOM（还没核算过时的底；原 BomNode.emptyBom，2026-12-16 收到这里供 Agent 共用）*/
export function emptyBom(scheme: "A" | "B"): BusinessBom {
    return { scheme, at: 0, sourceCount: 0, items: [], anomalies: [], errors: [], stats: [] } as BusinessBom;
}

/**
 * 切换核算方案（原 BomNode.pickScheme 的写法）。只改 scheme，**不动旧结果**：
 *   结果里的 scheme 仍是上次核算的口径（BOM 卡据此判"方案已变、需重新核算"）—— 与卡片行为一致。
 */
export function withBomScheme(node: NodeModel, scheme: "A" | "B", current: BusinessBom | null | undefined): NodeModel {
    return withBom(node, { bom: { ...(current ?? emptyBom(scheme)), scheme } });
}
