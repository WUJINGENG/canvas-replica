/**
 * flow/derivers/layout.ts —— 排版节点：上游断开 → 排版结果清空
 *
 * ══════════ 与 BOM 同一条规则（用户 2026-11-11 定稿）══════════
 *   「统一两个节点都一样，删除，如果需要用户再连」
 *
 *   大原则（flow/derive.ts:15-16）：断线 = sources 少一项 → 重算 → 自然消失。
 *   排版以前没有 derive → 引擎不认识它是"收数据的节点"
 *   → 剪掉线以后 business.layout.results 还在，画布上还画着上次的排样图。
 *
 * ══════════ 清什么、不清什么 ══════════
 *   清：results（每个物料类别的排样结果）—— 它是「行 + 几何」的派生物
 *   不清：params（引擎/容器/板宽板长…是用户的**参数**，与上游无关）
 *         containers（用户手绘的容器轮廓，属于本节点自己的输入数据）
 *
 *   ⚠ containers 必须留：它是用户导入/手画的不规则皮张轮廓，不是上游派生的。
 *     清掉等于把用户画的东西删了 —— 那是"删数据"，不是"撤派生"。
 *
 * ══════════ 为什么不自动重排 ══════════
 *   排样可能跑 30~60 秒，必须由用户显式点「开始排样」。
 *   本 derive 只保证"不残留旧结果"，不发起排样。
 */
import { businessOf } from "../../types";
import { registerDeriver } from "../derive";

/** 结果是否已经空了（避免每帧写节点 → 自激）*/
function hasNoResults(layout: { results?: Record<string, unknown> } | undefined): boolean {
    if (!layout?.results) return true;
    return Object.keys(layout.results).length === 0;
}

registerDeriver("nesting", (node, sources) => {
    /*
     * 排版的输入有两类：
     *   · rows   —— 核对表带来的行（材料/尺寸/数量）
     *   · parts  —— 几何（DXF 裁片 / 轮廓点集）
     * 只要有**任意一类**还在，就说明上游还连着 → 不动结果
     *（只连了行、或只连了几何的中间状态都不该清，用户可能正在配线）。
     */
    if (sources.some((s) => s.sourceKind === "rows" || s.sourceKind === "parts" || s.sourceKind === "dxf")) {
        return { node };
    }

    const layout = businessOf(node)?.layout;
    if (hasNoResults(layout)) return { node };

    /* 只清 results；params / containers 原样保留（理由见文件头）*/
    return {
        node: {
            ...node,
            params: {
                ...((node.params ?? {}) as Record<string, unknown>),
                business: {
                    ...((node.params?.business ?? {}) as Record<string, unknown>),
                    role: "nesting",
                    layout: { ...(layout ?? {}), results: {} },
                },
            },
        },
    };
});
