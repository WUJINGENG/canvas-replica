/**
 * assert-agent-threads-remote.ts —— 画布 Agent 线程存后端 断言（2026-12-16）
 *
 *   A threadStore 对假后端：建会话带 scope/canvasId；只写变了的消息；409 当已存在；标题变了才 PATCH；
 *     list 按 scope+canvasId 过滤；messages 分页拉全；remove；migrateLocal 只传后端没有的；失败不抛
 *   B mergeThreads：后端为准、本机独有保留、按时间排序、上限 30
 *   C 源码契约：后端加列默认 ''（老识别会话不受影响）；列表按 scope 过滤；面板接 store
 *
 * 运行：npm run check:agentthreads
 */
import { readFileSync } from "node:fs";
import { createThreadStore, mergeThreads, AGENT_SCOPE, type RequestFn } from "@/app/editor/agent/threadStore";
import type { AgentMessage, AgentThread } from "@/app/editor/agent/types";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const run = async (name: string, fn: () => Promise<void> | void) => {
    try { await fn(); } catch (e) { fail += 1; console.log(`  ✗ ${name} 抛错：${(e as Error).message}`); }
};

/** 假后端：按接口语义存在内存里，并记录调用 */
function fakeBackend() {
    const sessions = new Map<string, { title: string; scope: string; canvasId: string; updatedAt: number }>();
    const msgs = new Map<string, { seq: number; message: AgentMessage }[]>();
    const calls: string[] = [];
    let seq = 0;
    let down = false;
    const err = (status: number, m: string) => Object.assign(new Error(m), { status });
    const request: RequestFn = async <T,>(path: string, init?: { method?: string; body?: string }) => {
        const method = init?.method ?? "GET";
        calls.push(`${method} ${path}`);
        if (down) throw err(0, "连不上");
        const body = init?.body ? JSON.parse(init.body) : {};
        const url = new URL(`http://x/api${path}`);
        const m = url.pathname.match(/^\/api\/ai\/sessions(?:\/([^/]+))?(\/messages)?$/);
        if (!m) throw err(404, "no route");
        const sid = m[1] ? decodeURIComponent(m[1]) : "";
        if (!sid && method === "GET") {
            const scope = url.searchParams.get("scope") ?? "";
            const cid = url.searchParams.get("canvasId");
            const items = [...sessions.entries()]
                .filter(([, s]) => s.scope === scope && (cid === null || s.canvasId === cid))
                .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
                .map(([id, s]) => ({ sessionId: id, title: s.title, updatedAt: new Date(s.updatedAt).toISOString(), messageCount: (msgs.get(id) ?? []).length }));
            return { success: true, data: { items } } as T;
        }
        if (!sid && method === "POST") {
            if (sessions.has(body.sessionId)) throw err(409, "Session already exists");
            sessions.set(body.sessionId, { title: body.title ?? "", scope: body.scope ?? "", canvasId: body.canvasId ?? "", updatedAt: ++seq });
            msgs.set(body.sessionId, []);
            return { success: true } as T;
        }
        if (!sessions.has(sid)) throw err(404, "Session not found");
        if (m[2] && method === "POST") {
            const list = msgs.get(sid)!;
            const at = list.findIndex((x) => x.message.id === body.message.id);
            if (at >= 0) list[at] = { seq: list[at].seq, message: body.message };
            else list.push({ seq: ++seq, message: body.message });
            sessions.get(sid)!.updatedAt = ++seq;
            return { success: true } as T;
        }
        if (m[2] && method === "GET") {
            const limit = Number(url.searchParams.get("limit") ?? 30);
            const before = url.searchParams.get("before");
            const all = msgs.get(sid)!.filter((x) => before === null || x.seq < Number(before));
            const page = all.slice(-limit);
            const hasMore = all.length > limit;
            return { success: true, data: { items: page, hasMore, nextBefore: hasMore ? page[0].seq : null } } as T;
        }
        if (method === "PATCH") { sessions.get(sid)!.title = body.title; return { success: true } as T; }
        if (method === "DELETE") { sessions.delete(sid); msgs.delete(sid); return { success: true } as T; }
        throw err(400, "bad");
    };
    return { request, sessions, msgs, calls, setDown: (v: boolean) => { down = v; } };
}

const U = (id: string, text: string): AgentMessage => ({ id, role: "user", text });
const A = (id: string, text: string): AgentMessage => ({ id, role: "assistant", text });

