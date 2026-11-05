/**
 * 画布缓冲尺寸 —— 逐字移植 `app-deobfuscated.js` L45529-45534、L45766-45800。
 *
 * 【原文】
 *   function V8(){ return Math.min(480, Math.max(240, Math.round(Math.max(Tn.value.w, Tn.value.h) * 0.2))); }
 *   function U8(){ return V8() + 96; }
 *   const g = Math.max(1, Tn.value.w);   // stage 宽
 *   const y = Math.max(1, Tn.value.h);   // stage 高
 *   const k = V8();                      // 四周外扩
 *   const M = g + k*2, T = y + k*2;      // canvas 的 CSS 尺寸
 *   const E = window.devicePixelRatio || 1;
 *   canvas.style.left = `${-k}px`; top 同；width=`${M}px`; height=`${T}px`
 *   canvas.width  = Math.round(M * dpr'); canvas.height = Math.round(T * dpr');
 *   （dpr' 有像素预算 24,000,000 的降级，见 L45772-45780）
 *
 * 【实测校验】stage 1689.5×926 → k=round(1689.5*0.2)=338
 *   M=1689.5+676=2365.5→ 实测 canvas CSS 宽 2366、left=-338 ✓
 *
 * 【U8 的用途】`my(t, U8())` 是连线绘制时的可视裁剪范围 = V8()+96（L45545、L45560），
 *   复刻在实现连线时要用到，先在这里一并给出，避免以后二次推算。
 */
export const CANVAS_BUDGET = 24_000_000; // L45774：像素预算

/** 四周外扩量（标的 V8） */
export function canvasMargin(stageW: number, stageH: number): number {
    return Math.min(480, Math.max(240, Math.round(Math.max(stageW, stageH) * 0.2)));
}

/** 连线裁剪外扩量（标的 U8） */
export function cullMargin(stageW: number, stageH: number): number {
    return canvasMargin(stageW, stageH) + 96;
}

export type CanvasBox = {
    /** CSS 尺寸与位置（canvas 元素 style） */
    left: number;
    top: number;
    cssW: number;
    cssH: number;
    /** 后备缓冲尺寸（canvas.width / canvas.height） */
    bufW: number;
    bufH: number;
};

/** 按标的公式算出一块 canvas 的尺寸 */
export function canvasBox(stageW: number, stageH: number, dpr: number): CanvasBox {
    const g = Math.max(1, stageW);
    const y = Math.max(1, stageH);
    const k = canvasMargin(stageW, stageH);
    const M = g + k * 2;
    const T = y + k * 2;
    // 像素预算降级：超出 24M 像素就退回 1 倍
    const scale = M * T * dpr * dpr <= CANVAS_BUDGET ? dpr : 1;
    return {
        left: -k,
        top: -k,
        cssW: M,
        cssH: T,
        bufW: Math.round(M * scale),
        bufH: Math.round(T * scale),
    };
}
