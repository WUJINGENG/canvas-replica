/**
 * stagePose.ts —— 排版画布上「当前件」的姿态辅助（纯函数）。
 *
 * 列表里的旋转档 / 镜像是「下次排版朝向」，和这里的当前角度不是同一件事。
 * 画布上按 R 或上下文条转的是已经排好的这一件：只改 placements[].angleDeg，
 * 不改 partOverrides，也不会把结果标成已过期。
 */
import { toWorldRing, type WorldItem } from "./overlaps";

export type PoseBox = { x: number; y: number; w: number; h: number };

/** 把角度规范到 [0, 360) */
export function normalizeAngleDeg(angleDeg: number): number {
    const turned = angleDeg % 360;
    return turned < 0 ? turned + 360 : turned;
}

/** 当前件旋转：默认 +90°（R），Shift+R 传 -90。 */
export function rotatePlacementAngle(angleDeg: number, deltaDeg = 90): number {
    return normalizeAngleDeg(angleDeg + deltaDeg);
}

/**
 * 零件在画布世界坐标里的轴对齐包围盒（y 向下 = −yMm）。
 * 框选命中、上下文条定位都用它，这样转过的件不会还按 0° 的矩形算。
 */
export function canvasAabbOf(
    points: ReadonlyArray<readonly [number, number]>,
    xMm: number,
    yMm: number,
    angleDeg: number,
): PoseBox | null {
    if (points.length < 2) return null;
    const ring = toWorldRing(points, xMm, yMm, angleDeg);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, yUp] of ring) {
        const y = -yUp;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX)) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** 当前画面上每个已排实例的世界多边形（给重叠 Worker）。 */
export function overlapInputOf(
    items: ReadonlyArray<{
        key: string;
        points: ReadonlyArray<readonly [number, number]>;
        /** ★ 2026-12-19 孔（与 points 同一个本地归零坐标系）：带孔零件的洞不算占地，不该参与重叠判定 */
        holes?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
        xMm: number;
        yMm: number;
        angleDeg: number;
    }>,
): WorldItem[] {
    const out: WorldItem[] = [];
    for (const item of items) {
        if (item.points.length < 3) continue;
        const holes = (item.holes ?? [])
            .filter((h) => h.length >= 3)
            .map((h) => toWorldRing(h, item.xMm, item.yMm, item.angleDeg));
        out.push({
            key: item.key,
            outer: toWorldRing(item.points, item.xMm, item.yMm, item.angleDeg),
            ...(holes.length ? { holes } : {}),
        });
    }
    return out;
}
