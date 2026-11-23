/**
 * assert-quickmenu-group.ts —— 组卡上那条按钮条的四项功能（2026-11-21）
 *
 * ══════════ 用户 2026-11-21 的最终口径 ══════════
 *   「我们组卡上面有一个按钮条，你只是新增即可，
 *     把之前做的，折叠，背景色，整理，解组，重新补充新增」
 *
 *   所以这四项都在 **CardQuickMenu**（既有那条黑胶囊）里，不是新建工具条。
 *   之前我造了 SelectionToolbar.tsx 整套 —— 已删除。
 *
 * ══════════ 四项各自的源码依据 ══════════
 *   折叠   —— 小云雀 group-collapse/expand（模块 243592 + 12249 的 320/180）
 *   背景色 —— 小云雀 group-background-color（模块 739517 eF/e$ + 509171 色板）
 *   整理   —— 小云雀 layout-menu 的 5 项下拉（模块 739517 eq + 405226 arrangeNodes）
 *   解组   —— 小云雀 ungroup
 *
 * 断言：
 *   A 四项都在（且删除保留）
 *   B 折叠：尺寸 320×180、文案随状态切换
 *   C 背景色：弹窗（不是平铺）、8 色、存色值、能读回来
 *   D 整理：下拉 5 项（不是直接执行）
 *   E 排列算法对齐源码（静默 return / 真图分层 / 轴相反 / +40 偏移）
 *   F 没有第二个工具条（SelectionToolbar 已删）
 */

import { readFileSync, existsSync } from "node:fs";
import {
    GROUP_COLLAPSED_W,
    GROUP_COLLAPSED_H,
    GROUP_BACKGROUND_PALETTE,
    groupBackgroundOf,
    groupBackgroundOptionOf,
    GROUP_BACKGROUND_OPACITY,
} from "@/app/editor/business/groupRules";
import {
    ARRANGE_LAYOUTS,
    ARRANGE_LABEL,
    layeringOf,
    arrangeSimple,
    GAP_F_DC_HORIZONTAL,
    GAP_F_DC_VERTICAL,
    GROUP_PAD_LIKE,
    type ArrangeRect,
} from "@/app/editor/business/groupArrange";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const read = (p: string) => readFileSync(p, "utf8");
const strip = (s: string) =>
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

const menu = strip(read("src/app/editor/nodes/CardQuickMenu.tsx"));
const menuRaw = read("src/app/editor/nodes/CardQuickMenu.tsx");
const stage = strip(read("src/app/editor/EditorStage.tsx"));
const stageRaw = read("src/app/editor/EditorStage.tsx");
const gnode = strip(read("src/app/editor/nodes/GroupNode.tsx"));
const css = read("src/styles/canvas-app.css");

/* ═══ A 四项都在（删除保留）═══ */
{
    ok("A1 ★折叠在（collapse 规则）", /id: "collapse"/.test(menu));
    ok("A2 ★背景色在（group-bg 规则）", /id: "group-bg"/.test(menu));
    ok("A3 ★整理在（arrange 规则）", /id: "arrange"/.test(menu));
    ok("A4 ★解组在（ungroup 规则）", /id: "ungroup"/.test(menu));
    ok("A5 ★删除保留（delete 规则还在）", /id: "delete"/.test(menu));
    ok("A6 四项都只对组显示（when: kind === group）", (() => {
        const g = ["collapse", "group-bg", "ungroup"];
        return g.every((id) => {
            const i = menu.indexOf(`id: "${id}"`);
            return i > 0 && /kind === "group"/.test(menu.slice(i, i + 400));
        });
    })());
}

/* ═══ B 折叠 ═══ */
{
    ok("B1 ★折叠宽 = 320（小云雀 x2）", GROUP_COLLAPSED_W === 320, GROUP_COLLAPSED_W);
    ok("B2 ★折叠高 = 180（小云雀 yq）", GROUP_COLLAPSED_H === 180, GROUP_COLLAPSED_H);
    ok("B3 折叠文案随状态切换（折叠/展开）", /isGroupCollapsed\(.*\) \? "展开" : "折叠"/.test(menu));
    ok("B4 折叠里显示预览拼贴（不是窄条）", /group-collapsed-body/.test(gnode));
    ok("B5 最多 6 个预览", /PREVIEW_MAX = 6/.test(read("src/app/editor/business/groupCollapsedPreview.ts")));
    ok("B6 溢出显示 +N", /\+\{preview\.hiddenCount\}/.test(gnode));
    ok("B7 底部「包含 N 项内容」", /包含 \{children\.length\} 项内容/.test(gnode));
    /* 图标在 iconOf 注入回调里取（布局算法不该直接依赖业务节点定义）*/
    ok("B8 ★预览块用卡片自己的图标（titleIconOf）",
        /titleIconOf\(m\.nodeType\)/.test(gnode));
    ok("B9 ★图标来源是 BUSINESS_NODE_SPECS 的 menu.icon", /BUSINESS_NODE_SPECS/.test(read("src/app/editor/business/titleIcon.ts")));
}

