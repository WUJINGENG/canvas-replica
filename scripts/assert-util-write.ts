/**
 * assert-util-write.ts —— 利用率「手动写回登记」的断言
 *
 * 用户 2026-11-11 定稿：反写一律手动，不自动。
 * 覆盖：
 *   A 未写回 → producer 不产出（关键：自动行为已消失）
 *   B 写回一条 → 登记生效、producer 产出该条
 *   C 校验：util<=0 / >=1 / 类别空 → 拒绝，不登记
 *   D 逐规格：同类别不同原料规格分开登记
 *   E 撤销：删登记 → producer 不再产出
 *   F 断线清空：clearAllWritten 清登记、保留 params/containers
 *   G 幂等/引用：无变化返回同一节点（防每帧自激）
 *   H 端到端：登记 → producer → 变换合并 → 改利用率列
 */
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { writeUtil, revokeUtil, writtenUtilOf, writtenUtilsOf, clearAllWritten } from "@/app/editor/business/layout/utilWrite";
import { layoutUtilOpsOf, mergeLayoutUtils } from "@/app/editor/business/transform/transformLayoutUtil";
import { applyTransforms } from "@/app/editor/business/transform/transformModel";
import { collectInboundSources } from "@/app/editor/business/flow/source";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

const mkLayoutNode = (layout: unknown): NodeModel =>
    ({ id: "n-layout", nodeType: "infinite-canvas.nesting", params: { business: { role: "nesting", layout } } }) as never;

const producer = SOURCE_PRODUCERS.get("nesting")!;
const produce = (node: NodeModel) => producer(node, { nodes: [], connections: [], producers: SOURCE_PRODUCERS } as never);

/* ══════ A 未写回 → 不产出（自动行为已消失）══════ */
{
    const node = mkLayoutNode({ results: { 环保板材: { nestSummary: { utilization: 83 } } } });
    eq("A1 有结果但没写回 → 产出 0 条", produce(node).length, 0);
}

/* ══════ B 写回一条 → 登记 + 产出 ══════ */
{
    const base = mkLayoutNode({ results: { 环保板材: { nestSummary: { utilization: 83 } } } });
    const r = writeUtil(base, "环保板材", undefined, 0.83);
    ok("B1 写回 ok", r.ok === true, r.reason);
    ok("B2 返回新节点", !!r.node && r.node !== base);
    const entry = writtenUtilOf(r.node!, "环保板材");
    ok("B3 登记读得到", !!entry && Math.abs(entry.util - 0.83) < 1e-9, entry);
    const out = produce(r.node!);
    eq("B4 producer 产出 1 条", out.length, 1);
    const p = out[0]?.payload as { category: string; util: number; name?: string };
    eq("B5 类别正确", p.category, "环保板材");
    ok("B6 利用率正确", Math.abs(p.util - 0.83) < 1e-9);
    ok("B7 整类别写回不带 name", p.name === undefined);
}

/* ══════ C 校验拒绝 ══════ */
{
    const base = mkLayoutNode({});
    ok("C1 util=0 拒绝", writeUtil(base, "木方", "a", 0).ok === false);
    ok("C2 util<0 拒绝", writeUtil(base, "木方", "a", -0.1).ok === false);
    ok("C3 util>=1 拒绝（超长件异常）", writeUtil(base, "木方", "a", 1).ok === false);
    ok("C4 util>1 拒绝", writeUtil(base, "木方", "a", 1.5).ok === false);
    ok("C5 类别空 拒绝", writeUtil(base, "", "a", 0.5).ok === false);
    /* 拒绝时不登记 */
    eq("C6 全拒绝后登记为空", Object.keys(writtenUtilsOf(base)).length, 0);
}

/* ══════ D 逐规格分开登记 ══════ */
{
    let node = mkLayoutNode({});
    node = writeUtil(node, "木方", "2000*17*27", 0.62).node!;
    node = writeUtil(node, "木方", "2500*20*30", 0.55).node!;
    eq("D1 两条不同规格都登记", Object.keys(writtenUtilsOf(node)).length, 2);
    const out = produce(node);
    eq("D2 producer 产出 2 条", out.length, 2);
    const names = (out as Array<{ payload: { name?: string } }>).map((s) => s.payload.name).sort();
    eq("D3 两条各带自己的规格名", names, ["2000*17*27", "2500*20*30"]);
}

/* ══════ E 撤销 ══════ */
{
    let node = writeUtil(mkLayoutNode({}), "环保板材", undefined, 0.83).node!;
    eq("E1 撤销前有 1 条", produce(node).length, 1);
    node = revokeUtil(node, "环保板材");
    eq("E2 撤销后 0 条", produce(node).length, 0);
    /* 撤销不存在的 → 同一引用 */
    const again = revokeUtil(node, "环保板材");
    ok("E3 重复撤销返回同一节点", again === node);
}

/* ══════ F 断线清空 ══════ */
{
    let node = mkLayoutNode({
        params: { engine: "nestfab", binWidth: 1220 },
        containers: [{ points: [[0, 0]] }],
        results: { 环保板材: { sheets: 2 } },
    });
    node = writeUtil(node, "环保板材", undefined, 0.83).node!;
    eq("F1 清空前有登记", Object.keys(writtenUtilsOf(node)).length, 1);
    const cleared = clearAllWritten(node);
    eq("F2 清空后登记为空", Object.keys(writtenUtilsOf(cleared)).length, 0);
    const lay = (cleared.params as { business: { layout: Record<string, unknown> } }).business.layout;
    ok("F3 params 保留", !!lay.params, lay);
    eq("F4 containers 保留", (lay.containers as unknown[]).length, 1);
    /* 本来就没登记 → 返回同一引用（引擎据此跳过写入，防每帧自激）*/
    const noWrite = mkLayoutNode({ params: { engine: "sparrow" }, results: { 木方: { sheets: 1 } } });
    ok("F5 无登记时返回同一引用", clearAllWritten(noWrite) === noWrite);
}

/* ══════ G 幂等/引用 ══════ */
{
    const node = mkLayoutNode({});
    /* 空登记节点 clearAllWritten 返回同一引用（防每帧写节点自激）*/
    ok("G1 空登记 → 同一引用", clearAllWritten(node) === node);
}

/* ══════ H 端到端：登记 → producer → 合并 → 改利用率列 ══════ */
{
    const HEAD = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
    const mk = (c: string[]) => { const o = c.slice(); while (o.length < 12) o.push(""); return o; };
    const table = [
        HEAD,
        mk(["环保板材", "9MM", "侧板", "95*66", "1", "", "", "", "0.92", "10"]),
        mk(["木方", "2000*17*27", "框架", "83*2*4", "1", "", "", "", "1", "5"]),
    ];

    /* 写回两类（一个整类别、一个逐规格）*/
    let node = mkLayoutNode({});
    node = writeUtil(node, "环保板材", undefined, 0.5).node!;
    node = writeUtil(node, "木方", "2000*17*27", 0.4).node!;

    /* producer → 合并 → 执行 */
    const sources = produce(node);
    const ops = mergeLayoutUtils([], layoutUtilOpsOf(sources));
    const out = applyTransforms(table, ops);
    const eco = out.find((r) => r[0] === "环保板材");
    const wood = out.find((r) => r[0] === "木方");
    eq("H1 环保板材利用率改成 0.5", eco?.[8], "0.5");
    eq("H2 木方利用率改成 0.4", wood?.[8], "0.4");
}

console.log(`\n[手动写回] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
