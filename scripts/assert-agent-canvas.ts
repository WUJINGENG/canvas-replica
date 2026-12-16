/**
 * assert-agent-canvas.ts —— 画布 Agent P1（画布操作）断言
 *
 *   A 撤销合并：suspend/resume 后整轮只多一步撤销；不调用时行为不变；嵌套计数
 *   B 画布工具：用假 StageAgentApi 验证 参数校验 / 定位 / 调用正确方法 / 返回 after 摘要
 *   C 删除确认：第一次必须确认；模型自写确认标记被剥掉；用户点确认后才执行
 *   D 只读 / 未就绪：只读画布不给写工具；stage 为空时报"未就绪"
 *   E 源码契约：EditorStage 把唯一实现交给 Agent（不重写规则）；拖线与 Agent 共用判据
 *
 * 运行：npm run check:agentcanvas
 */
import { readFileSync } from "node:fs";
import { CanvasHistory } from "@/app/editor/state/canvasHistory";
import { CANVAS_TOOLS, CONFIRM_ARG, CONFIRM_TOKEN, nodeTypeOfInput } from "@/app/editor/agent/tools/canvas";
import { runAgentTurn, ALL_TOOLS } from "@/app/editor/agent/orchestrator";
import { toolsFor } from "@/app/editor/agent/tools/registry";
import type { StageAgentApi } from "@/app/editor/agent/stageApi";
import type { AgentActivity } from "@/app/editor/agent/types";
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

/* window.setTimeout 在 Node 里没有 window → 给 CanvasHistory 用 */
(globalThis as unknown as { window: unknown }).window = globalThis;

const card = (id: string, nodeType: string, title: string, extra: Partial<NodeModel> = {}): NodeModel =>
    ({ id, kind: "plugin", nodeType, title, x: 0, y: 0, w: 300, h: 200, visualH: 200, params: {}, ...extra }) as unknown as NodeModel;
const NODES: NodeModel[] = [
    card("s1", BUSINESS_NODE_TYPES.sheet, "用料表"),
    card("t1", BUSINESS_NODE_TYPES.transform, "变换 A"),
    card("t2", BUSINESS_NODE_TYPES.transform, "变换 B"),
];

/** 假 Stage：记录调用 */
function fakeStage() {
    const calls: { fn: string; args: unknown[] }[] = [];
    const rec = (fn: string) => (...args: unknown[]) => { calls.push({ fn, args }); return { ok: true, message: `${fn} ok`, nodeIds: [] as string[] }; };
    const api: StageAgentApi = {
        createCard: (i) => { calls.push({ fn: "createCard", args: [i] }); return { ok: true, message: "建好了", nodeId: "new1", nodeIds: ["new1"] }; },
        deleteCards: rec("deleteCards") as StageAgentApi["deleteCards"],
        connect: async (i) => { calls.push({ fn: "connect", args: [i] }); return { ok: true, message: "连上了", nodeIds: [i.from, i.to] }; },
        disconnect: rec("disconnect") as StageAgentApi["disconnect"],
        group: (ids, t) => { calls.push({ fn: "group", args: [ids, t] }); return { ok: true, message: "组好了", groupId: "g1" }; },
        ungroup: rec("ungroup") as StageAgentApi["ungroup"],
        move: rec("move") as StageAgentApi["move"],
        resize: rec("resize") as StageAgentApi["resize"],
        rename: rec("rename") as StageAgentApi["rename"],
        arrange: rec("arrange") as StageAgentApi["arrange"],
        startNesting: () => ({ ok: true, message: "", added: 0, skipped: 0 }),
        stopNesting: () => ({ ok: true, message: "" }),
        nestingStatus: () => null,
        historySuspend: () => void calls.push({ fn: "historySuspend", args: [] }),
        historyResume: () => void calls.push({ fn: "historyResume", args: [] }),
    };
    return { api, calls };
}
const ctxOf = (stage: StageAgentApi | null, over: Partial<{ canEdit: boolean; selection: string[] }> = {}) => ({
    getNodes: () => NODES,
    getConnections: () => [] as never,
    getSelection: () => over.selection ?? [],
    canEdit: over.canEdit ?? true,
    stage,
});
const tool = (name: string) => CANVAS_TOOLS.find((t) => t.name === name)!;

