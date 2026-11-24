/**
 * 固定尺寸 UI 的缩放补偿 —— 逐行移植 `app-deobfuscated.js` L46015-46026（函数 `Y5(scale)`）。
 *
 * 【原文】
 *   const e = 1 / Math.max(Number.MIN_VALUE, scale);
 *   const o = Math.min(mbe, e);                  // mbe = 1.8   （L39589）
 *   const s = Math.min(fbe, Math.max(1, e));     // fbe = 3     （L39590）
 *   sa.value.style.setProperty("--canvas-fixed-ui-scale", String(o));
 *   sa.value.style.setProperty("--canvas-fixed-ui-offset", `${24 * o}px`);
 *   sa.value.style.setProperty("--canvas-menu-ui-scale", String(s));
 *   sa.value.style.setProperty("--canvas-menu-ui-offset", `${8 * s}px`);
 * 其中 sa 就是 `.world` 元素引用。
 *
 * 【为什么挂在 .world 上】实测活体 `.world` 的 style：
 *   transform: scale(0.847894);
 *   --canvas-fixed-ui-scale: 1.1793931187113906;
 *   --canvas-fixed-ui-offset: 28.305434849073375px;
 *   --canvas-menu-ui-scale: 1.1793931187113906;
 *   --canvas-menu-ui-offset: 9.435144949691125px;
 *   校验：1/0.847894=1.17939；24×1.17939=28.3054；8×1.17939=9.4351 —— 全部吻合。
 *
 * 【架构归属】缩放作用在 `.world`（不是 `.viewport-layer`）；平移作用在 `.viewport-layer`。
 *   这两个层的职责不能混，否则 fixed-UI 卡片按钮会跟着缩放变形。
 */
export const FIXED_UI_MAX = 1.8; // mbe
export const MENU_UI_MAX = 3; // fbe
export const FIXED_UI_PAD = 24; // --canvas-fixed-ui-offset 的基数
export const MENU_UI_PAD = 8; // --canvas-menu-ui-offset 的基数

export type WorldUiVars = {
    "--canvas-fixed-ui-scale": string;
    "--canvas-fixed-ui-offset": string;
    "--canvas-menu-ui-scale": string;
    "--canvas-menu-ui-offset": string;
    /** 标签图标/面板的反缩放（小云雀模块 976024 @12186645：max(1, .5/zoom)）—— 缩小到 50% 以下才开始放大补偿 */
    "--canvas-label-ui-scale": string;
    /** 标签外框宽度：屏幕上恒 2px（同模块 sR = 2/zoom） */
    "--canvas-label-frame-w": string;
    /** 标签图标上移量：屏幕上恒 4px（同模块 translateY(-4/zoom px)） */
    "--canvas-label-action-lift": string;
};

/** 按标的公式算出 `.world` 上要写的 CSS 变量（4 个固定 UI + 3 个标签） */
export function worldUiVars(scale: number): WorldUiVars {
    const e = 1 / Math.max(Number.MIN_VALUE, scale);
    const o = Math.min(FIXED_UI_MAX, e);
    const s = Math.min(MENU_UI_MAX, Math.max(1, e));
    /* 小云雀 976024：safeZoom = max(zoom>0 ? zoom : 1, .01) */
    const safeZoom = Math.max(Number.isFinite(scale) && scale > 0 ? scale : 1, 0.01);
    return {
        "--canvas-fixed-ui-scale": String(o),
        "--canvas-fixed-ui-offset": `${FIXED_UI_PAD * o}px`,
        "--canvas-menu-ui-scale": String(s),
        "--canvas-menu-ui-offset": `${MENU_UI_PAD * s}px`,
        "--canvas-label-ui-scale": String(Math.max(1, 0.5 / safeZoom)),
        "--canvas-label-frame-w": `${2 / safeZoom}px`,
        "--canvas-label-action-lift": `${4 / safeZoom}px`,
    };
}
