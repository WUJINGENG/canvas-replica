/**
 * 从小云雀页面 spill 提取 chunk 映射，下载 canvas/page 的 55 个 chunk，
 * 搜「整组执行 / 解组 / 展开 / 折叠 / 一键整理」定位实现。
 */
const fs = require("fs");
const path = require("path");
const https = require("https");

const SPILL = process.argv[2];
const OUT = "D:/应用盘/CanvasReplica/_xiaoyunque/chunks";
const BASE = "https://lf3-lv-buz.vlabstatic.com/obj/image-lvweb-buz/ies/pippit/platform_xyq/static/js/";

fs.mkdirSync(OUT, { recursive: true });

/* 1. 提取全部 id → hash 映射 */
const raw = fs.readFileSync(SPILL, "utf8");
const mapRe = /(\d{5,7})\s*:\s*\\"([a-f0-9]{10,12})\\"/g;
const idToHash = new Map();
let m;
while ((m = mapRe.exec(raw)) !== null) {
  idToHash.set(m[1], m[2]);
}
console.log("映射表:", idToHash.size, "条");

/* 2. 提取 canvas/page 的 chunkIds */
const canvasMatch = raw.match(/\\"canvas\/page\\":\{\\"chunkIds\\":\[([0-9,]+)\]/);
if (!canvasMatch) {
  console.log("❌ 未找到 canvas/page chunkIds");
  process.exit(1);
}
const canvasIds = canvasMatch[1].split(",").map((s) => s.trim());
console.log("canvas/page chunkIds:", canvasIds.length);

/* 3. 拼出下载地址 */
const urls = [];
const missing = [];
for (const id of canvasIds) {
  const hash = idToHash.get(id);
  if (!hash) {
    missing.push(id);
    continue;
  }
  urls.push({ id, hash, url: BASE + id + "." + hash + ".js" });
}
console.log("可下载:", urls.length, " 缺映射:", missing.length, missing.slice(0, 5).join(","));

/* 4. 下载（并发 6） */
function download(url, dest) {
  return new Promise((resolve) => {
    const f = fs.createWriteStream(dest);
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          f.close();
          fs.unlinkSync(dest);
          resolve({ ok: false, status: res.statusCode });
          return;
        }
        res.pipe(f);
        f.on("finish", () => {
          f.close();
          resolve({ ok: true, size: fs.statSync(dest).size });
        });
      })
      .on("error", () => {
        f.close();
        resolve({ ok: false, status: "ERR" });
      });
  });
}

(async () => {
  let done = 0;
  const results = [];
  const queue = [...urls];
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const item = queue.shift();
      const dest = path.join(OUT, item.id + "." + item.hash + ".js");
      if (fs.existsSync(dest) && fs.statSync(dest).size > 100) {
        results.push({ ...item, cached: true });
        done++;
        continue;
      }
      const r = await download(item.url, dest);
      results.push({ ...item, ...r });
      done++;
      if (done % 10 === 0) console.log("  下载", done, "/", urls.length);
    }
  });
  await Promise.all(workers);

  const okCount = results.filter((r) => r.ok !== false).length;
  console.log("\n✅ 下载完成:", okCount, "/", urls.length);

  /* 5. 搜索关键词 */
  console.log("\n════ 搜索关键词 ════");
  const keywords = ["整组执行", "解组", "展开", "折叠", "一键整理", "collapse", "collapsed", "解散"];
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith(".js"));
  const hits = {};
  for (const kw of keywords) hits[kw] = [];

  for (const f of files) {
    const p = path.join(OUT, f);
    const content = fs.readFileSync(p, "utf8");
    for (const kw of keywords) {
      if (content.includes(kw)) {
        hits[kw].push({ file: f, size: content.length });
      }
    }
  }

  for (const kw of keywords) {
    console.log(`\n【${kw}】命中 ${hits[kw].length} 个文件`);
    hits[kw].slice(0, 6).forEach((h) => console.log(`   ${h.file}  (${h.size} 字符)`));
  }

  fs.writeFileSync(path.join(OUT, "_hits.json"), JSON.stringify(hits, null, 2));
  console.log("\n✅ 命中清单: _xiaoyunque/chunks/_hits.json");
})();
