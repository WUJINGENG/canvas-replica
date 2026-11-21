/**
 * 先验证搜索方法本身是否有效：
 *   ① 用一个必然存在的字符串（页面按钮文案「画布资产」「未命名分组」）测试
 *   ② 如果连它都搜不到 → 是方法有问题，不是没有代码
 *   ③ 换个角度：直接读模块的原始 source，看中文到底以什么形式存在
 */
const WebSocket = require("ws");

const PORT = 9333;

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === "page" && /xiaoyunque/.test(t.url));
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
  const ev = (expression) =>
    new Promise((resolve) => {
      const myId = ++id;
      pending.set(myId, resolve);
      ws.send(JSON.stringify({ id: myId, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } }));
    });

  /* 步骤0：抽样看模块源码长什么样 */
  const expr0 = `
    (function(){
      const ld = window.rspackChunkplatform_xyq;
      let req = null;
      ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      const m = req.m || {};
      const ids = Object.keys(m);
      // 找一个 5-50KB 的模块，看原文
      const samples = [];
      for (const mid of ids) {
        let s = '';
        try { s = String(m[mid]); } catch(e) { continue; }
        if (s.length > 5000 && s.length < 50000) {
          samples.push({ id: mid, len: s.length, head: s.slice(0, 600) });
          if (samples.length >= 2) break;
        }
      }
      return JSON.stringify(samples);
    })()
  `;
  const r0 = await ev(expr0);
  const samples = JSON.parse(r0.result?.result?.value || "[]");
  console.log("════ 步骤0：模块源码样本 ════");
  samples.forEach((s) => {
    console.log(`\n  module ${s.id} (${s.len} 字符)`);
    console.log("  " + s.head.replace(/\n/g, " ").slice(0, 500));
  });

  /* 步骤1：用必然存在的字符串测方法 */
  const expr1 = `
    (function(){
      const ld = window.rspackChunkplatform_xyq;
      let req = null;
      ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      const m = req.m || {};
      const tests = [
        {name:'画布资产(原样)', s:'画布资产'},
        {name:'画布资产(转义)', s:'\\u753b\\u5e03\\u8d44\\u4ea7'},
        {name:'节点(原样)', s:'节点'},
        {name:'节点(转义)', s:'\\u8282\\u70b9'},
        {name:'Delete(纯英文)', s:'Delete'},
        {name:'react(纯英文)', s:'react'}
      ];
      const out = {};
      for (const t of tests) {
        let n = 0, firstId = null;
        for (const mid of Object.keys(m)) {
          let src='';
          try { src = String(m[mid]); } catch(e) { continue; }
          if (src.indexOf(t.s) >= 0) { n++; if (!firstId) firstId = mid; }
        }
        out[t.name] = { count: n, first: firstId };
      }
      return JSON.stringify(out);
    })()
  `;
  const r1 = await ev(expr1);
  console.log("\n════ 步骤1：方法有效性测试 ════");
  console.log(JSON.stringify(JSON.parse(r1.result?.result?.value || "{}"), null, 2));

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
