/**
 * 「新建 API」图标 —— 直接取自标的，不是自绘。
 *
 * 【图标库】标的用的是 Phosphor Icons。三条判据（在标的 dist/assets 里核对过）：
 *   · viewBox 固定 "0 0 256 256"（Phosphor 的网格）
 *   · fill="currentColor" + 单个 <path>（Phosphor Fill 变体的导出格式）
 *   · 数值形如 A16,16,0,0,0（Phosphor 导出的弧线写法）
 * 本项目 galleryIcons.ts 里的图标也是同一套（生成器从活体 DOM 抽出），所以风格天然一致。
 *
 * 【这一枚】Phosphor `cube`（立方体 = 接入点 / 模块的通用语义），
 *   原图取自标的 dist/assets 的图标常量（viewBox 0 0 256 256、单 path、fill=currentColor）。
 */
export const NEW_API_ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M223.68,66.15L135.68,18a16,16,0,0,0-15.36,0L32.32,66.15A15.88,15.88,0,0,0,24,80V176a15.88,15.88,0,0,0,8.32,13.85l88,48.15a16,16,0,0,0,15.36,0l88-48.15A15.88,15.88,0,0,0,232,176V80A15.88,15.88,0,0,0,223.68,66.15ZM128,32l80,43.64L128,119.27,48,75.64ZM40,90.91l80,43.63v82.55l-80-43.64Zm96,126.18V134.54l80-43.63v82.55Z"/></svg>';