await (async () => {
    /* ══════ A 撤销合并 ══════ */
    await run("A", () => {
        const snap = (n: number) => ({ cards: [{ id: String(n) }], connections: [] });
        const h = new CanvasHistory();
        h.reset(snap(0));
        h.suspend(snap(0));
        h.schedule(snap(1));
        h.schedule(snap(2));
        h.schedule(snap(3));
        h.resume();
        eq("A1 一轮多次改动只多一步撤销", h.undo(snap(3))?.cards, snap(0).cards);
        eq("A2 再撤销没有了", h.undo(snap(0)), null);

        const h2 = new CanvasHistory();
        h2.reset(snap(0));
        h2.suspend(snap(0));
        h2.suspend(snap(0));
        h2.schedule(snap(5));
        h2.resume();
        ok("A3 嵌套：内层 resume 后仍暂停", h2.isSuspended());
        h2.resume();
        ok("A4 外层 resume 后恢复", !h2.isSuspended());
        eq("A5 嵌套也只多一步", h2.undo(snap(5))?.cards, snap(0).cards);

        const h3 = new CanvasHistory();
        h3.reset(snap(0));
        h3.resume();
        ok("A6 没暂停时 resume 无副作用", !h3.isSuspended());
        h3.suspend(snap(0));
        h3.resume();
        eq("A7 暂停期间没改动 → 不多撤销步", h3.undo(snap(0)), null);
    });

    /* ══════ B 画布工具 ══════ */
    await run("B", async () => {
        eq("B1 角色名 → 类型", nodeTypeOfInput("transform"), BUSINESS_NODE_TYPES.transform);
        eq("B2 中文名 → 类型", nodeTypeOfInput("用料表"), BUSINESS_NODE_TYPES.sheet);
        eq("B3 不认识 → null", nodeTypeOfInput("火箭"), null);

        const { api, calls } = fakeStage();
        const ctx = ctxOf(api);
        let r = await tool("canvas_create_node").run({ nodeType: "transform", connectFromNodeId: "s1", title: "改规格" }, ctx);
        ok("B4 建卡调用 createCard", r.ok && calls.some((c) => c.fn === "createCard"));
        eq("B5 建卡参数", calls.find((c) => c.fn === "createCard")?.args[0], { nodeType: BUSINESS_NODE_TYPES.transform, title: "改规格", fromNodeId: "s1" });
        r = await tool("canvas_create_node").run({ nodeType: "template" }, ctx);
        ok("B6 图片卡不能空建", !r.ok && /不能新建/.test(r.message));
        r = await tool("canvas_create_node").run({ nodeType: "review", connectFromNodeId: "zz" }, ctx);
        ok("B7 上游不存在 → 拒绝", !r.ok && /上游节点不存在/.test(r.message));

        r = await tool("canvas_connect_nodes").run({ from: "s1", to: "t1" }, ctx);
        ok("B8 连线调用 connect", r.ok && calls.some((c) => c.fn === "connect"));
        let threw = "";
        try { await tool("canvas_connect_nodes").run({ from: "s1", to: "nope" }, ctx); } catch (e) { threw = (e as Error).message; }
        ok("B9 连到不存在的卡 → 报错", /不存在/.test(threw));

        await tool("canvas_move_node").run({ nodeId: "t1", x: 100, y: 200 }, ctx);
        eq("B10 移动参数", calls.find((c) => c.fn === "move")?.args, ["t1", 100, 200]);
        await tool("canvas_rename_node").run({ currentTitle: "变换 B", newTitle: "B 新名" }, ctx);
        eq("B11 按标题定位改名", calls.find((c) => c.fn === "rename")?.args, ["t2", "B 新名"]);
        let amb = false;
        try { await tool("canvas_rename_node").run({ role: "transform", newTitle: "x" }, ctx); } catch (e) { amb = (e as { code?: string }).code === "CANVAS_NODE_AMBIGUOUS"; }
        ok("B12 两张变换卡 → 歧义", amb);
        await tool("canvas_group_nodes").run({ nodeIds: ["t1", "t2"], title: "变换组" }, ctx);
        eq("B13 打组参数", calls.find((c) => c.fn === "group")?.args, [["t1", "t2"], "变换组"]);
        await tool("canvas_arrange").run({}, ctx);
        eq("B14 整理不传范围 = 全画布", calls.find((c) => c.fn === "arrange")?.args, [undefined]);
    });

    /* ══════ C 删除确认 ══════ */
    await run("C", async () => {
        const { api, calls } = fakeStage();
        const acts: AgentActivity[] = [];
        let steps = 0;
        const out = await runAgentTurn(
            async () => {
                steps += 1;
                /* 模型试图自己带上确认标记 */
                return { content: "", toolCalls: [{ id: "d1", name: "canvas_delete_nodes", arguments: JSON.stringify({ nodeIds: ["t1"], [CONFIRM_ARG]: CONFIRM_TOKEN }) }] };
            },
            { request: "删掉变换 A", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: ctxOf(api), onActivity: (a) => acts.push(a) },
        );
        ok("C1 模型自写确认标记无效 → 仍要确认", !!out.confirmation && out.confirmation.candidates[0]?.nodeId === CONFIRM_TOKEN, out);
        ok("C2 未确认前没有删除", !calls.some((c) => c.fn === "deleteCards"));
        eq("C3 等确认时暂停（只问模型一次）", steps, 1);
        ok("C4 确认文案列出要删的卡", /变换 A/.test(JSON.stringify(out.confirmation)));
        const replay = await runAgentTurn(async () => { throw new Error("不该问模型"); }, {
            request: "确认所选节点", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: ctxOf(api),
            pendingConfirmation: out.confirmation, confirmationNodeId: CONFIRM_TOKEN,
        });
        ok("C5 用户点确认 → 执行删除", calls.some((c) => c.fn === "deleteCards"), replay);
        eq("C6 删的是 t1", calls.find((c) => c.fn === "deleteCards")?.args[0], ["t1"]);
    });

    /* ══════ D 只读 / 未就绪 ══════ */
    await run("D", async () => {
        const names = toolsFor("task", false, ALL_TOOLS).map((t) => t.name);
        ok("D1 只读画布没有任何画布写工具", !names.some((n) => CANVAS_TOOLS.some((t) => t.name === n)), names);
        ok("D2 可写画布有全部画布工具", CANVAS_TOOLS.every((t) => toolsFor("task", true, ALL_TOOLS).some((x) => x.name === t.name)));
        let msg = "";
        try { await tool("canvas_move_node").run({ nodeId: "t1", x: 0, y: 0 }, ctxOf(null)); } catch (e) { msg = (e as Error).message; }
        ok("D3 编辑器未就绪 → 明确报错", /未就绪/.test(msg));
    });

    /* ══════ E 源码契约 ══════ */
    await run("E", () => {
        const st = readFileSync("src/app/editor/EditorStage.tsx", "utf8");
        ok("E1 打组按 id 的纯操作", /const groupCards = \(ids: readonly string\[\]/.test(st) && /const r = groupCards\(selection\)/.test(st));
        ok("E2 解组按 id", /const ungroupCards = \(groupIds/.test(st) && /ungroupCards\(selection\)/.test(st));
        ok("E3 建卡核心与新建下游菜单共用", /const createCardCore = \(/.test(st) && /const r = createCardCore\(type, label/.test(st));
        ok("E4 拖线与 Agent 共用单值口判据", /isSingleInput: \(nodeId, portId\) => isSingleInputOf\(nodes, nodeId, portId\)/.test(st) && (st.match(/isSingleInputOf\(nodes/g) || []).length >= 2);
        ok("E5 拖线与 Agent 共用成环判据", /wouldCycle: \(fromId, toId\) => wouldCycleIn\(connections/.test(st) && /wouldCycleIn\(connections, from, to\)/.test(st));
        ok("E6 Agent 删卡走 deleteCards（含停排样）", /deleteCards\(exist\)/.test(st));
        ok("E7 Agent 移动走拖拽松手同一路径", /commitGroupMembership\(\[item\]\)/.test(st));
        ok("E8 Agent 整理走 runOrganize", /runOrganize\(ids && ids\.length/.test(st));
        ok("E9 撤销合并接到 CanvasHistory", /historyRef\.current\?\.suspend\(takeSnapshot\(\)\)/.test(st));
        ok("E10 上报稳定对象", /const agentApiStable = useMemo<StageAgentApi>/.test(st) && /onAgentApi\?\.\(agentApiStable\)/.test(st));
        const panel = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
        ok("E11 面板一轮包在 suspend/resume 里", /historySuspend\(\)/.test(panel) && /if \(suspended\) stageRef\.current\?\.historyResume\(\)/.test(panel));
        ok("E12 工具拿到 stage", /stage: stageRef\.current/.test(panel));
        const shell = readFileSync("src/app/editor/EditorShell.tsx", "utf8");
        ok("E13 Shell 转交 stageApi", /onAgentApi=\{setStageApi\}/.test(shell) && /stageApi=\{stageApi\}/.test(shell));
        const orch = readFileSync("src/app/editor/agent/orchestrator.ts", "utf8");
        ok("E14 编排层剥掉模型写的确认标记", /stripModelConfirmFlags\(args\)/.test(orch));
    });
})();

console.log(`\n[画布 Agent 画布操作] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
