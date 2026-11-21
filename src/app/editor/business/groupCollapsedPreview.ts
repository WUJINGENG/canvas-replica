/**
 * groupCollapsedPreview.ts —— 折叠态预览卡的**瀑布流布局**（纯函数，零 React）
 *
 * ══════════ 逐行对齐小云雀（模块 860319 的 M()）══════════
 *   const i = previews.slice(0, 6).map(e => {
 *     const t = clamp(e.w > 0 && e.h > 0 ? e.w / e.h : 1, 3/4, 16/9);   // ① 比例夹紧
 *     return { aspectRatio: t, heightWeight: 1 / t, node: e };           // ② 权重 = 1/比例
 *   });
 *   const a = clamp(Math.round(w / (320/2)), 1, Math.min(3, i.length));  // ③ 列数
 *   const s = Array.from({length: a}, () => []);
 *   const o = Array.from({length: a}, () => 0);
 *   i.forEach(e => {
 *     const t = o.reduce((m, h, idx) => h < o[m] ? idx : m, 0);          // ④ 放进最矮列
 *     s[t].push(e);
 *     o[t] += e.heightWeight;
 *   });
 *   for (const e of s) {                                                  // ⑤ 列内归一化
 *     const t = e.reduce((sum, x) => sum + x.heightWeight, 0);
 *     if (!(t <= 0)) for (const r of e) r.heightWeight = r.heightWeight / t * 100;
 *   }
 *   return { columns: s, hiddenCount: Math.max(0, count - i.length) };    // ⑥ 溢出数
 *
 * ══════════ 我上一版错在哪（用户指出「图标实现逻辑肯定与你写的不一样」）══════════
 *   我按「成员数」定列数（1~2→1列, 3~4→2列, 5+→3列），并且用 CSS grid 等高格子。
 *   小云雀是**按组宽算列数**、**按卡片宽高比分配高度**、**列内按权重伸缩**。
 *   两者的视觉结果完全不同：等高格子 vs 瀑布流。
 *
 * ══════════ 我们的等价替换点 ══════════
 *   小云雀的卡片有真实宽高（图/视频），所以宽高比有意义。
 *   我们的业务卡也有 w/h（表格卡更高、图片卡更宽），所以这套算法**可以照搬**，
 *   不需要退化 —— 唯一替换的是「块里显示什么」：它显示缩略图，我们显示卡片图标。
 */

/** 折叠态最多预览几个成员（小云雀 `slice(0, 6)`）*/
export const PREVIEW_MAX = 6;

/** 列数公式里的基准宽度：小云雀用 `320/2 = 160`（折叠卡宽的一半）*/
export const PREVIEW_COL_BASE = 160;

/** 宽高比的夹紧区间（小云雀 `clamp(ratio, 3/4, 16/9)`）*/
export const PREVIEW_ASPECT_MIN = 3 / 4;
export const PREVIEW_ASPECT_MAX = 16 / 9;

/** 一个预览块 */
export type PreviewItem = {
    id: string;
    /** 卡片自己的图标（SVG 字符串），由调用方从 titleIconOf 取 */
    icon: string;
    /** title 提示用 */
    label: string;
    /** 列内伸缩权重（0~100，同一列加起来 = 100）*/
    heightWeight: number;
};

/** 布局结果 */
export type PreviewLayout = {
    /** 列 → 该列的块（顺序 = 垂直从上到下）*/
    columns: PreviewItem[][];
    /** 超出 6 个的部分（渲染成「+N」徽章；0 = 不显示）*/
    hiddenCount: number;
};

function clamp(v: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, v));
}

/**
 * 算折叠态预览的瀑布流布局。
 *
 * @param members 组内成员（顺序 = children 顺序，前 6 个参与）
 * @param groupWidth 组卡宽度（折叠时是 320）
 * @param count 成员总数（用于算 hiddenCount；不传则用 members.length）
 * @param iconOf 取某个成员的图标（注入，避免本层依赖业务节点定义）
 */
export function collapsedPreviewLayout(
    members: readonly { id: string; w: number; h: number; label: string }[],
    groupWidth: number,
    count: number,
    iconOf: (id: string) => string,
): PreviewLayout {
    const total = Math.max(0, count);
    /* ① 只取前 6 个，算比例与权重 */
    const items = members.slice(0, PREVIEW_MAX).map((m) => {
        const ratio = m.w > 0 && m.h > 0 ? m.w / m.h : 1;
        const aspect = clamp(ratio, PREVIEW_ASPECT_MIN, PREVIEW_ASPECT_MAX);
        return {
            id: m.id,
            icon: iconOf(m.id),
            label: m.label,
            heightWeight: 1 / aspect,
        };
    });
    if (!items.length) return { columns: [], hiddenCount: total };

    /* ③ 列数：按**组宽**算（不是按成员数），再被「实际块数」和 3 夹紧 */
    const byWidth = Math.round((Number.isFinite(groupWidth) && groupWidth > 0 ? groupWidth : 320) / PREVIEW_COL_BASE);
    const colCount = clamp(byWidth, 1, Math.min(3, items.length));

    /* ④ 逐个放进「当前最矮」的列 */
    const columns: PreviewItem[][] = Array.from({ length: colCount }, () => []);
    const heights = Array.from({ length: colCount }, () => 0);
    for (const it of items) {
        let shortest = 0;
        for (let i = 1; i < heights.length; i += 1) {
            if (heights[i]! < heights[shortest]!) shortest = i;
        }
        columns[shortest]!.push(it);
        heights[shortest]! += it.heightWeight;
    }

    /* ⑤ 列内归一化到 100（渲染层直接当 flexGrow 用）*/
    for (const col of columns) {
        const sum = col.reduce((s, it) => s + it.heightWeight, 0);
        if (sum > 0) {
            for (const it of col) it.heightWeight = (it.heightWeight / sum) * 100;
        }
    }

    /* ⑥ 溢出数：总数 - 已展示（小云雀 `Math.max(0, count - i.length)`）*/
    return { columns, hiddenCount: Math.max(0, total - items.length) };
}