/* ═══ C 背景色 ═══ */
{
    ok("C1 ★背景色是弹窗（openMenu === \"background\"）", /openMenu === "background"/.test(menu));
    ok("C2 ★不再是平铺（没有 groupColorRow 变量）", !/const groupColorRow/.test(menu));
    ok("C3 色板 8 项", GROUP_BACKGROUND_PALETTE.length === 8);
    ok("C4 透明度 0.3", GROUP_BACKGROUND_OPACITY === 0.3);
    ok("C5 ★存色值能读回来（修过的 bug）", groupBackgroundOf({ background: "#964243" }) === "#964243");
    ok("C6 按 id 存也能读（兼容）", groupBackgroundOf({ background: "red" }) === "#964243");
    ok("C7 default（无 color）→ null = 清除", groupBackgroundOf({ background: "default" }) === null);
    ok("C8 反查：色值 → 色板项", groupBackgroundOptionOf("#964243").id === "red");
    ok("C9 ★选中项打勾", /✓/.test(menuRaw) || /group-bg-check/.test(menu));
    ok("C10 ★选完自动关菜单", /onPickGroupBackground\?\.\(.*\);\s*\n\s*setOpenMenu\(null\)/.test(menu));
    ok("C11 ★写入前走安全校验", /isSafeGroupBackground/.test(stage));
    ok("C12 折叠卡背景走 ::before + 0.3", /\.group-node-collapsed\[data-v-11564ed9\]::before/.test(css));
}

/* ═══ D 整理下拉 ═══ */
{
    ok("D1 ★整理是下拉（openMenu === \"arrange\"）", /openMenu === "arrange"/.test(menu));
    ok("D2 ★不再直接执行 onArrange（解构里已移除）", !/^\s+onArrange,/m.test(menu));
    ok("D3 ★下拉 5 项（不是 6 个对齐混进来）", ARRANGE_LAYOUTS.length === 5, ARRANGE_LAYOUTS.length);
    ok("D4 每项都有中文名", ARRANGE_LAYOUTS.every((l) => !!ARRANGE_LABEL[l]));
    ok("D5 下拉项带 data-arrange-action（可测）", /data-arrange-action=\{layout\}/.test(menu));
    ok("D6 ★选完自动关", /onArrangeByLayout\?\.\(layout\);\s*\n\s*setOpenMenu\(null\)/.test(menu));
}

