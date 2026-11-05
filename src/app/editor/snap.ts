/**
 * 吸附（snap）—— 逐行对应反编译源码 L35230-35445 + L64702-64731。
 *
 * 结构：
 *   z3(list)  → 去重（保留首次出现的 order）并按 value 升序排序  { anchors, sourceLength }
 *   q3(anchors, v) → 二分找插入点，比较 d-1 / d 两个候选，取 |value-v| 最小；相等时取 order 小的
 *   HQ(moving, others, threshold) → 移动集合的包围盒 + 其余卡片的 9 条对齐线 + 阈值
 *       targetX = z3(others.flatMap(b => [b.x, b.x + b.width/2, b.x + b.width]))
 *       targetY = z3(others.flatMap(b => [b.y, b.y + b.height/2, b.y + b.height]))
 *   DQ(plan, dx, dy) →
 *       const xs = [left+dx, (left+right)/2+dx, right+dx];
 *       const ys = [top+dy, (top+bottom)/2+dy, bottom+dy];
 *       每个候选查 q3(target, 候选)，偏差 |v| ≤ threshold 时取最小者为 delta
 *       return { dx: dx + snapX.delta, dy: dy + snapY.delta, guideX, guideY }
 *
 * 阈值：调用方传 `Math.max(7 * pointerWorldScaleX, 7 * pointerWorldScaleY)`（L64828，7 屏幕像素）
 */

export type Anchor = { value: number; order: number };
export type SnapAnchors = { anchors: Anchor[]; sourceLength: number };
export type SnapPlan = {
    left: number;
    top: number;
    right: number;
    bottom: number;
    targetX: SnapAnchors;
    targetY: SnapAnchors;
    threshold: number;
};

/** 对齐线集合：去重（首次 order）+ 按 value 升序，源码 z3 */
export function buildAnchors(values: number[]): SnapAnchors {
    const map = new Map<number, Anchor>();
    for (let order = 0; order < values.length; order += 1) {
        const v = values[order];
        if (!map.has(v)) map.set(v, { value: v, order });
    }
    return {
        anchors: [...map.values()].sort((a, b) => a.value - b.value || a.order - b.order),
        sourceLength: values.length,
    };
}

/** 找最近锚点，源码 q3 */
export function nearestAnchor({ anchors }: SnapAnchors, v: number): Anchor | null {
    let lo = 0;
    let hi = anchors.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (anchors[mid].value < v) lo = mid + 1;
        else hi = mid;
    }
    let best: Anchor | null = null;
    for (const i of [lo - 1, lo]) {
        const b = anchors[i];
        if (!b) continue;
        const dist = Math.abs(b.value - v);
        const bestDist = best ? Math.abs(best.value - v) : Number.POSITIVE_INFINITY;
        if (dist < bestDist || (dist === bestDist && b.order < (best?.order ?? Number.POSITIVE_INFINITY))) {
            best = b;
        }
    }
    return best;
}

export type Box = { x: number; y: number; w: number; h: number };

/** 构造吸附计划，源码 HQ */
export function buildSnapPlan(moving: Box[], others: Box[], threshold: number): SnapPlan {
    const left = Math.min(...moving.map((b) => b.x));
    const top = Math.min(...moving.map((b) => b.y));
    const right = Math.max(...moving.map((b) => b.x + b.w));
    const bottom = Math.max(...moving.map((b) => b.y + b.h));
    return {
        left,
        top,
        right,
        bottom,
        targetX: buildAnchors(others.flatMap((b) => [b.x, b.x + b.w / 2, b.x + b.w])),
        targetY: buildAnchors(others.flatMap((b) => [b.y, b.y + b.h / 2, b.y + b.h])),
        threshold: Math.max(0, threshold),
    };
}

export type SnapResult = { dx: number; dy: number; guideX: number | null; guideY: number | null };

/** 计算吸附后的位移，源码 DQ */
export function applySnap(plan: SnapPlan, dx: number, dy: number): SnapResult {
    const xs = [plan.left + dx, (plan.left + plan.right) / 2 + dx, plan.right + dx];
    const ys = [plan.top + dy, (plan.top + plan.bottom) / 2 + dy, plan.bottom + dy];

    let snapX: { delta: number; guide: number; distance: number } | null = null;
    for (const cand of xs) {
        const hit = nearestAnchor(plan.targetX, cand);
        if (!hit) continue;
        const delta = hit.value - cand;
        const distance = Math.abs(delta);
        if (distance <= plan.threshold && (!snapX || distance < snapX.distance)) {
            snapX = { delta, guide: hit.value, distance };
        }
    }
    let snapY: { delta: number; guide: number; distance: number } | null = null;
    for (const cand of ys) {
        const hit = nearestAnchor(plan.targetY, cand);
        if (!hit) continue;
        const delta = hit.value - cand;
        const distance = Math.abs(delta);
        if (distance <= plan.threshold && (!snapY || distance < snapY.distance)) {
            snapY = { delta, guide: hit.value, distance };
        }
    }
    return {
        dx: dx + (snapX?.delta ?? 0),
        dy: dy + (snapY?.delta ?? 0),
        guideX: snapX?.guide ?? null,
        guideY: snapY?.guide ?? null,
    };
}
