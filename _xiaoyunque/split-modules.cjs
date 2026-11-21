/**
 * 系统性提取：按 rspack 模块边界切分 302758 大文件，
 * 把包含目标代码的整个模块导出来，保证拿到的是完整模块（含边界/依赖/引用）。
 */
const fs = require("fs");
const P = "D:/应用盘/CanvasReplica/_xiaoyunque/all/302758.a7a34d6c3d.js";
const OUT = "D:/应用盘/CanvasReplica/_xiaoyunque/modules";
fs.mkdirSync(OUT, { recursive: true });

const c = fs.readFileSync(P, "utf8");
console.log("文件长度:", (c.length / 1024 / 1024).toFixed(1), "MB");

/* rspack 模块边界：形如  "821635(e,t,r){"  或  "26111(e,t,r){" */
const moduleRe = /[{,]\s*(\d{2,7})\s*\(\s*([a-zA-Z_$][\w$]*)\s*,\s*([a-zA-Z_$][\w$]*)\s*,\s*([a-zA-Z_$][\w$]*)\s*\)\s*\{/g;

const modules = [];
let m;
while ((m = moduleRe.exec(c)) !== null) {
  modules.push({ id: m[1], start: m.index, argNames: [m[2], m[3], m[4]] });
}
console.log("识别到模块数:", modules.length);

/* 计算每个模块的结束位置（下一个模块开始 或 文件尾）*/
for (let i = 0; i < modules.length; i++) {
  modules[i].end = i + 1 < modules.length ? modules[i + 1].start : c.length;
  modules[i].len = modules[i].end - modules[i].start;
}

/* 目标关键词（用大写 unicode 转义）*/
const toEsc = (s) =>
  [...s].map((ch) => (ch.codePointAt(0) > 127 ? "\\u" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0") : ch)).join("");

const targets = {
  "group-collapse-action": toEsc("折叠"),
  "group-execute": toEsc("整组执行"),
  "group-ungroup": toEsc("解组"),
  "group-background": toEsc("背景色"),
  "group-arrange": toEsc("排列"),
  setGroupCollapsed: "setGroupCollapsed",
  layoutMenu: "layout-menu",
  groupBgColor: "group-background-color",
  selectionToolbar: "selectionToolbarButton",
  arrangeNodes: "arrangeNodes",
  autoLayout: "auto_layout_nodes",
};

/* 找出每个目标所属的模块 */
const found = {};
for (const [name, kw] of Object.entries(targets)) {
  found[name] = [];
  for (const mod of modules) {
    const body = c.slice(mod.start, mod.end);
    if (body.includes(kw)) {
      found[name].push({ id: mod.id, len: mod.len, start: mod.start });
    }
  }
}

console.log("\n════ 目标 → 所属模块 ════");
for (const [name, arr] of Object.entries(found)) {
  console.log(`\n【${name}】${arr.length} 个模块`);
  arr.slice(0, 6).forEach((a) => console.log(`   module ${a.id}  ${(a.len / 1024).toFixed(0)}KB  @${a.start}`));
}

/* 导出所有命中的模块（去重），跳过超大模块 */
const toExport = new Set();
for (const arr of Object.values(found)) {
  for (const a of arr) if (a.len < 800000) toExport.add(a.id);
}
console.log(`\n待导出模块: ${toExport.size} 个`);

let total = 0;
for (const mod of modules) {
  if (!toExport.has(mod.id)) continue;
  if (mod.len > 800000) {
    console.log(`  跳过 ${mod.id}（${(mod.len / 1024 / 1024).toFixed(1)}MB 过大）`);
    continue;
  }
  const body = c.slice(mod.start, mod.end);
  fs.writeFileSync(`${OUT}/module_${mod.id}.js`, body);
  total += body.length;
}
console.log(`✅ 已导出 ${toExport.size} 个模块，共 ${(total / 1024 / 1024).toFixed(2)}MB → _xiaoyunque/modules/`);
