/**
 * assert-agent-layout.ts —— P2b：排版写入口重构 + 画布 Agent 排版操作 断言
 *
 *   A layoutWrites 规则（逐条对照原 layoutNode 写法）：
 *       排除桶 / 改行勾选 / 几何选择 → 删该桶 results；改参数 / 恢复默认 / 单件朝向 / 料种 → 不删结果
 *   B 卡片已改为调用 layoutWrites（源码契约：layoutNode 里不再自己拼 layout 写法）
 *   C Agent 排版操作：参数白名单与取值校验 / 时档按引擎 / 排除与恢复 / 行勾选 / 不存在的桶 / 只读
 *   D Agent 不开放 开始排版、单件朝向、容器导入
 *
 * 运行：npm run check:agentlayout
 */
import { readFileSync } from "node:fs";
import {
    withBucketExcluded, withRowSelection, withGeometryPick, withPartOverride,
    withBucketParams, withBucketParamsReset, withMaterialKind, withContainers,
} from "@/app/editor/business/layout/layoutWrites";
import { NODE_OP_TOOLS, NODE_OPERATIONS } from "@/app/editor/agent/tools/nodeOps";
import { businessOf } from "@/app/editor/business/types";
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });
const run = async (name: string, fn: () => Promise<void> | void) => {
    try { await fn(); } catch (e) { fail += 1; console.log(`  ✗ ${name} 抛错：${(e as Error).message}`); }
};

const NEST = (layout: Record<string, unknown>): NodeModel =>
    ({ id: "n1", kind: "plugin", nodeType: BUSINESS_NODE_TYPES.nesting, title: "排版", x: 0, y: 0, w: 1, h: 1, visualH: 1, params: { business: { role: "nesting", layout } } }) as unknown as NodeModel;
const R = { sheets: 1, at: 1, placements: [], elapsedMs: 0, stripWidth: 0, mode: "sheets", category: "x" };
const base = () => NEST({ results: { A: R, B: R }, paramsByBucket: { A: { spacing: 3 } } });
const L = (n: NodeModel) => businessOf(n)!.layout!;

