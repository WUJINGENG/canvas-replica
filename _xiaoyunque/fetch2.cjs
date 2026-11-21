/**
 * 用真实 rspack 运行时规则下载 canvas/page 的 chunk。
 *
 * 关键（从页面运行时里读出来的，不是猜的）：
 *   前缀 l.p = "//lf3-lv-buz.vlabstatic.com/obj/image-lvweb-buz/ies/pippit/platform_xyq/"
 *   路径 l.u(e) = "static/js/async/" + (命名映射[e] || e) + "." + (hash映射[e]) + ".js"
 */
const fs = require("fs");
const path = require("path");
const https = require("https");

const SPILL = process.argv[2];
const OUT = "D:/应用盘/CanvasReplica/_xiaoyunque/chunks";
const BASE = "https://lf3-lv-buz.vlabstatic.com/obj/image-lvweb-buz/ies/pippit/platform_xyq/static/js/async/";

fs.mkdirSync(OUT, { recursive: true });

const raw = fs.readFileSync(SPILL, "utf8");

/* 1. 提取 hash 映射：{286720:"64b1a13cc2",...} */
const hashMap = new Map();
const hmRe = /(\d{2,7})\s*:\s*\\"([a-f0-9]{10})\\"/g;
let m;
while ((m = hmRe.exec(raw)) !== null) hashMap.set(m[1], m[2]);
console.log("hash 映射:", hashMap.size);

/* 2. 提取命名映射：{286720:"canvas/page",...}（只有部分 chunk 有名字） */
const nameMap = new Map();
const nmRe = /(\d{2,7})\s*:\s*\\"([a-z0-9\-\/()]+)\\"(?=\s*[,}])/g;
while ((m = nmRe.exec(raw)) !== null) {
  // 只收看起来像路由名的（含 / 或以 page|layout 结尾）
  if (m[2].includes("/") || /page$|layout$/.test(m[2])) nameMap.set(m[1], m[2]);
}
console.log("命名映射:", nameMap.size);

/* 3. canvas/page 的 chunkIds */
const canvasMatch = raw.match(/\\"canvas\/page\\":\{\\"chunkIds\\":\[([0-9,]+)\]/);
const canvasIds = canvasMatch ? canvasMatch[1].split(",").map((s) => s.trim()) : [];
console.log("canvas/page chunkIds:", canvasIds.length);

/* 4. 拼 URL（按 rspack 规则：有名字用名字，没名字用 id） */
const items = [];
const noHash = [];
for (const id of canvasIds) {
  const hash = hashMap.get(id);
  if (!hash) {
    noHash.push(id);
    continue;
  }
  const name = nameMap.get(id) || id;
  items.push({ id, name, hash, url: BASE + name + "." + hash + ".js" });
}
console.log("可拼 URL:", items.length, " 缺 hash:", noHash.length, noHash.slice(0, 6).join(","));

/* 5. 实测第一个 */
function head(url) {
  return new Promise((resolve) => {
    https
      .get(url, (res) => {
        res.resume();
        resolve({ status: res.statusCode });
      })
      .on("error", (e) => resolve({ status: "ERR " + e.message }));
  });
}

(async () => {
  const probe = await head(items[0].url);
  console.log("\n探路:", items[0].url);
  console.log("  HTTP", probe.status);

  if (probe.status !== 200) {
    console.log("❌ 路径仍不对，停止批量下载");
    return;
  }

  /* 6. 批量下载 */
  function download(url, dest) {
    return new Promise((resolve) => {
      https
        .get(url, (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            resolve(false);
            return;
          }
          const f = fs.createWriteStream(dest);
          res.pipe(f);
          f.on("finish", () => {
            f.close();
            resolve(true);
          });
        })
        .on("error", () => resolve(false));
    });
  }

  let ok = 0;
  const queue = [...items];
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const it = queue.shift();
      const dest = path.join(OUT, it.name.replace(/[/()]/g, "_") + "." + it.hash + ".js");
      if (fs.existsSync(dest) && fs.statSync(dest).size > 100) {
        ok++;
        continue;
      }
      if (await download(it.url, dest)) ok++;
    }
  });
  await Promise.all(workers);
  console.log("\n✅ 下载成功:", ok, "/", items.length);

  /* 7. 搜索 */
  console.log("\n════ 搜索关键词 ════");
  const kws = ["整组执行", "解组", "展开", "折叠", "一键整理", "collapse", "collapsed", "解散", "group"];
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith(".js"));
  const hits = {};
  for (const kw of kws) hits[kw] = [];
  for (const f of files) {
    const c = fs.readFileSync(path.join(OUT, f), "utf8");
    for (const kw of kws) if (c.includes(kw)) hits[kw].push({ f, n: c.split(kw).length - 1 });
  }
  for (const kw of kws) {
    console.log(`\n【${kw}】命中 ${hits[kw].length} 文件`);
    hits[kw].slice(0, 8).forEach((h) => console.log(`   ${h.f}  ×${h.n}`));
  }
  fs.writeFileSync(path.join(OUT, "_hits.json"), JSON.stringify(hits, null, 2));
})();
