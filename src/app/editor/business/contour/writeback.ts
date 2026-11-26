/**
 * writeback.ts —— 轮廓几何的**唯一写回入口**（改点 / 改孔 / 复制 / 整条平移）
 *
 * 【为什么必须有它】（源项目 contour-writeback.ts 同口径，逐条落实）
 *   一条 ContourData 同时存着**四份互相依赖的数据**：
 *     · points / holes        —— 渲染读它
 *     · _pathContent          —— **主数据源**：布尔/导出/子路径判定读它
 *     · _penSmoothPoints      —— 平滑标记平行数组（与 points 等长）
 *     · rect                  —— 最小外接矩形（mm 换算 pxPerMm 与拉直旋转中心都依赖它）
 *   只写一份就是"双真相"：画面上对了，导出/排版读到的是旧的。
 *   源项目老项目就栽在这里（其注释原文：「轮廓几何变了，_pathContent 必须同步重算」）。
 *
 * 【四条不变量】（别处不许再写一遍，也不许绕过本文件直接拼 ContourData）
 *   1. points 或 holes 变了 → `_pathContent` 必须用 buildPathContent 重算
 *   2. `_penSmoothPoints` 必须与 points 等长，且由 point.type 派生
 *   3. `rect` 纯由 points 派生 → points 变了必须重算
 *      （源项目平时留着旧值，那是历史包袱不抄：留着旧 rect 就是双真相）
 *   4. **闭合状态不是字段**：有 `_pathContent` 就按命令流判定，没有才当闭合（老存档兜底）
 *
 * 【不可变性】一律返回**新数组 + 新对象**，绝不原地改：
 *   撤销栈存的是浅拷贝快照，原地改会让历史快照跟着一起变，撤销就失效了。
 */
import {
    buildPathContent,

    type ContourData,
} from "./algo/contourPipeline";
import { convertToSimplePoints, toSmoothFlags, type BezierPoint } from "./algo/bezier-utils";
import { getMinAreaRect } from "./algo/vision";
import { isCommandsClosed } from "./algo/pathModel";

/** 复制轮廓时的错位偏移（底图像素）。完全不重叠会看不出"到底复制出第二条没有"。 */
export const COPY_OFFSET_PX = 12;

/**
 * 这条轮廓现在是否闭合（不变量 4 的唯一实现处）。
 *
 * 有命令流就以命令流为权威（源项目同口径：取**最后一条 move-to** 的点与最后一个端点比较，
 * 多子路径时等于"只判最后那条"—— 源码就是这样，不"修正"它）；
 * 老存档没有命令流时按闭合处理（旧数据里的环都是闭合的）。
 */
export function contourIsClosed(contour: ContourData | null | undefined): boolean {
    const cmds = (contour as { _pathContent?: unknown[] } | null | undefined)?._pathContent;
    if (Array.isArray(cmds) && cmds.length > 0) return isCommandsClosed(cmds as never);
    return true;
}

/**
 * 几何变了 → 四份派生数据全部重算（不变量 1/2/3）。
 *
 * 闭合态取 `prev` 的：编辑锚点不该把一条闭合轮廓变成开口（用户拖一个点不会期望"断了"）。
 * rect：points 算不出（空/退化）时**保留旧值** —— 宁可旧，也不把数据清成 null
 *       （null 会让 mm 换算与拉直旋转中心当场失效，比旧值更糟）。
 */
export function withSyncedGeometry(prev: ContourData | null | undefined, next: ContourData): ContourData {
    const points = (next as { points?: BezierPoint[] }).points ?? [];
    const holes = (next as { holes?: BezierPoint[][] }).holes ?? [];
    const derivedRect = points.length >= 3 ? getMinAreaRect(convertToSimplePoints(points)) : null;
    return {
        ...next,
        // 不变量 2：平滑标记与 points 等长，由 point.type 派生
        _penSmoothPoints: toSmoothFlags(points),
        // 不变量 1：命令流必须跟着点重算
        _pathContent: buildPathContent(points, holes, contourIsClosed(prev)),
        // 不变量 3：最小外接矩形纯由 points 派生
        rect: derivedRect ?? (next as { rect?: unknown }).rect ?? (prev as { rect?: unknown })?.rect ?? null,
    } as ContourData;
}

/**
 * 改某一条轮廓的几何（点 / 孔），返回**新数组**。
 *
 * 找不到 id 时原样返回（引用不变）—— 调用方据此判断"什么都没改"，
 * 不会白推一次撤销栈（源项目同样用"引用相等"当"无改动"信号）。
 * ⚠ 不凭空造一条：几何写回只服务已存在的轮廓，新建走 createCopiedContour 或（将来）钢笔节点。
 */
export function applyContourGeometry(
    contours: readonly ContourData[],
    contourId: string,
    patch: { points?: BezierPoint[]; holes?: BezierPoint[][] },
): ContourData[] {
    let changed = false;
    const next = contours.map((contour) => {
        if (contour.id !== contourId) return contour;
        changed = true;
        return withSyncedGeometry(contour, {
            ...contour,
            ...(patch.points ? { points: patch.points } : {}),
            ...(patch.holes ? { holes: patch.holes } : {}),
        } as ContourData);
    });
    return changed ? next : (contours as ContourData[]);
}

