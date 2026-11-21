/**
 * 运行时定位 v2：
 *   ① 源码里的中文是 unicode 转义（\uXXXX），要先转义再搜
 *   ② 找到模块后，反查它属于哪个 chunk（req.u(id) 给出文件名）
 *   ③ 同时抓画布的 React Flow 数据（节点/边结构）
 */
const fs = require("fs");
const WebSocket = require("ws");

const PORT = 9333;

const toEsc = (s) =>
  [...s].map((c) => (c.charCodeAt(0) > 127 ? "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === "page" && /xiaoyunque/.test(t.url));
  if (!page) return console.log("❌ 无页面");

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.on("message", (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  });
  await new Promise((r) => ws.on("open", r));

  const evaluate = (expression) =>
    new Promise((resolve) => {
      const myId = ++id;
      pending.set(myId, resolve);
      ws.send(JSON.stringify({ id: myId, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } }));
    });

  const kws = ["整组执行", "解组", "折叠", "展开", "分组", "一键整理", "合并", "添加分组"];
  const escList = kws.map((k) => ({ raw: k, esc: toEsc(k) }));
  console.log("搜索关键词（unicode 转义形式）:");
  escList.forEach((k) => console.log(`  ${k.raw} → ${k.esc}`));

  const expr = `
    (function(){
      const ld = window.rspackChunkplatform_xyq;
      let req = null;
      ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      const m = req.m || {};
      const kws = ${JSON.stringify(escList)};
      const found = {};
      kws.forEach(k => found[k.raw] = []);
      const allIds = Object.keys(m);
      for (const mid of allIds) {
        let src = '';
        try { src = String(m[mid]); } catch(e) { continue; }
        if (!src) continue;
        for (const k of kws) {
          if (src.indexOf(k.esc) >= 0) {
            found[k.raw].push(mid);
          }
        }
      }
      // 反查 chunk 文件名
      const chunkOf = (mid) => { try { return req.u ? req.u(mid) : '?'; } catch(e) { return 'u-err'; } };
      const out = {};
      for (const [kw, ids] of Object.entries(found)) {
        out[kw] = ids.map(id => ({ module: id, chunk: chunkOf(id), len: String(m[id]||'').length }));
      }
      return JSON.stringify({ total: allIds.length, hits: out });
    })()
  `;

  const r = await evaluate(expr);
  if (r.result?.exceptionDetails) {
    console.log("⚠ 异常:", JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  }
  const data = JSON.parse(r.result?.result?.value || "{}");
  console.log("\n模块总数:", data.total);

  for (const [kw, arr] of Object.entries(data.hits || {})) {
    console.log(`\n════ 【${kw}】${arr.length} 个模块 ════`);
    arr.slice(0, 10).forEach((h) => {
      console.log(`   module ${h.module}  →  ${h.chunk}  (${(h.len / 1024).toFixed(0)}KB)`);
    });
  }

  fs.writeFileSync("D:/应用盘/CanvasReplica/_xiaoyunque/runtime-find2.json", JSON.stringify(data, null, 2));
  console.log("\n✅ 已存 runtime-find2.json");

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
