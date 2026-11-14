/**
 * flow/derivers/layout.ts —— 排版节点：上游断开 → 排版结果清空
 *
 * ══════════ 与 BOM 同一条规则（用户 2026-11-11 定稿）══════════
 *   「统一两个节点都一样，删除，如果需要用户再连」
 *
 *   大原则（flow/derive.ts:15-16）：断线 = sources 少一项 → 重算 → 自然消失。
 *
 * ══════════ ★ 2026-11-11 第 4 步：判据按**端口**，不再"任一类还在就不清" ══════════
 *   旧判据是"rows / parts / dxf 任一类还在就不动结果"。它有两个毛病：
 *     ① 它不知道源来自哪个口 —— 用料表连在 sheet 口上，也会被当成"行还在"，
 *        于是核对表断开了、二维结果却留着；
 *     ② 与用户口径相悖：「断线数据源就消失，同理本节点数据也消失」。
 *
 *   新判据（二维结果 = 数据口 + 几何口都要有）：
 *     rows  口 有行  AND  parts 口 有几何（dxf 或 contour）→ 结果有效，不动
 *     否则 → 清 results
 *
 *   ⚠ 一维没有需要清的持久数据：一维方案是**现算**的（layout/useWood1D 每次渲染算一遍），
 *     断线后它自然变空；给变换的利用率也是 producer 现场产出，断线即没有。
 *     所以这里只管二维的 results —— 不是漏了一维，是一维本来就没有可残留的东西。
 *
 * ══════════ 清什么、不清什么 ══════════
 *   清：results（每个物料类别的排样结果）—— 它是「行 + 几何」的派生物
 *   不清：params（用户设的排样参数）
 *         wood（一维的套数/刀口，同 params 性质 = 用户参数）
 *         containers（用户手绘/导入的容器轮廓，属于本节点自己的输入数据）
 *
 *   ⚠ containers 必须留：它是不规则皮张轮廓，不是上游派生的。
 *     清掉等于把用户画的东西删了 —— 那是"删数据"，不是"撤派生"。
 *
 * ══════════ 为什么不自动重排 ══════════
 *   排样可能跑 30~60 秒，必须由用户显式点「开始排样」。
 *   本 derive 只保证"不残留旧结果"，不发起排样。
 */
import { businessOf, withBusiness } from "../../types";
import { LAYOUT_ROW_PORTS, sourcesOfPort, sourcesOfPorts } from "../source";
import { registerDeriver } from "../derive";

registerDeriver("nesting", (node, sources) => {
    /*
     * 按**端口**判（唯一判定处 sourcesOfPort）：二维的两类输入在两个不同的口上。
     *   rows  口 ← 核对表（行数据）
     *   parts 口 ← DXF / 轮廓（几何）
     *
     * ⚠ 用引擎传进来的 `sources` 快照筛，**不**拿 ctx 回头重扫连线 ——
     *   重扫会让"哪些源存在"出现第二份事实（引擎那份 + 自己那份），还可能不同步。
     */
    /*
     * 行数据按「排样数据」口取（rows + 旧 sheet 合并，见 source.ts:LAYOUT_ROW_PORTS）。
     * 2026-11-14：两种表本来就是同一套 12 列行，连线落在哪个口都该有数据 ——
     * 一维/二维由**类别**路由，不由端口路由。
     */
    const rowSources = sourcesOfPorts(sources, LAYOUT_ROW_PORTS);
    const geoSources = sourcesOfPort(sources, "parts");

    const hasData = rowSources.some((s) => s.sourceKind === "rows");
    /*
     * ★ 几何有两个来源，缺一不可地只看端口会误清（2026-11-11 自查修）：
     *   ① parts 口 —— DXF / 轮廓节点连进来
     *   ② **节点自己的容器轮廓**（layout.containers，用户手绘/导入的不规则皮张）
     *      这条路不需要连几何口：二维可以只用「核对表行 + 容器」跑出结果。
     *   只认端口的话，"接了核对表 + 画了容器"的画布每次派生都会被清空。
     */
    const hasContainers = (businessOf(node)?.layout?.containers?.length ?? 0) > 0;
    const hasGeo = hasContainers || geoSources.some((s) => s.sourceKind === "dxf" || s.sourceKind === "parts");

    /* 两样都在 → 结果仍有效，不动（返回同一引用，引擎据此跳过写入）*/
    if (hasData && hasGeo) return { node };

    /*
     * 只清 results（派生物）。本来就没有结果 → 返回同一引用，防每帧自激。
     *
     * 走 withBusiness 唯一写入口（手拼 params.business 会绕过旧键清理）；
     * role 显式兜 "nesting"：老节点若没有 role，businessOf 恒返回 null，
     * 不补上这次写入照样读不出来（bomBusiness.ts 文件头记着这个坑）。
     */
    const layout = businessOf(node)?.layout;
    if (!layout?.results || !Object.keys(layout.results).length) return { node };

    return {
        node: withBusiness(node, {
            role: businessOf(node)?.role ?? "nesting",
            layout: { ...layout, results: {} },
        }),
    };
});
