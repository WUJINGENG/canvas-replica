/**
 * assert-text-lens.ts —— 「电商放大镜：框 + 放大窗」的断言（用户 2026-11-19 口径）
 *
 * 用户要的（原话）：
 *   「对齐淘宝」——淘宝是**两个东西**：
 *     ① 原图上有个可移动的透明玻璃态矩形框（和文字框形态类似）
 *     ② 框定位后，旁边有一个放大
 *   「应该不止 3 倍」「完全对标电商放大算法」
 *   「文字框位置不是那么准，用户可以鼠标移动放大镜到正确位置放大」
 *   「不要高亮框了」「放大图片上手写文字，这样才好核对 AI 提取信息是否正确」
 *
 * 覆盖：
 *   A 几何（**真跑纯函数**）：contain 留白、box↔rect、取图源区域、倍数→窗尺寸
 *   B 交互语义：框可拖、滚轮调倍数、阻止卡片拖动
 *   C 电商做法：canvas drawImage，不依赖 aspect-ratio 那层（曾塌成 0）
 *   D 两部件分离：框在卡片内、窗用 fixed 挂视口（否则被 overflow 裁）
 */

import { readFileSync } from "node:fs";
import {
    DEFAULT_ZOOM,
    MAX_ZOOM,
    MIN_ZOOM,
    boxToRect,
    imageDisplayRect,
    lensSizeOf,
    rectToBox,
    sourceRectOfBox,
    stepZoom,
} from "@/app/editor/business/nodes/lensGeometry";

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

/* ══════ A 几何（真跑）══════ */
{
    /* A1 contain 留白：方图放进扁容器 → 左右留白、垂直填满 */
    const d = imageDisplayRect({ containerW: 300, containerH: 200, naturalW: 3072, naturalH: 3072 });
    ok("A1 contain 留白换算正确", d.w === 200 && d.h === 200 && d.x === 50 && d.y === 0, d);

    /* A2 宽图放进方容器 → 上下留白 */
    const d2 = imageDisplayRect({ containerW: 300, containerH: 300, naturalW: 3000, naturalH: 1500 });
    ok("A2 宽图上下留白居中", d2.w === 300 && d2.h === 150 && d2.y === 75, d2);

    /* A3 尺寸未知 → 按填满容器（不报错）*/
    const d3 = imageDisplayRect({ containerW: 300, containerH: 200, naturalW: 0, naturalH: 0 });
    ok("A3 尺寸未知时按填满处理", d3.w === 300 && d3.h === 200, d3);

    /* A4 容器为 0（首帧）→ 零矩形，不产生 NaN */
    const d4 = imageDisplayRect({ containerW: 0, containerH: 0, naturalW: 100, naturalH: 100 });
    ok("A4 容器为 0 时不产生 NaN", d4.w === 0 && d4.h === 0, d4);

    /* A5 box → 容器像素（含留白补偿）*/
    const r = boxToRect([0.2, 0.3, 0.4, 0.5], d);
    ok(
        "A5 box→矩形 含留白补偿",
        Math.abs(r.x - 90) < 0.01 && Math.abs(r.y - 60) < 0.01 && Math.abs(r.w - 40) < 0.01,
        r,
    );

    /* A6 往返：rect→box 应回到原值（拖动后写回靠它）*/
    const b = rectToBox(r, d);
    ok(
        "A6 rect→box 往返一致",
        Math.abs(b[0] - 0.2) < 0.001 && Math.abs(b[2] - 0.4) < 0.001,
        b,
    );

    /* A7 取图源区域 = box × 原图像素（电商 drawImage 的源矩形）*/
    const s = sourceRectOfBox({ box: [0.2, 0.3, 0.4, 0.5], naturalW: 3072, naturalH: 3072 });
    ok(
        "A7 源区域 = box × 原图像素",
        Math.abs(s.sx - 614.4) < 0.1 && Math.abs(s.sw - 614.4) < 0.1,
        s,
    );

    /* A8 越界的 box 被夹到图内（否则 drawImage 画空白）*/
    const s2 = sourceRectOfBox({ box: [-0.5, -0.5, 1.5, 1.5], naturalW: 1000, naturalH: 1000 });
    ok("A8 越界 box 被夹取", s2.sx === 0 && s2.sy === 0 && s2.sw === 1000 && s2.sh === 1000, s2);

    /* A9 倍数 → 窗尺寸：倍数越大窗越大（这就是"放大"）*/
    ok("A9 4 倍时窗 = 基准尺寸", lensSizeOf(4) === 260, lensSizeOf(4));
    ok("A10 8 倍窗是 4 倍的两倍", lensSizeOf(8) === lensSizeOf(4) * 2, { z8: lensSizeOf(8), z4: lensSizeOf(4) });

    /* A11 倍数步进与上下限（默认 4 倍，用户说"不止 3 倍"）*/
    ok("A11 默认 4 倍", DEFAULT_ZOOM === 4);
    ok("A12 上滚 +0.5", stepZoom(4, -1) === 4.5);
    ok("A13 不超上限", stepZoom(MAX_ZOOM, -1) === MAX_ZOOM);
    ok("A14 不超下限", stepZoom(MIN_ZOOM, 1) === MIN_ZOOM);
}

