/**
 * business/layout/layoutWrites.ts —— 排版卡业务数据的**写规则**（纯函数；设计 v3 R6，2026-12-16）
 *
 * 【为什么抽出来】这些写操作原来全写在 layoutNode.tsx 组件里（`doc.updateNode(id, n => withBusiness(...))`），
 *   而且**每一种都带着各自的"旧结果怎么处理"规则**：
 *     · 排除桶 / 改行勾选 / 改几何选择 → **删掉该桶 results**（范围或几何变了，旧结果只代表旧的；
 *       反写利用率遍历的是 results，不删就会拿旧用量去反写）
 *     · 改参数 / 恢复默认 / 单件朝向 / 指定料种 → **不删结果**（D1：输入指纹带着它们，
 *       旧结果自动标「已过期」、producer 不再反写）
 *   画布 Agent 也要改排版参数 —— 如果它自己写一份，就是第二套规则，漏掉"作废/过期"就会反写错数。
 *   所以规则收到这里，卡片与 Agent 都调它；**逻辑从 layoutNode.tsx 逐行搬来，语义不变**。
 *
 * 每个函数：(node, …) => 新 node；没变化时返回原 node（调用方据此不写）。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { businessOf, withBusiness, type BusinessLayoutContainer, type BusinessLayoutParams, type BusinessLayoutPartOverride } from "../types";
import type { MaterialKind } from "./materialRules";
import type { RowSelection } from "./buckets";

const layoutOf = (n: NodeModel) => businessOf(n)?.layout ?? {};

/** 排除 / 恢复一个桶（排除时连带删该桶 results）—— 原 toggleBucketExcluded */
export function withBucketExcluded(n: NodeModel, key: string, nextExcluded: string[]): NodeModel {
    const prev = layoutOf(n);
    const nowExcluded = nextExcluded.includes(key);
    const nextResults = { ...(prev.results ?? {}) };
    if (nowExcluded) delete nextResults[key];
    return withBusiness(n, { layout: { ...prev, excludedBuckets: nextExcluded, results: nextResults } });
}

/** 改行级参与选择（连带删该桶 results）—— 原 applyRowSelection */
export function withRowSelection(n: NodeModel, key: string, next: RowSelection): NodeModel {
    const prev = layoutOf(n);
    const nextResults = { ...(prev.results ?? {}) };
    if (nextResults[key]) delete nextResults[key];
    return withBusiness(n, { layout: { ...prev, rowSelection: next, results: nextResults } });
}

/** 几何冲突选用哪一份（连带删该桶 results）—— 原 pickGeometry */
export function withGeometryPick(n: NodeModel, bucketKey: string, key: string, candidateId: string): NodeModel {
    const prev = layoutOf(n);
    const nextResults = { ...(prev.results ?? {}) };
    if (nextResults[bucketKey]) delete nextResults[bucketKey];
    return withBusiness(n, {
        layout: { ...prev, geometryPick: { ...(prev.geometryPick ?? {}), [key]: candidateId }, results: nextResults },
    });
}

/** 单件朝向（不删结果；回到"跟卡片"删键）—— 原 setPartOverride */
export function withPartOverride(n: NodeModel, key: string, p: BusinessLayoutPartOverride): NodeModel {
    const prev = layoutOf(n);
    const all = { ...(prev.partOverrides ?? {}) };
    const merged: BusinessLayoutPartOverride = { ...(all[key] ?? {}), ...p };
    const next: BusinessLayoutPartOverride = {
        ...(merged.rotations ? { rotations: merged.rotations } : {}),
        ...(merged.mirror ? { mirror: true } : {}),
    };
    if (next.rotations || next.mirror) all[key] = next;
    else delete all[key];
    return withBusiness(n, { layout: { ...prev, partOverrides: all } });
}

/** 改某个桶的参数（只存手改过的字段；不删结果，靠指纹标过期）—— 原 patch */
export function withBucketParams(n: NodeModel, key: string, p: Partial<BusinessLayoutParams>): NodeModel {
    const prev = layoutOf(n);
    const byBucket = { ...(prev.paramsByBucket ?? {}) };
    byBucket[key] = { ...(byBucket[key] ?? {}), ...p };
    return withBusiness(n, { layout: { ...prev, paramsByBucket: byBucket } });
}

/** 恢复某个桶的默认参数（删掉手改）—— 原 resetBucketParams */
export function withBucketParamsReset(n: NodeModel, key: string): NodeModel {
    const prev = layoutOf(n);
    const byBucket = { ...(prev.paramsByBucket ?? {}) };
    delete byBucket[key];
    return withBusiness(n, { layout: { ...prev, paramsByBucket: byBucket } });
}

/** 给未识别料种指定料种（按类别记住；kind 空 = 取消）—— 原 assignMaterialKind */
export function withMaterialKind(n: NodeModel, category: string, kind: MaterialKind | ""): NodeModel {
    const prev = layoutOf(n);
    const next = { ...(prev.materialKinds ?? {}) };
    if (kind) next[category] = kind;
    else delete next[category];
    return withBusiness(n, { layout: { ...prev, materialKinds: next } });
}

/** 容器轮廓（皮张/板）—— 原 patchContainers */
export function withContainers(n: NodeModel, next: BusinessLayoutContainer[]): NodeModel {
    return withBusiness(n, { layout: { ...layoutOf(n), containers: next } });
}
