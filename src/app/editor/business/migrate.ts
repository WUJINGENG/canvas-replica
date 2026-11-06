/**
 * 旧业务契约 → 新业务契约的迁移（一次性，幂等）。
 *
 * 【背景】业务数据曾经**平铺在 params 上**：
 *     params.businessRole / params.businessAttachment / params.businessDxf
 * 后来统一收口到**一个命名空间**：
 *     params.business = { role, attachment, dxf, rows, identity, sync }
 *
 * 收口之后旧字段没有清掉，于是出现「双轨」：
 *   · 写旧字段的代码，数据静默不通（DXF 卡 / 核对表 / 下游全读不到）
 *   · 这正是 Agent 面板图片路径的老问题
 *
 * 【为什么要在加载时迁移，而不是只改新代码】
 *   老画布（已存进 localforage / 服务端）里可能已经有旧字段的数据。
 *   只改新代码 = 老数据永久读不到。迁移一次，让老数据也活过来。
 *
 * 【幂等】已经迁移过的节点不会被二次改写（有 business 就跳过）。返回 null 表示无改动。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { LEGACY_BUSINESS_KEYS, assertNoLegacyBusinessKeys, type BusinessData } from "./types";

export { LEGACY_BUSINESS_KEYS, assertNoLegacyBusinessKeys };

function hasLegacy(params: Record<string, unknown>): boolean {
    return LEGACY_BUSINESS_KEYS.some((k) => k in params);
}

/**
 * 把旧字段搬进 `params.business`，并删除旧字段。
 *
 * @returns 有迁移时返回新的 nodes；无改动返回 null
 */
export function migrateLegacyBusiness(nodes: NodeModel[]): NodeModel[] | null {
    let changed = false;

    const next = nodes.map((node) => {
        const params = (node.params ?? {}) as Record<string, unknown>;
        if (!hasLegacy(params)) return node;

        const existing = (params.business ?? {}) as Partial<BusinessData>;
        // 只补缺，不覆盖已有新契约的值（新契约优先）
        const migrated: Partial<BusinessData> = {
            ...existing,
            ...(existing.role ? {} : { role: (params.businessRole as BusinessData["role"]) ?? "dxf" }),
            ...(existing.attachment ? {} : { attachment: params.businessAttachment as BusinessData["attachment"] }),
            ...(existing.dxf ? {} : { dxf: params.businessDxf as BusinessData["dxf"] }),
        };

        const cleanParams: Record<string, unknown> = { ...params, business: migrated };
        for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];

        changed = true;
        return { ...node, params: cleanParams };
    });

    return changed ? next : null;
}

/**
 * 写业务数据前的守卫：禁止再往 params 上平铺旧字段。
 *
 * 【为什么要有】双轨之所以能存在，是因为「写错了也没人报错」。
 * 有了这道守卫，误用会在开发期当场炸，而不是等到用户发现数据不通。
 */
