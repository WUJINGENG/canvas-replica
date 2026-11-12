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
    /**
     * 恢复（标的 `wQ` 常量原文，反编译 L67290 `innerHTML: ee(wQ)`）：回收站卡片「恢复项目」用。
     * 逐字抄录，含 xmlns —— 与标的一致。
     */
    RESTORE: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L44.59,96H72a8,8,0,0,1,0,16H24a8,8,0,0,1-8-8V56a8,8,0,0,1,16,0V85.8L60.25,60A96,96,0,0,1,224,128Z"/></svg>',
    /**
     * 文件夹（标的 `folder` 常量原文）：**分组行**用它。
     * 注意与 OPEN_FOLDER（标的 $c，"打开的文件夹"）不是同一个图标 ——
     * 标的侧栏「我的分组」标题用 $c，下面每一行用 folder，别混。
     */
    FOLDER: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M216,72H131.31L104,44.69A15.86,15.86,0,0,0,92.69,40H40A16,16,0,0,0,24,56V200.62A15.4,15.4,0,0,0,39.38,216H216.89A15.13,15.13,0,0,0,232,200.89V88A16,16,0,0,0,216,72ZM40,56H92.69l16,16H40ZM216,200H40V88H216Z"/></svg>',
} as const;