/**
 * 视口适配（fitView）—— 小云雀 `eH` 的等价移植
 *
 * ══════════ 为什么需要它 ══════════
 * 用户 2026-11-22 观察：
 *   「小云雀点击整理会把卡片拉到跟前并且会有放大效果」
 *
 * 查证结论（`_xiaoyunque/all/302758.a7a34d6c3d.js` @11359363）：
 *   整理命令 `autoLayoutNodes` **只改坐标、不动视口**；
 *   「拉到跟前 + 放大」来自紧接着的一步 fitView：
 *
 *     r.commands.autoLayoutNodes({ strategy: t }).status !== "aborted"
 *       && (t === "directed-cluster" || t === "horizontal-directed-cluster" || t === "vertical-directed-cluster")
 *       && e.camera?.fitView({
 *              nodeIds: 所有 parentId === null 的顶层节点,
 *              padding: 0.18,
 *              duration: 220,
 *              maxZoom: a.k9,
 *          })
 *
 * 常量（模块 732795）：
 *   i(e) = round(1.4 * e * 1e6) / 1e6
 *   a = i(1) = 1.4    ← k9；且 `l(e) = round(e / 1.4 * 100)+"%"`，即 **1.4 = UI 上的 100%**
 *   n = i(0.1) = 0.14 ← minZoom
 *   s = i(2.5) = 3.5  ← 画布全局 maxZoom
 *
 * ══════════ 单位换算（必要的偏离）══════════
 *   小云雀：zoom 1.4 表示 100%
 *   我们：  scale 1   表示 100%（见 EditorStage.zoomToCard 用 0.85 起）
 *   所以 fitView 的 maxZoom 1.4 在我们这边是 **maxScale 1.0**。
 *
 * ══════════ 算法（照抄 eH）══════════
 *   ① 合并内容包围盒（宽高各取至少 1，防除零）
 *   ② padding 归一化成四边（number → 四边同值，且不允许负数）
 *   ③ 可用视口 = 容器尺寸 - viewportPadding
 *   ④ scale = min(可用宽 / (内容宽 × (1+pad.left+pad.right)),
 *                可用高 / (内容高 × (1+pad.top+pad.bottom)))
 *      scale = clamp(scale, minScale, maxScale)
 *   ⑤ 内容中心 + padding 偏移：
 *        cx = 内容中心X + (pad.right - pad.left) × 内容宽 / 2
 *        cy = 内容中心Y + (pad.bottom - pad.top) × 内容高 / 2
 *   ⑥ x = pad.left + 可用宽/2 - cx × scale
 *      y = pad.top  + 可用高/2 - cy × scale
 */

/** 四边内边距 */
export interface FitPadding {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

/** 内容节点的绝对矩形 */
export interface FitRect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface FitViewOptions {
    /** 容器尺寸（舞台可视区） */
    width: number;
    height: number;
    /** 要装进视口的内容（绝对坐标） */
    rects: readonly FitRect[];
    /**
     * 内容内边距，比例（0.18 = 内容占视口的 1/1.36 ≈ 73.5%）。
     * 可给 number（四边同值）或四边对象（小云雀的 jC 配置就是非对称的）。
     */
    padding?: number | Partial<FitPadding>;
    /** 视口本身要留出的边（比如底栏遮挡），单位是像素 */
    viewportPadding?: Partial<FitPadding>;
    minScale?: number;
    maxScale?: number;
}

/** 把 number 或半成品对象归一化成四边（照抄小云雀 `eV`，不允许负数） */
export function normalizePadding(p: number | Partial<FitPadding> | undefined): FitPadding {
    if (typeof p === "number") {
        const t = Math.max(0, p);
        return { top: t, right: t, bottom: t, left: t };
    }
    const q = p ?? {};
    return {
        top: Math.max(0, q.top ?? 0),
        right: Math.max(0, q.right ?? 0),
        bottom: Math.max(0, q.bottom ?? 0),
        left: Math.max(0, q.left ?? 0),
    };
}

/** 合并一批矩形（宽高各至少 1，防除零） */
export function contentBoundsOf(rects: readonly FitRect[]): { minX: number; minY: number; maxX: number; maxY: number } | undefined {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let has = false;
    for (const r of rects) {
        /* 任何一个数值非法就整体放弃（照抄 `if (![x,y,w,h].every(Number.isFinite)) return`）*/
        if (![r.x, r.y, r.w, r.h].every(Number.isFinite)) return undefined;
        minX = Math.min(minX, r.x, r.x + r.w);
        minY = Math.min(minY, r.y, r.y + r.h);
        maxX = Math.max(maxX, r.x, r.x + r.w);
        maxY = Math.max(maxY, r.y, r.y + r.h);
        has = true;
    }
    return has ? { minX, minY, maxX, maxY } : undefined;
}

/**
 * 算出把内容装进视口所需的 viewport（`{ x, y, scale }`，与我们 `Viewport` 同构）。
 *
 * 返回 undefined = 数据不足 / 容器无效，调用方应该什么都不做。
 */
export function fitViewportOf(opts: FitViewOptions): { x: number; y: number; scale: number } | undefined {
    const { width, height, rects, minScale, maxScale } = opts;
    if (!(width > 0) || !(height > 0)) return undefined;

    const bounds = contentBoundsOf(rects);
    if (!bounds) return undefined;

    /* 内容尺寸，各至少 1（照抄 `Math.max(..., 1)`）*/
    const contentW = Math.max(bounds.maxX - bounds.minX, 1);
    const contentH = Math.max(bounds.maxY - bounds.minY, 1);

    const pad = normalizePadding(opts.padding);
    const vp = normalizePadding(opts.viewportPadding);

    const availW = width - vp.left - vp.right;
    const availH = height - vp.top - vp.bottom;
    if (!(availW > 0) || !(availH > 0)) return undefined;

    /* ④ scale：按宽、按高各算一次取小的 */
    let scale = Math.min(
        availW / (contentW * (1 + pad.left + pad.right)),
        availH / (contentH * (1 + pad.top + pad.bottom)),
    );
    if (!Number.isFinite(scale) || scale <= 0) scale = 1;
    if (typeof minScale === "number" && Number.isFinite(minScale)) scale = Math.max(scale, minScale);
    if (typeof maxScale === "number" && Number.isFinite(maxScale)) scale = Math.min(scale, maxScale);

    /* ⑤ 内容中心 + padding 偏移（右多则中心右移，反之左移）*/
    const cx = (bounds.minX + bounds.maxX) / 2 + ((pad.right - pad.left) * contentW) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2 + ((pad.bottom - pad.top) * contentH) / 2;

    /* ⑥ 换算到视口平移 */
    const x = vp.left + availW / 2 - cx * scale;
    const y = vp.top + availH / 2 - cy * scale;

    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    return { x, y, scale };
}
