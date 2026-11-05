/**
 * 小地图数学 —— 逐行移植 `app-deobfuscated.js` L47121-47172 的 `cp` 计算属性。
 *
 * 【原文】
 *   u = -viewport.x / scale;  c = -viewport.y / scale;
 *   g = stage.w / scale;      y = stage.h / scale;
 *   minX=u; minY=c; T=u+g; E=c+y;
 *   for (card of cards) { minX=min(minX,card.x); minY=min(minY,card.y);
 *                         T=max(T,card.x+card.w); E=max(E,card.y+card.h); }
 *   minX-=T0; minY-=T0; T+=T0; E+=T0;
 *   L=max(1,T-minX); W=max(1,E-minY);
 *   s=min(J3/L, Q3/W);
 *   ox=(J3-L*s)/2; oy=(Q3-W*s)/2;
 *   viewRect={ x: ox+(u-minX)*s, y: oy+(c-minY)*s, w: g*s, h: y*s };
 *
 * 【常数出处】L39595-39597：J3=184、Q3=124、T0=60
 * （实测校验：空画布 stage 1689.5×926、scale 1 时
 *   s=min(184/1809.5,124/1046)=0.101686 → viewRect.w=171.80、h=94.16，
 *   与活体实测 .mm-view 171.8×94.13 一致）
 */
export const MINIMAP_INNER_W = 184; // J3
export const MINIMAP_INNER_H = 124; // Q3
export const MINIMAP_PAD = 60; // T0

export type Rect = { x: number; y: number; w: number; h: number };
export type CardBox = Rect;

export type MinimapModel = {
    /** 视口在小地图里的矩形（`.mm-view` 的 left/top/width/height） */
    viewRect: Rect;
    /** 每张卡片的小地图矩形（`.mm-node`） */
    nodes: Array<{ id: string; x: number; y: number; w: number; h: number }>;
    scale: number;
    minX: number;
    minY: number;
    ox: number;
    oy: number;
};

export function computeMinimap(args: {
    stageW: number;
    stageH: number;
    viewportX: number;
    viewportY: number;
    scale: number;
    cards: CardBox[];
    cardIds?: string[];
}): MinimapModel {
    const { stageW: o, stageH: s, viewportX, viewportY, scale, cards, cardIds } = args;
    const u = -viewportX / scale;
    const c = -viewportY / scale;
    const g = o / scale;
    const y = s / scale;

    let minX = u;
    let minY = c;
    let T = u + g;
    let E = c + y;
    for (const card of cards) {
        minX = Math.min(minX, card.x);
        minY = Math.min(minY, card.y);
        T = Math.max(T, card.x + card.w);
        E = Math.max(E, card.y + card.h);
    }
    minX -= MINIMAP_PAD;
    minY -= MINIMAP_PAD;
    T += MINIMAP_PAD;
    E += MINIMAP_PAD;

    const L = Math.max(1, T - minX);
    const W = Math.max(1, E - minY);
    const k = Math.min(MINIMAP_INNER_W / L, MINIMAP_INNER_H / W);
    const ox = (MINIMAP_INNER_W - L * k) / 2;
    const oy = (MINIMAP_INNER_H - W * k) / 2;

    return {
        viewRect: {
            x: ox + (u - minX) * k,
            y: oy + (c - minY) * k,
            w: g * k,
            h: y * k,
        },
        nodes: cards.map((card, i) => ({
            id: cardIds?.[i] ?? String(i),
            x: ox + (card.x - minX) * k,
            y: oy + (card.y - minY) * k,
            w: Math.max(2, card.w * k),
            h: Math.max(2, card.h * k),
        })),
        scale: k,
        minX,
        minY,
        ox,
        oy,
    };
}
