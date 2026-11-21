/**
 * 从 DOM 反查：
 *   ① 找到「分组」「未命名分组」等真实元素，读它的 React fiber
 *   ② 顺着 fiber 找组件名 / 源码位置（_debugSource / __source）
 *   ③ 也读出画布 React Flow 的节点数据（找 group 节点的字段）
 */
const WebSocket = require("ws");
const fs = require("fs");

const PORT = 9333;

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
      ws.send(
        JSON.stringify({ id: myId, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true } }),
      );
    });

  /* ① 找到「分组」按钮，读 fiber 链上的组件名 */
  const expr1 = `
    (function(){
      const btns = [...document.querySelectorAll('button')];
      const target = btns.find(b => (b.textContent||'').trim() === '分组')
                  || btns.find(b => (b.textContent||'').includes('分组'));
      if (!target) return JSON.stringify({ err: 'no 分组 button' });

      // React fiber key
      const fk = Object.keys(target).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactProps$'));
      if (!fk) return JSON.stringify({ err: 'no fiber key', keys: Object.keys(target).slice(0,20) });

      let fiber = target[fk];
      const names = [];
      let src = null;
      let depth = 0;
      while (fiber && depth < 40) {
        const t = fiber.type;
        if (t) {
          if (typeof t === 'function') names.push(t.displayName || t.name || 'anon');
          else if (typeof t === 'object' && t.displayName) names.push(t.displayName);
          else if (typeof t === 'string') names.push('<' + t + '>');
        }
        if (fiber._debugSource && !src) src = fiber._debugSource;
        if (fiber._debugOwner && fiber._debugOwner.type && !src) {
          // keep
        }
        fiber = fiber.return;
        depth++;
      }
      return JSON.stringify({ ok: true, fiberKey: fk.slice(0, 20), names, debugSource: src });
    })()
  `;
  const r1 = await evaluate(expr1);
  const d1 = JSON.parse(r1.result?.result?.value || "{}");
  console.log("════ 1. 分组按钮的 React fiber 链 ════");
  console.log(JSON.stringify(d1, null, 2).slice(0, 1500));

  /* ② 读 React Flow 的节点数据（找 group 类型节点） */
  const expr2 = `
    (function(){
      const nodes = document.querySelectorAll('.react-flow__node');
      const out = [];
      const rf = document.querySelector('.react-flow');
      let rfProps = null;
      if (rf) {
        const k = Object.keys(rf).find(x => x.startsWith('__reactProps$'));
        if (k) {
          const p = rf[k];
          // react-flow 可能把 nodes 放在 props 里
          rfProps = { keys: Object.keys(p).slice(0, 25) };
        }
      }
      nodes.forEach((n, i) => {
        if (i < 8) out.push({
          cls: n.className.slice(0, 90),
          dataId: n.getAttribute('data-id'),
          dataType: n.getAttribute('data-type'),
          text: (n.textContent || '').trim().slice(0, 50)
        });
      });
      return JSON.stringify({ nodeCount: nodes.length, sample: out, rfProps });
    })()
  `;
  const r2 = await evaluate(expr2);
  const d2 = JSON.parse(r2.result?.result?.value || "{}");
  console.log("\n════ 2. React Flow 节点 ════");
  console.log("  节点数:", d2.nodeCount);
  (d2.sample || []).forEach((n) => console.log("   ", JSON.stringify(n).slice(0, 160)));
  console.log("  react-flow props keys:", JSON.stringify(d2.rfProps));

  fs.writeFileSync("D:/应用盘/CanvasReplica/_xiaoyunque/fiber-find.json", JSON.stringify({ button: d1, flow: d2 }, null, 2));
  console.log("\n✅ 已存 fiber-find.json");
  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
