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
    ok("B5 最多 6 个预览", /COLLAPSED_PREVIEW_MAX = 6/.test(gnode));
    ok("B6 溢出显示 +N", /\+{overflow}/.test(gnode));
    ok("B7 底部「包含 N 项内容」", /包含 \{children\.length\} 项内容/.test(gnode));
    ok("B8 ★预览块用卡片自己的图标（titleIconOf）", /titleIconOf\(member\.nodeType\)/.test(gnode));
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
    ok("E8 ★退化后 +qy(40) 偏移", /GROUP_PAD_LIKE/.test(fn));
    ok("E9 ★偏移是相对组左上（绝对坐标 + group.x/y）", /group\.x \+ \(p\.x - minX\)/.test(fn));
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
    ok("F3 ★CSS 里没有 .selection-toolbar 残留", !/\.selection-toolbar/.test(css));
    ok("F4 四项都在既有的 .card-quick-menu 里（不新建容器）", /className="card-quick-menu"/.test(menu));
}

console.log(`[组卡按钮条四项] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
