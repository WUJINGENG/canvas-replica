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

/**
 * 倍数归一（用户 2026-11-21：倍数要**记住**，下次还是他调的值）。
 *
 * 三个用途合并在这一个函数里，避免各处各写一遍 clamping：
 *   · 从存储读出来的字符串 → 合法倍数（脏数据/旧值 → DEFAULT_ZOOM）
 *   · 用户 +/− 按钮 → 合法倍数
 *   · 渲染前兜底 → 合法倍数
 *
 * 为什么必须归一：`lensSizeOf` 只认 >= MIN_ZOOM，若存进来的是 "0" 或 "abc"，
 * 窗会缩成最小或算出 NaN 宽高 —— 那是"存了脏数据导致窗变没"的典型事故。
 */
export function normalizeZoom(value: unknown): number {
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n)) return DEFAULT_ZOOM;
    /* 对齐到 0.5 的整数倍（与 stepZoom 同一个刻度，避免出现 4.3× 这种怪值）*/
    const snapped = Math.round(n * 2) / 2;
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, snapped));
}

/** 倍数 → 存储字符串（唯一格式：一位小数，便于人工排查）*/
export function zoomToStore(zoom: number): string {
    return normalizeZoom(zoom).toFixed(1);
}

/* ══════════════════════════════════════════════════════════════════
 * ★ 2026-11-20 放大窗的**方位记忆 + 自动避让**（用户定「按建议来」= 方案 A）
 *
 * 【为什么改】
 *   原来窗的位置 = 「框的位置 + 14px」——框跟着鼠标跑，窗就满屏乱跑。
 *   用户真实痛点：「放大弹窗位置不固定，核对时候挡住表格编辑」。
 *   淘宝的窗其实是**固定占位**（图片右侧预留区），它旁边没有要紧内容；
 *   我们的画布图片右边紧挨着核对表 → 照搬必然挡。
 *
 * 【方案 A：记住「方位」而不是坐标】
 *   · 方位 = 相对**图片卡**的 right / left / top / bottom（4 选 1）
 *   · 窗只看卡片位置，**不看框** → 框在图片内怎么动，窗都不动（位置固定）
 *   · 用户拖动窗 → 记下最近的方位，全画布所有图片共享（拖一次永久生效）
 *   · 首次自动避让：按 right → left → top → bottom 顺序挑第一个**不压别人**的
 *
 *   存方位而不是绝对坐标的好处：换图、缩放、滚动、平移都自动正确，
 *   不会出现「拖好了换张图窗跑到视野外」。
 * ══════════════════════════════════════════════════════════════════ */

/** 放大窗方位（相对图片卡）*/
export type LensSide = "right" | "left" | "top" | "bottom";

/** 方位展示顺序：自动避让时按这个顺序试 */
export const LENS_SIDE_ORDER: readonly LensSide[] = ["right", "left", "top", "bottom"];

/** 窗与卡片之间的空隙 */
const LENS_GAP = 14;

/** 视口边缘留白 */
const VIEWPORT_PAD = 8;

export type RectLike = { x: number; y: number; w: number; h: number };

/**
 * 按方位算窗的视口坐标（左上角）。
 *
 * @param card   图片卡在**视口**里的矩形（getBoundingClientRect 结果）
 * @param size   窗边长
 * @param side   方位
 * @param offset 沿主轴的微调量（用户拖动后记下的相对偏移；0 = 居中）
 * @returns 视口坐标，已夹在屏幕内
 */
export function lensPosAtSide(args: {
    card: RectLike;
    size: number;
    side: LensSide;
    offset?: number;
    viewportW: number;
    viewportH: number;
}): { x: number; y: number } {
    const { card, size, side, viewportW, viewportH } = args;
    const offset = Number.isFinite(args.offset) ? Number(args.offset) : 0;

    /* 主轴（水平三选一 vs 垂直）*/
    let x: number;
    let y: number;
    if (side === "right" || side === "left") {
        x = side === "right" ? card.x + card.w + LENS_GAP : card.x - size - LENS_GAP;
        /* 纵向：与卡片顶对齐 + 用户偏移 */
        y = card.y + offset;
    } else {
        y = side === "bottom" ? card.y + card.h + LENS_GAP : card.y - size - LENS_GAP;
        /* 横向：与卡片左对齐 + 用户偏移 */
        x = card.x + offset;
    }

    /* 夹在视口内（窗不能跑到屏幕外）*/
    return {
        x: Math.max(VIEWPORT_PAD, Math.min(viewportW - size - VIEWPORT_PAD, x)),
        y: Math.max(VIEWPORT_PAD, Math.min(viewportH - size - VIEWPORT_PAD, y)),
    };
}

/** 两个矩形是否重叠（含少量容差：贴着不算压）*/
function overlaps(a: RectLike, b: RectLike, pad = 0): boolean {
    return (
        a.x < b.x + b.w + pad &&
        a.x + a.w > b.x - pad &&
        a.y < b.y + b.h + pad &&
        a.y + a.h > b.y - pad
    );
}