/* ═══ E 排列算法对齐源码（模块 405226 arrangeNodes）═══ */
{
    const fn = (() => {
        const i = stage.indexOf("const arrangeGroupContentsByLayout");
        if (i < 0) return "";
        const rest = stage.slice(i);
        const j = rest.indexOf("\n    const ");
        return j > 0 ? rest.slice(0, j) : rest.slice(0, 5000);
    })();
    ok("E1 ★作用域解析失败静默 return（源码 `if(!a)return`）",
        /if \(!group\) return;/.test(fn) && !/setToast/.test(fn));
    ok("E2 ★成员<2 静默 return（源码 `r.length>=2?...:void 0`）",
        /if \(members\.length < 2\) return;/.test(fn) && !/setToast/.test(fn));
    ok("E3 ★导图族走独立分支", /horizontal-directed-cluster/.test(fn));
    ok("E4 ★用**组内连线**判断（不是坐标猜）",
        /innerEdges/.test(fn) && /connections\.filter/.test(fn));
    ok("E5 ★有连线 → 拓扑分层（layeringOf）", /layeringOf\(members\.map/.test(fn));
    ok("E6 ★无连线 → 退化 f() 且轴相反", /const opposite = horizontal \? "vertical" : "horizontal"/.test(fn));
    ok("E7 ★退化用 F() 的 gap", /GAP_F_DC_HORIZONTAL|GAP_F_DC_VERTICAL/.test(fn));
    /*
     * ★ 2026-11-22 口径修正：原来断言「退化后 +qy(40) 偏移」，
     *   但那与组框公式（groupBoundsOf：PAD 18 / HEAD 52）不一致 →
     *   每排一次组框右移 22px、上移 30px（用户截图：按连线分层后组框与成员错位）。
     *   现在偏移统一成 (GROUP_PAD, GROUP_HEAD + GROUP_PAD) = (18, 70)，
     *   与「一键整理」的落位 `t.y + 52 + 18` 一致，反复点不漂移。
     */
    ok(
        "E8 ★退化后偏移 = (PAD, HEAD+PAD)，与组框公式同口径",
        /\+ GROUP_PAD,/.test(fn) && /\+ GROUP_HEAD \+ GROUP_PAD,/.test(fn),
    );
    ok("E9 ★偏移基准 = 成员包围盒 base（不是组框旧值，脏框可自愈）", /base\.x \+ \(p\.x - minX\)/.test(fn) && /const base = groupBoundsOf\(members, visualH\)/.test(fn));
    ok("E10 ★排完重算组框（Q(nodes,parentId)）", /groupBoundsOf\(kids, visualH\)/.test(fn));
    ok("E11 其他三种走 arrangeSimple", /arrangeSimple\(rects, layout\)/.test(fn));
}

/* ═══ E2 分层算法本身 ═══ */
{
    /* 链：a→b→c → 层 0,1,2 */
    const chain = layeringOf(["a", "b", "c"], [{ from: "a", to: "b" }, { from: "b", to: "c" }]);
    ok("E12 ★链式分层 a=0 b=1 c=2", chain.get("a") === 0 && chain.get("b") === 1 && chain.get("c") === 2,
        { a: chain.get("a"), b: chain.get("b"), c: chain.get("c") });

    /* 菱形：a→b, a→c, b→d, c→d → d 取**最长路径** = 2 */
    const diamond = layeringOf(["a", "b", "c", "d"], [
        { from: "a", to: "b" }, { from: "a", to: "c" }, { from: "b", to: "d" }, { from: "c", to: "d" },
    ]);
    ok("E13 ★菱形取最长路径（d=2）", diamond.get("d") === 2, diamond.get("d"));

    /* 自环 / 重复边 / 外部端点 → 忽略 */
    const messy = layeringOf(["a", "b"], [
        { from: "a", to: "a" }, { from: "a", to: "b" }, { from: "a", to: "b" }, { from: "a", to: "zzz" },
    ]);
    ok("E14 自环/重复/外部端点被忽略", messy.get("a") === 0 && messy.get("b") === 1);

    /* 空输入不崩 */
    ok("E15 空输入不崩", layeringOf([], []).size === 0);
}

/* ═══ F 没有第二个工具条 ═══ */
{
    ok("F1 ★SelectionToolbar.tsx 已删除（不造第二套）",
        !existsSync("src/app/editor/nodes/SelectionToolbar.tsx"));
    ok("F2 ★EditorStage 里没有 SelectionToolbar 引用", !/SelectionToolbar/.test(stage));
    ok("F4 四项都在既有的 .card-quick-menu 里（不新建容器）", /className="card-quick-menu"/.test(menu));
}

/* ═══ G 折叠态排列：规则在算法层（用户要求「不是禁用，写规则」）═══ */
{
    ok("G1 ★不是 UI disabled（CardQuickMenu 里没有 arrange 的 disabled）",
        !/disabled=\{rule\.id === "arrange"/.test(menu));
    ok("G2 ★折叠判据在 arrangeGroupContents 算法入口", (() => {
        const i = stage.indexOf("const arrangeGroupContents = ");
        return i > 0 && /if \(isGroupCollapsed\(group\)\) return;/.test(stage.slice(i, i + 1200));
    })());
    ok("G3 ★折叠判据也在 arrangeGroupContentsByLayout 入口", (() => {
        const i = stage.indexOf("const arrangeGroupContentsByLayout");
        return i > 0 && /if \(isGroupCollapsed\(group\)\) return;/.test(stage.slice(i, i + 1200));
    })());
    ok("G4 两处判据（不是一个入口有、另一个漏）",
        (stage.match(/if \(isGroupCollapsed\(group\)\) return;/g) ?? []).length === 2);
    /*
     * ★ 2026-11-21 撤回「统一组框算法」——那是基于错误诊断的改动。
     *
     * 源码里两个功能本来就是**两套**组框口径，不能统一：
     *   · 整理 = 标的 FA L50963-50964 → 按**公式**重算（PAD*2 + 每列最大宽 + 间距）
     *   · 排列 = 标的 arrangeNodes → Q() 精确**包围盒**（minX-qy / maxX+qy）
     * 我们对应：整理用 grid.bounds，排列用 groupBoundsOf —— 各自对齐各自源码。
     */
    ok("G5 ★整理收尾用 groupBoundsOf 重算完整框（x/y 也要修，不只 w/h）", (() => {
        const a = stage.indexOf("const arrangeGroupContents = ");
        const b = stage.indexOf("const arrangeGroupContentsByLayout");
        return /groupBoundsOf\(kids, visualH\)/.test(stage.slice(a, b)) && /const base = groupBoundsOf\(members, visualH\)/.test(stage.slice(a, b));
    })());
    ok("G6 ★排列走 Q 的包围盒（groupBoundsOf）", (() => {
        const b = stage.indexOf("const arrangeGroupContentsByLayout");
        return /groupBoundsOf\(kids, visualH\)/.test(stage.slice(b, b + 3000));
    })());
    /*
     * ★ 2026-11-21 口径变更：标的拖拽中**完全不重算组框**（jP 只改 DOM transform），
     *   组框是松手时 Kg 才贴合。原来这两条断言的是我照小云雀自造的 groupBoundsGrowOf，
     *   该函数已删除（标的不存在）。
     */
    ok("G7 ★拖拽中不扩组框（groupBoundsGrowOf 已删）",
        !stage.includes("groupBoundsGrowOf") && !read("src/app/editor/business/groupRules.ts").includes("groupBoundsGrowOf"));
    ok("G8 ★onDragMove 只写位置，组框等松手再算", (() => {
        const i2 = stage.indexOf("onDragMove:");
        const seg = stage.slice(i2, i2 + 900);
        return /commitGroupMembership\(items\)/.test(seg) && !/groupBoundsOf/.test(seg);
    })());
}

/* ═══ H 折叠态瀑布流（用户指出「图标实现逻辑肯定与你写的不一样」）═══ */
{
    const prev = read("src/app/editor/business/groupCollapsedPreview.ts");
    ok("H1 ★列数按**组宽**算（round(w/160)）", /PREVIEW_COL_BASE = 160/.test(prev) && /byWidth/.test(prev));
    /*
     * ★ 2026-11-23 用户定稿：**删掉瀑布流，改等分图标网格**。
     *
     * 为什么删：小云雀的块是**图片缩略图**（能按 objectFit 填满格子，比例有意义）；
     *   我们的成员是业务卡，**没有缩略图**，只有图标。
     *   用图标的格子去套图片比例 = 格子大小不一却装同样大小的图标 = 大片空白，
     *   用户实测反馈「表格长和宽被压缩的痕迹」。
     *
     * 保留的（小云雀这几点是对的）：最多 6 个、+N 徽章、列数按组宽算。
     */
    ok("H2 ★不再按宽高比算权重（无缩略图时比例无意义）", !/heightWeight: 1 \/ aspect/.test(prev));
    ok("H3 ★不再有瀑布流「塞最矮列」", !/heights\[i\]! < heights\[shortest\]!/.test(prev));
    ok("H4 ★不再有列内权重归一化", !/heightWeight \/ sum\) \* 100/.test(prev));
    ok("H5 ★不再有比例夹紧常量（3/4 ~ 16/9 已删）", !/PREVIEW_ASPECT_MIN/.test(prev) && !/PREVIEW_ASPECT_MAX/.test(prev));
    ok("H6 最多 6 个", /PREVIEW_MAX = 6/.test(prev));
    ok("H7 ★渲染用 CSS grid 等分（每块尺寸一致）", /group-collapsed-grid/.test(gnode) && /data-collapsed-columns=\{preview\.colCount\}/.test(gnode));
    ok("H8 折叠态无文字标签（纯图标，同小云雀）", !/>\{item\.label\}</.test(gnode));
}

/* ═══ I 背景色层（展开态也是 30% 独立层）═══ */
{
    ok("I1 ★展开态 background 是默认底（不再吃 --group-bg）",
        !/\.group-node\[data-v-11564ed9\] \{[\s\S]{0,400}?background: var\(--group-bg/.test(css));
    ok("I2 ★展开态色层走 ::before + 30%", /\.group-node\[data-v-11564ed9\]::before[\s\S]{0,300}?opacity: var\(--group-bg-opacity, 0\.3\)/.test(css));
    ok("I3 ★色层圆角 inherit（跟组卡形状，不写死 36）",
        /\.group-node\[data-v-11564ed9\]::before[\s\S]{0,300}?border-radius: inherit/.test(css));
    ok("I4 ★折叠卡圆角 12（跟我项目卡片，不是小云雀的 36）", /\.group-node-collapsed\[data-v-11564ed9\] \{[\s\S]{0,400}?border-radius: 12px/.test(css));
    ok("I5 内容压在色层上（z-index:1）", /\.group-node\[data-v-11564ed9\] > \* \{[\s\S]{0,120}?z-index: 1/.test(css));
}

console.log(`[组卡按钮条四项] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
