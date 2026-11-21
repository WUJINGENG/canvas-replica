/**
 * 在当前画布页面上，把「组」的完整能力挖出来。
 * 不猜关键词，直接读 React Flow 的数据 + 组件 props + 所有和 group 相关的事件处理器。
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
  const ev = (expression) =>
    new Promise((resolve) => {
      const myId = ++id;
      pending.set(myId, resolve);
      ws.send(
        JSON.stringify({
          id: myId,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true, awaitPromise: true },
        }),
      );
    });

  /* ① 当前页面所有可见文案（找工具条） */
  const r0 = await ev(`
    (function(){
      const vis = el => { const r = el.getBoundingClientRect(); return r.width>0 && r.height>0; };
      const texts = [...document.querySelectorAll('button,[role=button],[role=menuitem]')]
        .filter(vis)
        .map(e => ({ t: (e.textContent||'').trim().slice(0,20), title: e.getAttribute('title')||'', aria: e.getAttribute('aria-label')||'' }))
        .filter(o => o.t || o.title || o.aria);
      return JSON.stringify({ count: texts.length, items: texts.slice(0, 80) });
    })()
  `);
  const d0 = JSON.parse(r0.result?.result?.value || "{}");
  console.log("════ ① 当前可见按钮/菜单（", d0.count, "个）════");
  (d0.items || []).forEach((o, i) => {
    if (i < 60) console.log(`   "${o.t}"  title="${o.title}"  aria="${o.aria}"`);
  });

  /* ② group 节点的 React Flow 数据 + 所有 group 相关字段 */
  const r1 = await ev(`
    (function(){
      const rf = document.querySelector('.react-flow');
      const fk = Object.keys(rf).find(k => k.startsWith('__reactFiber$'));
      let fiber = rf[fk], d = 0, props = null;
      while (fiber && d < 30) {
        const p = fiber.memoizedProps;
        if (p && Array.isArray(p.nodes) && p.nodes.length) { props = p; break; }
        fiber = fiber.return; d++;
      }
      if (!props) return JSON.stringify({ err: 'no nodes' });
      const g = props.nodes.find(n => n.type === 'group');
      const kids = props.nodes.filter(n => n.parentId === (g && g.id));
      const edges = props.edges || [];
      return JSON.stringify({
        groupKeys: g ? Object.keys(g) : null,
        groupData: g ? g.data : null,
        groupStyle: g ? g.style : null,
        childCount: kids.length,
        childTypeSet: [...new Set(kids.map(k => k.type))],
        childKeysSample: kids[0] ? Object.keys(kids[0]) : null,
        childDataSample: kids[0] ? kids[0].data : null,
        nodeCount: props.nodes.length,
        edgeCount: edges.length,
        propKeys: Object.keys(props)
      });
    })()
  `);
  const d1 = JSON.parse(r1.result?.result?.value || "{}");
  console.log("\n════ ② group 节点数据 ════");
  console.log(JSON.stringify(d1, null, 2).slice(0, 2000));

  /* ③ 在页面 DOM 里找 group 的包裹元素，读它的全部 data-* 属性 */
  const r2 = await ev(`
    (function(){
      const g = document.querySelector('.react-flow__node-group');
      if (!g) return JSON.stringify({ err: 'no group dom' });
      const attrs = {};
      for (const a of g.getAttributeNames()) attrs[a] = g.getAttribute(a);
      // 内部结构
      const inner = [];
      const walk = (el, depth) => {
        if (depth > 2) return;
        for (const c of el.children) {
          inner.push({ d: depth, tag: c.tagName, cls: (c.className||'').toString().slice(0, 60), txt: (c.textContent||'').trim().slice(0, 25) });
          walk(c, depth + 1);
        }
      };
      walk(g, 0);
      return JSON.stringify({ attrs, inner: inner.slice(0, 30) });
    })()
  `);
  const d2 = JSON.parse(r2.result?.result?.value || "{}");
  console.log("\n════ ③ group DOM 属性与内部结构 ════");
  console.log("  属性:", JSON.stringify(d2.attrs, null, 2));
  console.log("  内部:");
  (d2.inner || []).forEach((x) => console.log(`    ${"  ".repeat(x.d)}<${x.tag} class="${x.cls}"> "${x.txt}"`));

  fs.writeFileSync(
    "D:/应用盘/CanvasReplica/_xiaoyunque/current-canvas.json",
    JSON.stringify({ buttons: d0, group: d1, dom: d2 }, null, 2),
  );
  console.log("\n✅ 已存 current-canvas.json");
  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
