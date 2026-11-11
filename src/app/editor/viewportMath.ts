/**
 * 视口数学 —— 滚轮缩放与平移，**逐行对应反编译源码**。
 *
 * 【证据】`app-deobfuscated.js` L65153-65189（onWheel）与 L64916-64926（pan 移动）：
 *
 *   function onWheel(t) {
 *     const { x, y } = screenToWorld(t.clientX, t.clientY);      // 指针处的世界坐标点
 *     const s = currentViewport();                               // { x, y, scale }
 *     const u = t.deltaMode === DOM_DELTA_LINE ? t.deltaY * 16
 *             : t.deltaMode === DOM_DELTA_PAGE ? t.deltaY * Math.max(1, stageH)
 *             : t.deltaY;
 *     const c = t.deltaMode === DOM_DELTA_PIXEL && Math.abs(u) < 40;   // 触控板/精细
 *     const g = Math.max(-180, Math.min(180, u));
 *     const y = Math.exp(-g * (c ? 0.002 : 0.00165));
 *     const k = s.scale * y;
 *     if (!(!Number.isFinite(k) || k <= 0)) {
 *       setViewport({
 *         x: x - (x - s.x) / s.scale * k,     // 保持指针下的世界点不动
 *         y: y - (y - s.y) / s.scale * k,
 *         scale: k,
 *       });
 *     }
 *   }
 *
 *   // pan 移动
 *   const o = (clientX - startX) * pointerScaleX;
 *   const s2 = (clientY - startY) * pointerScaleY;
 *   if (Math.abs(o) > 2 || Math.abs(s2) > 2) moved = true;
 *   setViewport({ x: vx + o, y: vy + s2, scale });
 *
 * 注意：**源码里没有任何缩放上下限夹紧**，只拒绝「非有限 / ≤0」。
 * 所以这里也不夹紧——不夹是抄来的行为，夹反而是我编的。
 */

export type Viewport = { x: number; y: number; scale: number };

/** 屏幕坐标 → 世界坐标（对应源码 screenToWorld，L65140 附近） */
export function screenToWorld(vp: Viewport, clientX: number, clientY: number, stageRect: DOMRect): { x: number; y: number } {
    return { x: (clientX - stageRect.left - vp.x) / vp.scale, y: (clientY - stageRect.top - vp.y) / vp.scale };
}

/** 滚轮归一化：LINE→×16，PAGE→×舞台高（至少 1），PIXEL→原值 */
export function normalizeWheelDelta(deltaY: number, deltaMode: number, stageHeight: number): number {
    if (deltaMode === 1) return deltaY * 16;
    if (deltaMode === 2) return deltaY * Math.max(1, stageHeight);
    return deltaY;
}

/**
 * 滚轮缩放：以指针处的世界点为锚点。
 * @param vp 当前视口
 * @param anchor 指针在舞台内的局部坐标（clientX - rect.left 等）
 * @param deltaY 原始滚轮增量
 * @param deltaMode 原始 deltaMode（0 像素 / 1 行 / 2 页）
 * @param stageHeight 舞台高度（deltaMode=2 时用到）
 */
export function zoomAtPoint(vp: Viewport, anchor: { x: number; y: number }, deltaY: number, deltaMode: number, stageHeight: number): Viewport {
    const u = normalizeWheelDelta(deltaY, deltaMode, stageHeight);
    const fine = deltaMode === 0 && Math.abs(u) < 40;
    const g = Math.max(-180, Math.min(180, u));
    const factor = Math.exp(-g * (fine ? 0.002 : 0.00165));
    const next = vp.scale * factor;
    if (!Number.isFinite(next) || next <= 0) return vp;
    return {
        x: anchor.x - ((anchor.x - vp.x) / vp.scale) * next,
        y: anchor.y - ((anchor.y - vp.y) / vp.scale) * next,
        scale: next,
    };
}

/** 平移：位移按 pointerScale 换算（舞台被宿主 CSS 缩放时 offsetWidth / rect.width ≠ 1） */
export function panTo(
    start: { vx: number; vy: number; scale: number; startX: number; startY: number; pointerScaleX: number; pointerScaleY: number },
    clientX: number,
    clientY: number,
): Viewport {
    const dx = (clientX - start.startX) * start.pointerScaleX;
    const dy = (clientY - start.startY) * start.pointerScaleY;
    return { x: start.vx + dx, y: start.vy + dy, scale: start.scale };
}

/**
 * 把「目标视口」换算成相对「基准视口」的增量变换 —— 照标的 `LQ(n, a)` L35194-35202。
 *
 *   const d = a.scale / n.scale;      // 缩放增量
 *   return { x: a.x - d * n.x, y: a.y - d * n.y, scale: d };
 *
 * 用途：平移中把它写到 `.camera-layer` 的 `style.transform` 上。
 * 因为 `.camera-layer` 里同时装着两块连线画布和 `.viewport-layer > .world`（卡片），
 * 一个增量 transform 就带着「线 + 卡」整体移动 —— 这正是标的"怎么拖都不会松动"的原因。
 */
export function relativeViewport(
    base: Viewport,
    next: Viewport,
): { x: number; y: number; scale: number } {
    const r = Math.max(Number.MIN_VALUE, base.scale);
    const d = next.scale / r;
    return { x: next.x - d * base.x, y: next.y - d * base.y, scale: d };
}

/** 平移是否算「真的移动过」（源码阈值 2px） */
export function panMoved(
    start: { startX: number; startY: number; pointerScaleX: number; pointerScaleY: number },
    clientX: number,
    clientY: number,
): boolean {
    const dx = (clientX - start.startX) * start.pointerScaleX;
    const dy = (clientY - start.startY) * start.pointerScaleY;
    return Math.abs(dx) > 2 || Math.abs(dy) > 2;
}
