/**
 * transformParams.ts —— 变换节点业务数据的**唯一写入口**
 *
 * 照 bom/bomBusiness.ts 的模板（那一份的注释记录了真实故障：直接 withBusiness 不带 role，
 * 于是 businessOf() 永远返回 null，请求发了、库也写了、界面毫无变化）。
 *
 * 铁律（types.ts 的 businessOf）：`params.business` 里**没有 role 字段**就被当作"不是业务数据"，
 * 返回 null。所以 role 必须由本文件补上，调用方不许再传。
 */
import { withBusiness, businessOf, type BusinessData } from "../types";
import type { NodeModel } from "../../nodes/nodeModel";
import type { TransformOp } from "./transformModel";

/** 变换节点的业务角色 */
export const TRANSFORM_ROLE = "transform" as const;

/** 写变换业务数据（唯一入口）：role 由本函数补，调用方只传要改的键 */
export function withTransform(node: NodeModel, patch: Omit<Partial<BusinessData>, "role">): NodeModel {
    return withBusiness(node, { role: TRANSFORM_ROLE, ...patch });
}

/** 读操作列表（永远返回数组，不返回 undefined —— UI 少一层判空）*/
export function transformOpsOf(node: NodeModel): TransformOp[] {
    const data = businessOf(node) as BusinessData | null;
    const ops = data?.transform?.ops;
    return Array.isArray(ops) ? (ops as TransformOp[]) : [];
}

/** 写操作列表（唯一入口）*/
export function setTransformOps(node: NodeModel, ops: readonly TransformOp[]): NodeModel {
    return withTransform(node, {
        transform: { ops: ops.slice(), at: Date.now() },
    });
}

/** 变换是否已应用过（有非空操作列表）*/
export function hasTransform(node: NodeModel): boolean {
    return transformOpsOf(node).length > 0;
}
