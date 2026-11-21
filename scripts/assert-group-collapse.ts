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
    ok("C0 ★positionedNodes 过滤折叠组成员", /hiddenByCollapse/.test(stage));
    ok("C1 ★沿 groupId 上溯（支持嵌套组）", /while \(gid && !seen\.has\(gid\)\)/.test(stage));
    ok("C2 ★组卡本身不隐藏（只藏成员）", /n\.kind === "group" \|\| !hiddenByCollapse/.test(stage));
    ok("C3 有防环（seen）", /seen\.add\(gid\)/.test(stage));
    ok("C4 没有折叠组时走原路径（不多做排序）", /visible\.length === nodes\.length/.test(stage));

    const gnode = strip(read("src/app/editor/nodes/GroupNode.tsx"));
    ok("C5 ★折叠时不渲染接收区", /collapsed \? null :/.test(gnode));
    ok("C6 组卡有折叠态类名", /group-node-collapsed/.test(gnode));
}

/* ═══ D 背景色（与便签共用色板）═══ */
{
    const legend = [
        { id: "yellow", background: "#fff1a8" },
        { id: "blue", background: "#cde7ff" },
    ];
    ok("D1 ★按 id 查出颜色（存 id 不存 RGB）", groupBackgroundOf({ background: "blue" }, legend) === "#cde7ff");
    ok("D2 未设色 → null（走原底色）", groupBackgroundOf({}, legend) === null);
    ok("D3 未知 id → null（不崩）", groupBackgroundOf({ background: "nope" }, legend) === null);

    /* 关键：色板必须与便签同一张（用户口径「用便签节点的颜色共用」）*/
    const menu = strip(read("src/app/editor/nodes/CardQuickMenu.tsx"));
    ok("D4 ★组与便签共用 STICKY_COLORS", /STICKY_COLORS\.map/.test(menu) && /groupColorRow/.test(menu));
    ok("D5 组色板多一个「无」按钮（组可以没底色）", /sticky-color-none/.test(menu));
    ok("D6 便签色板没有「无」按钮（便签必须有颜色）", (() => {
        const sticky = menu.slice(menu.indexOf("const stickyRow"), menu.indexOf("const groupColorRow"));
        return sticky.length > 0 && !/sticky-color-none/.test(sticky);
    })());
    ok("D7 空字符串 = 清除背景", /onPickGroupBackground\?\.\(""\)/.test(menu));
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
