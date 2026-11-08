/**
 * iconNormalize.ts —— 把图标墨迹归一化到正方形（**数值来自测量，不手调**）
 *
 * 【为什么要这层】用户 2026-11-08：「我们参考卡片原图标是等比的，也就是说正方形，
 *   这个比例你对照过吗，图标长和宽」。
 *   实测：标的地球 208×208、图片 192×192 → 宽高比都是 1.000；
 *   而我们这批图标是 0.889 ~ 1.500（眼睛最宽 1.5，锁偏高 0.889）→ 一排放着明显不齐。
 *   图标库按自己的关键线画（圆/方/竖长/横长），并不等于"每个墨迹都正方"；
 *   要等比如一，只能在呈现层把每个墨迹重映射到同一个正方框。
 *
 * 【做法】对每个图标预计算 `translate + scale`（见 contourIcons.ts 的 SQUARE_FIT 表）：
 *   把该图标**实测墨迹包围盒**映射到 256 视口内居中的 192×192 方框。
 *   数值全部由 `_tools/measure-icon-aspect.mjs` 量出来，改图标就要重算，不许手填。
 *
 * 【代价】宽高比偏离 1 越远，需要的单向压缩越多（眼睛 1.5 → 压缩 33%）。
 *   这是"等比如一"的必然代价，不是画错；如不接受，唯一替代是换一个本身接近正方的图形。
 */
export const SQUARE_TARGET = 192;
export const SQUARE_PAD = (256 - SQUARE_TARGET) / 2;

export type SquareFit = { sx: number; sy: number; tx: number; ty: number };

/** 给整条 svg 的图层套一个归一化 transform（保留原 viewBox 与 fill） */
export function toSquare(svg: string, fit: SquareFit): string {
    const open = svg.indexOf(">");
    const close = svg.lastIndexOf("</svg>");
    if (open < 0 || close < 0) return svg;
    const head = svg.slice(0, open + 1);
    const body = svg.slice(open + 1, close);
    const g = `<g transform="translate(${fit.tx} ${fit.ty}) scale(${fit.sx} ${fit.sy})">${body}</g>`;
    return head + g + "</svg>";
}