/* ══════ B 交互语义（源码文本）══════ */
{
    const marquee = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
    ok("B1 框可拖动", /marqueeDragRef\.current = \{ sx: e\.clientX/.test(marquee));
    ok("B2 框拖动夹在图片显示区内", /Math\.min\(\s*Math\.max\(displayRect\.x/.test(marquee));
    ok("B3 拖动后写回归一化 box", /setDraftBox\(rectToBox/.test(marquee));
    ok("B4 框上滚轮调倍数", /setLensZoom\(\(z\) => stepZoom/.test(marquee));
    ok("B5 滚轮不外传（否则缩放画布）", /onWheel[\s\S]{0,140}stopPropagation/.test(marquee));
    /* 必须阻止卡片拖动，否则一拖框就拖动整张卡片 */
    ok("B6 阻止卡片拖动", /e\.stopPropagation\(\)/.test(marquee));
    ok("B7 拖动禁浏览器手势", /touch-action: none/.test(read("src/styles/canvas-app.css")));
}

/* ══════ C 电商画法 ══════ */
{
    const win = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
    ok("C1 用 canvas 绘制", /<canvas/.test(win) && /getContext\("2d"\)/.test(win));
    ok("C2 drawImage 源区域铺满窗口", /drawImage\(img, s\.sx, s\.sy, s\.sw, s\.sh, 0, 0, px, px\)/.test(win));
    ok("C3 高清平滑（真正让文字清楚）", /imageSmoothingQuality = "high"/.test(win));
    ok("C4 适配高分屏", /devicePixelRatio/.test(win));
    ok("C5 加载状态可见（不能静默空白）", /加载中/.test(win) && /图片加载失败/.test(win));
    /* 不再依赖曾塌成 0 的 aspect-ratio 包装层 */
    ok("C6 不再用 aspect-ratio 定位层", !/image-lens-anchor/.test(read("src/app/editor/business/nodes/ImageBizNode.tsx")));
}

/* ══════ D 两部件分离（架构要点）══════ */
{
    const img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
    const css = read("src/styles/canvas-app.css");
    ok("D1 玻璃框在卡片内渲染", /className="image-highlight-box"/.test(img));
    ok("D2 放大窗也渲染", /<LensWindow/.test(img));
    /* 窗口必须 fixed —— 卡片 overflow:hidden 会裁掉它 */
    ok("D3 窗口用 fixed 定位（不被卡片裁剪）", /\.lens-window\[[\s\S]{0,120}position: fixed/.test(css));
    ok("D4 框是玻璃态半透明", /\.image-highlight-box\[[\s\S]{0,400}background: rgba/.test(css));
    /* 旧高亮框已废弃 */
    /* 只查**真实选择器**（注释里提到旧名字是说明用途，不算残留）*/
    /* 框被恢复了（按用户口径：把高亮框找回来改成淘宝样式），所以这里改为断言它带 data-v 作用域 */
    ok("D5 框与窗都带 data-v 作用域（否则样式失效）", /\.\.\.V/.test(img) && /\.\.\.V/.test(read("src/app/editor/business/nodes/LensWindow.tsx")));
    /* 用户明确否掉过"把 AI 文字放进镜内" */
    ok("D6 镜内不含 AI 文字", !/aiText/.test(img));
}

/* ══════ E 必须用 portal（否则 fixed 被 transform 祖先破坏）══════ */
{
    const win = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
    /*
     * 画布 .viewport-layer 有 transform: translate + scale。
     * CSS 规范：祖先有 transform 时，后代 position:fixed **不再相对视口**，
     * 而是相对那个祖先 → 按视口算的坐标整块错位（窗渲染了但跑到画面外）。
     * 这正是"悬停 win=yes 却看不见、点一下才出现"的真实原因。
     */
    ok("E1 放大窗用 createPortal 挂到 body", /createPortal\(/.test(win) && /document\.body/.test(win));
    ok("E2 窗用 fixed 定位", /\.lens-window\[[\s\S]{0,120}position: fixed/.test(read("src/styles/canvas-app.css")));
}
/* ══════ F 核对交互：不得让画布跳动（用户 2026-11-20 实测反馈）══════ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    const table = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));

    /*
     * 用户原话：「首次点击行卡片会跳动到另外一个位置」「双击表格单元格进行输入文字，也会有跳动。
     *           在核对修改表格过程中，跳动会影响核对准确性和核对效率」
     *
     * F1 点行不得平移画布。
     *    曾经为了"点行后能看见放大镜"在 handleHighlightRid 里 setViewport，
     *    结果用户正在看表格核对，画布被移走 —— 解决 A 破坏 B。
     *    放大镜现在跟随鼠标悬停，本就不依赖画布位置。
     */
    const highlightFn = stage.slice(stage.indexOf("const handleHighlightRid"));
    const highlightBody = highlightFn.slice(0, highlightFn.indexOf("}, [])") + 8);
    ok("F1 点行不平移画布", !/setViewport/.test(highlightBody));
    ok("F2 点行仍设置高亮（放大镜数据源不丢）", /setHighlightedRid/.test(highlightBody));

    /*
     * F3 双击不得触发点行。
     *    双击 = 两次 click 都会冒泡到 <tr>；单元格自己的 onDoubleClick 拦不住已发生的 click。
     *    用 event.detail 区分：===1 是单击，>=2 是双击序列。
     */
    ok("F3 双击不触发点行（detail 判断）", /event\.detail > 1\) return;/.test(table));
}
/* ══════ G 编辑聚焦不得滚动画布（用户 2026-11-20：首次双击仍跳动）══════ */
{
    const table = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
    /*
     * autoFocus 由浏览器把聚焦元素滚进视口（scrollIntoView 语义）。
     * 表格在可缩放画布里，一滚就整块画布跳动 —— 核对时无法接受。
     * 项目既有写法统一用 focus({ preventScroll: true })（本文件多处已有）。
     */
    ok("G1 编辑框不用裸 autoFocus（会滚动画布）", !/^\s+autoFocus\s*$/m.test(table));
    ok("G2 编辑框用 preventScroll 聚焦", /focus\(\{ preventScroll: true \}\)/.test(table));
}
/* ══════ H 编辑态粘贴要交回浏览器（Excel 口径，用户 2026-11-20）══════ */
{
    const table = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
    /*
     * 用户原话：「双击单元格，然后想把复制内容替代单元格中其中一部分内容，无法实现，
     *           和 EXCEL 表格功能不一样」
     *
     * 根因：paste 从编辑框 <input> 冒泡到表格容器，容器无条件 preventDefault()
     *   掐掉了浏览器"插入到光标处"，转调 applyPastedText（按选区整格写入）。
     * 代理框那边早有 `if (!ctx || ctx.editing ...) return;`，容器这里漏了 → 两条链路不一致。
     */
    const pasteBlock = table.slice(table.indexOf("onPaste={(event) => {"));
    const pasteBody = pasteBlock.slice(0, 600);   // 取足够长的片段做判断
    ok("H1 容器 onPaste 在编辑态放行给浏览器", /if \(editing\) return;/.test(pasteBody));
    /* 放行判断必须在 preventDefault 之前，否则浏览器行为已被掐断 */
    ok(
        "H2 放行判断在 preventDefault 之前",
        pasteBody.indexOf("if (editing) return;") < pasteBody.indexOf("event.preventDefault()"),
    );
    ok("H3 非编辑态仍走整格粘贴（原设计不丢）", /applyPastedText\(text\)/.test(pasteBody));
}
console.log(`[电商放大镜] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
