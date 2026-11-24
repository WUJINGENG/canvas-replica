/**
 * 产品主图「去留白」规则（纯函数，零 DOM）—— 首页画布卡与编辑器历史记录共用。
 *
 * 【为什么要有】产品主图大小不一：有的产品撑满整张图，有的四周留很多白/透明。
 *   只做 contain 的话，前者显得大、后者显得小。这里先找出**产品主体的包围盒**，
 *   裁到主体再 contain 进统一留白的框里，每个产品占的面积就差不多。
 *
 * 【判据】（只在把握大时才裁，拿不准就原样返回 null）
 *   · 透明底：边框一圈 ≥40% 像素透明 → 主体 = alpha ≥ 16 的像素
 *   · 纯色底：四角颜色彼此接近（容差 TOL）→ 从边框往里泛洪，和底色接近且连通的像素算背景，
 *     背景改成透明（这样白底图放在灰底卡里不会出现一块白方块），主体边缘做软过渡
 *   · 其它（照片背景/四角不一致）→ 不裁不抠
 */

export type CoverBox = { x: number; y: number; w: number; h: number };
export type CoverAnalysis = {
    /** 主体包围盒（已含少量外扩）*/
    box: CoverBox;
    /** "alpha" = 原本透明底；"color" = 纯色底（需要把背景抠成透明） */
    mode: "alpha" | "color";
    /** color 模式下：背景掩码（1 = 背景） */
    bgMask?: Uint8Array;
    /** color 模式下：底色 */
    bg?: [number, number, number];
};

/** 底色容差（RGB 最大通道差）*/
export const COVER_BG_TOL = 20;
/** 主体太小（< 0.5% 面积）当噪点，不裁 */
const MIN_FG_RATIO = 0.005;
/** 包围盒外扩（占长边比例）*/
const BOX_PAD_RATIO = 0.015;

function colorDist(d: ArrayLike<number>, i: number, bg: readonly number[]): number {
    return Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]));
}

function cornerColor(d: ArrayLike<number>, w: number, h: number, cx: number, cy: number): [number, number, number] {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(h - 1, cy + 1); y++) {
        for (let x = Math.max(0, cx - 1); x <= Math.min(w - 1, cx + 1); x++) {
            const i = (y * w + x) * 4;
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        }
    }
    return [r / n, g / n, b / n];
}

/** 分析一张 RGBA 图；返回 null = 不裁（原样显示） */
export function analyzeCover(d: ArrayLike<number>, w: number, h: number): CoverAnalysis | null {
    if (w < 4 || h < 4) return null;
    /* 1) 透明底？ */
    let borderN = 0, borderClear = 0;
    const visitBorder = (fn: (x: number, y: number) => void) => {
        for (let x = 0; x < w; x++) { fn(x, 0); fn(x, h - 1); }
        for (let y = 1; y < h - 1; y++) { fn(0, y); fn(w - 1, y); }
    };
    visitBorder((x, y) => {
        borderN++;
        if (d[(y * w + x) * 4 + 3] < 16) borderClear++;
    });
    let mode: "alpha" | "color";
    let isFg: (p: number) => boolean;
    let bgMask: Uint8Array | undefined;
    let bg: [number, number, number] | undefined;
    if (borderClear / borderN >= 0.4) {
        mode = "alpha";
        isFg = (p) => d[p * 4 + 3] >= 16;
    } else {
        /* 2) 纯色底？四角彼此接近 */
        const cs = [cornerColor(d, w, h, 1, 1), cornerColor(d, w, h, w - 2, 1), cornerColor(d, w, h, 1, h - 2), cornerColor(d, w, h, w - 2, h - 2)];
        for (const c of cs) for (const k of cs) if (Math.max(...[0, 1, 2].map((j) => Math.abs(c[j] - k[j]))) > COVER_BG_TOL) return null;
        bg = [0, 1, 2].map((j) => (cs[0][j] + cs[1][j] + cs[2][j] + cs[3][j]) / 4) as [number, number, number];
        mode = "color";
        /* 从边框泛洪：与底色接近且连通 = 背景 */
        const mask = new Uint8Array(w * h);
        const stack: number[] = [];
        const push = (x: number, y: number) => {
            const p = y * w + x;
            if (mask[p]) return;
            if (d[p * 4 + 3] >= 16 && colorDist(d, p * 4, bg!) > COVER_BG_TOL) return;
            mask[p] = 1;
            stack.push(p);
        };
        visitBorder(push);
        while (stack.length) {
            const p = stack.pop()!;
            const x = p % w, y = (p - x) / w;
            if (x > 0) push(x - 1, y);
            if (x < w - 1) push(x + 1, y);
            if (y > 0) push(x, y - 1);
            if (y < h - 1) push(x, y + 1);
        }
        bgMask = mask;
        isFg = (p) => !mask[p];
    }
    /* 3) 主体包围盒 */
    let x0 = w, y0 = h, x1 = -1, y1 = -1, fg = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (!isFg(y * w + x)) continue;
            fg++;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
        }
    }
    if (fg < w * h * MIN_FG_RATIO) return null;
    const pad = Math.round(Math.max(w, h) * BOX_PAD_RATIO);
    const bx = Math.max(0, x0 - pad), by = Math.max(0, y0 - pad);
    const box = { x: bx, y: by, w: Math.min(w, x1 + 1 + pad) - bx, h: Math.min(h, y1 + 1 + pad) - by };
    return mode === "color" ? { box, mode, bgMask, bg } : { box, mode };
}

/**
 * color 模式：把背景抠成透明（就地改 alpha）。
 * 紧挨背景的主体像素按与底色的距离做软过渡（TOL..2·TOL → 0..255），避免锯齿白边。
 */
export function clearCoverBackground(d: { [i: number]: number; length: number }, w: number, h: number, a: CoverAnalysis): void {
    if (a.mode !== "color" || !a.bgMask || !a.bg) return;
    const m = a.bgMask;
    for (let p = 0; p < w * h; p++) {
        if (m[p]) {
            d[p * 4 + 3] = 0;
            continue;
        }
        const x = p % w, y = (p - x) / w;
        const edge = (x > 0 && m[p - 1]) || (x < w - 1 && m[p + 1]) || (y > 0 && m[p - w]) || (y < h - 1 && m[p + w]);
        if (!edge) continue;
        const dist = colorDist(d, p * 4, a.bg);
        const t = Math.min(1, Math.max(0, (dist - COVER_BG_TOL) / COVER_BG_TOL));
        d[p * 4 + 3] = Math.round(d[p * 4 + 3] * Math.max(0.35, t));
    }
}
