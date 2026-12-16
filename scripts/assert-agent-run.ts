/**
 * assert-agent-run.ts —— 画布 Agent P3（运行类）断言
 *
 *   A 排版：start 走 StageAgentApi.startNesting（不等结果）/ 桶匹配 / 没有桶 / stop 模式 / status 只读
 *   B 核算 / 提取：高风险先确认；模型自写确认无效（编排层剥掉）；没上游 / 不是这种卡 → 明确拒绝
 *   C 源码契约：核算与 BomNode.run 同口径（table1Of + inputKey + withBom）；提取与 contourNode 同口径；
 *              排版走 layoutService.enqueue / cancel；工具已注册；只读画布没有运行工具
 *
 * 运行：npm run check:agentrun
 */
import { readFileSync } from "node:fs";
import { RUN_TOOLS } from "@/app/editor/agent/tools/run";
import { CONFIRM_ARG, CONFIRM_TOKEN } from "@/app/editor/agent/tools/canvas";
import { runAgentTurn, ALL_TOOLS } from "@/app/editor/agent/orchestrator";
import { toolsFor } from "@/app/editor/agent/tools/registry";
import type { StageAgentApi } from "@/app/editor/agent/stageApi";
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const run = async (name: string, fn: () => Promise<void> | void) => {
    try { await fn(); } catch (e) { fail += 1; console.log(`  ✗ ${name} 抛错：${(e as Error).message}`); }
};
const card = (id: string, nodeType: string, title: string, biz: Record<string, unknown>): NodeModel =>
    ({ id, kind: "plugin", nodeType, title, x: 0, y: 0, w: 1, h: 1, visualH: 1, params: { business: biz } }) as unknown as NodeModel;
const NODES = [
    card("nest1", BUSINESS_NODE_TYPES.nesting, "排版", { role: "nesting", layout: {} }),
    card("bom1", "infinite-canvas.bom", "BOM", { role: "bom" }),
    card("ct1", BUSINESS_NODE_TYPES.contour, "轮廓", { role: "contour", contour: { frames: [] } }),
];
const calls: { fn: string; args: unknown[] }[] = [];
const stage = {
    startNesting: (id: string, keys: readonly string[]) => { calls.push({ fn: "startNesting", args: [id, keys] }); return { ok: true, message: "已入队", added: keys.length, skipped: 0 }; },
    stopNesting: (id: string, k: string, m: string) => { calls.push({ fn: "stopNesting", args: [id, k, m] }); return { ok: true, message: "已停" }; },
    nestingStatus: () => null,
} as unknown as StageAgentApi;
const ctx = (canEdit = true) => ({
    getNodes: () => NODES, getConnections: () => [] as never, getSelection: () => [] as string[], canEdit, stage,
    patchNodes: () => { calls.push({ fn: "patchNodes", args: [] }); },
});
const tool = (n: string) => RUN_TOOLS.find((t) => t.name === n)!;

