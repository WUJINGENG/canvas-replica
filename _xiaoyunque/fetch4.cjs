/**
 * 按 urls.txt 批量下载，然后搜索卡片分组/折叠相关关键词。
 */
const fs = require("fs");
const path = require("path");
const https = require("https");

const LIST = "D:/应用盘/CanvasReplica/_xiaoyunque/urls.txt";
const OUT = "D:/应用盘/CanvasReplica/_xiaoyunque/all";
fs.mkdirSync(OUT, { recursive: true });

const urls = fs.readFileSync(LIST, "utf8").split(/\r?\n/).filter((u) => u.startsWith("http"));
console.log("待下载:", urls.length);

function get(url) {
  return new Promise((resolve) => {
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
      })
      .on("error", () => resolve(null));
  });
}

(async () => {
  let ok = 0;
  let bytes = 0;
  const failed = [];
  const queue = [...urls];
  const workers = Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const url = queue.shift();
      const name = url.split("/").pop();
      const dest = path.join(OUT, name);
      if (fs.existsSync(dest) && fs.statSync(dest).size > 100) {
        ok++;
        continue;
      }
      const buf = await get(url);
      if (buf) {
        fs.writeFileSync(dest, buf);
        ok++;
        bytes += buf.length;
      } else failed.push(name);
    }
  });
  await Promise.all(workers);
  console.log(`✅ 成功 ${ok}/${urls.length}  共 ${(bytes / 1024 / 1024).toFixed(1)}MB`);
  if (failed.length) console.log("❌ 失败:", failed.join(", "));

  /* 搜索 */
  console.log("\n════ 搜索卡片分组/折叠 ════");
  const kws = [
    "整组执行",
    "解组",
    "展开",
    "折叠",
    "一键整理",
    "解散分组",
    "分组",
    "创建分组",
    "collapse",
    "collapsed",
  ];
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith(".js"));
  const hits = {};
  for (const kw of kws) hits[kw] = [];
  for (const f of files) {
    const c = fs.readFileSync(path.join(OUT, f), "utf8");
    for (const kw of kws) {
      const n = c.split(kw).length - 1;
      if (n > 0) hits[kw].push({ f, n, size: c.length });
    }
  }
  for (const kw of kws) {
    console.log(`\n【${kw}】${hits[kw].length} 文件`);
    hits[kw]
      .sort((a, b) => b.n - a.n)
      .slice(0, 8)
      .forEach((h) => console.log(`   ${h.f} ×${h.n} (${(h.size / 1024).toFixed(0)}KB)`));
  }
  fs.writeFileSync(path.join(OUT, "_hits.json"), JSON.stringify(hits, null, 2));
  console.log("\n✅ 命中清单已存 _hits.json");
})();
