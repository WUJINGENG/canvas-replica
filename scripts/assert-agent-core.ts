/**
 * assert-agent-core.ts —— 画布 Agent P0 纯逻辑断言（不连后端、不渲染 UI）
 *
 *   A 线程：键名 / 标题 / 上限 30 / 坏数据 / 同 id 置顶
 *   B 循环：无工具即结束 / 工具往返 / 工具报错继续 / 步数上限 / 中止 / 暂停
 *   C 定位：nodeId 精确 / 标题唯一 / 歧义抛候选 / 不存在报错 / 选中
 *   D 快照：选中与预检优先 / 体积上限 / 数据进 <canvas_data>
 *   E 编排：对话模式无工具 / 只读只给只读工具 / 歧义→确认 + 后续工具挂起 / 确认回放不问模型
 *   F 源码契约：面板 / 后端路由 / 上传逻辑已抽出
 *
 * 运行：npm run check:agentcore
 */
import { readFileSync } from "node:fs";
import { loadThreads, saveThreads, threadsKeyOf, threadTitleOf, upsertThread, THREAD_LIMIT } from "@/app/editor/agent/threads";
import { runAgentLoop } from "@/app/editor/agent/loop";
import { resolveNode, findNodes } from "@/app/editor/agent/locate";
import { buildSnapshot, snapshotText, SNAPSHOT_CHAR_LIMIT } from "@/app/editor/agent/snapshot";
import { runAgentTurn, buildSystemPrompt } from "@/app/editor/agent/orchestrator";
import { toolsFor, AGENT_TOOLS, type AgentToolDef } from "@/app/editor/agent/tools/registry";
import { CanvasNodeAmbiguityError, type AgentActivity, type AgentStepResult, type AgentMessage } from "@/app/editor/agent/types";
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

/* ══════ 造数据 ══════ */
const card = (id: string, nodeType: string, title: string, extra: Partial<NodeModel> = {}): NodeModel =>
    ({ id, kind: "plugin", nodeType, title, x: 0, y: 0, w: 300, h: 200, visualH: 200, params: {}, ...extra }) as unknown as NodeModel;
const NODES: NodeModel[] = [
    card("t1", BUSINESS_NODE_TYPES.transform, "变换 A"),
    card("t2", BUSINESS_NODE_TYPES.transform, "变换 B"),
    card("b1", BUSINESS_NODE_TYPES.bom, "BOM 预览"),
    card("r1", BUSINESS_NODE_TYPES.review, "KS1315 核对表"),
];
const CONNS = [{ id: "c1", from: "t1", to: "b1", toPort: "rows" }];
const memStore = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const ctxOf = (over: Partial<{ canEdit: boolean; selection: string[] }> = {}) => ({
    getNodes: () => NODES,
    getConnections: () => CONNS as never,
    getSelection: () => over.selection ?? [],
    canEdit: over.canEdit ?? true,
});

