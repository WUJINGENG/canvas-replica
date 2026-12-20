/**
 * overlaps.ts —— live 帧的**重叠区域**计算（纯函数，唯一 owner）
 *
 * ══════════ 为什么需要（照源项目，不是自创）══════════
 *   源项目 geometry/live.ts:8-20：
 *     const world = worldParts(doc, result), boxes = world.map(p => bounds(p.outer));
 *     for (i) for (j<i) {
 *       if (a[0]>=b[2] || b[0]>=a[2] || a[1]>=b[3] || b[1]>=a[3]) continue;   // 包围盒预筛
 *       try { overlaps.push(...polygonClipping.intersection([world[i].outer],[world[j].outer])); }
 *       catch (error) { if (errors.length < 20) errors.push(...); }            // 每帧最多记 20 条
 *     }
 *   画布 Workspace.tsx:536 把 overlaps 画成红区（fill #e34e4e / stroke #c72b36）。
 *
 *   live 帧是**过程快照、非可行解**（sparrowNativeService.js:13-14），零件可能互相压着；
 *   标红就是让用户一眼看出"这一版还在撞车"。candidate（可行解）不重叠，所以不算。
 *
 * ══════════ 坐标口径 ══════════
 *   世界多边形 = 局部点（已归零）绕自身原点转 angleDeg，再平移 (xMm, yMm)
 *   照 validate.ts 的 transform：[x*c − y*s + xMm, x*s + y*c + yMm]，**y 向上为正**。
 *   所以画的时候要套一层 scale(1,-1)（Workspace.tsx:536 同法）。
 */
import polygonClipping from "polygon-clipping";

export type Ring = [number, number][];

/** 一个已排实例的世界多边形（y-up mm）*/
export type WorldItem = {
    key: string;
    outer: Ring;
    /**
     * ★ 2026-12-19 孔（世界坐标，与 outer 同一套变换）。
     *   有孔时这片区域不算"这个零件占的地方"——NestFab 往洞里塞别的零件是正确排版，
     *   不该被当成撞车标红。不传 = 沿用老行为（纯外环实心件）。
     */
    holes?: Ring[];
};

/** 局部点 → 世界点（照 validate.ts:transform 逐式）*/
export function toWorldRing(
    points: ReadonlyArray<readonly [number, number]>,
    xMm: number,
    yMm: number,
    angleDeg: number,
): Ring {
    const rad = (angleDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return points.map(([x, y]) => [x * c - y * s + xMm, x * s + y * c + yMm]);
}

/** 包围盒 [minX, minY, maxX, maxY]（照 normalize.ts:bounds）*/
function boundsOf(ring: Ring): [number, number, number, number] {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    return [minX, minY, maxX, maxY];
}

/** 每帧最多记多少条求交失败（源项目 ponytail 注释：retain the first 20 clip failures per frame）*/
const MAX_ERRORS = 20;

/**
 * 两两求交，返回所有重叠区域（每个区域 = 若干环）。
 * 复杂度 O(n²) 但有包围盒预筛；live 帧件数通常几十到几百，够用。
 */
/**
 * 一个零件在 polygon-clipping 眼里的"真实材料区域"。
 *   该库的 Polygon 本来就是 Ring[]（第一环=外轮廓，其余环=孔）——不用先单独
 *   difference 挖洞再求交，直接把 [outer, ...holes] 整体交给 intersection，
 *   求交算法自己就会把孔排除在外（这是 polygon-clipping 对带孔多边形的标准用法）。
 *   ★ 2026-12-19：这是本次修复的核心——以前这里只有 outer，孔洞区域被当成实心，
 *     NestFab 把别的零件正确摆进孔里也会被这里误判成"撞车"标红。
 */
const polygonOf = (it: WorldItem): [number, number][][] => [
    it.outer as [number, number][],
    ...((it.holes ?? []) as [number, number][][]),
];

export function computeOverlaps(items: readonly WorldItem[]): {
    overlaps: Ring[][];
    errors: string[];
} {
    const world = items.filter((it) => it.outer.length >= 3);
    /* 包围盒预筛仍然只用外轮廓（孔只会让真实占地变小，不会让包围盒变大，预筛不受影响）*/
    const boxes = world.map((it) => boundsOf(it.outer));
    const overlaps: Ring[][] = [];
    const errors: string[] = [];

    for (let i = 0; i < world.length; i += 1) {
        for (let j = 0; j < i; j += 1) {
            const a = boxes[i];
            const b = boxes[j];
            /* 包围盒不相交 → 不可能重叠（源项目同一预筛）*/
            if (a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3]) continue;
            try {
                const cut = polygonClipping.intersection(
                    [polygonOf(world[i])],
                    [polygonOf(world[j])],
                );
                for (const poly of cut) overlaps.push(poly as Ring[]);
            } catch (error) {
                if (errors.length < MAX_ERRORS) {
                    errors.push(
                        `${world[j].key} 与 ${world[i].key} 求交失败：${error instanceof Error ? error.message : String(error)}`,
                    );
                }
            }
        }
    }
    return { overlaps, errors };
}
