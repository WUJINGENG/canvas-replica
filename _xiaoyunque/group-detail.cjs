/**
 * 继续挖小云雀：
 *   ① group 节点自己的 data 全部字段（找 collapsed 之类）
 *   ② 找 group 节点的 React 组件（type:"group" 的实现）→ 读函数源码
 *   ③ 找排列/布局相关函数（autoLayout / arrange / tidy）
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

  /* ① 全部节点的完整 data（重点 group） */
  const expr1 = `
    (function(){
      const rf = document.querySelector('.react-flow');
      const fk = Object.keys(rf).find(k => k.startsWith('__reactFiber$'));
      let fiber = rf[fk];
      let d = 0, props = null;
      while (fiber && d < 25) {
        const p = fiber.memoizedProps;
        if (p && Array.isArray(p.nodes) && p.nodes.length) { props = p; break; }
        fiber = fiber.return; d++;
      }
      if (!props) return JSON.stringify({ err: 'no nodes props' });
      const g = props.nodes.find(n => n.type === 'group');
      const children = props.nodes.filter(n => n.parentId === (g && g.id));
      return JSON.stringify({
        groupFull: g ? JSON.parse(JSON.stringify(g)) : null,
        childSample: children.slice(0, 3).map(c => JSON.parse(JSON.stringify(c))),
        childCount: children.length,
        allTypes: [...new Set(props.nodes.map(n => n.type))]
      }, null, 2);
    })()
  `;
  const r1 = await evaluate(expr1);
  const d1 = JSON.parse(r1.result?.result?.value || "{}");
  console.log("════ group 节点完整数据 ════");
  console.log(JSON.stringify(d1.groupFull, null, 2));
  console.log("\n子节点数:", d1.childCount);
  console.log("子节点样例:", JSON.stringify(d1.childSample?.[0], null, 2).slice(0, 800));
  console.log("\n所有节点类型:", JSON.stringify(d1.allTypes));

  /* ② 找 group 组件函数源码 */
  const expr2 = `
    (function(){
      const rf = document.querySelector('.react-flow');
      const fk = Object.keys(rf).find(k => k.startsWith('__reactFiber$'));
      let fiber = rf[fk];
      let d = 0, nodeTypes = null;
      while (fiber && d < 25) {
        const p = fiber.memoizedProps;
        if (p && p.nodeTypes) { nodeTypes = p.nodeTypes; break; }
        fiber = fiber.return; d++;
      }
      if (!nodeTypes) return JSON.stringify({ err: 'no nodeTypes' });
      const out = {};
      for (const [k, comp] of Object.entries(nodeTypes)) {
        if (typeof comp === 'function') {
          const src = String(comp);
          out[k] = { name: comp.name, len: src.length, head: src.slice(0, 200) };
        }
      }
      return JSON.stringify(out);
    })()
  `;
  const r2 = await evaluate(expr2);
  const d2 = JSON.parse(r2.result?.result?.value || "{}");
  console.log("\n════ nodeTypes 组件 ════");
  for (const [k, v] of Object.entries(d2)) {
    console.log(`  ${k}: ${v.name} (${v.len} 字符)`);
  }

  /* ③ 搜 window 上的布局/整理函数 */
  const expr3 = `
    (function(){
      const hits = [];
      for (const k of Object.keys(window)) {
        if (/layout|arrange|tidy|organize|autoAlign/i.test(k)) hits.push(k);
      }
      return JSON.stringify(hits.slice(0, 30));
    })()
  `;
  const r3 = await evaluate(expr3);
  console.log("\n════ window 上的布局相关键 ════");
  console.log("  ", r3.result?.result?.value);

  fs.writeFileSync("D:/应用盘/CanvasReplica/_xiaoyunque/xy-group-detail.json", JSON.stringify({ group: d1, nodeTypes: d2, winKeys: r3.result?.result?.value }, null, 2));
  console.log("\n✅ 已存 xy-group-detail.json");
  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