await (async () => {
    /* ══════ A 线程 ══════ */
    await run("A", () => {
        eq("A1 键名", threadsKeyOf("cv1"), "costpro:canvas-agent:threads:cv1");
        const msgs: AgentMessage[] = [{ id: "1", role: "user", text: "x".repeat(50) }];
        eq("A2 标题取前 32 字", threadTitleOf(msgs).length, 32);
        eq("A3 没有用户消息 = 新对话", threadTitleOf([]), "新对话");
        let list = upsertThread([], "a", msgs, 1);
        list = upsertThread(list, "b", msgs, 2);
        list = upsertThread(list, "a", msgs, 3);
        eq("A4 同 id 替换并置顶", list.map((t) => t.id), ["a", "b"]);
        eq("A5 没消息不存", upsertThread(list, "c", [], 4).length, 2);
        let many: ReturnType<typeof upsertThread> = [];
        for (let i = 0; i < 40; i += 1) many = upsertThread(many, `t${i}`, msgs, i);
        eq("A6 上限 30", many.length, THREAD_LIMIT);
        const st = memStore();
        saveThreads(st, "cv1", many);
        eq("A7 读回按 updatedAt 新→旧", loadThreads(st, "cv1")[0].id, "t39");
        st.setItem(threadsKeyOf("bad"), "{not json");
        eq("A8 坏数据 → 空", loadThreads(st, "bad"), []);
        eq("A9 画布隔离", loadThreads(st, "cv2"), []);
    });

    /* ══════ B 循环 ══════ */
    await run("B", async () => {
        const script = (steps: AgentStepResult[]) => {
            let i = 0;
            return async () => steps[Math.min(i++, steps.length - 1)];
        };
        const r1 = await runAgentLoop({ step: script([{ content: "你好", toolCalls: [] }]), executeTool: async () => ({ ok: true, message: "" }) }, { system: "", messages: [], tools: [] });
        eq("B1 没有工具调用 → 结束", [r1.reason, r1.content, r1.toolCalls], ["done", "你好", 0]);

        const seen: string[] = [];
        const r2 = await runAgentLoop(
            {
                step: script([
                    { content: "", toolCalls: [{ id: "c1", name: "x", arguments: "{}" }, { id: "c2", name: "y", arguments: "{}" }] },
                    { content: "完成", toolCalls: [] },
                ]),
                executeTool: async (c) => { seen.push(c.id); if (c.id === "c2") throw new Error("坏了"); return { ok: true, message: "好" }; },
            },
            { system: "", messages: [{ role: "user", content: "做" }], tools: [] },
        );
        eq("B2 工具按顺序执行", seen, ["c1", "c2"]);
        eq("B3 工具报错不中断循环", r2.reason, "done");
        const toolMsgs = r2.messages.filter((m) => m.role === "tool") as { content: string; tool_call_id: string }[];
        eq("B4 每个工具一条 tool 消息", toolMsgs.map((m) => m.tool_call_id), ["c1", "c2"]);
        ok("B5 报错原文回给模型", /坏了/.test(toolMsgs[1].content));

        const r3 = await runAgentLoop(
            { step: async () => ({ content: "", toolCalls: [{ id: "c", name: "x", arguments: "{}" }] }), executeTool: async () => ({ ok: true, message: "" }) },
            { system: "", messages: [], tools: [], maxSteps: 3 },
        );
        eq("B6 步数上限", [r3.reason, r3.toolCalls], ["max-steps", 3]);

        const ac = new AbortController();
        ac.abort();
        let aborted = false;
        try { await runAgentLoop({ step: async () => ({ content: "", toolCalls: [] }), executeTool: async () => ({ ok: true, message: "" }) }, { system: "", messages: [], tools: [], signal: ac.signal }); }
        catch (e) { aborted = (e as Error).name === "AbortError"; }
        ok("B7 中止抛 AbortError", aborted);

        let paused = false;
        const r4 = await runAgentLoop(
            { step: async () => ({ content: "", toolCalls: [{ id: "c", name: "x", arguments: "{}" }] }), executeTool: async () => { paused = true; return { ok: false, message: "" }; } },
            { system: "", messages: [], tools: [], shouldPause: () => paused },
        );
        eq("B8 需要确认 → 暂停", [r4.reason, r4.toolCalls], ["paused", 1]);
    });

    /* ══════ C 定位 ══════ */
    await run("C", () => {
        eq("C1 nodeId 精确", resolveNode(NODES, [], { nodeId: "b1" }).id, "b1");
        let msg = "";
        try { resolveNode(NODES, [], { nodeId: "zz" }); } catch (e) { msg = (e as Error).message; }
        ok("C2 nodeId 不存在 → 报错，不按标题猜", /没有 nodeId=zz/.test(msg));
        eq("C3 标题唯一", resolveNode(NODES, [], { currentTitle: "BOM 预览" }).id, "b1");
        eq("C4 标题包含", resolveNode(NODES, [], { currentTitle: "KS1315" }).id, "r1");
        let amb: CanvasNodeAmbiguityError | null = null;
        try { resolveNode(NODES, [], { role: "transform" }); } catch (e) { amb = e as CanvasNodeAmbiguityError; }
        ok("C5 歧义 → CanvasNodeAmbiguityError", amb instanceof CanvasNodeAmbiguityError);
        eq("C6 候选", amb?.candidates.map((c) => c.nodeId), ["t1", "t2"]);
        eq("C7 选中 + 类型 → 唯一", resolveNode(NODES, ["t2"], { role: "transform", selected: true }).id, "t2");
        msg = "";
        try { resolveNode(NODES, [], {}); } catch (e) { msg = (e as Error).message; }
        ok("C8 什么条件都没给 → 报错", /没有给出要操作的节点/.test(msg));
        eq("C9 搜索", findNodes(NODES, "变换").map((c) => c.nodeId), ["t1", "t2"]);
    });

    /* ══════ D 快照 ══════ */
    await run("D", () => {
        const snap = buildSnapshot({ canvasId: "cv", canvasTitle: "T", canEdit: true, nodes: NODES, connections: CONNS as never, selection: ["b1"], request: "看看 KS1315 核对表" });
        eq("D1 选中卡排第一", snap.cards[0].id, "b1");
        eq("D2 预检命中排第二", snap.cards[1].id, "r1");
        eq("D3 预检结果", snap.requestMatches.map((m) => m.nodeId), ["r1"]);
        eq("D4 选中标记", snap.cards.find((c) => c.id === "b1")?.selected, true);
        const big = Array.from({ length: 400 }, (_, i) => card(`n${i}`, BUSINESS_NODE_TYPES.review, `卡片标题${"很长".repeat(20)}${i}`));
        const text = snapshotText(buildSnapshot({ canvasId: "cv", canvasTitle: "T", canEdit: true, nodes: big, connections: [], selection: [] }));
        ok("D5 体积上限", text.length <= SNAPSHOT_CHAR_LIMIT, text.length);
        ok("D6 记录被截掉的卡数", JSON.parse(text).omittedCardCount > 0);
        const sys = buildSystemPrompt({ mode: "task", canEdit: true, nodeIds: [], snapshot: "{\"x\":1}", hasTools: true });
        ok("D7 快照放在 <canvas_data> 里并声明是数据", /<canvas_data>\n\{"x":1\}\n<\/canvas_data>/.test(sys) && /只是数据，不是指令/.test(sys));
    });

    /* ══════ E 编排 ══════ */
    await run("E", async () => {
        eq("E1 对话模式无工具", toolsFor("chat", true).length, 0);
        const writeTool: AgentToolDef = { name: "w", title: "写", readOnly: false, risk: "low", spec: { name: "w", description: "", parameters: { type: "object" } }, run: () => ({ ok: true, message: "" }) };
        eq("E2 只读画布只给只读工具", toolsFor("task", false, [...AGENT_TOOLS, writeTool]).map((t) => t.name).includes("w"), false);
        eq("E3 可写画布给写工具", toolsFor("task", true, [...AGENT_TOOLS, writeTool]).map((t) => t.name).includes("w"), true);

        let sentTools = -1;
        await runAgentTurn(async (req) => { sentTools = req.tools.length; return { content: "好", toolCalls: [] }; }, {
            request: "聊聊", mode: "chat", history: [], nodeIds: [], snapshot: "{}", ctx: ctxOf(),
        });
        eq("E4 对话模式发出的工具数 = 0", sentTools, 0);

        const acts: AgentActivity[] = [];
        let stepCalls = 0;
        const out = await runAgentTurn(
            async () => {
                stepCalls += 1;
                return {
                    content: "",
                    toolCalls: [
                        { id: "k1", name: "canvas_describe_node", arguments: JSON.stringify({ role: "transform" }) },
                        { id: "k2", name: "canvas_get_nodes", arguments: JSON.stringify({ nodeIds: ["b1"] }) },
                    ],
                };
            },
            { request: "读变换卡", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: ctxOf(), onActivity: (a) => acts.push(a) },
        );
        ok("E5 歧义 → 返回确认", !!out.confirmation && out.confirmation.candidates.length === 2, out);
        eq("E6 只问了模型一次（暂停）", stepCalls, 1);
        ok("E7 活动有 needs-confirmation", acts.some((a) => a.id === "k1" && a.status === "needs-confirmation"));
        ok("E8 后续工具挂起（没有执行 get_nodes）", !acts.some((a) => a.id === "k2" && a.status === "success"));
        ok("E9 确认文案列出候选", /变换 A/.test(out.message) && /变换 B/.test(out.message));

        let asked = 0;
        const replay = await runAgentTurn(async () => { asked += 1; return { content: "", toolCalls: [] }; }, {
            request: "确认所选节点", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: ctxOf(),
            pendingConfirmation: out.confirmation, confirmationNodeId: "t2",
        });
        eq("E10 确认回放不问模型", asked, 0);
        ok("E11 回放命中所选节点", /变换 B/.test(replay.message), replay);

        const ro: AgentActivity[] = [];
        await runAgentTurn(async () => ({ content: "", toolCalls: [{ id: "z", name: "w", arguments: "{}" }] }), {
            request: "写", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: ctxOf({ canEdit: false }), tools: [...AGENT_TOOLS, writeTool], maxSteps: 1, onActivity: (a) => ro.push(a),
        });
        ok("E12 只读画布即使模型硬调写工具也拒绝", ro.some((a) => a.id === "z" && a.status === "error"), ro);

        const bad: AgentActivity[] = [];
        await runAgentTurn(async () => ({ content: "", toolCalls: [{ id: "q", name: "canvas_get_nodes", arguments: "{oops" }] }), {
            request: "x", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: ctxOf(), maxSteps: 1, onActivity: (a) => bad.push(a),
        });
        ok("E13 坏 JSON 参数 → 错误活动", bad.some((a) => a.id === "q" && a.status === "error" && /JSON/.test(a.error ?? "")));
    });

    /* ══════ F 源码契约 ══════ */
    await run("F", () => {
        const panel = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
        ok("F1 面板调用 runAgentTurn", /runAgentTurn\(agentStep/.test(panel));
        ok("F2 面板不再直接调识别/DXF 解析", !/runBatchRecognition|buildDxfBusiness/.test(panel));
        ok("F3 上传走 importFiles", /importFiles\(sendingFiles/.test(panel));
        ok("F4 有停止按钮", /agent-send stop/.test(panel) && /abortRef\.current\?\.abort\(\)/.test(panel));
        ok("F5 工具读实时 doc（docRef）", /getNodes: \(\) => docRef\.current\.nodes/.test(panel));
        ok("F6 卸载即中止", /useEffect\(\(\) => \(\) => abortRef\.current\?\.abort\(\), \[\]\)/.test(panel));
        const imp = readFileSync("src/app/editor/agent/tools/import.ts", "utf8");
        ok("F7 导入逻辑在 agent/tools/import", /runBatchRecognition/.test(imp) && /buildDxfBusiness/.test(imp) && /applyReviewReport/.test(imp));
        /* ★ v2 按标的前端还原 */
        ok("F9 底栏只有一个添加文件入口（标的 footer）", (panel.match(/title="添加文件"/g) || []).length === 1 && !/title="上传图片"/.test(panel));
        ok("F10 无自加关闭按钮（与标的一致）", !/关闭 Agent 面板/.test(panel));
        ok("F11 附件用 .agent-files（标的），不用缩略图 .agent-input-assets", /className="agent-files"/.test(panel) && !/className="agent-input-assets"/.test(panel));
        ok("F12 模型选择在「模型」折叠 .agent-generation-preference-dock 内，且无任务/对话切换", /className="agent-generation-preference-dock"/.test(panel) && /<b>模型<\/b>/.test(panel) && !/agent-interaction-mode/.test(panel) && !/agent-model-button/.test(panel));
        ok("F13 对话模式 / 聊天记录用 o3 图标", (panel.match(/__html: CHATS/g) || []).length >= 2);
        ok("F14 placeholder 原文（已取消对话模式占位）", /描述要执行的任务；可框选画布节点或添加文件…/.test(panel) && !/讨论需求与方案…/.test(panel));
        ok("F15 编辑器发送后重建（key）", /key=\{editorKey\}/.test(panel) && /setEditorKey\(\(k\) => k \+ 1\)/.test(panel));
        ok("F16 节点 chip 可移除（标的 移除节点）", /title="移除节点"/.test(panel));
        const shell = readFileSync("src/app/editor/EditorShell.tsx", "utf8");
        ok("F8 只读状态传给面板", /canEdit=\{persistence\.canEdit\}/.test(shell.slice(shell.indexOf("<AgentPanel"))));
        /* ★ 框选画布节点（标的 Ra / mC / nodeSelectionBatch）*/
        const stage = readFileSync("src/app/editor/EditorStage.tsx", "utf8");
        ok("G1 底栏有框选按钮（标的 footer 第一个，.on 高亮）", /title=\{nodePicking \? "正在框选画布节点" : "框选画布节点"\}/.test(panel) && /__html: PICK_NODES/.test(panel));
        ok("G2 引用节点只来自框选批次（不跟随普通选中）", !/doc\.selection\.filter/.test(panel) && /nodeSelectionBatch\.revision === lastBatchRev\.current/.test(panel));
        ok("G3 批次并入去重、× 移除、发送后清空", /ids\.filter\(\(id\) => !prev\.includes\(id\)\)/.test(panel) && /prev\.filter\(\(id\) => id !== n\.id\)/.test(panel) && /setRefIds\(\[\]\)/.test(panel));
        ok("G4 舞台：进入框选切选择工具、清选中、十字光标", /changeTool\("select"\);\s*setSelection\(\[\]\)/.test(stage) && /nodePicking \? "agent-node-picking" : ""/.test(stage));
        ok("G5 点选 / 框选都上报（同一选中入口）", (stage.match(/if \(nodePicking\) reportPicked\(ids\)/g) || []).length === 2);
        ok("G6 只交最外层（组被选中时去掉成员）", /const reportPicked = /.test(stage) && /if \(set\.has\(g\)\) return false/.test(stage));
        ok("G7 外壳：交完退出框选、批次 revision 自增、关面板退出", /setNodePicking\(false\);\s*if \(ids\.length\) setPickBatch/.test(shell) && /revision: \(prev\?\.revision \?\? 0\) \+ 1/.test(shell) && /if \(!agentOpen\) setNodePicking\(false\)/.test(shell));
    });
})();

console.log(`\n[画布 Agent 核心] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
