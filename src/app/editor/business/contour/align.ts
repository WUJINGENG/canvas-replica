/**
 * align.ts —— 「自动拉直」与「手动拉直」的业务薄适配（算法一行没写，都在 algo/ 里）
 *
 * 【自动拉直 ← 照抄源项目 `lib/contour/auto-align.ts`，连同它踩过的坑】
 *   ⚠ 老项目拿到拉直结果直接 `{ ...c, points, rect }` 写回，**不重建 `_pathContent`**；
 *     而渲染优先用 `_pathContent` → 于是"只改了数据、画面一点没变"，只有导出（读 points）是拉直的。
 *   我们的写回有唯一入口 `withSyncedGeometry`（同时重建 `_pathContent` / `_penSmoothPoints` / rect），
 *   所以这里逐条过一遍：几何变了才重建，没变的原样返回（不新造对象，避免无意义 diff）。
 *
 * 【调用时机（源项目反复强调，这里同样遵守）】
 *   **必须在核对表配对回填之后**：拉直会把轮廓绕中心转走，
 *   先拉直再配对，图纸上原位的文字框就对不上了。
 *
 * 【手动拉直 ← 照抄源项目 `handleContourAlign` 的语义】
 *   点一下某条边 → 那条边转到最近的水平/垂直 → **整条轮廓跟着转**。
 *   源项目明确：做完**不切回选择工具**（一张图常要连转好几条边）。
 */
import { alignContourToEdge, nearestOnContour } from "./algo/edge";
import { autoAlignContours } from "./algo/autoAlign";
import type { ContourData } from "./algo/contourPipeline";

import { contourIsClosed, withSyncedGeometry } from "./writeback";

export type AutoAlignResult = {
    contours: ContourData[];
    /** 吸附成矩形（四条边都拉直）的条数 */
    aligned: number;
    /** 只转正、形状保留（弧边 / 缺口件）的条数 */
    rotated: number;
    /** 没动（锁定 / 点太少 / 找不到直角）的条数 */
    skipped: number;
};

/**
 * 对一批轮廓跑自动拉直，并把结果同步成"数据与渲染一致"。
 *
 * 锁定 → 跳过（算法内已判）；矩形度 < 0.95 的异形件 → 只转正不吸附；圆 / 纯弧 → 原样不动。
 */
export function autoAlignAndSync(contours: ContourData[]): AutoAlignResult {
    const result = autoAlignContours(contours);
    const synced = result.contours.map((contour, index) => {
        const prev = contours[index];
        // 算法没动它（同一个引用）→ 不重建，保持引用稳定
        if (!prev || contour === prev) return contour;
        return withSyncedGeometry(prev, contour);
    });
    return { contours: synced, aligned: result.aligned, rotated: result.rotated, skipped: result.skipped };
}

/** 手动拉直的结果 */
export type ManualAlignResult =
    /** 成功：contour 是拉直后的新对象（已重建 _pathContent） */
    | { ok: true; contour: ContourData; rotationDeg: number }
    /** 点得太远（没点到任何边）—— 不是错误，是"没瞄准" */
    | { ok: false; reason: "too-far" }
    /** 点到了但点集退化（<2 点 / 零长边） */
    | { ok: false; reason: "degenerate" };

/**
 * 手动拉直：在 `point`（底图像素坐标）附近找最近的边，把那条边转正。
 *
 * @param maxDist 命中半径（**图像像素**）。调用方按当前缩放换算好再传 ——
 *                缩放很小的时候用户点不到 1px 的边，所以半径必须由调用方给。
 */
export function alignContourAtPoint(
    contour: ContourData | null | undefined,
    point: { x: number; y: number },
    maxDist: number,
): ManualAlignResult {
    if (!contour) return { ok: false, reason: "degenerate" };
    const points = contour.points ?? [];
    if (points.length < 2) return { ok: false, reason: "degenerate" };

    const near = nearestOnContour(points, point.x, point.y, contourIsClosed(contour));
    if (!near || near.dist > maxDist) return { ok: false, reason: "too-far" };

    // 边的两端 = 该段起点锚点 与 下一个锚点（闭合时首尾相接）
    const n = points.length;
    const a = points[near.segIndex];
    const b = points[(near.segIndex + 1) % n];
    if (!a || !b) return { ok: false, reason: "degenerate" };

    const aligned = alignContourToEdge(
        points,
        contour.rect as { cx?: number; cy?: number } | null | undefined,
        a,
        b,
        /* 孔一起转 —— 漏转会让孔留在原地、与外轮廓错位（用户点名的"关联"缺陷）*/
        (contour.holes ?? []) as (typeof points)[],
    );
    if (!aligned) return { ok: false, reason: "degenerate" };

    // 写回必须走 withSyncedGeometry（重建 _pathContent），否则"数据直了、画面没直"
    // 泛型已保留点的原类型，这里不需要任何 as 转换
    const next = withSyncedGeometry(contour, {
        ...contour,
        points: aligned.points,
        /* 孔也写回（长度与入参一致；有孔才有内容）*/
        ...(aligned.holes.length ? { holes: aligned.holes } : null),
        rect: aligned.rect,
    });
    const rotationDeg = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 180));
    const snapped = Math.round(rotationDeg / 90) * 90;
    return { ok: true, contour: next, rotationDeg: Number((rotationDeg - snapped).toFixed(3)) };
}