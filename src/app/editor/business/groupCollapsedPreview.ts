/**
 * groupCollapsedPreview.ts —— 折叠态预览的**图标网格布局**（纯函数，零 React）
 *
 * ══════════ 2026-11-23 用户定稿：只放图标，不做瀑布流 ══════════
 *
 * 用户原话：
 *   「直接放图标，然后考虑深色模式下是否对齐我们令牌，现在应该都是硬编码」
 *
 * ══════════ 为什么删掉瀑布流（上一版的实现）══════════
 *   上一版逐行抄了小云雀的瀑布流（M()，模块 860319）：
 *     列数 = round(组宽/160) 夹 1~3、块高权重 = 1/clamp(w/h, 3/4, 16/9)、
 *     塞最矮列、列内权重归一化。
 *
 *   但**前提不成立**：
 *     小云雀的块是**图片缩略图**（`<img src={preview.urls}>`），
 *     图片能按 objectFit 填满格子，宽高比有意义 → 瀑布流 = 真实比例的拼贴。
 *     我们的成员是业务卡（核对表/用料表/轮廓/排版），**没有缩略图**，只有图标。
 *     拿图标的格子去套"图片的比例"，结果是：格子大小不一，里面却只装一个同样尺寸的图标
 *     → 大片空白，视觉上像"卡片被压扁了"（用户实测反馈）。
 *
 *   所以：**有图才谈比例，没图就该等分。** 本文件按"只放图标"重写为等分网格。
 *
 * ══════════ 保留的与小云雀一致的部分 ══════════
 *   · 最多展示 6 个（`slice(0, 6)`，PREVIEW_MAX）
 *   · 超出显示「+N」徽章（`Math.max(0, count - shown)`）
 *   · 空组显示组图标
 *   · 列数按**组卡宽度**算（不是按成员数）—— 宽组多列、窄组单列，
 *     这一点小云雀是对的，等分网格同样适用。
 *
 * ══════════ 布局规则（本文件是新 owner）══════════
 *   列数 colCount = clamp(round(组宽 / COL_BASE), 1, min(3, 实际块数))
 *   行数 rowCount = ceil(实际块数 / colCount)
 *   → 渲染层用 CSS grid（grid-template-columns: repeat(colCount, 1fr)）等分，
 *     块之间 gap 固定，所以**每个块尺寸完全一致**，图标居中。
 */

/** 折叠态最多预览几个成员（小云雀 `slice(0, 6)`）*/
export const PREVIEW_MAX = 6;

/** 列数公式的基准宽度：320/2 = 160（小云雀 `n.x2 / 2`，n.x2 = 折叠卡宽 320）*/
export const PREVIEW_COL_BASE = 160;

/** 列数上限（小云雀同样夹 3）*/
export const PREVIEW_COL_MAX = 3;

/** 一个预览块 */
export type PreviewItem = {
    id: string;
    /** 卡片自己的图标（SVG 字符串），由调用方从 titleIconOf 取 */
    icon: string;
    /** title 提示用 */
    label: string;
};

/** 布局结果 */
export type PreviewLayout = {
    /** 列数（1~3），渲染层直接用作 grid-template-columns 的重复次数 */
    colCount: number;
    /** 参与展示的块（顺序 = 成员顺序，最多 PREVIEW_MAX 个）*/
    items: PreviewItem[];
    /** 超出 6 个的部分（渲染成「+N」徽章；0 = 不显示）*/
    hiddenCount: number;
};

function clamp(v: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, v));
}

/**
 * 算折叠态预览的图标网格。
 *
 * @param members    组内成员（顺序 = children 顺序，前 6 个参与）
 * @param groupWidth 组卡宽度（折叠时是 320）
 * @param count      成员总数（用于算 hiddenCount；不传则用 members.length）
 * @param iconOf     取某个成员的图标（注入，避免本层依赖业务节点定义）
 */
export function collapsedPreviewLayout(
    members: readonly { id: string; label: string }[],
    groupWidth: number,
    count: number,
    iconOf: (id: string) => string,
): PreviewLayout {
    const total = Math.max(0, Number.isFinite(count) ? count : members.length);

    /* ① 只取前 6 个（小云雀 slice(0, 6)）*/
    const items: PreviewItem[] = members.slice(0, PREVIEW_MAX).map((m) => ({
        id: m.id,
        icon: iconOf(m.id),
        label: m.label,
    }));
    if (!items.length) return { colCount: 0, items: [], hiddenCount: total };

    /* ② 列数：按**组宽**算（小云雀同款），再被「实际块数」和上限 3 夹紧 */
    const width = Number.isFinite(groupWidth) && groupWidth > 0 ? groupWidth : 320;
    const byWidth = Math.round(width / PREVIEW_COL_BASE);
    const colCount = clamp(byWidth, 1, Math.min(PREVIEW_COL_MAX, items.length));

    /* ③ 溢出数（小云雀 `Math.max(0, count - i.length)`）*/
    return { colCount, items, hiddenCount: Math.max(0, total - items.length) };
}