await (async () => {
    /* ══════ A 排版 ══════ */
    await run("A", async () => {
        const r = await tool("canvas_start_nesting").run({ nodeId: "nest1" }, ctx());
        ok("A1 没有可排的桶 → 明确拒绝（不入队）", !r.ok && /没有可排的桶/.test(r.message) && !calls.some((c) => c.fn === "startNesting"), r);
        let msg = "";
        try { await tool("canvas_start_nesting").run({ nodeId: "nest1", buckets: ["海绵"] }, ctx()); } catch (e) { msg = (e as Error).message; }
        ok("A2 指定不存在的桶 → 报错并列出可选", /没有这些桶/.test(msg));
        msg = "";
        try { await tool("canvas_start_nesting").run({ nodeId: "bom1" }, ctx()); } catch (e) { msg = (e as Error).message; }
        ok("A3 不是排版卡 → 拒绝", /不是排版卡/.test(msg));
        const s = await tool("canvas_nesting_status").run({ nodeId: "nest1" }, ctx(false));
        ok("A4 进度查询只读画布可用", s.ok);
        ok("A5 进度查询是只读工具", tool("canvas_nesting_status").readOnly);
    });

    /* ══════ B 核算 / 提取 ══════ */
    await run("B", async () => {
        const r = await tool("canvas_run_costing").run({ nodeId: "bom1" }, ctx());
        ok("B1 BOM 没上游 → 拒绝（不发请求、不确认）", !r.ok && /还没有上游数据/.test(r.message));
        let msg = "";
        try { await tool("canvas_run_costing").run({ nodeId: "nest1" }, ctx()); } catch (e) { msg = (e as Error).message; }
        ok("B2 不是 BOM 卡 → 拒绝", /不是BOM 卡|不是 BOM 卡/.test(msg), msg);

        let confirm = false;
        try { await tool("canvas_extract_contours").run({ nodeId: "ct1" }, ctx()); } catch (e) { confirm = (e as { code?: string }).code === "CANVAS_RISK_CONFIRM"; }
        ok("B3 提取轮廓先要确认", confirm);
        ok("B4 未确认没写画布", !calls.some((c) => c.fn === "patchNodes"));

        const out = await runAgentTurn(
            async () => ({ content: "", toolCalls: [{ id: "x", name: "canvas_extract_contours", arguments: JSON.stringify({ nodeId: "ct1", [CONFIRM_ARG]: CONFIRM_TOKEN }) }] }),
            { request: "重新提取", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: ctx() },
        );
        ok("B5 模型自写确认 → 仍要用户确认", !!out.confirmation && out.confirmation.candidates[0]?.nodeId === CONFIRM_TOKEN, out);
        const after = await tool("canvas_extract_contours").run({ nodeId: "ct1", [CONFIRM_ARG]: CONFIRM_TOKEN }, ctx());
        ok("B6 用户确认后执行（没有底图 → 如实报告）", !after.ok && /还没有底图/.test(after.message), after);
    });

    /* ══════ C 源码契约 ══════ */
    await run("C", () => {
        const src = readFileSync("src/app/editor/agent/tools/run.ts", "utf8");
        ok("C1 核算与 BomNode.run 同口径", /runCosting\(table1Of\(rows\), scheme\)/.test(src) && /costingInputKey\(rows\)/.test(src) && /withBom\(x, \{/.test(src) && /sourceCount: rows\.length, inputKey,/.test(src));
        ok("C2 核算只读数据口", /sourcesAtPortOf\(ctx\.getNodes\(\), connsOf\(ctx\), n\.id, "rows"\)/.test(src));
        ok("C3 提取与 contourNode.onReExtract 同口径", /extractContoursIntoNode\(\{/.test(src) && /contourParamsOf\(businessOf\(n\)\?\.contour\)/.test(src) && /rowsGroupsOf\(ctx\.getNodes\(\), sources\)/.test(src));
        ok("C4 排版走 StageAgentApi", /st\.startNesting\(n\.id, keys\)/.test(src) && /st\.stopNesting\(n\.id, keys\[0\], mode\)/.test(src));
        ok("C5 核算 / 提取标为高风险并确认", (src.match(/risk: "high"/g) || []).length === 2 && (src.match(/requireRiskConfirm\(args,/g) || []).length === 2);
        ok("C6 中止后不写结果", /if \(ctx\.signal\?\.aborted\) throw new DOMException/.test(src));
        const st = readFileSync("src/app/editor/EditorStage.tsx", "utf8");
        ok("C7 Stage 排版走 layoutService", /const r = layoutService\.enqueue\(nodeId, bucketKeys\)/.test(st) && /layoutService\.cancel\(nodeId, bucketKey, mode\)/.test(st));
        ok("C8 工具已注册", RUN_TOOLS.every((t) => ALL_TOOLS.some((x) => x.name === t.name)));
        const ro = toolsFor("task", false, ALL_TOOLS).map((t) => t.name);
        ok("C9 只读画布只剩进度查询", RUN_TOOLS.filter((t) => ro.includes(t.name)).map((t) => t.name).join() === "canvas_nesting_status", ro);
    });
})();

console.log(`\n[画布 Agent 运行] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
