/**
 * 旧业务契约 → 新业务契约的迁移（一次性，幂等）。
 *
 * 【背景 ①：业务数据曾经平铺在 params 上】
 *     params.businessRole / params.businessAttachment / params.businessDxf
 * 后来统一收口到一个命名空间：
 *     params.business = { role, attachment, dxf, rows, identity, sync }
 * 收口之后旧字段没清掉 → 出现「双轨」：写旧字段的代码，数据静默不通
 * （DXF 卡 / 核对表 / 下游全读不到）。这是 Agent 面板图片路径的老问题。
 *
 * 【背景 ②：业务节点缺 role（2026-11-08 实测的真 bug）】
 *   `businessOf()` 有意把"没有 role"当成"不是业务数据"（见 types.ts）。
 *   轮廓节点建卡时没人写过 role → 它 params.business.contour 里的来源/几何/状态
 *   **任何读取方都读不到**：卡片永远"未接底图"、提取器 0ms 返回 no-source、
 *   引擎写进去的 source 也白写。修复分两处：
 *     · 新节点：建卡入口按 BUSINESS_ROLE_OF_TYPE 写入（EditorStage）
 *     · 老节点：**本文件**在加载时按 nodeType 补 role（数据原样保留）
 *
 * 【为什么要在加载时迁移，而不是只改新代码】
 *   老画布（已存进服务端）里已经有旧字段 / 缺 role 的数据。
 *   只改新代码 = 老数据永久读不到。迁移一次，让老数据也活过来。
 *
 * 【幂等】已经正确的节点不会被二次改写（有 role 就跳过）。返回 null 表示无改动。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { businessRoleOfType } from "./businessFlow";
import { LEGACY_BUSINESS_KEYS, assertNoLegacyBusinessKeys, type BusinessData } from "./types";

export { LEGACY_BUSINESS_KEYS, assertNoLegacyBusinessKeys };

function hasLegacy(params: Record<string, unknown>): boolean {
    return LEGACY_BUSINESS_KEYS.some((k) => k in params);
}

/** `params.business` 的原始对象（只做形状判断，不看 role —— 正是要修 role） */
function rawBusiness(params: Record<string, unknown>): Partial<BusinessData> | null {
    const biz = params.business;
    if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
    return biz as Partial<BusinessData>;
}

function hasRole(biz: Partial<BusinessData> | null): boolean {
    return !!biz && typeof biz.role === "string" && biz.role.length > 0;
}

/**
 * 把旧字段搬进 `params.business`，并给业务节点补上缺失的 `role`。
 *
 * @returns 有迁移时返回新的 nodes；无改动返回 null
 */
export function migrateLegacyBusiness(nodes: NodeModel[]): NodeModel[] | null {
    let changed = false;

    const next = nodes.map((node) => {
        const params = (node.params ?? {}) as Record<string, unknown>;
        const legacy = hasLegacy(params);
        const existing = rawBusiness(params);
        // 按 nodeType 查这张卡"应该是什么角色"（映射表唯一实现在 businessFlow.ts）
        const roleOfType = businessRoleOfType(node.nodeType);

        const needRole = !!roleOfType && !hasRole(existing);
        if (!legacy && !needRole) return node;

        /**
         * 只补缺，不覆盖已有新契约的值（新契约优先）。
         * role 的来源优先级：已有的 > 旧字段 businessRole（那是当时记录的真值）> nodeType 映射
         */
        const migrated: Partial<BusinessData> = { ...(existing ?? {}) };
        if (!hasRole(existing)) {
            migrated.role = ((params.businessRole as BusinessData["role"]) || roleOfType) as BusinessData["role"];
        }
        // 附件/DXF 只在"缺失且旧字段存在"时搬过来（保留原有语义，不删不改）
        if (!migrated.attachment && params.businessAttachment) {
            migrated.attachment = params.businessAttachment as BusinessData["attachment"];
        }
        if (!migrated.dxf && params.businessDxf) {
            migrated.dxf = params.businessDxf as BusinessData["dxf"];
        }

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
