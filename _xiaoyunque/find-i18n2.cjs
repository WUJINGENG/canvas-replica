/**
 * 继续挖小云雀 —— 换思路：
 *   ① 检查 localStorage / sessionStorage / IndexedDB 里有没有语言包
 *   ② 列出页面所有 fetch/XHR 过的 URL（性能条目里可能有语言包）
 *   ③ 检查 window 上是否有 i18n 实例（i18next / react-intl / 自研 t()）
 *   ④ 从已知的「分组」DOM 元素读它所在组件的完整 fiber，找 i18n key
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

  /* ① 找 i18n 实例 */
  const expr1 = `
    (function(){
      const out = { i18nLike: [], locale: null, storageKeys: {} };
      // window 上的 i18n
      for (const k of Object.keys(window)) {
        if (/^i18n|^intl|^__i18n|locale|localeData/i.test(k)) {
          try { out.i18nLike.push({ k, type: typeof window[k] }); } catch(e) {}
        }
      }
      // localStorage
      try {
        out.storageKeys.local = Object.keys(localStorage).slice(0, 40);
      } catch(e) {}
      try {
        out.storageKeys.session = Object.keys(sessionStorage).slice(0, 40);
      } catch(e) {}
      // document 上的语言
      out.locale = document.documentElement.lang || document.body.getAttribute('lang');
      return JSON.stringify(out);
    })()
  `;
  const r1 = await ev(expr1);
  console.log("════ ① i18n 实例 / 存储键 ════");
  console.log(JSON.stringify(JSON.parse(r1.result?.result?.value || "{}"), null, 2).slice(0, 1500));

  /* ② 所有网络资源 URL（找语言包 json） */
  const expr2 = `
    (function(){
      const all = performance.getEntriesByType('resource').map(e => e.name);
      const jsonLike = all.filter(u => /\\.json|locale|i18n|lang|message/i.test(u));
      return JSON.stringify({ total: all.length, jsonLike: jsonLike.slice(0, 30) });
    })()
  `;
  const r2 = await ev(expr2);
  const d2 = JSON.parse(r2.result?.result?.value || "{}");
  console.log("\n════ ② 网络资源 ════");
  console.log("  总数:", d2.total);
  console.log("  语言包候选:", JSON.stringify(d2.jsonLike));

  /* ③ 从「分组」按钮的 fiber 找 i18n key 或原始文案来源 */
  const expr3 = `
    (function(){
      const btns = [...document.querySelectorAll('button')];
      const target = btns.find(b => (b.textContent||'').trim() === '分组');
      if (!target) return JSON.stringify({ err: 'no button' });
      const fk = Object.keys(target).find(k => k.startsWith('__reactFiber$'));
      let fiber = target[fk];
      const chain = [];
      let d = 0;
      while (fiber && d < 15) {
        const p = fiber.memoizedProps;
        if (p) {
          const ks = Object.keys(p);
          const interesting = ks.filter(k => /children|text|label|title|i18n|t\\(|content|message/i.test(k));
          if (interesting.length) {
            const snap = {};
            for (const k of interesting) {
              const v = p[k];
              if (typeof v === 'string') snap[k] = v;
              else if (typeof v === 'function') snap[k] = '[fn]';
              else if (v && typeof v === 'object') { try { snap[k] = JSON.stringify(v).slice(0, 100); } catch(e) {} }
            }
            chain.push({ d, type: typeof fiber.type === 'function' ? (fiber.type.name||'fn') : String(fiber.type), props: snap });
          }
        }
        fiber = fiber.return; d++;
      }
      return JSON.stringify(chain);
    })()
  `;
  const r3 = await ev(expr3);
  console.log("\n════ ③ 分组按钮的文案来源（fiber props）════");
  console.log(JSON.stringify(JSON.parse(r3.result?.result?.value || "[]"), null, 2).slice(0, 1800));

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