await (async () => {
    /* ══════ A layoutWrites 规则 ══════ */
    await run("A", () => {
        const a1 = withBucketExcluded(base(), "A", ["A"]);
        eq("A1 排除桶 → 删该桶结果、留别的桶", Object.keys(L(a1).results ?? {}), ["B"]);
        eq("A2 排除名单写入", L(a1).excludedBuckets, ["A"]);
        const a2 = withBucketExcluded(base(), "A", []);
        eq("A3 恢复桶不删结果", Object.keys(L(a2).results ?? {}), ["A", "B"]);
        eq("A4 改行勾选 → 删该桶结果", Object.keys(L(withRowSelection(base(), "A", { A: ["r1"] })).results ?? {}), ["B"]);
        eq("A5 几何选择 → 删该桶结果", Object.keys(L(withGeometryPick(base(), "B", "p1", "contour:c1")).results ?? {}), ["A"]);
        eq("A6 几何选择写入", L(withGeometryPick(base(), "B", "p1", "contour:c1")).geometryPick, { p1: "contour:c1" });
        const a7 = withBucketParams(base(), "A", { margin: 10 });
        eq("A7 改参数 → 不删结果", Object.keys(L(a7).results ?? {}), ["A", "B"]);
        eq("A8 改参数只合并手改字段", L(a7).paramsByBucket, { A: { spacing: 3, margin: 10 } });
        eq("A9 恢复默认删掉该桶手改", L(withBucketParamsReset(a7, "A")).paramsByBucket, {});
        const a10 = withPartOverride(base(), "p1", { rotations: "none" });
        eq("A10 单件朝向写入、不删结果", [L(a10).partOverrides, Object.keys(L(a10).results ?? {}).length], [{ p1: { rotations: "none" } }, 2]);
        eq("A11 回到跟卡片 → 删键", L(withPartOverride(a10, "p1", { rotations: undefined })).partOverrides, {});
        eq("A12 料种指定 / 取消", [L(withMaterialKind(base(), "人造革", "hide" as never)).materialKinds, L(withMaterialKind(withMaterialKind(base(), "人造革", "hide" as never), "人造革", "")).materialKinds], [{ 人造革: "hide" }, {}]);
        eq("A13 容器写入", L(withContainers(base(), [{ id: "k" } as never])).containers, [{ id: "k" }]);
        ok("A14 纯函数：不改入参", JSON.stringify(L(base())) === JSON.stringify(L((() => { const b = base(); withBucketExcluded(b, "A", ["A"]); return b; })())));
        ok("A15 role 保留（无 role 读不到业务数据）", businessOf(withBucketParams(base(), "A", { sets: 2 }))?.role === "nesting");
    });

    /* ══════ B 卡片调用 layoutWrites ══════ */
    await run("B", () => {
        const src = readFileSync("src/app/editor/business/nodes/layoutNode.tsx", "utf8");
        for (const fn of ["withBucketExcluded", "withRowSelection", "withGeometryPick", "withPartOverride", "withBucketParams", "withBucketParamsReset", "withMaterialKind", "withContainers"]) {
            ok(`B ${fn} 被卡片调用`, new RegExp(`doc\\.updateNode\\(node\\.id, \\(n\\) => ${fn}\\(`).test(src));
        }
        ok("B 卡片不再自己拼 paramsByBucket / excludedBuckets 写法", !/paramsByBucket: byBucket|excludedBuckets: nextExcluded, results/.test(src));
    });

    /* ══════ C Agent 排版操作（不接上游：只测参数校验 / 拒绝路径 / 源码契约）══════ */
    await run("C", async () => {
        ok("C1 排版卡有能力清单", (NODE_OPERATIONS.nesting ?? []).map((o) => o.id).join(",").startsWith("list_buckets,set_params,reset_params,set_bucket_enabled,set_rows"));
        const op = NODE_OP_TOOLS[0];
        let nodes: NodeModel[] = [base()];
        const ctx = (canEdit = true) => ({
            getNodes: () => nodes, getConnections: () => [] as never, getSelection: () => [] as string[], canEdit,
            patchNodes: (fn: (p: NodeModel[]) => NodeModel[]) => { nodes = fn(nodes); },
        });
        const r = await op.run({ nodeId: "n1", operationId: "list_buckets" }, ctx());
        ok("C2 没接上游 → 0 个桶（不报错）", r.ok && Array.isArray((r.details as { buckets: unknown[] }).buckets));
        let msg = "";
        try { await op.run({ nodeId: "n1", operationId: "set_params", input: { bucket: "海绵", params: { margin: 10 } } }, ctx()); } catch (e) { msg = (e as Error).message; }
        ok("C3 不存在的桶 → 报错并列出可选", /没有这个桶|请指定 bucket/.test(msg), msg);
        const ro = await op.run({ nodeId: "n1", operationId: "set_params", input: { bucket: "A", params: { margin: 10 } } }, ctx(false));
        ok("C4 只读画布拒绝", !ro.ok && /只读/.test(ro.message));
        ok("C5 只读画布可读", (await op.run({ nodeId: "n1", operationId: "list_buckets" }, ctx(false))).ok);
    });

    /* ══════ D 源码契约 ══════ */
    await run("D", () => {
        const no = readFileSync("src/app/editor/agent/tools/nodeOps.ts", "utf8");
        ok("D1 读桶与卡片同口（layoutModelOf + bucketParamsOf + resultFreshnessOf）", /layoutModelOf\(ctx\.getNodes\(\)/.test(no) && /bucketParamsOf\(data, g\)/.test(no) && /resultFreshnessOf\(r,/.test(no));
        ok("D2 写只走 layoutWrites", /withBucketParams\(x, key, patch\)/.test(no) && /withBucketExcluded\(x, key,/.test(no) && /withRowSelection\(x, key,/.test(no) && /withBucketParamsReset\(x, key\)/.test(no));
        ok("D3 参数白名单（只收已知字段与合法枚举）", /const PARAM_RULES/.test(no) && /v === "sparrow" \|\| v === "nestfab"/.test(no));
        ok("D4 时档按引擎记（两种引擎各一套）", /timePresetByEngine = \{ \.\.\.cur\.timePresetByEngine, \[engine\]/.test(no));
        /* 单件朝向 / 几何选择 2026-12-16 已开放（见 check:agentcardops）；开始排版在 run.ts；容器导入仍不开放 */
        ok("D5 nodeOps 里不开始排版、不导入容器", !/startNesting|withContainers/.test(no));
        ok("D6 不直接写 results", !/results:\s*\{/.test(no));
    });
})();

console.log(`\n[画布 Agent 排版] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
