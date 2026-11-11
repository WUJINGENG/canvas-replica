/**
 * flow/derivers/bom.ts —— BOM 节点：上游断开 → 核算结果清空
 *
 * ══════════ 为什么需要它（用户 2026-11-11 指出）══════════
 *   大原则（flow/derive.ts:15-16 / engine.ts:15-16）：
 *     「断线 = sources 少一项 → 重算 → 该消失的自然消失」，
 *     引擎**不写**"断线清什么"的逻辑，全靠各节点的 derive 收敛。
 *
 *   但 BOM 从来没有 derive → 引擎根本不认识它是"收数据的节点"
 *   → 剪掉线以后 business.bom 里那份核算结果还在，卡片照样显示旧数字。
 *   这不是"BOM 特例"，而是它缺了本来就该有的那一环。
 *
 * ══════════ 清什么、不清什么 ══════════
 *   清：核算结果（items / anomalies / errors / stats / at）—— 它们是上游数据的派生物
 *   不清：scheme（A/B 是用户的选择，属于**参数**，与上游无关）
 *
 *   判断依据照抄用户口径（2026-11-11）：
 *     「统一两个节点都一样，删除，如果需要用户再连」
 *     → 断线即清空，重连后由用户自己点「核算」（不自动重跑：那是一次后端请求）
 *
 * ══════════ 为什么不自动重算 ══════════
 *   重连后本 derive 只负责"不残留旧数据"，不负责发起核算：
 *   · 核算是一次显式用户动作（点按钮），与"连线变化"不是同一件事
 *   · 自动跑会在用户只是调整连线时反复请求后端
 */
import { businessOf } from "../../types";
import { withBom } from "../../bom/bomBusiness";
import type { BusinessBom } from "../../types";
import { sourcesOfPort } from "../source";
import { registerDeriver } from "../derive";

/** 空结果（at=0 = 从没算过；保留 scheme 偏好）*/
function clearedBom(prev: BusinessBom | undefined): BusinessBom {
    return {
        scheme: prev?.scheme === "A" ? "A" : "B",
        at: 0,
        sourceCount: 0,
        items: [],
        anomalies: [],
        errors: [],
        stats: [],
    };
}

/** 结果是否已经是空的（避免每帧写节点 → 自激）*/
function isEmptyResult(bom: BusinessBom | undefined): boolean {
    if (!bom) return true;
    return bom.at === 0 && bom.items.length === 0 && bom.anomalies.length === 0 && bom.errors.length === 0;
}

registerDeriver("bom", (node, sources) => {
    /*
     * 上游「数据」口还有行 → 不动（结果是否过期由卡片自己的按钮决定，不在这里猜）。
     * ★ 2026-11-11 第 4 步：按**端口**判，与排版派生器同口径 ——
     *   不是"任意来源里有行就算数"，而是"接在数据口上的行才算数"。
     */
    if (sourcesOfPort(sources, "rows").some((s) => s.sourceKind === "rows")) return { node };

    const bom = businessOf(node)?.bom;
    /* 已经是空的 → 返回同一引用，引擎据此跳过写入（derive 契约） */
    if (isEmptyResult(bom)) return { node };

    return { node: withBom(node, { bom: clearedBom(bom) }) };
});
