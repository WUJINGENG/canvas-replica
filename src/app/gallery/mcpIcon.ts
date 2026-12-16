/**
 * 「MCP」侧栏图标 —— 与「新建 API」同一套画法与视觉重量。
 *
 * 【来源】本仓库已有图标，不是网上另下的：
 *   src/shared/icons.ts 的 APP_ICONS.EXTENSION
 *   （生成器 gen-live-icons.mjs 从 DX OS 画布应用活体 DOM 抽出的 Phosphor Fill）。
 *
 * 【为何换掉 plugs-connected】侧栏其它项（含新建 API 的 cube）是简洁几何块；
 *   plugs-connected Fill 带四角火花短划，16×16 下显得更碎、更重。
 *
 * 【这一枚】Phosphor 几何窗格（EXTENSION），viewBox 0 0 256 256、fill=currentColor、单 path。
 */
export const MCP_ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V96H40V56ZM40,112H96v88H40Zm176,88H112V112H216v88Z"/></svg>';
