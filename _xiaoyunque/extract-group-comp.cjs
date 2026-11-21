/**
 * 最后一挖：
 *   ① 检查 rspack 的模块表里，哪些模块是「已注册但未执行」的（req.m vs req.c）
 *   ② 从已知的 group 节点出发，反查是哪个模块渲染的（通过 fiber 的 _debugOwner / type）
 *   ③ 直接读 GroupNode 组件的完整函数源码
 */
const WebSocket = require("ws");
const fs = require("fs");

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

  /* ① rspack 模块表 vs 已执行表 */
  const expr1 = `
    (function(){
      const ld = window.rspackChunkplatform_xyq;
      let req = null;
      ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      return JSON.stringify({
        registered: Object.keys(req.m || {}).length,
        executed: Object.keys(req.c || {}).length,
        hasC: !!req.c,
        reqKeys: Object.keys(req).filter(k => k.length <= 3).sort()
      });
    })()
  `;
  const r1 = await ev(expr1);
  console.log("════ ① rspack 模块表 ════");
  console.log(JSON.stringify(JSON.parse(r1.result?.result?.value || "{}"), null, 2));

  /* ② group 节点的组件类型 → 源码 */
  const expr2 = `
    (function(){
      const g = document.querySelector('.react-flow__node-group');
      if (!g) return JSON.stringify({ err: 'no group node' });
      const fk = Object.keys(g).find(k => k.startsWith('__reactFiber$'));
      let fiber = g[fk];
      let d = 0;
      const comps = [];
      while (fiber && d < 30) {
        const t = fiber.type;
        if (typeof t === 'function') {
          const src = String(t);
          comps.push({
            d,
            name: t.name || t.displayName || 'anon',
            srcLen: src.length,
            // 找源码里的中文/关键词
            hasGroups: src.includes('groups') || src.includes('group'),
            head: src.slice(0, 300)
          });
        }
        fiber = fiber.return; d++;
      }
      return JSON.stringify(comps);
    })()
  `;
  const r2 = await ev(expr2);
  const comps = JSON.parse(r2.result?.result?.value || "[]");
  console.log("\n════ ② group 节点的组件链（带源码）════");
  comps.forEach((c) => {
    console.log(`\n  [d${c.d}] ${c.name}  src=${c.srcLen}字符`);
    console.log("   " + c.head.replace(/\n/g, " ").slice(0, 260));
  });

  /* ③ 拿到最像 GroupNode 的组件，导出完整源码 */
  const groupComp = comps.find((c) => /group/i.test(c.name));
  if (groupComp) {
    const expr3 = `
      (function(){
        const g = document.querySelector('.react-flow__node-group');
        const fk = Object.keys(g).find(k => k.startsWith('__reactFiber$'));
        let fiber = g[fk];
        let d = 0, target = null;
        while (fiber && d < 30) {
          const t = fiber.type;
          if (typeof t === 'function' && /group/i.test(t.name || '')) { target = t; break; }
          fiber = fiber.return; d++;
        }
        if (!target) return JSON.stringify({ err: 'not found' });
        return JSON.stringify({ name: target.name, source: String(target) });
      })()
    `;
    const r3 = await ev(expr3);
    const d3 = JSON.parse(r3.result?.result?.value || "{}");
    if (d3.source) {
      fs.writeFileSync("D:/应用盘/CanvasReplica/_xiaoyunque/GroupNode.source.js", d3.source);
      console.log(`\n════ ③ 已导出 ${d3.name} 源码 ════`);
      console.log(`   ${(d3.source.length / 1024).toFixed(1)}KB → GroupNode.source.js`);
      console.log("   前 800 字符:");
      console.log("   " + d3.source.slice(0, 800).replace(/\n/g, " "));
    } else {
      console.log("\n③ 未找到 group 组件");
    }
  }

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
