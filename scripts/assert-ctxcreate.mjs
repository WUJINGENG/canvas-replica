/**
 * assert-ctxcreate.mjs —— 画布空白处右键 → 新建节点面板（2026-11-16）
 *
 * 【用户实测（截图证实）】
 *   标的画布空白处右键 → 弹出创建菜单（添加卡片 / 生成节点 / 创作工具），
 *   同时底部工具条的「+」按钮变蓝进入选中态。
 *
 * 【我们改前的状态】
 *   只有三个入口：拖线到空白、卡片右键、「+」按钮。
 *   空白右键落到**浏览器原生菜单** —— 因为 eventBoundary 的 CONTEXT_OWNERS 是空数组，
 *   而且 stage 上没有 onContextMenu。
 *
 * 【改法】
 *   在 <div className="stage"> 上接 onContextMenu，走**同一个 createOpen 通道**
 *   （不新增面板/状态/样式）。卡片自己的右键已 stopPropagation，两种语境互不打架。
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};

const stage = readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8");
const card = readFileSync(join(ROOT, "src/app/editor/nodes/NodeCard.tsx"), "utf8");
const tools = readFileSync(join(ROOT, "src/app/editor/CanvasTools.tsx"), "utf8");
const panel = readFileSync(join(ROOT, "src/app/editor/QuickCreatePanel.tsx"), "utf8");

/* 只取 stage 那个元素上的 onContextMenu 块 */
const stageBlockStart = stage.indexOf('className={["stage"');
const stageBlock = stage.slice(stageBlockStart, stageBlockStart + 1400);

console.log("\n── 一、空白右键已接到创建菜单 ──");
eq("stage 元素上有 onContextMenu", /onContextMenu=\{\(e\) => \{/.test(stageBlock), true, "原来没有 → 落到浏览器菜单");
eq("先 preventDefault（不弹浏览器菜单）", /e\.preventDefault\(\)/.test(stageBlock), true, "");
eq("走同一个 createOpen 通道", /setCreateOpen\(true\)/.test(stageBlock), true, "★不新增面板/状态");
eq("空白语境 = menuArrange false", /setMenuArrange\(false\)/.test(stageBlock), true, "卡片右键才是整理菜单");
eq("空白语境 = 无上游（菜单不过滤）", /setPendingLink\(null\)/.test(stageBlock), true, "");
eq("位置口径与其它入口一致（舞台局部 +8）", /e\.clientX - rect\.left \+ 8/.test(stageBlock), true, "同 onEmptyDrop / onCardContextMenu");

console.log("\n── 二、两种右键语境互不打架 ──");
eq("卡片右键 stopPropagation（不冒泡到 stage）", /onCardContextMenu[\s\S]{0,80}e\.stopPropagation\(\)/.test(card), true, "NodeCard.tsx");
eq("卡片右键仍走 menuArrange true（整理语境）", /setMenuArrange\(true\)/.test(stage), true, "");

console.log("\n── 三、「+」按钮选中态已存在（截图里变蓝）──");
eq("CanvasTools 用 createOpen 上 on/expanded 类", /"create-trigger",\s*createOpen/.test(tools), true, "改前就有，只是右键打不开面板");
eq("createOpen 传给 CanvasTools", /createOpen=\{createOpen\}/.test(stage), true, "");

console.log("\n── 四、面板内容与标的截图分组一致 ──");
for (const sec of ["添加卡片", "生成节点", "创作工具"]) {
    eq(`分组「${sec}」存在`, panel.includes(sec), true, "");
}
for (const item of ["分组", "文本节点", "便签", "上传文件", "生成卡片", "Midjourney", "Agent 节点", "多维表格节点"]) {
    eq(`菜单项「${item}」存在`, panel.includes(item), true, "");
}

console.log("\n── 五、没有第二套面板（不新增 owner）──");
{
    const files = [
        "src/app/editor/EditorStage.tsx",
        "src/app/editor/QuickCreatePanel.tsx",
    ].map((f) => readFileSync(join(ROOT, f), "utf8"));
    eq("只有一处渲染 QuickCreatePanel", (files[0].match(/<QuickCreatePanel/g) ?? []).length, 1, "");
    eq("没有新建的 contextmenu 专用组件", /ContextMenuPanel|RightClickMenu/.test(files.join("\n")), false, "");
}

console.log(`\n[空白右键创建菜单] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
