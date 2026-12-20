// scripts/assert-agent-threads-remote.ts
import { readFileSync } from "node:fs";

// src/app/editor/agent/threads.ts
var THREAD_LIMIT = 30;
var TITLE_LIMIT = 32;
function threadTitleOf(messages) {
  const first = messages.find((m) => m.role === "user")?.text.trim();
  return first ? first.slice(0, TITLE_LIMIT) : "\u65B0\u5BF9\u8BDD";
}

// src/app/editor/agent/threadStore.ts
var AGENT_SCOPE = "canvas-agent";
var messageSig = (m) => JSON.stringify(m);
function createThreadStore(request, canvasId) {
  const synced = /* @__PURE__ */ new Map();
  const known = /* @__PURE__ */ new Set();
  const titles = /* @__PURE__ */ new Map();
  let lastError = "";
  const ensureSession = async (id, title) => {
    if (known.has(id)) return;
    try {
      await request("/ai/sessions", { method: "POST", body: JSON.stringify({ sessionId: id, title, scope: AGENT_SCOPE, canvasId }) });
    } catch (e) {
      if (e?.status !== 409) throw e;
    }
    known.add(id);
    titles.set(id, title);
  };
  return {
    get lastError() {
      return lastError;
    },
    /** 列本画布的线程（只元数据；消息点开时再取）*/
    async list() {
      const res = await request(
        `/ai/sessions?scope=${AGENT_SCOPE}&canvasId=${encodeURIComponent(canvasId)}&pageSize=${THREAD_LIMIT}`
      );
      const items = res?.data?.items ?? [];
      for (const it of items) {
        known.add(it.sessionId);
        titles.set(it.sessionId, it.title || "");
      }
      return items.map((it) => ({
        id: it.sessionId,
        title: it.title || "\u65B0\u5BF9\u8BDD",
        messages: [],
        updatedAt: Date.parse(it.updatedAt) || 0,
        remoteCount: Number(it.messageCount) || 0
      }));
    },
    /** 取一个线程的全部消息（分页拉完；上限 400 条）*/
    async messages(id) {
      const out = [];
      let before = null;
      for (let guard = 0; guard < 4; guard += 1) {
        const q = before === null ? "" : `&before=${before}`;
        const res = await request(
          `/ai/sessions/${encodeURIComponent(id)}/messages?limit=100${q}`
        );
        const items = res?.data?.items ?? [];
        out.unshift(...items.map((x) => x.message).filter((m) => m && typeof m.id === "string"));
        if (!res?.data?.hasMore || res.data.nextBefore == null) break;
        before = res.data.nextBefore;
      }
      const sigs = /* @__PURE__ */ new Map();
      for (const m of out) sigs.set(m.id, messageSig(m));
      synced.set(id, sigs);
      known.add(id);
      return out;
    },
    /** 增量保存：建会话（必要时）→ 只写变了的消息 → 标题变了改标题 */
    async save(id, list) {
      if (!id || !list.length) return;
      try {
        const title = threadTitleOf(list);
        await ensureSession(id, title);
        const sigs = synced.get(id) ?? /* @__PURE__ */ new Map();
        for (const m of list) {
          const sig = messageSig(m);
          if (sigs.get(m.id) === sig) continue;
          await request(`/ai/sessions/${encodeURIComponent(id)}/messages`, { method: "POST", body: JSON.stringify({ message: m }) });
          sigs.set(m.id, sig);
        }
        synced.set(id, sigs);
        if (titles.get(id) !== title) {
          await request(`/ai/sessions/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ title }) });
          titles.set(id, title);
        }
        lastError = "";
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      }
    },
    async remove(id) {
      try {
        await request(`/ai/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
      } catch (e) {
        if (e?.status !== 404) {
          lastError = e instanceof Error ? e.message : String(e);
          return;
        }
      }
      known.delete(id);
      synced.delete(id);
      titles.delete(id);
    },
    /**
     * 本机旧线程上传（只上传后端没有的；已存在的不覆盖）。返回上传了几个。
     * 有消息才上传；失败的留到下次。
     */
    async migrateLocal(local) {
      let n = 0;
      for (const t of local) {
        if (known.has(t.id) || !t.messages.length) continue;
        await this.save(t.id, t.messages);
        if (known.has(t.id)) n += 1;
      }
      return n;
    }
  };
}
function mergeThreads(remote, local) {
  const byId = new Map(local.map((t) => [t.id, t]));
  const merged = remote.map((r) => {
    const l = byId.get(r.id);
    return l ? { ...r, messages: l.messages, updatedAt: Math.max(r.updatedAt, l.updatedAt) } : r;
  });
  const seen = new Set(remote.map((r) => r.id));
  for (const l of local) if (!seen.has(l.id)) merged.push(l);
  return merged.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, THREAD_LIMIT);
}

// scripts/assert-agent-threads-remote.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var run = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    fail += 1;
    console.log(`  \u2717 ${name} \u629B\u9519\uFF1A${e.message}`);
  }
};
function fakeBackend() {
  const sessions = /* @__PURE__ */ new Map();
  const msgs = /* @__PURE__ */ new Map();
  const calls = [];
  let seq = 0;
  let down = false;
  const err = (status, m) => Object.assign(new Error(m), { status });
  const request = async (path, init) => {
    const method = init?.method ?? "GET";
    calls.push(`${method} ${path}`);
    if (down) throw err(0, "\u8FDE\u4E0D\u4E0A");
    const body = init?.body ? JSON.parse(init.body) : {};
    const url = new URL(`http://x/api${path}`);
    const m = url.pathname.match(/^\/api\/ai\/sessions(?:\/([^/]+))?(\/messages)?$/);
    if (!m) throw err(404, "no route");
    const sid = m[1] ? decodeURIComponent(m[1]) : "";
    if (!sid && method === "GET") {
      const scope = url.searchParams.get("scope") ?? "";
      const cid = url.searchParams.get("canvasId");
      const items = [...sessions.entries()].filter(([, s]) => s.scope === scope && (cid === null || s.canvasId === cid)).sort((a, b) => b[1].updatedAt - a[1].updatedAt).map(([id, s]) => ({ sessionId: id, title: s.title, updatedAt: new Date(s.updatedAt).toISOString(), messageCount: (msgs.get(id) ?? []).length }));
      return { success: true, data: { items } };
    }
    if (!sid && method === "POST") {
      if (sessions.has(body.sessionId)) throw err(409, "Session already exists");
      sessions.set(body.sessionId, { title: body.title ?? "", scope: body.scope ?? "", canvasId: body.canvasId ?? "", updatedAt: ++seq });
      msgs.set(body.sessionId, []);
      return { success: true };
    }
    if (!sessions.has(sid)) throw err(404, "Session not found");
    if (m[2] && method === "POST") {
      const list = msgs.get(sid);
      const at = list.findIndex((x) => x.message.id === body.message.id);
      if (at >= 0) list[at] = { seq: list[at].seq, message: body.message };
      else list.push({ seq: ++seq, message: body.message });
      sessions.get(sid).updatedAt = ++seq;
      return { success: true };
    }
    if (m[2] && method === "GET") {
      const limit = Number(url.searchParams.get("limit") ?? 30);
      const before = url.searchParams.get("before");
      const all = msgs.get(sid).filter((x) => before === null || x.seq < Number(before));
      const page = all.slice(-limit);
      const hasMore = all.length > limit;
      return { success: true, data: { items: page, hasMore, nextBefore: hasMore ? page[0].seq : null } };
    }
    if (method === "PATCH") {
      sessions.get(sid).title = body.title;
      return { success: true };
    }
    if (method === "DELETE") {
      sessions.delete(sid);
      msgs.delete(sid);
      return { success: true };
    }
    throw err(400, "bad");
  };
  return { request, sessions, msgs, calls, setDown: (v) => {
    down = v;
  } };
}
var U = (id, text) => ({ id, role: "user", text });
var A = (id, text) => ({ id, role: "assistant", text });
await (async () => {
  await run("A", async () => {
    const be = fakeBackend();
    const st = createThreadStore(be.request, "cv1");
    await st.save("t1", [U("m1", "\u8BC6\u522B\u56FE\u7EB8"), A("m2", "")]);
    const s1 = be.sessions.get("t1");
    ok("A1 \u5EFA\u4F1A\u8BDD\u5E26 scope / canvasId / \u6807\u9898", s1?.scope === AGENT_SCOPE && s1?.canvasId === "cv1" && s1?.title === "\u8BC6\u522B\u56FE\u7EB8", s1);
    ok("A2 \u4E24\u6761\u6D88\u606F\u5199\u5165", be.msgs.get("t1").length === 2);
    be.calls.length = 0;
    await st.save("t1", [U("m1", "\u8BC6\u522B\u56FE\u7EB8"), A("m2", "\u597D\u7684\uFF0C\u5DF2\u751F\u6210\u6838\u5BF9\u8868")]);
    const posts = be.calls.filter((c) => c.startsWith("POST /ai/sessions/t1/messages"));
    ok("A3 \u53EA\u5199\u53D8\u4E86\u7684\u90A3\u6761", posts.length === 1 && be.msgs.get("t1")[1].message.text === "\u597D\u7684\uFF0C\u5DF2\u751F\u6210\u6838\u5BF9\u8868", be.calls);
    ok("A4 \u6807\u9898\u6CA1\u53D8\u4E0D PATCH", !be.calls.some((c) => c.startsWith("PATCH")));
    be.calls.length = 0;
    await st.save("t1", [U("m1", "\u8BC6\u522B\u56FE\u7EB8")]);
    ok("A5 \u6CA1\u53D8\u5316 \u2192 \u96F6\u8BF7\u6C42", be.calls.length === 0, be.calls);
    const st2 = createThreadStore(be.request, "cv1");
    await st2.save("t1", [U("m1", "\u8BC6\u522B\u56FE\u7EB8"), A("m3", "\u53E6\u4E00\u53F0\u7535\u8111\u7EED\u5199")]);
    ok("A6 409 \u5F53\u5DF2\u5B58\u5728\uFF0C\u7EE7\u7EED\u5199\u6D88\u606F", be.msgs.get("t1").some((x) => x.message.id === "m3") && !st2.lastError, st2.lastError);
    const list = await createThreadStore(be.request, "cv1").list();
    ok("A7 list \u6309\u672C\u753B\u5E03\u8FC7\u6EE4", list.length === 1 && list[0].id === "t1" && list[0].remoteCount === 3 && list[0].messages.length === 0, list);
    ok("A8 \u522B\u7684\u753B\u5E03\u770B\u4E0D\u5230", (await createThreadStore(be.request, "cv2").list()).length === 0);
    const big = Array.from({ length: 230 }, (_, i) => U(`b${i}`, `\u7B2C${i}\u6761`));
    await st.save("t2", big);
    const back = await createThreadStore(be.request, "cv1").messages("t2");
    ok("A9 \u5206\u9875\u62C9\u5168\u3001\u987A\u5E8F\u65E7\u2192\u65B0", back.length === 230 && back[0].id === "b0" && back[229].id === "b229", back.length);
    const fresh = createThreadStore(be.request, "cv1");
    await fresh.list();
    be.calls.length = 0;
    await fresh.save("t1", [U("m1", "\u6362\u4E2A\u6807\u9898")]);
    ok("A10 \u6807\u9898\u53D8\u4E86\u624D PATCH", be.calls.some((c) => c === "PATCH /ai/sessions/t1") && be.sessions.get("t1").title === "\u6362\u4E2A\u6807\u9898", be.calls);
    await st.remove("t2");
    ok("A11 \u5220\u9664", !be.sessions.has("t2"));
    const mig = createThreadStore(be.request, "cv1");
    await mig.list();
    const n = await mig.migrateLocal([
      { id: "t1", title: "x", messages: [U("zz", "\u4E0D\u8BE5\u8986\u76D6")], updatedAt: 1 },
      { id: "loc1", title: "\u672C\u673A", messages: [U("l1", "\u672C\u673A\u65E7\u5BF9\u8BDD")], updatedAt: 2 },
      { id: "empty", title: "\u7A7A", messages: [], updatedAt: 3 }
    ]);
    ok("A12 \u53EA\u4E0A\u4F20\u540E\u7AEF\u6CA1\u6709\u7684\u3001\u6709\u6D88\u606F\u7684", n === 1 && be.sessions.has("loc1") && !be.sessions.has("empty") && !be.msgs.get("t1").some((x) => x.message.id === "zz"), n);
    be.setDown(true);
    const off = createThreadStore(be.request, "cv1");
    await off.save("t9", [U("q", "\u79BB\u7EBF")]);
    ok("A13 \u540E\u7AEF\u4E0D\u53EF\u8FBE\uFF1Asave \u4E0D\u629B\u3001\u8BB0 lastError", off.lastError === "\u8FDE\u4E0D\u4E0A");
  });
  await run("B", () => {
    const T = (id, at, messages = []) => ({ id, title: id, messages, updatedAt: at });
    const merged = mergeThreads([T("r1", 50), T("both", 30)], [T("both", 40, [U("x", "\u672C\u673A")]), T("local", 60)]);
    ok("B1 \u672C\u673A\u72EC\u6709\u4FDD\u7559\u3001\u540E\u7AEF\u72EC\u6709\u4FDD\u7559", merged.map((t) => t.id).join() === "local,r1,both", merged.map((t) => t.id));
    ok("B2 \u540C id \u7528\u672C\u673A\u6D88\u606F + \u8F83\u65B0\u65F6\u95F4", merged.find((t) => t.id === "both").messages.length === 1 && merged.find((t) => t.id === "both").updatedAt === 40);
    ok("B3 \u4E0A\u9650 30", mergeThreads(Array.from({ length: 40 }, (_, i) => T(`r${i}`, i)), []).length === 30);
  });
  await run("C", () => {
    const schema = readFileSync("../CostPro-Backend-V2/src/config/initSchema.js", "utf8");
    ok("C1 \u52A0\u5217\u9ED8\u8BA4 ''\uFF08\u8001\u8BC6\u522B\u4F1A\u8BDD scope \u4E0D\u53D8\uFF09", /ADD COLUMN IF NOT EXISTS scope VARCHAR\(40\) NOT NULL DEFAULT ''/.test(schema) && /ADD COLUMN IF NOT EXISTS canvas_id VARCHAR\(100\) NOT NULL DEFAULT ''/.test(schema));
    const ctl = readFileSync("../CostPro-Backend-V2/src/controllers/aiSessionController.js", "utf8");
    ok("C2 \u5217\u8868\u6309 scope \u8FC7\u6EE4\uFF08\u7F3A\u7701 ''\uFF09", /const where = \['user_id = \$1', 'scope = \$2'\]/.test(ctl) && /const scopeOf = \(v\) =>/.test(ctl));
    ok("C3 scope \u767D\u540D\u5355\u6821\u9A8C", /SCOPE_RE = \/\^\[a-z0-9-\]\{0,40\}\$\//.test(ctl));
    ok("C4 \u65B0\u5EFA\u5199 scope / canvas_id", /INSERT INTO ai_sessions \(user_id, session_id, title, sheet_key, scope, canvas_id\)/.test(ctl));
    const panel = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
    ok("C5 \u9762\u677F\uFF1A\u672C\u673A\u7F13\u5B58 + \u540E\u7AEF\u589E\u91CF\u5199", /saveThreads\(storage, canvasId, next\)/.test(panel) && /void store\.save\(id, list\)/.test(panel));
    ok("C6 \u9762\u677F\uFF1A\u542F\u52A8\u5408\u5E76 + \u4E0A\u4F20\u672C\u673A\u65E7\u7EBF\u7A0B", /mergeThreads\(remote, local\)/.test(panel) && /store\.migrateLocal\(local\)/.test(panel));
    ok("C7 \u9762\u677F\uFF1A\u6253\u5F00\u7EBF\u7A0B\u62C9\u540E\u7AEF\u6700\u65B0\uFF0C\u5207\u8D70\u4E86\u4E0D\u8986\u76D6", /threadIdRef\.current === t\.id && !busyRef\.current/.test(panel));
    ok("C8 \u9762\u677F\uFF1A\u5220\u9664\u540C\u6B65\u540E\u7AEF", /void store\.remove\(id\)/.test(panel));
  });
})();
console.log(`
[\u753B\u5E03 Agent \u7EBF\u7A0B\u5B58\u540E\u7AEF] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
