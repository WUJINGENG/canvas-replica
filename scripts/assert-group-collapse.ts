/**
 * assert-group-collapse.ts —— 分组折叠 / 背景色的断言（2026-11-21）
 *
 * 用户要求：
 *   「新增实现排列，折叠，背景色，然后 UI 样式参考小云雀的」
 *   「背景色用我们便签节点的颜色共用」
 *
 * 来源：小云雀 `setGroupCollapsed`（rspack 模块 405226 反编译取证）
 *   data.collapsed = boolean
 *   data.expandedSize = {...}   ← ★ 记住折叠前尺寸，展开时恢复
 *
 * 等价替换点：
 *   它存 asset.content.data（React Flow 资产层）；我们存 node.params.business.group
 *   它靠 parentId 自动隐藏子节点；我们靠 positionedNodes 过滤
 *
 * 断言：
 *   A 状态读写（唯一入口 groupDisplayOf / isGroupCollapsed）
 *   B 折叠几何（groupCollapseGeometry 纯函数）
 *   C 渲染过滤（折叠组的成员不渲染）
 *   D 背景色（与便签共用色板）
 *   E 边界（老数据/幂等/嵌套）
 */

import { readFileSync } from "node:fs";
import {
    groupDisplayOf,
    isGroupCollapsed,
    groupCollapseGeometry,
    groupBackgroundOf,
    GROUP_COLLAPSED_H,
    GROUP_COLLAPSED_MIN_W,
    GROUP_BACKGROUND_PALETTE,
    GROUP_BACKGROUND_OPACITY,
    groupBackgroundOptionOf,
    isSafeGroupBackground,
    type GroupBounds,
} from "@/app/editor/business/groupRules";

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

const box = (x: number, y: number, w: number, h: number): GroupBounds => ({ x, y, w, h });
const nodeWith = (group: unknown) => ({ params: { business: { group } } });

/* ═══ A 状态读写 ═══ */
{
    ok("A1 无 params → 空状态（不猜默认）", Object.keys(groupDisplayOf({})).length === 0);
    ok("A2 collapsed=true 能读出", isGroupCollapsed(nodeWith({ collapsed: true })));
    ok("A3 collapsed=false → 未折叠", !isGroupCollapsed(nodeWith({ collapsed: false })));
    ok("A4 只有 truthy 的 true 才算折叠（不靠真假值宽松匹配）", !isGroupCollapsed(nodeWith({ collapsed: "yes" })));
    ok("A5 expandedSize 能读出四个数", (() => {
        const d = groupDisplayOf(nodeWith({ expandedSize: { x: 1, y: 2, w: 3, h: 4 } }));
        return d.expandedSize?.x === 1 && d.expandedSize?.h === 4;
    })());
    ok("A6 非法 expandedSize 被丢弃（NaN/缺字段都不收）", (() => {
        const d = groupDisplayOf(nodeWith({ expandedSize: { x: "a", y: 2, w: 3, h: 4 } }));
        return d.expandedSize === undefined;
    })());
    ok("A7 background 能读出", groupDisplayOf(nodeWith({ background: "blue" })).background === "blue");
    ok("A8 空 background 不算设过色", groupDisplayOf(nodeWith({ background: "" })).background === undefined);
}

/* ═══ B 折叠几何（等价小云雀 setGroupCollapsed）═══ */
{
    const current = box(100, 200, 800, 600);

    /* 折叠：高度变 GROUP_COLLAPSED_H，宽度不低于下限，并记住 expandedSize */
    const fold = groupCollapseGeometry({ current, display: {}, nextCollapsed: true });
    ok("B1 ★折叠后高度 = GROUP_COLLAPSED_H", fold.bounds.h === GROUP_COLLAPSED_H, fold.bounds);
    ok("B2 折叠后宽度不低于下限", fold.bounds.w >= GROUP_COLLAPSED_MIN_W);
    ok("B3 折叠不移动左上角", fold.bounds.x === 100 && fold.bounds.y === 200);
    ok("B4 ★折叠时记住 expandedSize（小云雀 expandedSize 的等价）",
        fold.display.expandedSize?.w === 800 && fold.display.expandedSize?.h === 600, fold.display);
    ok("B5 折叠后 collapsed=true", fold.display.collapsed === true);

    /* 展开：优先用 expandedSize，而不是按成员重算 */
    const expand = groupCollapseGeometry({
        current: fold.bounds,
        display: fold.display,
        nextCollapsed: false,
        fallbackExpanded: box(0, 0, 100, 100), // 故意给个错的兜底，验证优先用 expandedSize
    });
    ok("B6 ★展开恢复折叠前尺寸（优先 expandedSize，不是重算）",
        expand.bounds.w === 800 && expand.bounds.h === 600, expand.bounds);
    ok("B7 展开后清掉 expandedSize（避免下次折叠读到过期值）", expand.display.expandedSize === undefined);

    /* 幂等：已折叠再折叠，不改框 */
    const again = groupCollapseGeometry({ current: fold.bounds, display: fold.display, nextCollapsed: true });
    ok("B8 已折叠再折叠是幂等的", again.bounds === fold.bounds);

    /* 老数据：只有 collapsed 没有 expandedSize → 用兜底 */
    const legacy = groupCollapseGeometry({
        current: fold.bounds,
        display: { collapsed: true },
        nextCollapsed: false,
        fallbackExpanded: box(5, 6, 300, 400),
    });
    ok("B9 ★老数据无 expandedSize → 用 fallback 重算", legacy.bounds.w === 300 && legacy.bounds.h === 400, legacy.bounds);

    /* 连 expandedSize 也没有 → 至少不崩，退回当前 */
    const bare = groupCollapseGeometry({ current: fold.bounds, display: { collapsed: true }, nextCollapsed: false });
    ok("B10 完全无兜底也不崩（退回当前几何）", bare.bounds.w === fold.bounds.w);

    /* 背景色不影响几何 */
    const withBg = groupCollapseGeometry({ current, display: { background: "blue" }, nextCollapsed: true });
    ok("B11 背景色不干扰折叠几何", withBg.bounds.h === GROUP_COLLAPSED_H);
    ok("B12 折叠保留背景色设置", withBg.display.background === "blue");
}

