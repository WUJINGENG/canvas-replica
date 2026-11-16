/**
 * assert-assetshell.mjs —— 资产库与首页同层级页面的外壳必须统一（2026-11-16 方案乙）
 *
 * 【问题（用户提出："同层级界面，风格要统一"）】
 *   资产库自带一套 project-layout / project-main / project-commandbar 骨架，
 *   而首页其他页用 .gallery-main / .gallery-head —— 后果：
 *     · 左右内边距 24px vs 首页 30px（切页面内容横向跳 6px）
 *     · 标题形态不同（58px 紧凑顶栏 vs 118px 大标题块）
 *     · .project-main 又画一遍与 .gallery-main 同参的背景（同一条样式两份定义）
 *     · 文件夹标题贴左边缘（.asset-folders padding 只有 2px），卡片却缩进 24px
 *     · 同一份统计显示两遍（副标题 + 工具栏）
 *
 * 【本断言锁什么】
 *   ① 资产库不再有第二套外壳（project-* 等一个都不许出现）
 *   ② 用的是首页那套类名
 *   ③ 内边距与首页内容网格对齐（28px / 标题 30px）
 *   ④ 统计只显示一次
 *   ⑤ 合理差异保留（分类标签栏、文件夹分组、密度切换）
 *   ⑥ 其他页签组件没被牵连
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

/** 剥离注释（本项目已多次被自己的注释命中判据）*/
const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

const page = readFileSync(join(ROOT, "src/app/gallery/AssetLibraryPage.tsx"), "utf8");
const pageCode = codeOnly(page);
const libCss = readFileSync(join(ROOT, "src/styles/asset-library.css"), "utf8");
const appCss = readFileSync(join(ROOT, "src/styles/canvas-app.css"), "utf8");

console.log("\n── 一、资产库不再有第二套外壳 ──");
for (const c of ["project-layout", "project-main", "project-commandbar", "project-identity", "workspace-toolbar", "collection-heading", "browser-controls", "density-toggle"]) {
    eq(`tsx 里没有 .${c}`, pageCode.includes(c), false, "AssetLibraryPage.tsx");
}
for (const c of ["project-layout", "project-main", "project-commandbar", "project-identity", "workspace-toolbar", "collection-heading", "browser-controls"]) {
    eq(`CSS 里没有定义 .${c}`, new RegExp(`^\\s*\\.${c}[\\s,{:>]`, "m").test(codeOnly(libCss)), false, "asset-library.css");
}

console.log("\n── 二、用首页那套类名（与 GalleryMain 同构）──");
for (const c of ["gallery-main", "gallery-head", "gallery-title-row", "gallery-eyebrow", "gallery-sub", "gallery-head-actions"]) {
    eq(`tsx 使用 .${c}`, pageCode.includes(`"${c}"`), true, "");
}
eq("标题结构照 GalleryMain（eyebrow → h1 → p.gallery-sub）",
    /gallery-eyebrow[\s\S]{0,200}<h1[\s\S]{0,200}gallery-sub/.test(pageCode), true, "顺序一致");
eq("搜索框放在 gallery-head-actions 里（与首页按钮同区）",
    /gallery-head-actions[\s\S]{0,1200}search-box/.test(pageCode), true, "原来在 project-commandbar 里");
eq("密度切换用首页的 .ghost 按钮", /className="ghost"[\s\S]{0,400}(紧凑|density)/.test(pageCode), true, "原来是自己一套 density-toggle");

console.log("\n── 三、内边距与首页内容网格对齐 ──");
eq("首页内容网格基准 .grid 是 22px 28px 34px", /\.grid\[data-v-11564ed9\]\{[^}]*padding:22px 28px 34px/.test(appCss), true, "对齐目标");
eq(".asset-folders 左右改成 28px（原来 2px）", /\.asset-folders\[data-v-11564ed9\] \{[\s\S]{0,1200}?padding: 22px 28px 34px;/.test(appCss), true, "文件夹标题与卡片同竖线");
eq(".asset-items 不再二次缩进（padding 归零）", /\.asset-items \{[\s\S]{0,300}padding: 0;/.test(libCss), true, "缩进只在 .asset-folders 给一次");
eq("分类标签栏左右 30px（与 .gallery-head 同一条竖线）", /\.asset-type-tabs \{[\s\S]{0,200}padding: 2px 30px;/.test(libCss), true, "");
eq("搜索框高度 34px 对齐 .ghost", /\.search-box \{[\s\S]{0,200}height: 34px;/.test(libCss), true, "原来 32px");

console.log("\n── 四、统计只显示一次（原来两处重复）──");
{
    const subs = pageCode.match(/gallery-sub/g) ?? [];
    const headingCount = pageCode.match(/个画布文件夹/g) ?? [];
    eq("gallery-sub 只出现一次", subs.length, 1, "");
    eq("「个画布文件夹」只出现一次（工具栏那份已删）", headingCount.length, 1, "原来副标题与工具栏各一份");
    eq("没有残留的「个文件夹 · N 个文件」重复统计", /visible\.length \+ " 个文件夹/.test(pageCode), false, "");
}

console.log("\n── 五、合理差异保留（不统一的部分仍在）──");
eq("分类标签栏保留", pageCode.includes("asset-type-tabs"), true, "资产库内容分类多，首页无对应");
eq("文件夹分组保留", pageCode.includes("asset-folders"), true, "按画布分组是资产库语义");
eq("密度切换保留（只是换了按钮样式）", /aria-label="切换紧凑布局"/.test(pageCode), true, "");
eq("空态样式已补（原来裸奔）", /\.asset-library-empty \{[\s\S]{0,240}color: var\(--ink-faint\)/.test(libCss), true, "");

console.log("\n── 六、其他页签组件未被牵连 ──");
for (const f of ["MaterialConfigTable.tsx", "CategoryConfigTable.tsx", "VocabPanel.tsx", "GeneralMaterialsTable.tsx"]) {
    const src = readFileSync(join(ROOT, "src/app/gallery", f), "utf8");
    eq(`${f} 不依赖 project-*`, /project-(layout|main|commandbar|identity)/.test(src), false, "");
}

console.log(`\n[资产库外壳统一] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
