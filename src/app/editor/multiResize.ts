/**
 * 多选整体缩放 —— 逐行对应反编译源码。
 *
 * 【包围盒】`Ag`（L46755-46775）：
 *   选中 < 2 张 → null
 *   取选中卡（排除"所在分组也被选中"的卡）的并集：
 *     left=min(x), top=min(y), right=max(x+w), bottom=max(y+rn(c))
 *     width=max(1, right-left), height=max(1, bottom-top)
 *
 * 【外框 DOM】L67989-68039：
 *   <div class="multi-selection-frame" style={d_}>
 *     <button class="multi-selection-resize resize-<corner>"
 *             title="拖动整体缩放所选节点"
 *             aria-label="从 <corner> 方向整体缩放所选节点"> ×4
 *   条件：je && Ag && !yi（画布就绪、有包围盒、不在编辑态）
 *   样式：外框 z-index 1500、1.5px #2698ff、radius 3、pointer-events:none；
 *         手柄 14×14、-7px 贴角、pointer-events auto
 *
 * 【缩放数学】`p_` 起点（L46879-46916）+ `m_` 移动（L46917-46954）：
 *   s = 世界位移x, u = 世界位移y
 *   c = corner 含 "w", g = corner 含 "n"
 *   y = (bounds.width + (c ? -s : s)) / bounds.width
 *   k = (bounds.height + (g ? -u : u)) / bounds.height
 *   M = |y-1| >= |k-1| ? y : k
 *   T = 0.05; E = 12;
 *   for item: T = max(T, minW/item.w, minH/item.h); E = min(E, maxW/item.w, maxH/item.h)
 *   M = clamp(M, T, E)
 *   L = c ? bounds.right : bounds.left;  W = g ? bounds.bottom : bounds.top
 *   for item: x=round(L+(x-L)*M); y=round(W+(y-W)*M); w=round(w*M); h=round(h*M)
 *
 * 【约束 c_(card)】L46790-46846：
 *   color-restore 320/360/1200/1600 | junction 44/32/1200/900 | 生成类 160/120/2400/1800
 *   group/prompt/table/image-compare 280/180/2400/1800 | llm 280/260/2400/1800
 *   image/有媒体 160/64/2400/2400 | 其它 80/64/2400/1800
 *
 * 【结束】`s6`（L46955）：每张 wy()、父分组重排、清状态
 */

export type Bounds = { left: number; top: number; right: number; bottom: number; width: number; height: number };

export type ResizeItem = { id: string; x: number; y: number; w: number; h: number };

export type CardConstraints = { minW: number; minH: number; maxW: number; maxH: number };

/** 每张卡的缩放下限/上限，源码 c_(t) */
export function constraintsOf(node: { kind: string; nodeType?: string; mediaSize?: { w: number; h: number } }): CardConstraints {
    if (node.nodeType === "builtin.color-restore") return { minW: 320, minH: 360, maxW: 1200, maxH: 1600 };
    if (node.kind === "junction") return { minW: 44, minH: 32, maxW: 1200, maxH: 900 };
    if (node.kind === "generator") return { minW: 160, minH: 120, maxW: 2400, maxH: 1800 };
    if (["group", "prompt", "table", "image-compare"].includes(node.kind))
        return { minW: 280, minH: 180, maxW: 2400, maxH: 1800 };
    if (node.kind === "llm") return { minW: 280, minH: 260, maxW: 2400, maxH: 1800 };
    if (node.kind === "image" || node.mediaSize) return { minW: 160, minH: 64, maxW: 2400, maxH: 2400 };
    return { minW: 80, minH: 64, maxW: 2400, maxH: 1800 };
}

/** 选中集合的包围盒，源码 Ag（少于 2 张返回 null） */
export function selectionBounds(items: ResizeItem[]): Bounds | null {
    if (items.length < 2) return null;
    const left = Math.min(...items.map((i) => i.x));
    const top = Math.min(...items.map((i) => i.y));
    const right = Math.max(...items.map((i) => i.x + i.w));
    const bottom = Math.max(...items.map((i) => i.y + i.h));
    return { left, top, right, bottom, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

/** 外框内联样式（源码 d_，L46766 起） */
export function frameStyle(b: Bounds): { left: string; top: string; width: string; height: string } {
    return {
        left: `${b.left}px`,
        top: `${b.top}px`,
        width: `${b.width}px`,
        height: `${b.height}px`,
    };
}

/**
 * 计算整体缩放后的每张卡几何，源码 m_。
 * @param dx 世界位移 x；dy 世界位移 y
 */
export function scaleSelection(
    items: ResizeItem[],
    bounds: Bounds,
    corner: string,
    dx: number,
    dy: number,
    constraints: (id: string) => CardConstraints,
): ResizeItem[] {
    const c = corner.includes("w");
    const g = corner.includes("n");
    const scaleW = (bounds.width + (c ? -dx : dx)) / bounds.width;
    const scaleH = (bounds.height + (g ? -dy : dy)) / bounds.height;
    let m = Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH;

    // 逐卡约束：取最严的下限/上限
    let lo = 0.05;
    let hi = 12;
    for (const it of items) {
        const cons = constraints(it.id);
        lo = Math.max(lo, cons.minW / it.w, cons.minH / it.h);
        hi = Math.min(hi, cons.maxW / it.w, cons.maxH / it.h);
    }
    m = Math.max(lo, Math.min(hi, m));

    const anchorX = c ? bounds.right : bounds.left;
    const anchorY = g ? bounds.bottom : bounds.top;
    return items.map((it) => ({
        id: it.id,
        x: Math.round(anchorX + (it.x - anchorX) * m),
        y: Math.round(anchorY + (it.y - anchorY) * m),
        w: Math.round(it.w * m),
        h: Math.round(it.h * m),
    }));
}
