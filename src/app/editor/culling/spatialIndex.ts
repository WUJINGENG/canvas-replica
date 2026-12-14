/**
 * 卡片空间索引（视口裁剪用）。
 *
 * 结构规矩：只吃**模型几何**（世界坐标矩形），不碰 DOM —— 被裁掉（未挂载）的卡片
 * 也必须能被查询到，所以索引永远建立在完整的卡片集合之上。
 *
 * 实现：固定 512px 世界格子的哈希网格（同 DXOS 画布的做法）。
 *   一张卡按外接矩形登记进它覆盖的所有格子；查询时取矩形覆盖的格子并做精确相交复核。
 */
export type WorldRect = { x: number; y: number; w: number; h: number };
export type IndexedRect = WorldRect & { id: string };

export const GRID_CELL = 512;

/** 两矩形是否相交（边重合算相交，与 marquee 的口径一致：闭区间） */
export function rectsIntersect(a: WorldRect, b: WorldRect): boolean {
    return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
}

/** a 是否完整包含 b */
export function rectContains(a: WorldRect, b: WorldRect): boolean {
    return b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
}

export function inflateRect(r: WorldRect, d: number): WorldRect {
    return { x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d };
}

/** 单个格子的上限：防止病态矩形（超大组框 / NaN 尺寸）把网格撑爆 */
const MAX_CELLS_PER_ITEM = 4096;

export class SpatialGrid {
    private readonly cells = new Map<string, IndexedRect[]>();
    /** 覆盖格子过多（或尺寸非有限）的卡：每次查询都直接参与复核 */
    private readonly oversized: IndexedRect[] = [];
    readonly size: number;

    constructor(items: readonly IndexedRect[], cell = GRID_CELL) {
        this.size = items.length;
        for (const it of items) {
            if (![it.x, it.y, it.w, it.h].every(Number.isFinite)) {
                this.oversized.push(it);
                continue;
            }
            const x0 = Math.floor(it.x / cell);
            const y0 = Math.floor(it.y / cell);
            const x1 = Math.floor((it.x + Math.max(0, it.w)) / cell);
            const y1 = Math.floor((it.y + Math.max(0, it.h)) / cell);
            if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_CELLS_PER_ITEM) {
                this.oversized.push(it);
                continue;
            }
            for (let gx = x0; gx <= x1; gx++) {
                for (let gy = y0; gy <= y1; gy++) {
                    const k = gx + "," + gy;
                    const list = this.cells.get(k);
                    if (list) list.push(it);
                    else this.cells.set(k, [it]);
                }
            }
        }
        this.cell = cell;
    }

    private readonly cell: number;

    /** 与世界矩形相交的卡片 id（含尺寸非有限的卡：宁可多挂也不漏） */
    query(rect: WorldRect): Set<string> {
        const out = new Set<string>();
        for (const it of this.oversized) {
            if (![it.x, it.y, it.w, it.h].every(Number.isFinite) || rectsIntersect(rect, it)) out.add(it.id);
        }
        if (![rect.x, rect.y, rect.w, rect.h].every(Number.isFinite)) return out;
        const c = this.cell;
        const x0 = Math.floor(rect.x / c);
        const y0 = Math.floor(rect.y / c);
        const x1 = Math.floor((rect.x + rect.w) / c);
        const y1 = Math.floor((rect.y + rect.h) / c);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > this.cells.size) {
            /* 查询矩形比已占用格子还多（极度缩小）：直接遍历已占用格子更快 */
            for (const list of this.cells.values()) for (const it of list) if (!out.has(it.id) && rectsIntersect(rect, it)) out.add(it.id);
            return out;
        }
        for (let gx = x0; gx <= x1; gx++) {
            for (let gy = y0; gy <= y1; gy++) {
                const list = this.cells.get(gx + "," + gy);
                if (!list) continue;
                for (const it of list) if (!out.has(it.id) && rectsIntersect(rect, it)) out.add(it.id);
            }
        }
        return out;
    }
}
