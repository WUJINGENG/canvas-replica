const fs = require("fs");
const path = require("path");
const https = require("https");

const SPILL_IDS = process.argv[2];   // 含 canvas/page chunkIds 的文件
const SPILL_MAP = process.argv[3];   // 含 hash/命名映射的文件
const OUT = "D:/应用盘/CanvasReplica/_xiaoyunque/chunks";
const BASE = "https://lf3-lv-buz.vlabstatic.com/obj/image-lvweb-buz/ies/pippit/platform_xyq/static/js/async/";
fs.mkdirSync(OUT, { recursive: true });

const rawIds = fs.readFileSync(SPILL_IDS, "utf8");
const rawMap = fs.readFileSync(SPILL_MAP, "utf8");
const both = rawIds + rawMap;

// hash 映射
const hashMap = new Map();
let m;
const hmRe = /(\d{2,7})\s*:\s*\\"([a-f0-9]{10})\\"/g;
while ((m = hmRe.exec(both)) !== null) hashMap.set(m[1], m[2]);

// 命名映射
const nameMap = new Map();
const nmRe = /(\d{2,7})\s*:\s*\\"([a-z0-9\-\/()]+)\\"(?=\s*[,}])/g;
while ((m = nmRe.exec(both)) !== null) {
  if (m[2].includes("/") || /page$|layout$/.test(m[2])) nameMap.set(m[1], m[2]);
}

// canvas/page chunkIds —— 多种转义形式都试
let canvasIds = [];
for (const re of [
  /\\"canvas\/page\\":\{\\"chunkIds\\":\[([0-9,]+)\]/,
  /"canvas\/page":\{"chunkIds":\[([0-9,]+)\]/,
  /canvas\/page[^\[]*\[([0-9,]{20,})\]/,
]) {
  const mm = both.match(re);
  if (mm) { canvasIds = mm[1].split(",").map(s=>s.trim()); break; }
}
console.log("hash映射:", hashMap.size, " 命名映射:", nameMap.size, " canvasIds:", canvasIds.length);
if (!canvasIds.length) { console.log("❌ 仍拿不到 chunkIds"); process.exit(1); }

const items = [];
for (const id of canvasIds) {
  const hash = hashMap.get(id);
  if (!hash) continue;
  const name = nameMap.get(id) || id;
  items.push({ id, name, hash, url: BASE + name + "." + hash + ".js" });
}
console.log("可拼URL:", items.length);
console.log("示例:", items[0] && items[0].url);

function get(url) {
  return new Promise((resolve) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) { res.resume(); resolve(null); return; }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks)));
    }).on("error", () => resolve(null));
  });
}

(async () => {
  if (!items.length) return;
  const probe = await get(items[0].url);
  console.log("\n探路结果:", probe ? `✅ ${(probe.length/1024).toFixed(0)}KB` : "❌ 404/失败");
  if (!probe) return;

  let ok = 0, totalBytes = 0;
  const queue = [...items];
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const it = queue.shift();
      const dest = path.join(OUT, it.name.replace(/[/()]/g, "_") + "." + it.hash + ".js");
      if (fs.existsSync(dest) && fs.statSync(dest).size > 100) { ok++; continue; }
      const buf = await get(it.url);
      if (buf) { fs.writeFileSync(dest, buf); ok++; totalBytes += buf.length; }
    }
  });
  await Promise.all(workers);
  console.log(`✅ 下载 ${ok}/${items.length}，共 ${(totalBytes/1024/1024).toFixed(2)}MB`);

  // 搜索
  const kws = ["整组执行","解组","展开","折叠","一键整理","collapse","collapsed","解散"];
  const files = fs.readdirSync(OUT).filter(f => f.endsWith(".js"));
  console.log(`\n本地 chunk 文件: ${files.length}`);
  const hits = {};
  for (const kw of kws) hits[kw] = [];
  for (const f of files) {
    const c = fs.readFileSync(path.join(OUT, f), "utf8");
    for (const kw of kws) if (c.includes(kw)) hits[kw].push({ f, n: c.split(kw).length - 1, size: c.length });
  }
  for (const kw of kws) {
    console.log(`\n【${kw}】${hits[kw].length} 文件`);
    hits[kw].slice(0,6).forEach(h => console.log(`   ${h.f} ×${h.n} (${(h.size/1024).toFixed(0)}KB)`));
  }
  fs.writeFileSync(path.join(OUT, "_hits.json"), JSON.stringify(hits, null, 2));
})();