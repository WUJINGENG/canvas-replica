/**
 * 拖卡数学 —— 逐行对应反编译源码。
 *
 * 【证据】`app-deobfuscated.js` L64796-64804（起点）与 L64927-64933（移动）：
 *
 *   const k = stage.getBoundingClientRect();
 *   const T = stage.offsetWidth  / k.width;     // 宿主 CSS 缩放补偿
 *   const E = stage.offsetHeight / k.height;
 *   pointerWorldScaleX = T / Math.max(Number.MIN_VALUE, vp.scale);
 *   pointerWorldScaleY = E / Math.max(Number.MIN_VALUE, vp.scale);
 *   startWorldX = ((clientX - k.left) * T - vp.x) / vp.scale;
 *   startWorldY = ((clientY - k.top)  * E - vp.y) / vp.scale;
 *
 *   // 移动
 *   const o = (clientX - startX) * pointerWorldScaleX;
 *   const s = (clientY - startY) * pointerWorldScaleY;
 *   const u = { x: startWorldX + o, y: startWorldY + s };
 *   if (Math.abs(o) > 2 || Math.abs(s) > 2) moved = true;
 *
 * 未做：吸附（源码 L64828 `snapPlan: gC(origin, cards, 7 * pointerWorldScale)`，阈值 7 屏幕像素）、
 *       Alt 拖拽复制（L64839 `duplicateOnDrag: t.altKey`）。都已在未定位清单里。
 */
import type { Viewport } from "./viewportMath";

export type DragOrigin = {
    /** 指针按下时的屏幕坐标（clientX/Y） */
    startX: number;
    startY: number;
    /** 指针按下位置对应的世界坐标 */
    startWorldX: number;
    startWorldY: number;
    /** 屏幕像素 → 世界像素的系数（含宿主缩放与视口缩放） */
    pointerWorldScaleX: number;
    pointerWorldScaleY: number;
};

/** 按下时算出起点（含宿主 CSS 缩放补偿） */
export function dragOrigin(
    vp: Viewport,
    stageEl: { offsetWidth: number; offsetHeight: number; getBoundingClientRect: () => DOMRect },
    clientX: number,
    clientY: number,
): DragOrigin {
    const rect = stageEl.getBoundingClientRect();
    const sx = rect.width ? stageEl.offsetWidth / rect.width : 1;
    const sy = rect.height ? stageEl.offsetHeight / rect.height : 1;
    const pwX = sx / Math.max(Number.MIN_VALUE, vp.scale);
    const pwY = sy / Math.max(Number.MIN_VALUE, vp.scale);
    return {
        startX: clientX,
        startY: clientY,
        startWorldX: ((clientX - rect.left) * sx - vp.x) / vp.scale,
        startWorldY: ((clientY - rect.top) * sy - vp.y) / vp.scale,
        pointerWorldScaleX: pwX,
        pointerWorldScaleY: pwY,
    };
}

/** 移动时的世界位移（相对按下位置） */
export function dragDelta(origin: DragOrigin, clientX: number, clientY: number): { dx: number; dy: number } {
    return {
        dx: (clientX - origin.startX) * origin.pointerWorldScaleX,
        dy: (clientY - origin.startY) * origin.pointerWorldScaleY,
    };
}

/** 是否算「真的拖动过」（源码阈值 2px，按屏幕像素算） */
export function dragMoved(origin: DragOrigin, clientX: number, clientY: number): boolean {
    const { dx, dy } = dragDelta(origin, clientX, clientY);
    return Math.abs(dx) > 2 || Math.abs(dy) > 2;
}
