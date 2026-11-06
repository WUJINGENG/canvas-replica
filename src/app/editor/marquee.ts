/**
 * 框选（marquee）—— 纯函数，逐行对应反编译源码。
 *
 * 【证据】
 *   起点：L64601 `Ys.value = { x, y, w: 0, h: 0 }`，起点用 `wp(clientX, clientY)`（**舞台局部屏幕坐标**）
 *   移动：L64992-64998
 *        const { x, y } = wp(t.clientX, t.clientY);
 *        Ys.value = { x: Math.min(startX, x), y: Math.min(startY, y),
 *                     w: Math.abs(x - startX), h: Math.abs(y - startY) };
 *   结束：L65094-65112（把屏幕矩形换算成世界矩形，再用空间索引求交）
 *        const s = Math.max(Number.MIN_VALUE, vp.scale);
 *        const ids = intersectCards(cards, {
 *            x: (rect.x - vp.x) / s, y: (rect.y - vp.y) / s,
 *            width: rect.w / s, height: rect.h / s,
 *        }).map(c => c.id);
 *        selection = additive ? [...new Set([...selection, ...ids])] : ids;
 *   相交判定（L35356，**严格重叠，边贴边不算**）：
 *        if (r.right > cardLeft && r.left < cardRight && r.bottom > cardTop && r.top < cardBottom)
 *   DOM：`<div class="selection-box" style="left/top/width/height: …px">`（L74266）
 */
import type { Viewport } from "./viewportMath";

export type MarqueeRect = { x: number; y: number; w: number; h: number };
/**
 * 交互层用的卡片几何盒。
 * kind / groupId 是可选的：拖拽时源码要按它们展开分组（Ai L64783–L64795 / RE L64679），
 * 复刻版没有 groupChildren 索引，只能在盒子上带出来。
 */
export type CardBox = { id: string; x: number; y: number; w: number; h: number; kind?: string; groupId?: string };

/** 由起点与当前点算矩形（屏幕/局部坐标都适用，源码同款 min/abs） */
export function marqueeFrom(start: { x: number; y: number }, current: { x: number; y: number }): MarqueeRect {
    return {
        x: Math.min(start.x, current.x),
        y: Math.min(start.y, current.y),
        w: Math.abs(current.x - start.x),
        h: Math.abs(current.y - start.y),
    };
}

/** 屏幕矩形 → 世界矩形（除以 scale，减去平移） */
export function toWorldRect(rect: MarqueeRect, vp: Viewport): { x: number; y: number; width: number; height: number } {
    const s = Math.max(Number.MIN_VALUE, vp.scale);
    return { x: (rect.x - vp.x) / s, y: (rect.y - vp.y) / s, width: rect.w / s, height: rect.h / s };
}

/** 严格重叠求交（源码 L35356 的四条比较，一字不差） */
export function intersectCards(cards: CardBox[], rect: { x: number; y: number; width: number; height: number }): CardBox[] {
    const left = rect.x;
    const top = rect.y;
    const right = rect.x + rect.width;
    const bottom = rect.y + rect.height;
    return cards.filter((c) => {
        const cardLeft = Math.min(c.x, c.x + c.w);
        const cardTop = Math.min(c.y, c.y + c.h);
        const cardRight = Math.max(c.x, c.x + c.w);
        const cardBottom = Math.max(c.y, c.y + c.h);
        return right > cardLeft && left < cardRight && bottom > cardTop && top < cardBottom;
    });
}

/** 选中合并（additive 时并集去重，保持源码顺序：先已有、后新选） */
export function mergeSelection(existing: string[], incoming: string[], additive: boolean): string[] {
    if (!additive) return incoming;
    return [...new Set([...existing, ...incoming])];
}
