/**
 * penCursor.ts —— 钢笔光标（绘制态鼠标形态）
 *
 * 【为什么需要这个文件】
 *   之前我在预览 SVG 上写的是 `cursor: "crosshair"`（十字），
 *   用户 2026-11-13 直接问"为什么鼠标不是钢笔形态" —— 因为**根本没做**。
 *
 * 【源项目的做法（已核对原文）】
 *   board.js L68274-68283 定义了 4 个光标：
 *     const Yot = `url('${Ho}/pen-hei.svg') 0 0, crosshair`;        // 钢笔
 *     const A0  = `url('${Ho}/pen-node-hei.svg') 0 10, crosshair`;   // 钢笔·在节点上（绘制态默认）
 *     const p$  = `url('${Ho}/pointer-node-hei.svg') 0 10, default`;
 *     const xg  = `url('${Ho}/pointer-hei.svg') 0 0, default`;
 *   其中 Ho = "/images/cursors"（L68273）。
 *   绘制态用的是 **A0**（`if (editMode === "draw") return A0;`，L94303-94306）。
 *
 * 【为什么不直接抄那两个 svg 文件】
 *   反编译产物里**没有** pen-hei.svg / pen-node-hei.svg ——
 *   只抓到了 cur_pointer-hei.svg、cur_pointer-inner.svg、cur_text.svg 三个。
 *   所以这里不能声称"抄自原件"。
 *
 * 【这里怎么做的（可追溯）】
 *   复用本项目**已经逐字符核对过**的 Phosphor `pen-nib` 图标（shared/icons.ts 的 TOOL_PEN，
 *   核对脚本 _tools/s1197-verify-pen-icon.mjs），
 *   加白色描边（照 cur_pointer-hei.svg 的做法：深色填充 #231F20 + 白边 0.75，
 *   保证在深色底图上也能看见），
 *   并把**光标热点对准笔尖**（Phosphor pen-nib 的笔尖在 256 视图里约 (36,218)，
 *   缩到 32px 后约 (4.5, 27) → 热点写 `5 27`）。
 *
 *   ★热点必须对准笔尖，否则用户"点下去的位置"和"看到的笔尖"会差几个像素 ——
 *     画轮廓时这是致命的（会系统性偏移）。
 *
 * 浏览器的光标图上限一般是 32×32（部分 128×128），所以这里就出 32×32，
 * 用 SVG 输出（矢量，缩放清晰，且不需要二进制资源文件）。
 */

/** 光标显示尺寸（浏览器上限 32×32）*/
const CURSOR_PX = 32;

/* 图标 path 与笔尖坐标**唯一真相在 shared/penIcon.ts**（按钮图标也用同一份）。
   这里只做"缩放 + 上色"，不再复制 path —— 否则改一处另一处不跟着变。 */
import { PEN_NIB_PATH, PEN_NIB_TIP } from "@/shared/penIcon";

/** 热点 = 笔尖缩放后的位置 */
const HOTSPOT_X = Math.round((PEN_NIB_TIP.x / 256) * CURSOR_PX);
const HOTSPOT_Y = Math.round((PEN_NIB_TIP.y / 256) * CURSOR_PX);

/**
 * 光标 SVG 源码。
 * 深色填充 + 白色描边：照 cur_pointer-hei.svg 的配色（#231F20 填充、白描边），
 * 目的是**深色底图上也看得见**（轮廓卡里常是深色图纸/照片）。
 */
export const PEN_CURSOR_SVG =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="${CURSOR_PX}" height="${CURSOR_PX}">` +
    /* stroke-width 14 在 256 视图里约等于 32px 显示时的 1.75px 白边，够看清又不糊细节 */
    `<path d="${PEN_NIB_PATH}" fill="#231F20" stroke="#FFFFFF" stroke-width="14" stroke-linejoin="round"/>` +
    `</svg>`;

/**
 * 可直接赋给 CSS `cursor` 的值。
 *
 * 用 `encodeURIComponent` 而不是手写 %23：SVG 里的 `#`、`<`、`"` 都必须转义，
 * 手写容易漏（漏了整条 cursor 直接失效，浏览器静默忽略 → 又变回默认光标）。
 */
export const PEN_CURSOR = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(PEN_CURSOR_SVG)}") ${HOTSPOT_X} ${HOTSPOT_Y}, crosshair`;

/** 导出热点供断言核对（防止以后改图忘了改热点）*/
export const PEN_CURSOR_HOTSPOT = { x: HOTSPOT_X, y: HOTSPOT_Y };
