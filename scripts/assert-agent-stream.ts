/**
 * assert-agent-stream.ts —— 画布 Agent 流式输出断言
 *
 *   A 前端读流（readStepStream）：delta 逐段回调 / done 终帧结果与非流式同形 / error 抛原文 /
 *     心跳帧忽略 / 跨包切帧 / 没有终帧 → 报"连接中断"
 *   B loop：onText 每步重新开始、累计本步文字；最终结果仍取 step 返回值
 *   C 源码契约：后端流式与非流式共用 prepareStep；上游 tool_calls 按 index 拼接；
 *     浏览器断开销毁上游；路由挂了 requireAuth；前端 404 退回非流式；面板用流式
 *
 * 运行：npm run check:agentstream
 */
import { readFileSync } from "node:fs";
import { readStepStream } from "@/app/editor/agent/client";
import { runAgentLoop } from "@/app/editor/agent/loop";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const run = async (name: string, fn: () => Promise<void> | void) => {
    try { await fn(); } catch (e) { fail += 1; console.log(`  ✗ ${name} 抛错：${(e as Error).message}`); }
};
/** 按给定切片把字符串变成流（模拟网络分包）*/
const streamOf = (chunks: string[]) => {
    const enc = new TextEncoder();
    return new ReadableStream<Uint8Array>({
        start(c) {
            for (const s of chunks) c.enqueue(enc.encode(s));
            c.close();
        },
    });
};
const frame = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

await (async () => {
    /* ══════ A 读流 ══════ */
    await run("A", async () => {
        const deltas: string[] = [];
        const whole = [
            ": ping\n\n",
            frame("delta", { text: "你好" }),
            frame("delta", { text: "，画布" }),
            frame("done", { success: true, content: "你好，画布", toolCalls: [{ id: "c1", name: "canvas_find_nodes", arguments: "{\"query\":\"核对表\"}" }], finishReason: "tool_calls", model: "m" }),
        ].join("");
        /* 故意切在帧中间、中文中间（多字节）*/
        const bytes = new TextEncoder().encode(whole);
        const parts: Uint8Array[] = [bytes.slice(0, 7), bytes.slice(7, 40), bytes.slice(40, 41), bytes.slice(41)];
        const s = new ReadableStream<Uint8Array>({ start(c) { parts.forEach((p) => c.enqueue(p)); c.close(); } });
        const r = await readStepStream(s, (t) => deltas.push(t));
        ok("A1 delta 逐段回调（跨包 / 多字节切开也对）", deltas.join("|") === "你好|，画布", deltas);
        ok("A2 终帧内容", r.content === "你好，画布" && r.finishReason === "tool_calls");
        ok("A3 工具调用与非流式同形", r.toolCalls.length === 1 && r.toolCalls[0].name === "canvas_find_nodes" && r.toolCalls[0].arguments === "{\"query\":\"核对表\"}");

        let msg = "";
        try { await readStepStream(streamOf([frame("delta", { text: "半" }), frame("error", { message: "模型返回 HTTP 429" })])); } catch (e) { msg = (e as Error).message; }
        ok("A4 error 帧抛上游原文", msg === "模型返回 HTTP 429", msg);
        msg = "";
        try { await readStepStream(streamOf([frame("delta", { text: "半句" })])); } catch (e) { msg = (e as Error).message; }
        ok("A5 没有终帧 → 连接中断", /没有收到结束帧/.test(msg), msg);
        const r2 = await readStepStream(streamOf([`event: done\ndata: ${JSON.stringify({ success: true, content: "末帧无空行", toolCalls: [] })}`]));
        ok("A6 最后一帧没有空行也能收", r2.content === "末帧无空行");
        const r3 = await readStepStream(streamOf(["data: not-json\n\n", frame("done", { success: true, content: "x", toolCalls: [] })]));
        ok("A7 非法帧跳过不猜", r3.content === "x");
    });

    /* ══════ B loop ══════ */
    await run("B", async () => {
        const seen: [number, string][] = [];
        let n = 0;
        const out = await runAgentLoop(
            {
                step: async (_req, _sig, onDelta) => {
                    n += 1;
                    if (n === 1) {
                        onDelta?.("先查");
                        onDelta?.("一下");
                        return { content: "先查一下", toolCalls: [{ id: "t1", name: "x", arguments: "{}" }] };
                    }
                    onDelta?.("找到 2 张");
                    return { content: "找到 2 张核对表", toolCalls: [] };
                },
                executeTool: async () => ({ ok: true, message: "ok" }),
            },
            { system: "s", messages: [{ role: "user", content: "q" }], tools: [], onText: (i, t) => seen.push([i, t]) },
        );
        ok("B1 本步累计", JSON.stringify(seen.slice(0, 2)) === JSON.stringify([[0, "先查"], [0, "先查一下"]]), seen);
        ok("B2 下一步重新开始", JSON.stringify(seen[2]) === JSON.stringify([1, "找到 2 张"]), seen);
        ok("B3 最终结果取 step 返回值（不取流式拼的）", out.content === "找到 2 张核对表" && out.toolCalls === 1);
        const out2 = await runAgentLoop(
            { step: async () => ({ content: "非流式", toolCalls: [] }), executeTool: async () => ({ ok: true }) },
            { system: "s", messages: [{ role: "user", content: "q" }], tools: [] },
        );
        ok("B4 不给 onText 照旧工作", out2.content === "非流式");
    });

    /* ══════ C 源码契约 ══════ */
    await run("C", () => {
        const be = readFileSync("../CostPro-Backend-V2/src/controllers/agentController.js", "utf8");
        ok("C1 流式与非流式共用 prepareStep", (be.match(/await prepareStep\(req\)/g) || []).length === 2);
        ok("C2 上游开 stream", /\{ \.\.\.payload, stream: true \}/.test(be));
        ok("C3 tool_calls 按 index 拼 arguments", /cur\.arguments \+= String\(tc\.function\.arguments\)/.test(be) && /sort\(\(a, b\) => a\[0\] - b\[0\]\)/.test(be));
        ok("C4 浏览器断开销毁上游", /res\.on\('close'/.test(be) && /upReq\.destroy\(\)/.test(be));
        ok("C5 上游不认 stream → 整体解析照发 done", /if \(!isSse\)/.test(be) && /finish\('done', r\)/.test(be));
        ok("C6 心跳", /: ping/.test(be));
        const api = readFileSync("../CostPro-Backend-V2/src/routes/api.js", "utf8");
        ok("C7 路由鉴权", /router\.post\('\/agent\/step\/stream', requireAuth, agentStepStream\)/.test(api));
        const cl = readFileSync("src/app/editor/agent/client.ts", "utf8");
        ok("C8 前端 404 退回非流式", /res\.status === 404/.test(cl) && /streamUnsupported = true/.test(cl));
        const panel = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
        ok("C9 面板用流式 + onText", /runAgentTurn\(agentStepStream/.test(panel) && /onText: \(t\) => patchMessage\(asstId/.test(panel));
        const orch = readFileSync("src/app/editor/agent/orchestrator.ts", "utf8");
        ok("C10 编排层透传 onText", /onText: \(_stepNo: number, text: string\) => input\.onText!\(text\)/.test(orch));
    });
})();

console.log(`\n[画布 Agent 流式] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
