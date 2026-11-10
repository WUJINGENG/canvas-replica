/**
 * panelStyle.ts —— 「卡片下方面板」的定位与尺寸（**全工程唯一实现**）
 *
 * 为什么单独成模块：
 *   排版卡和 BOM 卡都要在**卡片下方**挂一个面板（标的 `.node-params` 的 `top:100%` 形态）。
 *   尺寸/缩放这条算式只允许有一份 —— 否则改一处漏一处（同一条公式两个 owner）。
 *
 * 来源：标的 `yA(t, e)`（entry.js char 1655159，逐行照抄算式）
 *   width = min(720, 舞台宽 - 32)
 *   高度基准 258（适配算用）/ 显示高 284（标的 .node-params 的默认显示高）
 *   transform = translate(-50%, 10px) scale(v * max(1, y/u))
 *   u = 画布缩放；本项目 zoomAtPoint 是 scale*factor（放大时变大，与标的同向）→ u 直接传 zoom
 *   面板渲染在**卡片 DOM 内** → 会被画布缩放，scale(w) 就是拿来补偿它、让屏幕尺寸可读
 *
 * @param stageW / stageH  `.stage` 的 clientWidth/Height（标的 wn，char 1106461）
 * @param zoom             本项目画布缩放（放大时变大）
 * @param opts.maxWidth    面板最大宽度（默认 720，= 标的原值）
 * @param opts.height      面板显示高（默认 284，= 标的 .node-params 默认显示高）
 */
import type { CSSProperties } from "react";

export type PanelStyleOptions = {
    /** 面板最大宽度，默认 720（标的原值）*/
    maxWidth?: number;
    /** 面板显示高，默认 284（标的 .node-params 默认显示高）*/
    height?: number;
};

export function panelStyleOf(
    stageW: number,
    stageH: number,
    zoom: number,
    opts: PanelStyleOptions = {},
): CSSProperties {
    const maxWidth = opts.maxWidth ?? 720;
    const height = opts.height ?? 284;

    const n = Math.max(260, stageW - 32);
    const i = Math.max(320, stageH - 48);
    const s = Math.min(maxWidth, n);
    const r = 258;
    const u = Math.max(Number.MIN_VALUE, zoom);
    const v = Math.min(1, n / s, i / r);
    const y = Math.min(1.1, n / s, i / r); /* 1.1 = 标的 Zce 常量 */
    const w = v * Math.max(1, y / u);

    /**
     * 全部写成内联样式（除 !important 外优先级最高），
     * 这样不依赖 .node-params 的任何 CSS 规则是否被覆盖：
     *   · 位置：贴 anchor（= 卡片区域）下方 10px，水平居中
     *   · 尺寸：宽 s、高 height
     *   · 网格：单块单行（面板内容占满）
     */
    return {
        position: "absolute",
        top: "100%",
        left: "50%",
        width: `${s}px`,
        minHeight: height,
        height,
        transform: `translate(-50%, 10px) scale(${w})`,
        transformOrigin: "top center",
        margin: 0,
        padding: 10,
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gridTemplateRows: "minmax(0, 1fr)",
        gridTemplateAreas: '"prompt"',
        alignItems: "stretch",
        boxSizing: "border-box",
        zIndex: 1001,
        pointerEvents: "auto",
    };
}
