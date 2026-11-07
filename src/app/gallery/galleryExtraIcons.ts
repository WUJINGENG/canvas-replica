/**
 * galleryExtraIcons.ts — 画廊用到的**补充图标**（标的图标库里有、生成文件里没收的）。
 *
 * 为什么不写进 galleryIcons.ts：那个文件是**自动生成**的（生成器
 * canvas-decompiled/_tools/gen-gallery-icons.mjs，数据源 21-gallery图标与文案.json），
 * 手改会被下次生成覆盖。标的图标库全集里的其它图标补在这里。
 *
 * 【copy 的来源】反编译 app-deobfuscated.js L12553 `const copy = '...'` 原文逐字抄录
 * （标的图标库 25 个常量之一；同文件 L12591 导出、L12808 注册为 "copy"）。
 */
export const GALLERY_EXTRA_ICONS = {
    /** 复制（标的 copy 常量原文）：画布卡片「复制画布」用 */
    COPY: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32ZM160,208H48V96H160Zm48-48H176V88a8,8,0,0,0-8-8H96V48H208Z"/></svg>',
} as const;