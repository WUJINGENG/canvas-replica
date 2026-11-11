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
    /* ★ 2026-11-11 端口契约：源必须声明自己落在接收方的哪个入口，
       否则派生器按口筛时会认不出它（这正是端口契约的意义）。 */
    toPort: "rows",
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
    /*
     * ⚠ 这里**故意不带容器轮廓**（containers: []）：
     *   容器轮廓也算"有几何"（见 D6），带上它 D1/D2 就不再是"缺几何"的场景了。
     */
    const layoutNode = mkNode("infinite-canvas.nesting", {
        role: "nesting",
        layout: {
            params: { engine: "nestfab", binWidth: 1220 },
            containers: [],
            results: { 环保板材: { category: "环保板材", sheets: 2 } },
        },
    });

    /*
     * ★ 2026-11-11 第 4 步改了判据（旧规则 → 新规则）：
     *   旧：rows / parts / dxf **任一类还在**就不清（很宽，配线中间态也保留旧结果）
     *   新：数据口(rows) **和** 几何口(parts) 都在才保留，缺一样就清
     *   理由：用户口径「断线数据源就消失，同理本节点数据也消失」；
     *        而且旧规则不知道源来自哪个口，用料表接在 sheet 口也能冒充"行还在"。
     */
    const partsSource: FlowSource = {
        fromNodeId: "up2", fromPort: "", toPort: "parts", sourceKind: "parts", identity: "p1", payload: {},
    };

    /* 只有行、没有几何 → 二维排不出来 → 清（旧规则会错误地保留）*/
    const r1 = deriveNode(layoutNode, [rowsSource()], ctx as never);
    const lay1 = ((r1?.node?.params as never) as { business?: { layout?: { results: unknown } } })?.business?.layout;
    eq("D1 只有行、缺几何 → results 清空", lay1?.results, {});

    /* 只有几何、没有行 → 同样排不出来 → 清 */
    const r2 = deriveNode(layoutNode, [partsSource], ctx as never);
    const lay2 = ((r2?.node?.params as never) as { business?: { layout?: { results: unknown } } })?.business?.layout;
    eq("D2 只有几何、缺行 → results 清空", lay2?.results, {});

    /* ★ 数据口 + 几何口都在 → 结果有效，不动（返回同一引用）*/
    const r2b = deriveNode(layoutNode, [rowsSource(), partsSource], ctx as never);
    ok("D2b 行 + 几何都在 → 结果不动", r2b?.node === layoutNode);

    /* 都没有 → 清 results */
    const r3 = deriveNode(layoutNode, [], ctx as never);
    const lay = (r3?.node?.params as { business?: { layout?: { results: Record<string, unknown> } } })?.business?.layout;
    eq("D3 无上游 → results 清空", lay?.results, {});
    ok("D4 无上游 → 产生了新节点", r3?.node !== layoutNode);

    /*
     * D5 用料表接在 sheet 口**不能**冒充"行还在"（这正是旧规则漏掉的那种串味）。
     * sheet 口是一维的源，二维结果要看 rows 口。
     */
    const sheetSource: FlowSource = {
        fromNodeId: "up3", fromPort: "", toPort: "sheet", sourceKind: "rows", identity: "s1",
        payload: { rid: "s1", c: [] },
    };
    const r4 = deriveNode(layoutNode, [sheetSource, partsSource], ctx as never);
    const lay4 = ((r4?.node?.params as never) as { business?: { layout?: { results: unknown } } })?.business?.layout;
    eq("D5 用料表接 sheet 口 → 不算二维的行，results 清空", lay4?.results, {});

    /*
     * D6 ★ 二维的几何还可以来自**节点自己的容器轮廓**（layout.containers，
     *   用户手绘/导入的不规则皮张）—— 那条路不需要连几何口。
     *   只认端口的话，"核对表 + 容器"的画布每次派生都会被清空（真实回归）。
     */
    const withContainers = mkNode("infinite-canvas.nesting", {
        role: "nesting",
        layout: {
            params: { engine: "nestfab", binWidth: 1220 },
            containers: [{ points: [[0, 0], [100, 0], [100, 100]] }],
            results: { 环保板材: { category: "环保板材", sheets: 2 } },
        },
    });
    const r5 = deriveNode(withContainers, [rowsSource()], ctx as never);
    ok("D6 有行 + 容器轮廓（未连几何口）→ 结果不动", r5?.node === withContainers);

    /* D7 反向：既无几何口、也无容器 → 照样清 */
    const noGeo = mkNode("infinite-canvas.nesting", {
        role: "nesting",
        layout: {
            params: { engine: "nestfab", binWidth: 1220 },
            containers: [],
            results: { 环保板材: { category: "环保板材", sheets: 2 } },
        },
    });
    const r6 = deriveNode(noGeo, [rowsSource()], ctx as never);
    const lay6 = ((r6?.node?.params as never) as { business?: { layout?: { results: unknown } } })?.business?.layout;
    eq("D7 有行、但无几何且无容器 → results 清空", lay6?.results, {});

    /* D8 清 results 时**容器轮廓必须保留**（用户手绘的数据不是派生物）*/
    const r7 = deriveNode(withContainers, [], ctx as never);
    const lay7 = ((r7?.node?.params as never) as { business?: { layout?: { containers?: unknown[]; results: unknown } } })?.business?.layout;
    eq("D8 断线清结果时 containers 保留", lay7?.containers?.length, 1);
    eq("D8b 同时 results 被清空", lay7?.results, {});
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
