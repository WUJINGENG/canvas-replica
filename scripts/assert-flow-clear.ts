/**
 * assert-flow-clear.ts —— 「断线即清空」的断言（排版 / BOM）
 *
 * 用户口径 2026-11-11：「统一两个节点都一样，删除，如果需要用户再连」
 *
 * 验证点：
 *   A 注册（两个 deriver 都被 flow/index 引入）
 *   B BOM：上游有行 → 不动；上游没行 → 清空结果；已清空 → 返回同一引用
 *   C BOM：scheme（用户选择）不被清
 *   D 排版：上游有行/几何 → 不动；都没有 → 清 results
 *   E 排版：params / containers（用户自己的参数与手画轮廓）不被清
 */
import { readFileSync } from "node:fs";
/* ⚠ 必须先 import flow 入口：所有 deriver 都是"import 时自注册"（flow/index.ts 是接线点），
   只 import derive.ts 拿到的是一张空注册表（实测全 12 条失败）。*/
import "@/app/editor/business/flow/index";
import { hasDeriver, deriveNode } from "@/app/editor/business/flow/derive";
import type { FlowSource } from "@/app/editor/business/flow/source";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

/* ══════ A 注册 ══════ */
{
    const idx = readFileSync("src/app/editor/business/flow/index.ts", "utf8");
    ok("A1 index 引入 layout deriver", /import "\.\/derivers\/layout"/.test(idx));
    ok("A2 index 引入 bom deriver", /import "\.\/derivers\/bom"/.test(idx));
}

/* 造节点 */
const mkNode = (nodeType: string, business: unknown): NodeModel =>
    ({ id: "n1", nodeType, params: { business } }) as never;

const rowsSource = (): FlowSource => ({
    fromNodeId: "up",
    fromPort: "",
    sourceKind: "rows",
    identity: "r1",
    payload: { rid: "r1", c: [] },
});

const ctx = { nodes: [] as never, connections: [] as never };

/* ══════ B BOM ══════ */
{
    /* 有结果 + 有上游 → 不动 */
    const withResult = mkNode("infinite-canvas.bom", {
        role: "bom",
        bom: { scheme: "A", at: 123, sourceCount: 40, items: [{ index: 1 }], anomalies: [], errors: [], stats: [] },
    });
    const r1 = deriveNode(withResult, [rowsSource()], ctx as never);
    ok("B1 有上游 → 结果不动", r1?.node === withResult);

    /* 有结果 + 没上游 → 清空 */
    const r2 = deriveNode(withResult, [], ctx as never);
    const bom2 = (r2?.node?.params as { business?: { bom?: { at: number; items: unknown[] } } })?.business?.bom;
    eq("B2 无上游 → at 归零", bom2?.at, 0);
    eq("B3 无上游 → items 清空", bom2?.items, []);
    ok("B4 无上游 → 产生了新节点", r2?.node !== withResult);

    /* 已经空了 → 返回同一引用（避免每帧写节点自激）*/
    const alreadyEmpty = mkNode("infinite-canvas.bom", {
        role: "bom",
        bom: { scheme: "A", at: 0, sourceCount: 0, items: [], anomalies: [], errors: [], stats: [] },
    });
    const r3 = deriveNode(alreadyEmpty, [], ctx as never);
    ok("B5 已清空 → 同一引用（不自激）", r3?.node === alreadyEmpty);
}

/* ══════ C BOM：scheme 不被清 ══════ */
{
    const n = mkNode("infinite-canvas.bom", {
        role: "bom",
        bom: { scheme: "A", at: 9, sourceCount: 1, items: [{}], anomalies: [], errors: [], stats: [] },
    });
    const r = deriveNode(n, [], ctx as never);
    const bom = (r?.node?.params as { business?: { bom?: { scheme: string } } })?.business?.bom;
    eq("C1 清空后保留 scheme=A", bom?.scheme, "A");
}

/* ══════ D 排版 ══════ */
{
    const layoutNode = mkNode("infinite-canvas.nesting", {
        role: "nesting",
        layout: {
            params: { engine: "nestfab", binWidth: 1220 },
            containers: [{ points: [[0, 0]] }],
            results: { 环保板材: { category: "环保板材", sheets: 2 } },
        },
    });

    /* 有行 → 不动 */
    const r1 = deriveNode(layoutNode, [rowsSource()], ctx as never);
    ok("D1 有行数据 → 结果不动", r1?.node === layoutNode);

    /* 有几何（parts）→ 也不动 */
    const partsSource: FlowSource = { fromNodeId: "up", fromPort: "", sourceKind: "parts", identity: "p1", payload: {} };
    const r2 = deriveNode(layoutNode, [partsSource], ctx as never);
    ok("D2 有几何 → 结果不动", r2?.node === layoutNode);

    /* 都没有 → 清 results */
    const r3 = deriveNode(layoutNode, [], ctx as never);
    const lay = (r3?.node?.params as { business?: { layout?: { results: Record<string, unknown> } } })?.business?.layout;
    eq("D3 无上游 → results 清空", lay?.results, {});
    ok("D4 无上游 → 产生了新节点", r3?.node !== layoutNode);
}

/* ══════ E 排版：params / containers 不被清 ══════ */
{
    const layoutNode = mkNode("infinite-canvas.nesting", {
        role: "nesting",
        layout: {
            params: { engine: "nestfab", binWidth: 1220 },
            containers: [{ points: [[0, 0]] }],
            results: { 环保板材: { category: "环保板材" } },
        },
    });
    const r = deriveNode(layoutNode, [], ctx as never);
    const lay = (r?.node?.params as {
        business?: { layout?: { params?: { engine?: string }; containers?: unknown[]; results?: unknown } };
    })?.business?.layout;
    eq("E1 params 保留", lay?.params?.engine, "nestfab");
    eq("E2 containers（用户手画）保留", (lay?.containers ?? []).length, 1);
    eq("E3 results 已清", Object.keys(lay?.results ?? {}).length, 0);
}

/* ══════ F 两个节点都注册了 deriver ══════ */
{
    ok("F1 bom 有 deriver", hasDeriver(mkNode("infinite-canvas.bom", {})));
    ok("F2 nesting 有 deriver", hasDeriver(mkNode("infinite-canvas.nesting", {})));
}

console.log(`\n[断线清除] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
