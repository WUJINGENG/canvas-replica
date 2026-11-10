/**
 * layout/utilWrite.ts —— 利用率「写回登记」的唯一读写口
 *
 * ══════════ 为什么单独一个文件 ══════════
 *   登记存在 business.layout.utilWritten，但**三处**要碰它：
 *     · 排版卡（显示状态 + 用户点写回/撤销）
 *     · 数据流（nestingProducer 读它决定产出什么）
 *     · 断线清空（derivers/layout 清 results 时也要清它）
 *   散着写必然漂移（键怎么拼、0 算不算、超 1 怎么办 —— 每处一套）。
 *   这里收成一个入口，别处只调用。
 *
 * ══════════ 语义（用户 2026-11-11 定稿）══════════
 *   反写利用率**一律手动**：排版算出的只是建议值（套数/刀口/余料策略一变它就变），
 *   用户点「写回利用率」才登记；不点就永远只是建议，绝不自动改任何东西。
 *
 *   登记存的是**那一刻的快照值**，不是引用：
 *   重排后数字变了，登记不会自己跟 —— 界面显示「已写回 83.35%（当前 60.00%）」，
 *   用户再点一次才更新。理由：每次变化都要过用户的手（自动跟等于回到旧行为）。
 *
 *   撤销写回 = 删登记条目（变换那边的自动操作下次渲染自然消失，
 *   因为 producer 不再产出它 —— 派生数据不写节点，与项目既有原则一致）。
 */
import { businessOf, withBusiness, type BusinessData, type BusinessRole } from "../types";
import type { NodeModel } from "../../nodes/nodeModel";
import { resultUtilizationDecimal, utilWriteKeyOf, utilWriteKeyParse } from "./metrics";

export type { NodeModel };
export { utilWriteKeyOf, utilWriteKeyParse };

/** 排版节点的 role（登记写入时必须带上，见 bomBusiness.ts 文件头那个坑）*/
const NESTING_ROLE: BusinessRole = "nesting";

/** 带上 role 的 business 写入（浅合并 layout 一段）*/
function patchLayout(node: NodeModel, layout: BusinessData["layout"]): NodeModel {
    return withBusiness(node, { role: businessOf(node)?.role ?? NESTING_ROLE, layout });
}

/** 读全部登记（类别+规格名 → 快照）*/
export function writtenUtilsOf(node: NodeModel): Record<string, { util: number; at: number }> {
    return businessOf(node)?.layout?.utilWritten ?? {};
}

/** 读某一条登记（没有 = 用户没写过）*/
export function writtenUtilOf(node: NodeModel, category: string, name?: string): { util: number; at: number } | null {
    const entry = writtenUtilsOf(node)[utilWriteKeyOf(category, name)];
    return entry && Number(entry.util) > 0 ? entry : null;
}

/**
 * 写回结果：
 *   · ok=true  → node = 登记后的**新节点**（纯函数产出；调用方直接拿去 updateNode）
 *   · ok=false → reason = 给用户看的原因（不抛错，界面显示）
 * 为什么把 node 放进返回值：校验和写入必须一次完成 —— 分两步（先 probe 再写）
 *   会把"校验规则"暴露给调用方去二次编排，卡片里就会出现 if (util>=1) 这种重复判断。
 */
export type WriteResult = { ok: boolean; node?: NodeModel; reason?: string };

/**
 * 登记一条写回（用户点「写回利用率」）。
 *
 * 拦两种非法（与源码 solveUtilization 同口径）：
 *   · util <= 0 → 没有利用率可用（排版没出结果 / 算不出）
 *   · util >= 1 → 一维排版里意味着"已排长度超过原料总长"（零件比原料长），
 *                 那是数据异常，写进用料表会把用量算小 → 拦下并说明
 *   ⚠ 二维排版不会出现 >1（面积÷面积 ≤ 1）；>1 只可能来自一维的超长件。
 */
export function writeUtil(node: NodeModel, category: string, name: string | undefined, util: number): WriteResult {
    const cat = String(category ?? "").trim();
    const u = Number(util);
    if (!cat) return { ok: false, reason: "缺物料类别，无法登记写回" };
    if (!(u > 0)) return { ok: false, reason: "排版没算出利用率（先排一次样）" };
    if (u >= 1) return { ok: false, reason: `利用率 ${(u * 100).toFixed(2)}% ≥ 100%，说明有零件比原料还长（数据有误），先修尺寸再写回` };

    const layout = businessOf(node)?.layout ?? {};
    const key = utilWriteKeyOf(cat, name);
    const next = { ...(layout.utilWritten ?? {}), [key]: { util: u, at: Date.now() } };
    /* 显式带 role：节点第一次写 business 时没有 role 会被 businessOf 判成"非业务数据"
       （bomBusiness.ts 文件头记着这个坑 —— 请求发了、库也写了、界面毫无变化）*/
    const patched = patchLayout(node, { ...layout, utilWritten: next });
    /* 写完立即回读校验：登记读不到 = 内部异常（比如 role 缺失导致 businessOf 为 null）*/
    if (!writtenUtilOf(patched, cat, name)) {
        return { ok: false, reason: "登记未生效（节点业务数据异常）" };
    }
    return { ok: true, node: patched };
}

/** 撤销一条写回（用户点「撤销写回」）*/
export function revokeUtil(node: NodeModel, category: string, name?: string): NodeModel {
    const layout = businessOf(node)?.layout ?? {};
    const key = utilWriteKeyOf(category, name);
    if (!layout.utilWritten?.[key]) return node;          // 没登记过 → 同一引用（引擎据此跳过写入）
    const next = { ...layout.utilWritten };
    delete next[key];
    return patchLayout(node, { ...layout, utilWritten: next });
}

/**
 * 从一份排版结果算「当前利用率」（0~1；0 = 算不出）。
 * 转调 metrics 的唯一 owner —— 卡片与数据流读同一个算法。
 */
export function currentUtilOf(result: Parameters<typeof resultUtilizationDecimal>[0]): number {
    return resultUtilizationDecimal(result);
}

/**
 * 断线/清结果时把登记一起清掉（derivers/layout 调）。
 *
 * 为什么必须一起清：登记是"从这份排版结果写回的值"，
 *   结果都没了还留着登记 → 变换继续收到利用率 → 与"上游断开"的语义矛盾。
 */
export function clearAllWritten(node: NodeModel): NodeModel {
    const layout = businessOf(node)?.layout;
    if (!layout?.utilWritten || !Object.keys(layout.utilWritten).length) return node;
    return patchLayout(node, { ...layout, utilWritten: {} });
}