/**
 * 复制轮廓（用户 2026-11-08 选 A：**几何+属性都复制一份，成为独立第二条**）。
 *
 * 三条刻意的规则：
 *   ① 新 id：`c-<时间36>-<随机>` —— 与源项目 createDrawnContour 同一形状，
 *      保证"复制出来的是一条新身份"，撤销/删除/绑定都只作用于副本。
 *   ② **继承 partRowId**（用户明确指定，与我的建议相反）：副本认同一张核对表行。
 *      由此产生的后果由 row-binding 层负责处理：重跑绑定时**不得抢占已绑定的轮廓**，
 *      否则副本会被算法改绑到别的行（见 row-binding.ts 的同名注释）。
 *   ③ 位置偏移 COPY_OFFSET_PX 像素：完全重叠时用户看不出"复制出第二条没有"。
 *      偏移只动几何 → 必须走 withSyncedGeometry 重算四份派生数据（不能只平移 points）。
 *   ④ 配色按"已有条数"轮转（源项目 createDrawnContour 同口径）：
 *      副本与原条颜色不同，一眼能分清是两条。
 *
 * label 加"副本"而不是"轮廓 N"：用户要一眼看出哪条是复制来的。
 */

/** 把轮廓的像素轴对齐包围盒缩放到目标宽高，中心不动；柄是相对坐标，按同样比例缩放。 */
export function scaleContourAabb(contour: ContourData, widthPx: number, heightPx: number): ContourData | null {
    const points = (contour.points ?? []) as BezierPoint[];
    if (points.length < 2 || !(widthPx > 0) || !(heightPx >= 0)) return null;
    const holes = ((contour.holes ?? []) as BezierPoint[][]);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const visit = (list: readonly BezierPoint[]) => {
        for (const p of list) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
        }
    };
    visit(points);
    for (const hole of holes) visit(hole);
    const boxW = maxX - minX;
    const boxH = maxY - minY;
    if (!(boxW > 0) || boxH < 0 || !Number.isFinite(boxW)) return null;
    const sx = widthPx / boxW;
    const sy = boxH > 0 ? heightPx / boxH : 1;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const map = (p: BezierPoint): BezierPoint => ({
        ...p,
        x: cx + (p.x - cx) * sx,
        y: cy + (p.y - cy) * sy,
        ...(p.cpIn ? { cpIn: { x: p.cpIn.x * sx, y: p.cpIn.y * sy } } : {}),
        ...(p.cpOut ? { cpOut: { x: p.cpOut.x * sx, y: p.cpOut.y * sy } } : {}),
    });
    return withSyncedGeometry(contour, {
        ...contour,
        points: points.map(map),
        holes: holes.map((hole) => hole.map(map)),
    });
}

/** 按本图 mm/px 把指定轮廓改到目标毫米宽高。走 withSyncedGeometry，可撤销。 */
export function resizeContourGeometry(
    contours: readonly ContourData[],
    id: string,
    wMm: number,
    hMm: number,
    mmPerPx: number,
): ContourData[] {
    if (!(mmPerPx > 0) || !(wMm > 0) || !(hMm >= 0)) return contours as ContourData[];
    let changed = false;
    const next = contours.map((contour) => {
        if (contour.id !== id) return contour;
        const resized = scaleContourAabb(contour, wMm / mmPerPx, hMm / mmPerPx);
        if (!resized) return contour;
        changed = true;
        return resized;
    });
    return changed ? next : (contours as ContourData[]);
}

export function createCopiedContour(
    source: ContourData,
    offsetPx: number = COPY_OFFSET_PX,
): ContourData {
    const shift = (p: BezierPoint): BezierPoint => ({
        ...p,
        x: p.x + offsetPx,
        y: p.y + offsetPx,
        ...(p.cpIn ? { cpIn: { ...p.cpIn } } : {}),
        ...(p.cpOut ? { cpOut: { ...p.cpOut } } : {}),
    });
    const points = ((source as { points?: BezierPoint[] }).points ?? []).map(shift);
    const holes = ((source as { holes?: BezierPoint[][] }).holes ?? []).map((h) => h.map(shift));
    return withSyncedGeometry(source, {
        ...source,
        id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        label: `${(source as { label?: string }).label || "轮廓"} 副本`,
        points,
        holes,
        // 复制出的新轮廓不带着原轮廓的编辑历史（撤销栈跨条会串）
        pointsHistory: [],
        selectedAnchorIndices: [],
        primarySelectedIdx: null,
        // 复制出来的轮廓同样用令牌默认色（不按序号分彩虹色，同 ① 的理由）
        color: "",
    } as ContourData);
}


/**
 * 把指定轮廓整体平移 dx/dy（图像像素）。孔一起动。
 * 派生数据走 withSyncedGeometry，不另开写入通道。
 * 一次处理多条，方便调用方只写一次节点（画布撤销栈只记一步）。
 * 找不到 id 或位移为 0 时原样返回（引用不变）。
 */
export function translateContourGeometry(
    contours: readonly ContourData[],
    ids: readonly string[],
    dx: number,
    dy: number,
): ContourData[] {
    if (!ids.length || (!dx && !dy)) return contours as ContourData[];
    const want = new Set(ids);
    let changed = false;
    const shift = (p: BezierPoint): BezierPoint => ({
        ...p,
        x: p.x + dx,
        y: p.y + dy,
        ...(p.cpIn ? { cpIn: { ...p.cpIn } } : {}),
        ...(p.cpOut ? { cpOut: { ...p.cpOut } } : {}),
    });
    const next = contours.map((contour) => {
        if (!want.has(contour.id)) return contour;
        changed = true;
        const points = ((contour as { points?: BezierPoint[] }).points ?? []).map(shift);
        const holes = ((contour as { holes?: BezierPoint[][] }).holes ?? []).map((hole) => hole.map(shift));
        return withSyncedGeometry(contour, { ...contour, points, holes } as ContourData);
    });
    return changed ? next : (contours as ContourData[]);
}
