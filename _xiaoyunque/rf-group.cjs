/**
 * 读 React Flow 的 group 节点真实数据：
 *   ① group 节点的 position/width/height/data
 *   ② group 的 style（React Flow 用 style.width/height 表达组框）
 *   ③ 子节点的 parentId / extent / position（相对父级）
 *   ④ 折叠前后的差异（如果页面处于折叠态）
 *   ⑤ 从 fiber 找 GroupNode 组件源码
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
  const evaluate = (expression) =>
    new Promise((resolve) => {
      const myId = ++id;
      pending.set(myId, resolve);
      ws.send(JSON.stringify({ id: myId, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } }));
    });

  /* ① 全部 react-flow 节点的真实几何与数据 */
  const expr = `
    (function(){
      const nodes = [...document.querySelectorAll('.react-flow__node')];
      const out = nodes.map(n => {
        const r = n.getBoundingClientRect();
        const cs = getComputedStyle(n);
        return {
          id: n.getAttribute('data-id'),
          typeCls: [...n.classList].filter(c => c.startsWith('react-flow__node-')).join(' '),
          parent: n.getAttribute('data-parent') || (n.parentElement && n.parentElement.closest('[data-id]') ? n.parentElement.closest('[data-id]').getAttribute('data-id') : null),
          rect: { w: Math.round(r.width), h: Math.round(r.height) },
          styleW: n.style.width, styleH: n.style.height,
          transform: n.style.transform,
          zIndex: cs.zIndex,
        };
      });
      return JSON.stringify(out);
    })()
  `;
  const r1 = await evaluate(expr);
  const nodes = JSON.parse(r1.result?.result?.value || "[]");
  console.log("════ React Flow 节点几何 ════");
  nodes.forEach((n) => {
    console.log(`  ${n.id}`);
    console.log(`     ${n.typeCls}  ${n.rect.w}×${n.rect.h}  style=${n.styleW||'-'}×${n.styleH||'-'}`);
    console.log(`     transform=${n.transform}`);
  });

  /* ② 找 group 节点的 fiber，读它的 props（含节点 data） */
  const expr2 = `
    (function(){
      const g = document.querySelector('.react-flow__node-group');
      if (!g) return JSON.stringify({ err: 'no group node' });
      const fk = Object.keys(g).find(k => k.startsWith('__reactFiber$'));
      let fiber = g[fk];
      // 往上找 data 里有 position/width 的 props
      const found = [];
      let d = 0;
      while (fiber && d < 25) {
        const p = fiber.memoizedProps;
        if (p) {
          const keys = Object.keys(p);
          if (keys.includes('data') || keys.includes('position') || keys.includes('width') || keys.includes('node')) {
            let snap = {};
            for (const k of keys.slice(0, 20)) {
              const v = p[k];
              if (v === null || v === undefined || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') snap[k] = v;
              else if (typeof v === 'object') {
                try { snap[k] = JSON.parse(JSON.stringify(v)); } catch(e) { snap[k] = '[obj]'; }
              }
            }
            found.push({ depth: d, type: typeof fiber.type === 'function' ? (fiber.type.name||'fn') : String(fiber.type), props: snap });
          }
        }
        fiber = fiber.return; d++;
      }
      return JSON.stringify(found);
    })()
  `;
  const r2 = await evaluate(expr2);
  const chain = JSON.parse(r2.result?.result?.value || "[]");
  console.log("\n════ group 节点的 fiber props（前 3 层）════");
  chain.slice(0, 3).forEach((c) => {
    console.log(`\n  [depth ${c.depth}] ${c.type}`);
    console.log("   " + JSON.stringify(c.props).slice(0, 900));
  });

  /* ③ React Flow 实例（window 上可能有 store） */
  const expr3 = `
    (function(){
      const rf = document.querySelector('.react-flow');
      if (!rf) return JSON.stringify({ err: 'no .react-flow' });
      const fk = Object.keys(rf).find(k => k.startsWith('__reactFiber$'));
      let fiber = rf[fk];
      let d = 0, res = [];
      while (fiber && d < 20) {
        const p = fiber.memoizedProps;
        if (p && (p.nodes || p.nodeTypes)) {
          res.push({
            depth: d,
            hasNodes: Array.isArray(p.nodes) ? p.nodes.length : 'no',
            nodeTypes: p.nodeTypes ? Object.keys(p.nodeTypes) : null,
            nodesSample: Array.isArray(p.nodes) ? p.nodes.slice(0, 4).map(n => ({
              id: n.id, type: n.type, position: n.position, style: n.style,
              parentId: n.parentId, extent: n.extent, width: n.width, height: n.height,
              dataKeys: n.data ? Object.keys(n.data) : null
            })) : null
          });
        }
        fiber = fiber.return; d++;
      }
      return JSON.stringify(res);
    })()
  `;
  const r3 = await evaluate(expr3);
  const inst = JSON.parse(r3.result?.result?.value || "[]");
  console.log("\n════ React Flow 实例数据 ════");
  console.log(JSON.stringify(inst, null, 2).slice(0, 2500));

  fs.writeFileSync("D:/应用盘/CanvasReplica/_xiaoyunque/rf-group.json", JSON.stringify({ nodes, chain, inst }, null, 2));
  console.log("\n✅ 已存 rf-group.json");
  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
