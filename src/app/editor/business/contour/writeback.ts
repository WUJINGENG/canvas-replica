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
import { convertToSimplePoints, hasHandle, toSmoothFlags, type BezierPoint } from "./algo/bezier-utils";
import { simplifyPolyline, simplifyRing } from "./algo/simplify";
import { getMinAreaRect } from "./algo/vision";
import { isCommandsClosed } from "./algo/pathModel";
import { flattenContour, pointInPolygon } from "../pen/hitTest";
import type { Anchor } from "../pen/geometry";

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

/**
 * 「整理锚点」（GB-19，用户 2026-11-26 选 3a）：已有轮廓按同一个 simplify 精简，**可撤销**。
 *
 * 规则（不动用户手工做出来的东西）：
 *   · 锁定的轮廓跳过；
 *   · 只精简"自由点"= 自己没有手柄、且两侧线段都是直线（前一点无 cpOut、后一点无 cpIn）的尖角点；
 *     有手柄的点、曲线段两端一律原样保留（钢笔拉出的曲线不会被拉直）；
 *   · 整条闭合环全是自由点（自动提取的件）→ simplifyRing（含面积回正）；
 *     否则按"两个保留点之间的直线段"逐段 simplifyPolyline（段端点不动，曲线不受影响）；
 *   · 原来首尾重复的闭合点（提取环的契约）原样补回。
 * 一条都没变 → 返回原数组引用（调用方据此不写节点、不白推撤销）。
 */
export function simplifyContourAnchors(
    contours: readonly ContourData[],
    ids: readonly string[] | null,
    epsilonPx: number,
): { contours: ContourData[]; before: number; after: number; changed: number; skippedLocked: number } {
    const want = ids ? new Set(ids) : null;
    let before = 0;
    let after = 0;
    let changed = 0;
    let skippedLocked = 0;
    const next = contours.map((contour) => {
        if (want && !want.has(contour.id)) return contour;
        const points = ((contour as { points?: BezierPoint[] }).points ?? []) as BezierPoint[];
        const holes = ((contour as { holes?: BezierPoint[][] }).holes ?? []) as BezierPoint[][];
        const count = points.length + holes.reduce((n, h) => n + h.length, 0);
        before += count;
        if (contour.locked) {
            skippedLocked += 1;
            after += count;
            return contour;
        }
        const closed = contourIsClosed(contour);
        const nextPoints = simplifyAnchorList(points, closed, epsilonPx);
        const nextHoles = holes.map((h) => simplifyAnchorList(h, true, epsilonPx));
        const nextCount = nextPoints.length + nextHoles.reduce((n, h) => n + h.length, 0);
        after += nextCount;
        if (nextCount === count) return contour;
        changed += 1;
        return withSyncedGeometry(contour, { ...contour, points: nextPoints, holes: nextHoles } as ContourData);
    });
    return { contours: changed ? next : (contours as ContourData[]), before, after, changed, skippedLocked };
}

/** 一条锚点列（主环或孔）的精简 —— 规则见 simplifyContourAnchors */
function simplifyAnchorList(list: readonly BezierPoint[], closed: boolean, epsilonPx: number): BezierPoint[] {
    let pts = list.slice();
    const dup = closed && pts.length > 1 && pts[0].x === pts[pts.length - 1].x && pts[0].y === pts[pts.length - 1].y;
    if (dup) pts = pts.slice(0, -1);
    const n = pts.length;
    if (n < 4) return list.slice();
    const curvedOut = (p: BezierPoint) => hasHandle(p.cpOut);
    const curvedIn = (p: BezierPoint) => hasHandle(p.cpIn);
    const free = pts.map((p, i) => {
        if (curvedIn(p) || curvedOut(p)) return false;
        if (!closed && (i === 0 || i === n - 1)) return false;
        const prev = pts[(i - 1 + n) % n];
        const next = pts[(i + 1) % n];
        return !curvedOut(prev) && !curvedIn(next);
    });
    let out: BezierPoint[];
    if (closed && free.every(Boolean)) {
        /* 全是自由点：整环精简（含面积回正）→ 新点只有坐标，类型统一为尖角 */
        out = simplifyRing(pts, { epsilon: epsilonPx }).map((p) => ({ x: p.x, y: p.y, type: "corner" }) as BezierPoint);
    } else {
        /* 有保留点：从一个保留点起，逐段精简两个保留点之间的直线段 */
        const start = closed ? free.findIndex((f) => !f) : 0;
        const order = Array.from({ length: n }, (_, k) => (start + k) % n);
        out = [];
        let run: BezierPoint[] = [pts[order[0]]];
        const flush = (end: BezierPoint) => {
            run.push(end);
            const kept = simplifyPolyline(run, epsilonPx);
            /* simplifyPolyline 只回坐标：按坐标找回原点对象（保留 type / 手柄）*/
            let cursor = 0;
            for (const q of kept.slice(0, -1)) {
                while (cursor < run.length && (run[cursor].x !== q.x || run[cursor].y !== q.y)) cursor += 1;
                out.push(run[Math.min(cursor, run.length - 1)]);
            }
            run = [end];
        };
        for (let k = 1; k < n; k++) {
            const p = pts[order[k]];
            if (free[order[k]]) run.push(p);
            else flush(p);
        }
        if (closed) flush(pts[order[0]]);
        else out.push(run[run.length - 1]);
    }
    if (out.length >= list.length - (dup ? 1 : 0)) return list.slice();
    if (dup && out.length) out.push({ ...out[0] });
    return out;
}

