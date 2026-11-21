/**
 * assert-selection-toolbar.ts —— 浮出工具条断言（2026-11-21 第5步）
 *
 * ══════════ 用户决策 ══════════
 *   「工具条样式对齐我们项目，图标可以用小云雀」
 *   「背景色需要弹窗」「排列没有模式点击下拉选择」
 *
 * ══════════ 等价来源 ══════════
 *   小云雀模块 739517：
 *     · eF  背景色按钮 + 弹窗（8 色 + 打勾 + 三套关闭）
 *     · eq  排列下拉（5 项 + 各自图标）
 *     · 303771 菜单协调器（同一时间只开一个）
 *   模块 243592：
 *     · 折叠按钮文案随状态切换（折叠 / 展开）
 *
 * 断言：
 *   A 交互完整性（弹窗、下拉、三套关闭、文案切换）
 *   B 样式对齐我们项目（用项目令牌，不照搬小云雀阴影/圆角）
 *   C 架构（组件只转发，不自己改数据）
 *   D 接线（EditorStage 注入动作、组才显示）
 */

import { readFileSync } from "node:fs";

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

const tb = strip(read("src/app/editor/nodes/SelectionToolbar.tsx"));
const tbRaw = read("src/app/editor/nodes/SelectionToolbar.tsx");
const stage = strip(read("src/app/editor/EditorStage.tsx"));
const css = read("src/styles/canvas-app.css");

/* ═══ A 交互完整性 ═══ */
{
    ok("A1 ★背景色是弹窗（不是内联一排）", /openMenu === "background" \?/.test(tb));
    ok("A2 ★排列是下拉（不是直接点）", /openMenu === "arrange" \?/.test(tb));
    ok("A3 ★同一时间只开一个菜单", /type MenuId = "background" \| "arrange" \| null/.test(tb));
    ok("A4 ★点外部关（capture 阶段，否则被组卡吞掉）",
        /addEventListener\("pointerdown", onDown, true\)/.test(tb));
    ok("A5 ★组切换/颜色变化自动关菜单（等价 `useEffect(()=>close(),[key])`）",
        /menuKey/.test(tb) && /setOpenMenu\(null\)/.test(tb));
    ok("A6 ★选完自动关（等价 onSelectComplete）",
        /onSetBackground\(color\);\s*\n\s*setOpenMenu\(null\)/.test(tb));
    ok("A7 ★折叠文案随状态切换（折叠/展开）",
        /collapsed \? "展开" : "折叠"/.test(tb));
    ok("A8 ★折叠 tooltip 也随状态切换（显示/隐藏组内节点）",
        /collapsed \? "显示组内节点" : "隐藏组内节点"/.test(tb));
    ok("A9 选中项显示打勾（等价 eW）", /data-selected=\{active \? "true" : undefined\}/.test(tb));
    ok("A10 无障碍属性齐（aria-expanded / aria-haspopup / aria-pressed）",
        /aria-expanded=/.test(tb) && /aria-haspopup="menu"/.test(tb) && /aria-pressed=/.test(tb));
    ok("A11 无编辑权限时按钮禁用", /disabled=\{!canEdit\}/.test(tb));
}

/* ═══ B 样式对齐我们项目（用户决策）═══ */
{
    ok("B1 ★容器用项目令牌 --canvas-card-face（不用小云雀的 rgb(246,247,248)）",
        /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}background: var\(--canvas-card-face\)/.test(css));
    ok("B2 ★用 --line 描边", /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}border: 1px solid var\(--line\)/.test(css));
    ok("B3 ★用 --r-lg 圆角", /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}border-radius: var\(--r-lg\)/.test(css));
    ok("B4 ★用 --canvas-card-shadow（不用小云雀的 rgba(15,23,42,.18)）",
        /\.selection-toolbar\[data-v-11564ed9\] \{[\s\S]{0,400}box-shadow: var\(--canvas-card-shadow\)/.test(css));
    ok("B5 ★不照搬小云雀圆角 18/22",
        !/\.selection-toolbar[\s\S]{0,600}border-radius: (18|22)px/.test(css));
    ok("B6 弹窗容器与参数弹窗同族（面 + 描边 + 阴影）",
        /\.selection-toolbar-menu\[data-v-11564ed9\] \{[\s\S]{0,400}var\(--canvas-card-face\)/.test(css));
    ok("B7 背景色弹窗横排一行（等价小云雀 8 色横排）",
        /\.selection-toolbar-menu-row\[data-v-11564ed9\] \{[\s\S]{0,200}flex-direction: row/.test(css));
}

/* ═══ C 架构：组件只转发 ═══ */
{
    ok("C1 ★组件不 setNodes（只调回调）", !/setNodes\(/.test(tb));
    ok("C2 ★组件不读 params.business 原始字段（走 groupDisplayOf）",
        !/params\.business/.test(tb) && /groupDisplayOf\(group\)/.test(tb));
    ok("C3 ★组件不算几何（screenX/screenY 由调用方给）",
        /screenX: number/.test(tb) && !/viewport\.scale/.test(tb));
    ok("C4 ★色板与布局清单从规则层/算法层来（不在组件里抄一份）",
        /GROUP_BACKGROUND_PALETTE/.test(tb) && /ARRANGE_LAYOUTS/.test(tb) && /ARRANGE_LABEL/.test(tb));
    ok("C5 折叠判定走 isGroupCollapsed（规则层唯一口径）",
        /isGroupCollapsed\(group\)/.test(tb));
    ok("C6 注释写明样式对齐项目、交互照搬小云雀", /样式对齐我们项目/.test(tbRaw) && /37320|739517/.test(tbRaw.replace(/373320/, "37320")));
}

/* ═══ D 接线 ═══ */
{
    ok("D1 ★EditorStage 渲染工具条", /<SelectionToolbar/.test(stage));
    ok("D2 ★只在恰好选中 1 张卡时显示", /selection\.length !== 1/.test(stage));
    ok("D3 ★只对组显示（kind === \"group\"）", /kind === "group"/.test(stage) && /if \(!g\) return null/.test(stage));
    ok("D4 ★屏幕坐标用与画布同一套换算（scale + 视口 + 边距）",
        /viewport\.scale \+ viewport\.x \+ canvasMargin/.test(stage));
    ok("D5 折叠/背景色/排列/对齐/解组 五个动作都接上",
        /onToggleCollapse=/.test(stage) && /onSetBackground=/.test(stage) &&
            /onArrange=/.test(stage) && /onAlign=/.test(stage) && /onUngroup=/.test(stage));
    ok("D6 ★排列动作排完重算组框（groupBoundsOf + groupBoundsChanged）",
        /arrangeGroupContentsByLayout = [\s\S]{0,1800}groupBoundsOf\(kids, visualH\)/.test(stage));
    ok("D7 ★对齐动作也一样重算组框",
        /alignGroupContents = [\s\S]{0,1200}groupBoundsOf\(kids, visualH\)/.test(stage));
}

console.log(`[选中工具条] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