/* ═══ C 渲染过滤（折叠组的成员不渲染）═══ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    /* 2026-11-24：上溯/防环/组卡不藏收进 groupRules.isHiddenByCollapse（行为断言见 check:groupvisibility）*/
    const rules = strip(read("src/app/editor/business/groupRules.ts"));
    ok("C0 ★positionedNodes 用唯一口径 isHiddenByCollapse 过滤", /nodes\.filter\(\(n\) => !isHiddenByCollapse\(n, byId\)\)/.test(stage));
    ok("C1 ★沿 groupId 上溯（支持嵌套组）", /while \(gid && !seen\.has\(gid\)\)/.test(rules));
    ok("C2 ★组卡本身不隐藏（只藏成员）", /node\.kind !== "group" && collapsedAncestorOf/.test(rules));
    ok("C3 有防环（seen）", /seen\.add\(gid\)/.test(rules));
    ok("C4 没有折叠组时走原路径（不多做排序）", /visible\.length === nodes\.length/.test(stage));

    const gnode = strip(read("src/app/editor/nodes/GroupNode.tsx"));
    const gnodeRaw = read("src/app/editor/nodes/GroupNode.tsx");
    const css = read("src/styles/canvas-app.css");
/* 折叠预览的瀑布流布局模块（2026-11-21：常量+算法在此，组件只消费）*/
const previewSrc = read("src/app/editor/business/groupCollapsedPreview.ts");

    /* ── 折叠态：预览拼贴（等价小云雀 M()）── */
    ok("C5 ★折叠时渲染预览拼贴，不渲染接收区", /collapsed \? \(/.test(gnode) && /group-collapsed-body/.test(gnode));
    ok("C6 组卡有折叠态类名", /group-node-collapsed/.test(gnode));
    ok("C7 ★最多 6 个预览成员（等价 slice(0,6)）", /PREVIEW_MAX = 6/.test(previewSrc));
    ok(
        "C8 ★溢出徽章 +N 与切片同源（不两处各算）",
        /\+\{preview\.hiddenCount\}/.test(gnode),
    );
    /* ★ 2026-11-21 变更：列数按**组宽**（round(w/160) 夹 1~3），不是按成员数 */
    ok("C11 ★列数按组宽算（不是成员数）", /PREVIEW_COL_BASE = 160/.test(previewSrc) && /byWidth/.test(previewSrc));
    ok(
        "C12 ★列数进 data 属性（CSS 不另抄一份）",
        /data-collapsed-columns=\{preview\.colCount\}/.test(gnode),
    );
    ok("C13 ★折叠卡背景色走 ::before 伪元素", /\.group-node-collapsed\[data-v-11564ed9\]::before/.test(css));
    ok("C14 ★::before 用 --group-bg + 0.3 透明度",
        /background: var\(--group-bg, transparent\)/.test(css) && /opacity: var\(--group-bg-opacity, 0\.3\)/.test(css));
    /*
     * ★ 2026-11-23 用户定稿：颜色全部走令牌（深色模式下必须自动跟随）。
     *   原来断言字面量 `background: #fff` —— 那条断言**固化了硬编码**，
     *   深色模式下列卡永远是白的。现在断言"用卡面令牌"。
     */
    ok(
        "C15 ★折叠卡本体用卡面令牌（深色模式自动跟随，不再硬编码白底）",
        /\.group-node-collapsed\[data-v-11564ed9\] \{[\s\S]{0,400}background: var\(--canvas-card-face\)/.test(css),
    );
    /*
     * 圆角：跟我们的卡片体系（不是小云雀的 36）。
     *   2026-11-23 折叠卡改图标网格后圆角取 12（块是 8，层次更清楚）。
     */
    ok(
        "C16 ★折叠卡圆角 12（跟我们的卡片，不是小云雀的 36）",
        /\.group-node-collapsed\[data-v-11564ed9\] \{[\s\S]{0,400}?border-radius: 12px/.test(css),
    );

    /* ── 渲染层不重复实现规则 ── */
    ok("C17 ★不引用便签 STICKY_COLORS（组色板独立）", !/STICKY_COLORS/.test(gnode));
    ok("C18 ★用 groupBackgroundOf（规则层唯一查色入口）", /groupBackgroundOf\(display\)/.test(gnode));
}

/* ═══ D 背景色（小云雀 8 色板，独立于便签）═══ */
{
    /*
     * ★ 2026-11-21 用户第二次决策：「背景色用小云雀的」。
     *   上一版我按「与便签共用」实现（6 个浅色 #fff1a8…），是错的。
     *   小云雀是 8 个深色（#964243…），为 30% 透明叠加设计，与便签纸色语义不同。
     */
    const legend = [
        { id: "default", swatchColor: "#E8E8E8" },
        { id: "blue", color: "#2B5284", swatchColor: "#2B5284" },
    ];
    ok("D1 ★按 id 查出色值（存 id 不存 RGB）", groupBackgroundOf({ background: "blue" }, legend) === "#2B5284");
    ok("D2 未设色 → null（走默认底色）", groupBackgroundOf({}, legend) === null);
    ok("D3 未知 id → null（不崩）", groupBackgroundOf({ background: "nope" }, legend) === null);
    ok("D3.1 default 项无 color → null（= 清除）", groupBackgroundOf({ background: "default" }, legend) === null);

    /* 色板完整性：8 项、default 无 color、其余 7 个有 color */
    ok("D3.2 ★色板 8 项（等价小云雀 h7）", GROUP_BACKGROUND_PALETTE.length === 8, GROUP_BACKGROUND_PALETTE.length);
    ok("D3.3 default 无 color（= 清除）", (GROUP_BACKGROUND_PALETTE[0] as { color?: string }).color === undefined);
    ok("D3.4 其余 7 项都有 color", GROUP_BACKGROUND_PALETTE.slice(1).every((c) => !!c.color));
    ok("D3.5 ★色值与源码逐字一致（olive #8F8030）",
        GROUP_BACKGROUND_PALETTE.find((c) => c.id === "olive")?.color === "#8F8030");
    ok("D3.6 ★色值与源码逐字一致（blue #2B5284）",
        GROUP_BACKGROUND_PALETTE.find((c) => c.id === "blue")?.color === "#2B5284");
    ok("D3.7 背景透明度 = 0.3（小云雀实测）", GROUP_BACKGROUND_OPACITY === 0.3);

    /* 反查：色值 → 色板项（弹窗高亮用）*/
    ok("D3.8 反查：色值匹配到对应项", groupBackgroundOptionOf("#2B5284", legend).id === "blue");
    ok("D3.9 反查：未设色 → default", groupBackgroundOptionOf(null, legend).id === "default");
    ok("D3.10 反查：未知色 → default", groupBackgroundOptionOf("#123456", legend).id === "default");

    /* 安全校验（等价小云雀 HB，防 CSS 注入）*/
    ok("D3.11 ★拒绝 url() 注入", !isSafeGroupBackground("url(javascript:alert(1))"));
    ok("D3.12 ★拒绝 var() 注入", !isSafeGroupBackground("var(--x)"));
    ok("D3.13 拒绝超长", !isSafeGroupBackground("#" + "a".repeat(200)));
    ok("D3.14 接受合法 hex", isSafeGroupBackground("#964243"));
    ok("D3.15 接受 rgba", isSafeGroupBackground("rgba(0,0,0,0.3)"));
    ok("D3.16 接受 transparent", isSafeGroupBackground("transparent"));

    /* 色板不再引用便签 STICKY_COLORS */
    const rules = strip(read("src/app/editor/business/groupRules.ts"));
    ok("D4 ★组色板独立，不引用 STICKY_COLORS", !/STICKY_COLORS/.test(rules));
    ok("D5 ★色板定义在规则层（唯一 owner）", /GROUP_BACKGROUND_PALETTE/.test(rules));
    ok("D6 背景透明度提成常量", /GROUP_BACKGROUND_OPACITY/.test(rules));
}

/* ═══ E 动作接线 ═══ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    ok("E1 ★有折叠动作 toggleGroupCollapsed", /const toggleGroupCollapsed =/.test(stage));
    ok("E2 ★有背景色动作 setGroupBackground", /const setGroupBackground =/.test(stage));
    ok("E3 折叠动作走 groupCollapseGeometry（不在视图层算几何）", /groupCollapseGeometry\(\{/.test(stage));
    ok("E4 两个动作都判 canEdit（只读文档不可改）", (() => {
        const a = stage.indexOf("const toggleGroupCollapsed");
        const b = stage.indexOf("const setGroupBackground");
        return a > 0 && b > a && /canEdit/.test(stage.slice(a, b)) && /canEdit/.test(stage.slice(b, b + 600));
    })());
    ok("E5 写回 params.business.group（与 groupDisplayOf 同一位置）", /business\.group = /.test(stage));
    ok("E6 折叠与背景色都推到 NodeCard", /onToggleCollapse=/.test(stage) && /onPickGroupBackground=/.test(stage));
}

console.log(`[分组折叠+背景色] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
