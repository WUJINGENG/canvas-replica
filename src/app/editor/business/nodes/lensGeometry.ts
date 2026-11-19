/**
 * lensGeometry.ts —— 电商放大镜的**几何规则**（纯函数，可断言）
 *
 * ══════════ 对齐淘宝的关键点（用户 2026-11-19 口径）══════════
 *   淘宝放大镜是**两个东西**，不是一个：
 *     ① 原图上：半透明矩形框（marquee）—— 可拖动、可缩放，框住要看的部分
 *     ② 旁边：  放大窗（lens）—— 显示框内内容的放大
 *
 *   倍数不是随便定的，它**等于 窗 ÷ 框**：
 *     框 100px、窗 400px  →  4 倍
 *   所以调倍数 = 调窗的大小（框保持跟文字框一致）。
 *
 * ══════════ 坐标系（踩过多次坑，这里写死）══════════
 *   box 是**相对整张图**的归一化坐标（0~1）。
 *   框在图片容器里的位置 = box × 容器尺寸 —— 但图片 object-fit:contain 有留白，
 *   所以容器里还有"图片实际显示区"这一层，框必须相对它定位。
 *   这里把"留白换算"做成纯函数，组件只管用。
 */

/** 归一化文字框：[左, 上, 右, 下]（0~1，相对整张图）*/
export type NormBox = [number, number, number, number] | readonly [number, number, number, number];

/** 矩形（CSS 像素，相对图片容器左上角）*/
export type Rect = { x: number; y: number; w: number; h: number };

export const MIN_ZOOM = 2;
export const MAX_ZOOM = 8;
export const DEFAULT_ZOOM = 4;
/** 放大窗的基准边长（淘宝常见 400；卡片小，这里缩到 260 更实用，倍数不变）*/
export const LENS_BASE = 260;

/**
 * contain 留白换算：算出图片在容器里的**实际显示区**。
 *
 * 为什么要它：图片是 object-fit:contain，比例不同时上下或左右留白。
 *   box 相对"整张图"，若不补偿留白，框会整体偏移（这就是之前框跑到卡外的原因）。
 */
export function imageDisplayRect(args: {
    containerW: number;
    containerH: number;
    naturalW: number;
    naturalH: number;
}): Rect {
    const { containerW, containerH, naturalW, naturalH } = args;
    if (!(containerW > 0 && containerH > 0)) return { x: 0, y: 0, w: 0, h: 0 };
    if (!(naturalW > 0 && naturalH > 0)) {
        /* 尺寸未知（图还没加载）→ 按填满容器处理 */
        return { x: 0, y: 0, w: containerW, h: containerH };
    }
    const s = Math.min(containerW / naturalW, containerH / naturalH);
    const w = naturalW * s;
    const h = naturalH * s;
    return { x: (containerW - w) / 2, y: (containerH - h) / 2, w, h };
}

/** 归一化 box → 容器内的矩形（含 contain 留白补偿）*/
export function boxToRect(box: NormBox, display: Rect): Rect {
    return {
        x: display.x + box[0] * display.w,
        y: display.y + box[1] * display.h,
        w: Math.max(1, (box[2] - box[0]) * display.w),
        h: Math.max(1, (box[3] - box[1]) * display.h),
    };
}

/** 容器内矩形 → 归一化 box（拖动后要写回，保持同一个坐标口径）*/
export function rectToBox(rect: Rect, display: Rect): [number, number, number, number] {
    if (!(display.w > 0 && display.h > 0)) return [0, 0, 1, 1];
    return [
        (rect.x - display.x) / display.w,
        (rect.y - display.y) / display.h,
        (rect.x - display.x + rect.w) / display.w,
        (rect.y - display.y + rect.h) / display.h,
    ];
}

/**
 * 算放大窗要显示的源区域（原图像素坐标）—— 电商 drawImage 的核心。
 *
 * 源区域 = 框对应的原图区域（不是"原图÷倍数"）。
 *   为什么：电商里窗显示的就是**框里那块**，框多大窗就显示多大区域，
 *   倍数体现为"窗比框大多少"。这样拖动框时，窗内内容自然跟着走。
 */
export function sourceRectOfBox(args: {
    box: NormBox;
    naturalW: number;
    naturalH: number;
}): { sx: number; sy: number; sw: number; sh: number } {
    const { box, naturalW, naturalH } = args;
    const nw = naturalW > 0 ? naturalW : 1;
    const nh = naturalH > 0 ? naturalH : 1;
    /* clamp 到图内，防止越界画出空白 */
    const x1 = Math.min(1, Math.max(0, box[0]));
    const y1 = Math.min(1, Math.max(0, box[1]));
    const x2 = Math.min(1, Math.max(0, box[2]));
    const y2 = Math.min(1, Math.max(0, box[3]));
    return {
        sx: x1 * nw,
        sy: y1 * nh,
        sw: Math.max(1, (x2 - x1) * nw),
        sh: Math.max(1, (y2 - y1) * nh),
    };
}

/** 放大窗边长（倍数决定窗有多大；框不变）*/
export function lensSizeOf(zoom: number): number {
    const z = Number.isFinite(zoom) && zoom >= MIN_ZOOM ? zoom : MIN_ZOOM;
    return Math.round(LENS_BASE * (z / DEFAULT_ZOOM));
}

/** 倍数步进（滚轮一次 0.5，夹在 2~8）*/
export function stepZoom(current: number, deltaY: number): number {
    const next = current + (deltaY < 0 ? 0.5 : -0.5);
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 2) / 2));
}