/**
 * ★ 2026-12-19「钢笔挖孔」—— 按行业标准做法（Illustrator「建立复合路径」/ PS 路径查找器 subtract）：
 *   画孔不需要任何特殊手势，就是正常新建一条独立轮廓；画完之后，选中「目标轮廓 + 这条新轮廓」，
 *   点一下「设为孔」，新轮廓的几何原样搬进目标轮廓的 holes，自己从独立轮廓列表里消失。
 *
 *   不做实时边界拦截、不裁剪、不求交（用户口径：这次只做挖孔，不引入多边形布尔运算）——
 *   判定挪到这一步：candidate 的每一个锚点都必须落在 target 外环内部，一个点出界就整体拒绝，
 *   不自动夹、不自动裁，是不是要改形状由用户自己决定（去钢笔编辑态调整后再试一次）。
 *
 * @param contours   本帧全部轮廓（必须同一帧——孔是同一张图里的几何关系，跨帧没有意义）
 * @param targetId   谁是外环（通常是选中的第一条，由调用方决定顺序）
 * @param holeIds    谁要变成孔（≥1 条；已经是某条轮廓的孔、或本身是带孔轮廓都不收，见下方拒绝原因）
 * @returns ok:true  → 新的 contours 数组（candidate 已从独立轮廓里摘除，几何原样并入 target.holes）
 *          ok:false → 原数组不变 + 拒绝原因（整单失败：要么全部成孔，要么一个都不改，不做"部分成功"）
 */
/**
 * ★ 2026-12-19 选中一批轮廓时谁当外环：面积最大的那条（用户心智模型是"大的包小的"，
 *   比按点击顺序更直观——点击顺序用户自己都记不住谁先谁后，面积一眼就能看出来）。
 *   平局（面积几乎相等）→ 取 ids 里排在前面的那个，结果稳定、不随机。
 */
export function largestAsTarget(contours: readonly ContourData[], ids: readonly string[]): string | null {
    let best: { id: string; area: number } | null = null;
    for (const id of ids) {
        const c = contours.find((x) => x.id === id);
        const pts = (c?.points ?? []) as BezierPoint[];
        if (pts.length < 3) continue;
        const ring = flattenContour(pts as unknown as Anchor[], true);
        let area = 0;
        for (let i = 0; i < ring.length; i += 1) {
            const a = ring[i];
            const b = ring[(i + 1) % ring.length];
            area += a.x * b.y - b.x * a.y;
        }
        area = Math.abs(area) / 2;
        if (!best || area > best.area) best = { id, area };
    }
    return best?.id ?? null;
}

export function mergeContoursAsHoles(
    contours: readonly ContourData[],
    targetId: string,
    holeIds: readonly string[],
): { ok: true; contours: ContourData[] } | { ok: false; reason: string } {
    const target = contours.find((c) => c.id === targetId);
    if (!target) return { ok: false, reason: "找不到目标轮廓" };
    if (holeIds.includes(targetId)) return { ok: false, reason: "目标轮廓不能把自己设为孔" };
    if (!holeIds.length) return { ok: false, reason: "请再选一条轮廓作为孔" };

    const targetPts = (target.points ?? []) as BezierPoint[];
    if (targetPts.length < 3) return { ok: false, reason: "目标轮廓点数不足，不能挖孔" };
    const targetRing = flattenContour(targetPts as unknown as Anchor[], true);

    const candidates: ContourData[] = [];
    for (const id of holeIds) {
        const c = contours.find((x) => x.id === id);
        if (!c) return { ok: false, reason: `找不到轮廓 ${id}` };
        if (c.locked) return { ok: false, reason: `「${c.label || id}」已锁定，先解锁再设为孔` };
        if (((c.holes ?? []) as BezierPoint[][]).length) return { ok: false, reason: `「${c.label || id}」自己带着孔，不能再被设为别的轮廓的孔（先把它自己的孔处理掉）` };
        const pts = (c.points ?? []) as BezierPoint[];
        if (pts.length < 3) return { ok: false, reason: `「${c.label || id}」点数不足，不能设为孔` };
        /* 整条逐点校验在外环内部（不裁剪、不求交——一个点出界就整单拒绝）*/
        const outOfBounds = pts.some((p) => !pointInPolygon(targetRing, { x: p.x, y: p.y }));
        if (outOfBounds) return { ok: false, reason: `「${c.label || id}」超出了「${target.label || targetId}」的范围，不能设为孔（先在钢笔编辑态把它调整到范围内再试）` };
        candidates.push(c);
    }

    const nextHoles = [...((target.holes ?? []) as BezierPoint[][]), ...candidates.map((c) => (c.points ?? []) as BezierPoint[])];
    const nextTarget = withSyncedGeometry(target, { ...target, holes: nextHoles } as ContourData);
    const dropIds = new Set(holeIds);
    const next = contours.map((c) => (c.id === targetId ? nextTarget : c)).filter((c) => !dropIds.has(c.id));
    return { ok: true, contours: next };
}

