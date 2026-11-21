/**
 * 挖 selectionToolbar 的实现：
 *   ① 用 CSS 类名精确定位（selectionToolbarButton-b1DLX3）
 *   ② 读按钮的 __reactProps$ 上的 onClick（React 合成事件的真实 handler）
 *   ③ 顺着 fiber 往上找 selectionToolbar 组件，导出它的完整源码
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
      ws.send(
        JSON.stringify({
          id: myId,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true, awaitPromise: true },
        }),
      );
    });

  /* ① 每个按钮的 react props（含 onClick） */
  const r1 = await ev(`
    (function(){
      const btns = [...document.querySelectorAll('button[class*="selectionToolbarButton"]')];
      const out = [];
      for (const b of btns) {
        const pk = Object.keys(b).find(k => k.startsWith('__reactProps$'));
        const fk = Object.keys(b).find(k => k.startsWith('__reactFiber$'));
        const rec = { text: (b.textContent||'').trim(), props: {}, fiberType: null };
        if (pk) {
          for (const [k, v] of Object.entries(b[pk])) {
            rec.props[k] = typeof v === 'function' ? String(v) : (typeof v === 'object' ? '[obj]' : v);
          }
        }
        if (fk) {
          let f = b[fk], d = 0;
          while (f && d < 12) {
            const t = f.type;
            if (typeof t === 'function') { rec.fiberType = t.name || 'fn'; }
            // 找 memoizedProps 里有 onClick 的层
            const mp = f.memoizedProps || {};
            if (mp.onClick && !rec.parentOnClick) rec.parentOnClick = String(mp.onClick);
            if (mp.action && !rec.action) rec.action = JSON.stringify(mp.action).slice(0, 300);
            f = f.return; d++;
          }
        }
        out.push(rec);
      }
      return JSON.stringify(out);
    })()
  `);
  const btns = JSON.parse(r1.result?.result?.value || "[]");
  console.log("════ 4 个按钮的 react props ════");
  btns.forEach((b) => {
    console.log(`\n  【${b.text}】fiberType=${b.fiberType}`);
    for (const [k, v] of Object.entries(b.props || {})) {
      console.log(`     ${k} = ${String(v).slice(0, 200)}`);
    }
    if (b.parentOnClick) console.log(`     parentOnClick = ${b.parentOnClick.slice(0, 250)}`);
  });

  /* ② 向上找 selectionToolbar 组件，导出源码 */
  const r2 = await ev(`
    (function(){
      const el = document.querySelector('[class*="selectionToolbar"]');
      if (!el) return JSON.stringify({ err: 'no toolbar' });
      const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
      let f = el[fk];
      const found = [];
      let d = 0;
      while (f && d < 30) {
        const t = f.type;
        if (typeof t === 'function') {
          const src = String(t);
          const name = t.name || '(anon)';
          // 只看和 toolbar/selection/group 有关的
          if (/toolbar|selection|group|collapse/i.test(name)) {
            found.push({ d, name, len: src.length, source: src });
          }
        }
        f = f.return; d++;
      }
      return JSON.stringify(found.map(x => ({ d: x.d, name: x.name, len: x.len })));
    })()
  `);
  const comps = JSON.parse(r2.result?.result?.value || "[]");
  console.log("\n════ selectionToolbar 相关组件 ════");
  comps.forEach((c) => console.log(`  [d${c.d}] ${c.name}  (${c.len} 字符)`));

  /* ③ 导出最大的那个 */
  if (comps.length) {
    const biggest = comps.reduce((a, b) => (a.len > b.len ? a : b));
    const r3 = await ev(`
      (function(){
        const el = document.querySelector('[class*="selectionToolbar"]');
        const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
        let f = el[fk], d = 0;
        while (f && d < 30) {
          const t = f.type;
          if (typeof t === 'function' && (t.name === ${JSON.stringify(biggest.name)})) {
            return JSON.stringify({ name: t.name, source: String(t) });
          }
          f = f.return; d++;
        }
        return JSON.stringify({ err: 'not found' });
      })()
    `);
    const r3d = JSON.parse(r3.result?.result?.value || "{}");
    if (r3d.source) {
      const file = `D:/应用盘/CanvasReplica/_xiaoyunque/component_${biggest.name}.js`;
      fs.writeFileSync(file, r3d.source);
      console.log(`\n✅ 已导出 ${biggest.name} → ${file}  (${(r3d.source.length / 1024).toFixed(1)}KB)`);
      console.log("\n前 1200 字符:");
      console.log(r3d.source.slice(0, 1200));
    }
  }

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
