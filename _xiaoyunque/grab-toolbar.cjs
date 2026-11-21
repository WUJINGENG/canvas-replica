/**
 * 抓「选中组」时出现的工具条：整组执行 / 解组 / 折叠 / 添加到工具箱
 *   ① 全量扫 DOM 里的按钮文案（含 hover 才显示的）
 *   ② 从这些按钮的 fiber 反查组件名和 handler
 *   ③ 拿到 handler 的源码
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

  /* 全量按钮（不过滤可见性），找目标文案 */
  const r = await ev(`
    (function(){
      const all = [...document.querySelectorAll('button, [role=button], [role=menuitem], div')];
      const hits = [];
      const wanted = ['整组执行','解组','折叠','展开','添加到工具箱'];
      for (const el of all) {
        const t = (el.textContent || '').trim();
        if (!t || t.length > 30) continue;
        for (const w of wanted) {
          if (t === w || t.includes(w)) {
            const rect = el.getBoundingClientRect();
            hits.push({
              match: w,
              tag: el.tagName,
              cls: (el.className||'').toString().slice(0, 80),
              text: t,
              aria: el.getAttribute('aria-label') || '',
              title: el.getAttribute('title') || '',
              visible: rect.width > 0 && rect.height > 0,
              rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) },
              childCount: el.children.length
            });
            break;
          }
        }
      }
      return JSON.stringify(hits);
    })()
  `);
  const hits = JSON.parse(r.result?.result?.value || "[]");
  console.log("════ 找到的目标元素 ════");
  if (!hits.length) {
    console.log("  ❌ 一个都没找到（可能工具条已消失，或文案不在 textContent 里）");
  }
  hits.forEach((h) => {
    console.log(`  【${h.match}】<${h.tag}> "${h.text}"`);
    console.log(`     cls=${h.cls}`);
    console.log(`     aria="${h.aria}" title="${h.title}"  可见=${h.visible}  rect=${JSON.stringify(h.rect)}`);
  });

  /* 如果找到，读它的 fiber 拿 handler 源码 */
  if (hits.length) {
    const target = hits.find((h) => h.tag === "BUTTON") || hits[0];
    const expr2 = `
      (function(){
        const all = [...document.querySelectorAll('button, [role=button]')];
        const el = all.find(e => (e.textContent||'').trim() === ${JSON.stringify(target.text)});
        if (!el) return JSON.stringify({ err: 'not found by text' });
        const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
        if (!fk) {
          const pk = Object.keys(el).find(k => k.startsWith('__reactProps$'));
          if (pk) {
            const props = el[pk];
            const out = {};
            for (const [k,v] of Object.entries(props)) out[k] = typeof v === 'function' ? String(v).slice(0, 600) : (typeof v === 'string' ? v : typeof v);
            return JSON.stringify({ fromProps: out });
          }
          return JSON.stringify({ err: 'no fiber/props', keys: Object.keys(el).slice(0,10) });
        }
        let fiber = el[fk];
        const chain = [];
        let d = 0;
        while (fiber && d < 20) {
          const t = fiber.type;
          const p = fiber.memoizedProps || {};
          const handlers = {};
          for (const [k,v] of Object.entries(p)) {
            if (typeof v === 'function' && /on[A-Z]|handle/i.test(k)) handlers[k] = String(v).slice(0, 400);
          }
          chain.push({
            d,
            type: typeof t === 'function' ? (t.name || 'fn') : String(t),
            handlers,
            textProp: typeof p.children === 'string' ? p.children : (p.label || p.title || null)
          });
          fiber = fiber.return; d++;
        }
        return JSON.stringify(chain);
      })()
    `;
    const r2 = await ev(expr2);
    const chain = JSON.parse(r2.result?.result?.value || "[]");
    console.log("\n════ fiber 链与 handler ════");
    chain.forEach((c) => {
      console.log(`\n  [d${c.d}] ${c.type}`);
      if (c.textProp) console.log(`     text="${c.textProp}"`);
      for (const [k, v] of Object.entries(c.handlers || {})) {
        console.log(`     ${k}: ${v.slice(0, 300)}`);
      }
    });
    fs.writeFileSync("D:/应用盘/CanvasReplica/_xiaoyunque/group-toolbar-fiber.json", JSON.stringify({ hits, chain }, null, 2));
    console.log("\n✅ 已存 group-toolbar-fiber.json");
  } else {
    fs.writeFileSync("D:/应用盘/CanvasReplica/_xiaoyunque/group-toolbar-fiber.json", JSON.stringify({ hits: [], note: "未找到，工具条可能已消失" }, null, 2));
  }

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