await (async () => {
    await run("A", async () => {
        const be = fakeBackend();
        const st = createThreadStore(be.request, "cv1");
        await st.save("t1", [U("m1", "识别图纸"), A("m2", "")]);
        const s1 = be.sessions.get("t1");
        ok("A1 建会话带 scope / canvasId / 标题", s1?.scope === AGENT_SCOPE && s1?.canvasId === "cv1" && s1?.title === "识别图纸", s1);
        ok("A2 两条消息写入", be.msgs.get("t1")!.length === 2);
        be.calls.length = 0;
        await st.save("t1", [U("m1", "识别图纸"), A("m2", "好的，已生成核对表")]);
        const posts = be.calls.filter((c) => c.startsWith("POST /ai/sessions/t1/messages"));
        ok("A3 只写变了的那条", posts.length === 1 && be.msgs.get("t1")![1].message.text === "好的，已生成核对表", be.calls);
        ok("A4 标题没变不 PATCH", !be.calls.some((c) => c.startsWith("PATCH")));
        be.calls.length = 0;
        await st.save("t1", [U("m1", "识别图纸")]);
        ok("A5 没变化 → 零请求", be.calls.length === 0, be.calls);

        /* 另一个标签页 / 电脑：同一会话已存在 → 409 当成功 */
        const st2 = createThreadStore(be.request, "cv1");
        await st2.save("t1", [U("m1", "识别图纸"), A("m3", "另一台电脑续写")]);
        ok("A6 409 当已存在，继续写消息", be.msgs.get("t1")!.some((x) => x.message.id === "m3") && !st2.lastError, st2.lastError);

        const list = await createThreadStore(be.request, "cv1").list();
        ok("A7 list 按本画布过滤", list.length === 1 && list[0].id === "t1" && list[0].remoteCount === 3 && list[0].messages.length === 0, list);
        ok("A8 别的画布看不到", (await createThreadStore(be.request, "cv2").list()).length === 0);

        /* 分页：写 230 条，取回全量且顺序正确 */
        const big = Array.from({ length: 230 }, (_, i) => U(`b${i}`, `第${i}条`));
        await st.save("t2", big);
        const back = await createThreadStore(be.request, "cv1").messages("t2");
        ok("A9 分页拉全、顺序旧→新", back.length === 230 && back[0].id === "b0" && back[229].id === "b229", back.length);

        const fresh = createThreadStore(be.request, "cv1");
        await fresh.list();
        be.calls.length = 0;
        await fresh.save("t1", [U("m1", "换个标题")]);
        ok("A10 标题变了才 PATCH", be.calls.some((c) => c === "PATCH /ai/sessions/t1") && be.sessions.get("t1")!.title === "换个标题", be.calls);

        await st.remove("t2");
        ok("A11 删除", !be.sessions.has("t2"));

        const mig = createThreadStore(be.request, "cv1");
        await mig.list();
        const n = await mig.migrateLocal([
            { id: "t1", title: "x", messages: [U("zz", "不该覆盖")], updatedAt: 1 },
            { id: "loc1", title: "本机", messages: [U("l1", "本机旧对话")], updatedAt: 2 },
            { id: "empty", title: "空", messages: [], updatedAt: 3 },
        ]);
        ok("A12 只上传后端没有的、有消息的", n === 1 && be.sessions.has("loc1") && !be.sessions.has("empty") && !be.msgs.get("t1")!.some((x) => x.message.id === "zz"), n);

        be.setDown(true);
        const off = createThreadStore(be.request, "cv1");
        await off.save("t9", [U("q", "离线")]);
        ok("A13 后端不可达：save 不抛、记 lastError", off.lastError === "连不上");
    });

    await run("B", () => {
        const T = (id: string, at: number, messages: AgentMessage[] = []): AgentThread => ({ id, title: id, messages, updatedAt: at });
        const merged = mergeThreads([T("r1", 50), T("both", 30)], [T("both", 40, [U("x", "本机")]), T("local", 60)]);
        ok("B1 本机独有保留、后端独有保留", merged.map((t) => t.id).join() === "local,r1,both", merged.map((t) => t.id));
        ok("B2 同 id 用本机消息 + 较新时间", merged.find((t) => t.id === "both")!.messages.length === 1 && merged.find((t) => t.id === "both")!.updatedAt === 40);
        ok("B3 上限 30", mergeThreads(Array.from({ length: 40 }, (_, i) => T(`r${i}`, i)), []).length === 30);
    });

    await run("C", () => {
        const schema = readFileSync("../CostPro-Backend-V2/src/config/initSchema.js", "utf8");
        ok("C1 加列默认 ''（老识别会话 scope 不变）", /ADD COLUMN IF NOT EXISTS scope VARCHAR\(40\) NOT NULL DEFAULT ''/.test(schema) && /ADD COLUMN IF NOT EXISTS canvas_id VARCHAR\(100\) NOT NULL DEFAULT ''/.test(schema));
        const ctl = readFileSync("../CostPro-Backend-V2/src/controllers/aiSessionController.js", "utf8");
        ok("C2 列表按 scope 过滤（缺省 ''）", /const where = \['user_id = \$1', 'scope = \$2'\]/.test(ctl) && /const scopeOf = \(v\) =>/.test(ctl));
        ok("C3 scope 白名单校验", /SCOPE_RE = \/\^\[a-z0-9-\]\{0,40\}\$\//.test(ctl));
        ok("C4 新建写 scope / canvas_id", /INSERT INTO ai_sessions \(user_id, session_id, title, sheet_key, scope, canvas_id\)/.test(ctl));
        const panel = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
        ok("C5 面板：本机缓存 + 后端增量写", /saveThreads\(storage, canvasId, next\)/.test(panel) && /void store\.save\(id, list\)/.test(panel));
        ok("C6 面板：启动合并 + 上传本机旧线程", /mergeThreads\(remote, local\)/.test(panel) && /store\.migrateLocal\(local\)/.test(panel));
        ok("C7 面板：打开线程拉后端最新，切走了不覆盖", /threadIdRef\.current === t\.id && !busyRef\.current/.test(panel));
        ok("C8 面板：删除同步后端", /void store\.remove\(id\)/.test(panel));
    });
})();

console.log(`\n[画布 Agent 线程存后端] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
