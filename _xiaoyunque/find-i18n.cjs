/**
 * 定位语言包 / UI 文案模块：
 *   ① 列出所有含有大量非 ASCII 字符的模块（语言包特征）
 *   ② 检查中文可能的其他编码形式（UTF-16、HTML entity、JSX text）
 *   ③ 直接搜「组」这样的单字（最宽松）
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

  /* ① 找非 ASCII 字符最多的模块 */
  const expr1 = `
    (function(){
      const ld = window.rspackChunkplatform_xyq;
      let req = null;
      ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      const m = req.m || {};
      const stats = [];
      for (const mid of Object.keys(m)) {
        let s='';
        try { s = String(m[mid]); } catch(e) { continue; }
        if (!s.length) continue;
        // 统计非 ASCII 字符数量
        let nonAscii = 0;
        for (let i = 0; i < s.length; i++) {
          if (s.charCodeAt(i) > 127) nonAscii++;
        }
        if (nonAscii > 50) {
          stats.push({ id: mid, len: s.length, nonAscii, ratio: +(nonAscii/s.length).toFixed(3) });
        }
      }
      stats.sort((a,b) => b.nonAscii - a.nonAscii);
      return JSON.stringify({ total: Object.keys(m).length, withChinese: stats.length, top: stats.slice(0, 15) });
    })()
  `;
  const r1 = await ev(expr1);
  const d1 = JSON.parse(r1.result?.result?.value || "{}");
  console.log("════ 含非 ASCII 字符的模块 ════");
  console.log("  模块总数:", d1.total, " 含中文(>50字符):", d1.withChinese);
  (d1.top || []).forEach((s) => console.log(`   module ${s.id}  ${(s.len/1024).toFixed(0)}KB  非ASCII=${s.nonAscii}  占比=${s.ratio}`));

  /* ② 取非 ASCII 最多的那个模块，看它的中文长什么样 */
  if (d1.top && d1.top.length) {
    const targetId = d1.top[0].id;
    const expr2 = `
      (function(){
        const ld = window.rspackChunkplatform_xyq;
        let req = null;
        ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
        const m = req.m || {};
        const s = String(m[${JSON.stringify(targetId)}]);
        // 找第一段非 ASCII 区域
        let i = 0;
        while (i < s.length && s.charCodeAt(i) <= 127) i++;
        const snippet = s.slice(Math.max(0,i-120), i+300);
        return JSON.stringify({
          moduleId: ${JSON.stringify(targetId)},
          snippetHead: snippet,
          // 这些字符的 code point
          codes: [...snippet].filter(c => c.charCodeAt(0) > 127).slice(0, 20).map(c => c.charCodeAt(0).toString(16))
        });
      })()
    `;
    const r2 = await ev(expr2);
    const d2 = JSON.parse(r2.result?.result?.value || "{}");
    console.log(`\n════ module ${d2.moduleId} 的中文片段 ════`);
    console.log("  片段:", String(d2.snippetHead).replace(/\n/g, " ").slice(0, 400));
    console.log("  code points:", (d2.codes || []).join(" "));
  }

  /* ③ 单字搜索（最宽松） */
  const expr3 = `
    (function(){
      const ld = window.rspackChunkplatform_xyq;
      let req = null;
      ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      const m = req.m || {};
      const singles = ['组','折','叠','解','执'];
      const out = {};
      for (const ch of singles) {
        let n = 0, first = null;
        for (const mid of Object.keys(m)) {
          let src='';
          try { src = String(m[mid]); } catch(e) { continue; }
          if (src.indexOf(ch) >= 0) { n++; if(!first) first = mid; }
        }
        out[ch] = { count: n, first };
      }
      return JSON.stringify(out);
    })()
  `;
  const r3 = await ev(expr3);
  console.log("\n════ 单字搜索 ════");
  console.log(JSON.stringify(JSON.parse(r3.result?.result?.value || "{}"), null, 2));

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
