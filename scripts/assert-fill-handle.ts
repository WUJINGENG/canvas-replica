/**
 * assert-fill-handle.ts —— 填充柄「位置不漂移 + 悬停才显 + 减重」的断言（用户 2026-11-20）
 *
 * 用户报的两个问题：
 *   1. 位置漂移，不是定死在单元格右下角
 *   2. 设计太重，交互不丝滑
 *
 * 根因（读代码确认，不是猜）：
 *   ① 坐标系混用：getBoundingClientRect() 已被画布 scale 缩放，scrollLeft 未缩放，
 *      两者相加 → 画布一缩放就偏。
 *   ② 依赖漏项：useMemo 只依赖 [fill, selRect, rows.length]，
 *      滚动/拖列宽/窗口 resize 都不重算 → 柄停在旧位置。
 *   ③ 按坐标串查 DOM，该格滚出视口时返回 null → 柄闪没。
 *
 * 本节断言（源码结构 + 真实计算）：
 *   A 位置：改用 offset 系（不受 scale/scroll 影响），不再混 use getBoundingClientRect
 *   B 刷新：有 scroll 监听 + ResizeObserver
 *   C 不闪没：找不到单元格时沿用上一次位置
 *   D 悬停才显：有 nearFillCorner 状态 + 拖动期间强制显示
 *   E 减重：7px 实心 + 白描边 + ::before 扩热区（不再用 padding 撑）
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

const TSX = "src/app/editor/business/table/TableEditorCore.tsx";
const CSS = "src/styles/canvas-app.css";
const tsx = read(TSX);
const ROW_TSX = "src/app/editor/business/table/TableEditorRow.tsx";
/* 2026-12-17 行/格拆到 TableEditorRow（memo 行组件），两处一起查 */
const tsxCode = strip(tsx) + "\n" + strip(read(ROW_TSX));
const css = read(CSS);

/* ═══ A 坐标系：offset 系，不再混用 ═══ */
{
    /* 取出 handlePos 的 useMemo 块 */
    const m = tsxCode.match(/const handlePos = useMemo\([\s\S]*?\}, \[[^\]]*\]\);/);
    ok("A0 找到 handlePos 实现", !!m);
    const body = m ? m[0] : "";

    ok("A1 ★不再用 getBoundingClientRect 算柄位置", !/cr\.right|wr\.left/.test(body), "原来混用视口坐标+scrollLeft");
    ok("A2 ★不再把 scrollLeft 加进坐标", !/scrollLeft/.test(body), "scrollLeft 未缩放，与 rect 相加必然漂移");
    ok("A3 改用 offsetLeft/offsetTop（layout 坐标，不受 scale 影响）", /offsetLeft/.test(body) && /offsetTop/.test(body));
    ok("A4 用 offsetWidth/offsetHeight 取格尺寸", /offsetWidth/.test(body) && /offsetHeight/.test(body));
    ok("A5 沿 offsetParent 链累加到容器（td 的 offsetParent 可能不是容器）", /offsetParent/.test(body));
}

/* ═══ B 刷新触发：滚动 + 尺寸 ═══ */
{
    ok("B1 有滚动监听", /onScroll=\{\(\) => \{?\s*setScrollTick/.test(tsxCode));
    ok("B2 有 ResizeObserver（拖列宽不触发 window.resize）", /new ResizeObserver/.test(tsxCode));
    ok("B3 handlePos 依赖含 scrollTick", /\}, \[[^\]]*scrollTick[^\]]*\]\)/.test(tsxCode));
    ok("B4 handlePos 依赖含 sizeTick", /\}, \[[^\]]*sizeTick[^\]]*\]\)/.test(tsxCode));
    ok("B5 scrollTick 被声明", /const \[scrollTick, setScrollTick\]/.test(tsxCode));
    ok("B6 sizeTick 被声明", /const \[sizeTick, setSizeTick\]/.test(tsxCode));
}

/* ═══ C 不闪没：找不到单元格时沿用上次位置 ═══ */
{
    ok("C1 有 lastHandlePosRef 兜底", /lastHandlePosRef/.test(tsxCode));
    ok("C2 找不到 cell 时返回上次位置（不是 null）", /if \(!cell\) return lastHandlePosRef\.current/.test(tsxCode));
}

/* ═══ D 悬停才显（用户定乙）═══ */
{
    ok("D1 有 nearFillCorner 状态", /const \[nearFillCorner, setNearFillCorner\] = useState\(false\)/.test(tsxCode));
    ok("D2 鼠标移动时判定距离", /Math\.abs\((event\.clientX|pt\.x) - cr\.right\) <= 12/.test(tsxCode));
    ok("D3 鼠标离开容器时隐藏", /onMouseLeave=\{\(\) => (setNearFillCorner\(false\)\}|\{[\s\S]{0,200}?setNearFillCorner\(false\))/.test(tsxCode));
    ok("D4 ★拖动期间强制显示（否则手柄消失就没法拖）", /\{\(nearFillCorner \|\| fill\) && handlePos/.test(tsxCode));
    ok("D5 未选中时不显示", /if \(!selRect\) return;/.test(tsxCode));
}

/* ═══ E 减重：7px 实心 + 白边 + ::before 热区 ═══ */
{
    /* 取填充柄规则 */
    const m = css.match(/\.review-fill-handle\[data-v-11564ed9\] \{[\s\S]*?\n\}/);
    ok("E0 找到填充柄 CSS", !!m);
    const rule = m ? m[0] : "";

    ok("E1 ★不再用 padding 撑命中圈", !/padding: 4px/.test(rule), "padding+background-clip 会让视觉中心偏移 4px");
    ok("E2 视觉 7px", /width: 7px/.test(rule) && /height: 7px/.test(rule));
    ok("E3 有白描边（任何底色上都看得清）", /border: 1\.5px solid var\(--solid\)/.test(rule));
    ok("E4 ★热区用 ::before 扩（不改视觉尺寸）", /\.review-fill-handle\[data-v-11564ed9\]::before \{[\s\S]*?inset: -4px/.test(css));
    ok("E5 保留 crosshair 光标", /cursor: crosshair/.test(rule));
}

/* ═══ F 边界：拖动的 DOM 查找仍能工作 ═══ */
{
    ok("F1 拖动时 elementFromPoint 找 td[data-cell]（柄变透明后才找得到）", /document\.elementFromPoint\(x, y\)\?\.closest\("td\[data-cell\]"\)/.test(tsxCode));
    ok("F2 拖动开始把柄设 pointerEvents=none", /style\.pointerEvents = "none"/.test(tsxCode));
    ok("F3 结束后复原 pointerEvents", /style\.pointerEvents = ""/.test(tsxCode));
    /* 类名查找和渲染的类名必须一致 */
    ok("F4 按类名找柄时用的类名与渲染一致", /querySelector\("\.review-fill-handle"\)/.test(tsxCode) && /className="review-fill-handle"/.test(tsxCode));
}

console.log(`[填充柄] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
