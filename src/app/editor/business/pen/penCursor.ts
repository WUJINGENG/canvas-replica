/**
 * penCursor.ts —— 钢笔光标（绘制态鼠标形态）
 *
 * ★2026-11-13 改用**研森原件**（用户要求"钢笔鼠标光标，用研森的"）。
 *
 * ── 出处（可追溯）──
 *   线上应用：https://aiyansen.com/images/cursors/pen-node-hei.svg
 *   反编译源码里的对应定义（board.js L68273-68276，已核对原文）：
 *     const Ho = "/images/cursors";
 *     const A0 = `url('${Ho}/pen-node-hei.svg') 0 10, crosshair`;   ← 绘制态用它
 *     const Yot = `url('${Ho}/pen-hei.svg') 0 0, crosshair`;        ← 另一形态，本步不需要
 *   本文件用的就是 A0 那一张（`if (editMode === "draw") return A0;` L94303-94306）。
 *
 * ── 为什么从线上取，而不是从反编译产物里拿 ──
 *   产物里**没有**这个文件 —— 全盘搜 `pen-node-hei` 零命中，
 *   只有 cur_pointer-hei.svg / cur_pointer-inner.svg / cur_text.svg 三个。
 *   所以只能向线上取原件，保证与研森**同一张图**（不自己画、不近似）。
 *   落盘位置：`public/cursors/pen-node-hei.svg`（字节原样，2758 字节）。
 *   安全检查：无 `<script>`、无 `onload/onerror`、无 `javascript:`（纯图形 + style 类）。
 *
 * ── 热点为什么是 `0 10` ──
 *   直接照源码（`... 0 10, crosshair`）。
 *   这张图 viewBox 是 20×40，笔尖在左端约 (0.7,10.7)，所以热点 (0,10) 正对笔尖。
 *   ★热点若不对准笔尖，"看到的笔尖"与"点下去的位置"会差几像素 →
 *     描轮廓会**系统性偏移**，且很难自己发现。断言里钉死了这个值。
 *
 * ── 之前那版为什么被换掉 ──
 *   上一版是我用 Phosphor `pen-nib` 拼的数据 URI（因为当时以为原件拿不到）。
 *   用户明确要求用研森的，已整体替换；工具条按钮图标仍用 Phosphor（那是另一回事，
 *   见 shared/penIcon.ts —— 它不在自动生成的 icons.ts 里）。
 */

import type { PenCursorKind } from "./draft";

/**
 * 光标图路径（public 下的静态资源，dev 与 build 后都在根路径可用）。
 * 用绝对路径 `/cursors/...` 与源码 `/images/cursors/...` 同一种写法。
 */
export const PEN_CURSOR_URL = "/cursors/pen-node-hei.svg";

/** 热点（照源码 `0 10`）：对准笔尖，否则绘制会系统性偏移 */
export const PEN_CURSOR_HOTSPOT = { x: 0, y: 10 };

/**
 * 可直接赋给 CSS `cursor` 的值。
 * 末尾 `crosshair` 是兜底：图万一加载失败，浏览器仍给一个可用光标，
 * 而不是退回默认箭头（那样用户完全看不出当前是绘制态）。
 */
export const PEN_CURSOR = `url("${PEN_CURSOR_URL}") ${PEN_CURSOR_HOTSPOT.x} ${PEN_CURSOR_HOTSPOT.y}, crosshair`;

/* ══════════════ 按语义切换的光标（GB-15，2026-11-26）══════════════
 *
 * 行业通行做法（Illustrator / Figma）：光标随"鼠标下面是什么"变化，用户按下之前就知道会发生什么。
 * 语义由 draft.penCursorKind 决定（只读命中结果，不在这里判）；这里只做"语义 → CSS"映射。
 *
 * 带角标的三张由研森 pen-jianqu-hei.svg（减号角标那张）派生：笔身路径原样、
 * 只换角标（+ / ● / ^），所以尺寸 20×40、热点 0 10 与 PEN_CURSOR 完全一致。
 */
const penWith = (file: string) => `url("/cursors/${file}") ${PEN_CURSOR_HOTSPOT.x} ${PEN_CURSOR_HOTSPOT.y}, crosshair`;

/** 语义 → CSS cursor */
export const PEN_CURSORS: Record<PenCursorKind, string> = {
    /** 绘制：加点 */
    pen: PEN_CURSOR,
    /** 绘制：点下去会闭合 */
    close: penWith("pen-close-hei.svg"),
    /** 编辑：点下去会在线段上插点 */
    add: penWith("pen-add-hei.svg"),
    /** Alt：转换锚点 / 单独拖柄 */
    convert: penWith("pen-convert-hei.svg"),
    /** 移动锚点 */
    move: "move",
    /** 拖手柄 */
    handle: "pointer",
    /** 编辑态空白处（点 = 取消选择，拖 = 框选）*/
    select: "default",
    /** 正在框选 */
    marquee: "crosshair",
};

export function penCssCursor(kind: PenCursorKind): string {
    return PEN_CURSORS[kind];
}
