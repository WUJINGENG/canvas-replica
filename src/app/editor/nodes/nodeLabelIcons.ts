/**
 * 标签图标（SVG 字符串，currentColor；格式与 quickMenuIcons.ts 一致）。
 *
 * ★ 2026-11-24 用户手测：尖头必须**正对卡片右上角**（沿 45° 角平分线朝外），否则难看。
 *   原先用 Tag01 垂直翻转，尖头朝右/上不在对角线上 → 改为：
 *   画一个尖头朝正上方、左右对称的标牌（尖 12,3），再绕中心 rotate(45) → 尖头正指右上，
 *   对称轴就是 viewBox 的 ↙↗ 对角线；CSS 让图标盒的对角线落在卡片角平分线上。
 *   线宽/圆角风格保持 hugeicons stroke-rounded（1.5、round）。
 */
export const TAG_ICON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<g transform="rotate(45 12 12)"><path d="M12 3L17 8V18.5A1.5 1.5 0 0 1 15.5 20H8.5A1.5 1.5 0 0 1 7 18.5V8Z"/><circle cx="12" cy="9.5" r="1.5"/></g>' +
    "</svg>";

/** Add01Icon（「+ 新增标签」） */
export const ADD_ICON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 4V20"/><path d="M4 12H20"/></svg>';
