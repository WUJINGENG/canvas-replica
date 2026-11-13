/**
 * PenOverlay.tsx —— 钢笔绘制预览（层 L9，视图）
 *
 * 来源：board.js 的 `Wy1`（L93949，React.memo + SVG）
 * 只负责**画**，不做任何判定（判定在 draft.ts，落库在 commitContour.ts）。
 *
 * 渲染事实（实测，照抄）：
 *   锚点圆：半径 5（悬停/选中 6），小缩放（zoom<0.15）时乘 0.6
 *   手柄圆：半径 3
 *   路径线色 var(--path-accent, #b3b3b3)、柄色 #808080、选中色 #bcff3a
 *   points > 200 时降级（源码 L93978）
 */

export {};
