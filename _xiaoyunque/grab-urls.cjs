/**
 * 抓取小云雀画布应用的 JS bundle
 * 用 CDP 直接读页面上已加载的 script src，找出所有 chunk
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const OUT = "D:/应用盘/CanvasReplica/_xiaoyunque";
const PORT = 9333;

function cdp(pathname) {
  return new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port: PORT, path: pathname }, (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => {
        try { resolve(JSON.parse(d)); } catch (e) { reject(new Error(d.slice(0, 200))); }
      });
    }).on("error", reject);
  });
}

(async () => {
  const list = await cdp("/json/list");
  const page = list.find((t) => t.type === "page" && /xiaoyunque/.test(t.url));
  if (!page) {
    console.log("❌ 没有小云雀页面");
    return;
  }
  console.log("页面:", page.url.slice(0, 100));
  console.log("标题:", page.title);

  // 用 CDP WebSocket 执行 JS 取所有 script src
  const WebSocket = require("ws");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++msgId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  ws.on("message", (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m.result);
      pending.delete(m.id);
    }
  });

  await new Promise((r) => ws.on("open", r));

  const expr = `JSON.stringify({
    scripts: [...document.querySelectorAll('script[src]')].map(s => s.src),
    resources: performance.getEntriesByType('resource').filter(e => e.name.endsWith('.js')).map(e => e.name),
    bodyLen: document.body.innerHTML.length,
    hasCanvas: !!document.querySelector('.stage, .viewport-layer, [class*=canvas]')
  })`;

  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  const data = JSON.parse(r.result.value);

  console.log("\n统计:");
  console.log("  script[src]:", data.scripts.length);
  console.log("  perf js   :", data.resources.length);
  console.log("  body 长度 :", data.bodyLen);
  console.log("  画布元素  :", data.hasCanvas);

  const all = [...new Set([...data.scripts, ...data.resources])].filter((u) => /^https?:/.test(u));
  console.log("\n全部 JS（去重后 " + all.length + "）:");
  all.forEach((u) => console.log("  " + u));

  fs.writeFileSync(path.join(OUT, "js-urls.json"), JSON.stringify(all, null, 2));
  console.log("\n✅ 已保存到 _xiaoyunque/js-urls.json");
  ws.close();
})().catch((e) => console.error("ERR:", e.message));