/**
 * 自动挑一个**不压住任何其他卡片**的方位。
 *
 * 用户口径的落地：「核对时不能挡住表格编辑」—— 所以避让的对象是
 * **别的卡片**（尤其核对表），而不是"框"。
 *
 * @param others 其他卡片的视口矩形（调用方传入，本函数不认识节点类型 —— 保持纯函数）
 * @returns 第一个不重叠的方位；全都重叠 → 返回 `right`（默认不折腾用户）
 */
export function pickLensSide(args: {
    card: RectLike;
    size: number;
    others: readonly RectLike[];
    viewportW: number;
    viewportH: number;
}): LensSide {
    const { card, size, others, viewportW, viewportH } = args;
    for (const side of LENS_SIDE_ORDER) {
        const pos = lensPosAtSide({ card, size, side, viewportW, viewportH });
        const box: RectLike = { x: pos.x, y: pos.y, w: size, h: size };
        if (!others.some((o) => overlaps(box, o))) return side;
    }
    /* 四面都被挡（极 cramped 的布局）：用右侧，至少方向稳定可预期 */
    return "right";
}

/**
 * 拖动后的窗位置 → 最近的方位 + 偏移。
 *
 * 用户拖动窗后，我们**不存绝对坐标**，而是换算成「它靠近卡片的哪一边、
 * 沿那边偏了多少」——这样换图/缩放/滚动都自动适配。
 */
/**
 * 拖动后的窗位置 → **相对卡片的自由偏移**（用户 2026-11-21 定稿）。
 *
 * ══════════ 为什么不是"最近的方位"（推翻 2026-11-20 的 sideFromDrag）══════════
 *   用户实测：「范围有点太小，要考虑到用户可以随便把窗口拖动到核对表的四周」。
 *   旧做法把拖动结果**吸附回卡片四边**（`dx>=0 ? "right" : "left"`），
 *   于是"拖到哪儿" ≠ "显示在哪儿" —— 想放到核对表旁边根本放不过去。
 *   现在改为记**偏移量**：窗落在哪就是哪，不再吸附、不再受四边限制。
 *
 * ══════════ 为什么仍记"相对卡片"而不是"屏幕绝对坐标"══════════
 *   用户要求「默认位置可以跟随卡片」—— 相对偏移能让卡片移动时窗一起走；
 *   绝对坐标会让卡片走了、窗留在原地（跑出视野就找不回来）。
 *
 * @returns 相对卡片左上角的偏移（正数 = 卡片右下方向）
 */
export function offsetFromDrag(args: {
    card: RectLike;
    pos: { x: number; y: number };
}): { offsetX: number; offsetY: number } {
    const { card, pos } = args;
    return {
        offsetX: Math.round(pos.x - card.x),
        offsetY: Math.round(pos.y - card.y),
    };
}

/**
 * 按**自由偏移**算窗的视口坐标（用户拖过之后走这条）。
 *
 * 与 `lensPosAtSide` 的区别：那个是"贴着卡片四边"（自动避让用），
 * 这个是"用户放在哪就是哪"——**只做视口夹取**，保证窗不跑到屏幕外，
 * 否则用户拖出去后就再也点不到了（等于把窗弄丢）。
 */
export function lensPosFromOffset(args: {
    card: RectLike;
    size: number;
    offsetX: number;
    offsetY: number;
    viewportW: number;
    viewportH: number;
}): { x: number; y: number } {
    const { card, size, viewportW, viewportH } = args;
    const offsetX = Number.isFinite(args.offsetX) ? args.offsetX : 0;
    const offsetY = Number.isFinite(args.offsetY) ? args.offsetY : 0;
    const x = card.x + offsetX;
    const y = card.y + offsetY;
    return {
        x: Math.max(VIEWPORT_PAD, Math.min(viewportW - size - VIEWPORT_PAD, x)),
        y: Math.max(VIEWPORT_PAD, Math.min(viewportH - size - VIEWPORT_PAD, y)),
    };
}

/**
 * 拖动后的窗位置 → 最近的方位 + 偏移。
 *
 * ⚠ 2026-11-21 **已废弃**（用户要求自由拖动，不再吸附四边）。
 *   保留函数体只为兼容旧调用点存在过的历史，新代码一律用 `offsetFromDrag`。
 *   ⚠ 不要再新增调用点 —— 它会把用户拖的位置拉回卡片边上，正是用户抱怨的现象。
 */
export function sideFromDrag(args: {
    card: RectLike;
    pos: { x: number; y: number };
    size: number;
}): { side: LensSide; offset: number } {
    const { card, pos, size } = args;
    const cx = pos.x + size / 2;
    const cy = pos.y + size / 2;
    const dx = cx - (card.x + card.w / 2);
    const dy = cy - (card.y + card.h / 2);
    if (Math.abs(dx) >= Math.abs(dy)) {
        return { side: dx >= 0 ? "right" : "left", offset: Math.round(pos.y - card.y) };
    }
    return { side: dy >= 0 ? "bottom" : "top", offset: Math.round(pos.x - card.x) };
}

