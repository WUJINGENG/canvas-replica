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
 *       utilWritten（利用率写回登记）—— 登记的值来自这份结果，
 *         结果都没了还留着登记 → 变换继续收到利用率 → 与"上游断开"的语义矛盾。
 *         ★ 2026-11-11 反写改手动后新增：登记也随结果一起清（走 utilWrite.clearAllWritten 唯一口）。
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
import { businessOf, withBusiness } from "../../types";
import { clearAllWritten } from "../../layout/utilWrite";
import { registerDeriver } from "../derive";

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

    /*
     * 清 results + utilWritten，全部走 utilWrite / withBusiness 的现成口：
     *   ① results 清空 —— 登记清掉（clearAllWritten）
     *   两者都本来为空 → 返回同一引用，引擎据此跳过写入（derive 契约，防每帧自激）。
     */
    const layout = businessOf(node)?.layout;
    const emptyResults = !layout?.results || !Object.keys(layout.results).length;
    const emptyWritten = !layout?.utilWritten || !Object.keys(layout.utilWritten).length;
    if (emptyResults && emptyWritten) return { node };

    /* 先清登记（内部带 role，不会踩 businessOf 的 role 铁律）*/
    let next = clearAllWritten(node);
    if (!emptyResults) {
        /* 再清 results —— 走 withBusiness 唯一写入口，
           不再像旧版那样手拼 params.business（那会绕过旧键清理）；
           role 显式兜 "nesting"：老节点 business 里若没有 role，businessOf 一直返回 null，
           不补上这次写入照样读不出来（bomBusiness.ts 文件头记着这个坑）。*/
        const cur = businessOf(next)?.layout ?? {};
        next = withBusiness(next, { role: businessOf(next)?.role ?? "nesting", layout: { ...cur, results: {} } });
    }
    return { node: next === node ? node : next };
});
