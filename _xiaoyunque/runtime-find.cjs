/**
 * 运行时定位：在已登录的画布页面里直接执行 JS，
 * 找出「分组 / 折叠 / 整理」这些功能的真实实现位置。
 *
 * 思路（运行时判断，不靠猜 URL）：
 *   1. 读页面 DOM，找到工具条上的真实按钮文案（确认用户看到的就是这个页面）
 *   2. 从 window 上找 webpack/rspack 的模块注册表，遍历模块拿源码字符串
 *   3. 在源码里搜目标关键词 → 反查属于哪个 chunk（__webpack_require__.m / .u）
 */
const fs = require("fs");
const WebSocket = require("ws");

const PORT = 9333;
const TARGET = process.argv[2];

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
  const page = TARGET ? list.find((t) => t.id === TARGET) : list.find((t) => t.type === "page" && /xiaoyunque/.test(t.url));
  if (!page) {
    console.log("❌ 找不到页面");
    return;
  }
  console.log("页面:", page.title);
  console.log("URL :", page.url.slice(0, 110));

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
        JSON.stringify({
          id: myId,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true, awaitPromise: true },
        }),
      );
    });

  /* ── 1. 页面真实状态 ── */
  const step1 = await evaluate(`
    JSON.stringify({
      title: document.title,
      url: location.href,
      // 所有可见按钮文案（找「整组执行/解组/展开」）
      buttonTexts: [...document.querySelectorAll('button')].map(b => (b.textContent||'').trim()).filter(t => t && t.length < 12),
      // 是否有画布容器
      canvasLike: [...document.querySelectorAll('[class]')].map(e => e.className).filter(c => typeof c === 'string' && /canvas|stage|viewport/.test(c)).slice(0, 20),
      // 全局加载器
      hasWebpack: !!window.webpackChunkplatform_xyq,
      hasRspack: !!window.rspackChunkplatform_xyq,
      globalKeys: Object.keys(window).filter(k => /webpack|rspack|chunk/i.test(k))
    })
  `);
  const d1 = JSON.parse(step1.result?.result?.value || "{}");
  console.log("\n════ 1. 页面状态 ════");
  console.log("  title:", d1.title);
  console.log("  按钮文案:", (d1.buttonTexts || []).slice(0, 40).join(" | "));
  console.log("  画布类名:", (d1.canvasLike || []).slice(0, 10).join(", "));
  console.log("  全局加载器:", d1.globalKeys);

  /* ── 2. 从加载器拿模块表 ── */
  const step2 = await evaluate(`
    (function(){
      const ld = window.rspackChunkplatform_xyq || window.webpackChunkplatform_xyq;
      if (!ld) return JSON.stringify({ err: 'no loader' });
      // 触发一次：注册一个回调拿 require
      let req = null;
      try {
        ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      } catch(e) { return JSON.stringify({ err: 'push fail: ' + e.message }); }
      if (!req) return JSON.stringify({ err: 'no require captured' });
      const m = req.m || {};
      const keys = Object.keys(m);
      return JSON.stringify({
        moduleCount: keys.length,
        sample: keys.slice(0, 10),
        hasC: typeof req.c === 'function',
        hasU: typeof req.u === 'function'
      });
    })()
  `);
  const d2 = JSON.parse(step2.result?.result?.value || "{}");
  console.log("\n════ 2. 模块注册表 ════");
  console.log("  ", JSON.stringify(d2).slice(0, 400));

  /* ── 3. 遍历模块搜关键词 ── */
  const step3 = await evaluate(`
    (function(){
      const ld = window.rspackChunkplatform_xyq || window.webpackChunkplatform_xyq;
      let req = null;
      ld.push([[Math.random().toString(36).slice(2)], {}, function(r){ req = r; }]);
      const m = req.m || {};
      const kws = ['整组执行', '解组', '一键整理', '分组', '折叠'];
      const found = {};
      kws.forEach(k => found[k] = []);
      for (const id of Object.keys(m)) {
        let src = '';
        try { src = String(m[id]); } catch(e) { continue; }
        if (!src || src.length > 3000000) continue;
        for (const kw of kws) {
          if (src.includes(kw)) found[kw].push({ id, len: src.length });
        }
      }
      return JSON.stringify({ total: Object.keys(m).length, found });
    })()
  `);
  const d3raw = step3.result?.result?.value;
  if (step3.result?.exceptionDetails) {
    console.log("\n⚠ 执行异常:", JSON.stringify(step3.result.exceptionDetails).slice(0, 300));
  }
  let d3 = {};
  try {
    d3 = JSON.parse(d3raw || "{}");
  } catch (e) {
    console.log("\n⚠ 返回非 JSON:", String(d3raw).slice(0, 300));
  }
  console.log("\n════ 3. 模块内关键词命中 ════");
  console.log("  模块总数:", d3.total);
  for (const [kw, arr] of Object.entries(d3.found || {})) {
    console.log(`\n  【${kw}】${arr.length} 个模块`);
    arr.slice(0, 8).forEach((h) => console.log(`     module ${h.id}  (${(h.len / 1024).toFixed(0)}KB)`));
  }

  fs.writeFileSync(
    "D:/应用盘/CanvasReplica/_xiaoyunque/runtime-find.json",
    JSON.stringify({ page: { title: page.title, url: page.url }, state: d1, loader: d2, hits: d3 }, null, 2),
  );
  console.log("\n✅ 结果已存 _xiaoyunque/runtime-find.json");

  ws.close();
}

main().catch((e) => console.error("ERR:", e.message));
