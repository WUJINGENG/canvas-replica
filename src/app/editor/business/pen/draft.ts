/**
 * draft.ts —— 绘制状态机（层 L6，纯函数）
 *
 * ⚠ 纯函数层：状态机不碰 DOM / 不碰 React。
 *    上层把真实事件翻成 PenEvent 喂进来，它吐出「新草稿」和「该不该落库」。
 *    这样每条交互规则都能被 node 断言回放 —— 而不必用人肉点鼠标验证。
 *
 * 来源：board.js 绘制态主分支
 *   down 分支         L179074-179324（9 条判定）
 *   move 拖手柄       L179973-180057（6 条）
 *   up                L182711-182713
 *   Alt 命中顺序      L179079-179125（cpOut → cpIn → 锚点）
 *   Shift 45° 吸附    L179138-179149
 *   双击判定          L179127-179130
 *   手柄死区 20px     L179979
 *   cpIn 保原柄长     L180006-180024
 */

import { type Anchor, type Vec2, hasHandle } from "./geometry";

/** 命中半径基数（源码 L93789 `const K0t = 7`），实际半径 = 7 / max(zoom, 0.01) */
export const HIT_BASE = 7;

/** 双击判定：间隔 < 400ms 且位移 < 6px（源码 L179128-179130）*/
export const DOUBLE_CLICK_MS = 400;
export const DOUBLE_CLICK_DIST = 6;

/** 拖手柄死区：位移 < 20px 且原来没柄 → 不生成手柄（源码 L179979）*/
export const HANDLE_DRAG_DEADZONE = 20;

/** 45° 吸附步长 */
export const SNAP_STEP = Math.PI / 4;

/** cpIn 保原柄长的最小阈值（源码 L180010 `Bn > 0.01`）*/
const CP_IN_MIN_LEN = 0.01;

/** 命中半径（随缩放反比；源码 L93790 `K0t / Math.max(t, 0.01)`）*/
export function hitRadius(zoom: number): number {
    return HIT_BASE / Math.max(zoom, 0.01);
}

/** 拖动状态 */
export type PenDragging = {
    /** 正在拖哪个点的手柄 */
    index: number;
    /** 拖动起点（画布坐标，判死区用）*/
    startAt: Vec2;
    /** 拖动开始时该点 cpIn 的长度（0 = 原来没入柄）*/
    initialCpInLen: number;
    /** 是否已越过死区（越过后才真正写柄）*/
    active: boolean;
};

/** 绘制草稿 */
export type PenDraft = {
    points: Anchor[];
    /** 是否已闭合（闭合后草稿会被清空并落库，正常情况页面看不到 true）*/
    closed: boolean;
    /** 鼠标当前位置（画橡皮筋线用）*/
    hover: Vec2 | null;
    /** 正在拖手柄 */
    dragging: PenDragging | null;
    /** 上一次 down 的时间（判双击）*/
    lastClickTime: number;
    /** 上一次 down 的位置（判双击）*/
    lastClickPos: Vec2 | null;
};

/** 空白草稿 */
export function emptyDraft(): PenDraft {
    return { points: [], closed: false, hover: null, dragging: null, lastClickTime: 0, lastClickPos: null };
}

/** 上层喂进来的事件 */
export type PenEvent =
    | { type: "down"; at: Vec2; shift?: boolean; alt?: boolean; zoom?: number; now?: number }
    | { type: "move"; at: Vec2; shift?: boolean; zoom?: number }
    | { type: "up" }
    | { type: "dblclick" }
    | { type: "esc" }
    | { type: "enter" };

/** 状态机的输出 */
export type PenOutcome = {
    draft: PenDraft;
    /** 需要落库（闭合 或 双击结束）*/
    commit?: { points: Anchor[]; closed: boolean };
    /** Alt 命中了已有锚点/手柄（上层据此进入编辑拖动）*/
    hit?: { kind: "anchor" | "cpOut" | "cpIn"; index: number };
    /** 点中间点导致删除了某个下标 */
    deletedIndex?: number;
};

/** 沿 45° 整数倍吸附（长度保持）。源码 L179138-179149 */
export function snap45(from: Vec2, to: Vec2): Vec2 {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const ang = Math.atan2(dy, dx);
    const snapped = Math.round(ang / SNAP_STEP) * SNAP_STEP;
    const len = Math.hypot(dx, dy);
    return { x: from.x + Math.cos(snapped) * len, y: from.y + Math.sin(snapped) * len };
}

/**
 * Alt 命中测试：顺序 cpOut → cpIn → 锚点（源码 L179084-179109）。
 * 半径统一用 hitRadius(zoom)。
 */
export function hitAnchorPart(
    points: Anchor[],
    at: Vec2,
    zoom: number,
): { kind: "anchor" | "cpOut" | "cpIn"; index: number } | null {
    const r = hitRadius(zoom);
    for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        if (p.cpOut && hasHandle(p.cpOut)) {
            const hx = p.x + p.cpOut.x;
            const hy = p.y + p.cpOut.y;
            if (Math.hypot(at.x - hx, at.y - hy) <= r) return { kind: "cpOut", index: i };
        }
        if (p.cpIn && hasHandle(p.cpIn)) {
            const hx = p.x + p.cpIn.x;
            const hy = p.y + p.cpIn.y;
            if (Math.hypot(at.x - hx, at.y - hy) <= r) return { kind: "cpIn", index: i };
        }
        if (Math.hypot(at.x - p.x, at.y - p.y) <= r) return { kind: "anchor", index: i };
    }
    return null;
}

/**
 * 拖手柄时算出新的 cpOut / cpIn。
 * 源码：L179991-180036
 *
 * 规则：
 *   · Shift → 光标方向先吸附 45°
 *   · cpOut = 吸附后的光标 - 锚点
 *   · cpIn ：原来有入柄（长度 >0.01）→ **保持原长度**、方向与 cpOut 相反
 *            原来没入柄             → 与 cpOut 等长反向
 *   · `_breakCpOut` → 不写 cpOut（转锐角用）
 *   · `_skipCpIn`   → 不写 cpIn
 */
export function dragHandleTo(
    anchor: Anchor,
    cursor: Vec2,
    opts: { shift?: boolean; initialCpInLen?: number } = {},
): Anchor {
    let target = cursor;
    if (opts.shift) target = snap45(anchor, cursor);
    const cpOut: Vec2 = { x: target.x - anchor.x, y: target.y - anchor.y };

    const next: Anchor = { ...anchor };
    if (anchor._breakCpOut !== true) {
        next.cpOut = cpOut;
    }

    if (anchor._skipCpIn !== true) {
        const initLen = opts.initialCpInLen ?? 0;
        if (initLen > CP_IN_MIN_LEN) {
            /* 源码 L180011-180016：保持原长度，方向取 -cpOut */
            const len = Math.hypot(cpOut.x, cpOut.y);
            if (len > CP_IN_MIN_LEN) {
                next.cpIn = { x: (-initLen * cpOut.x) / len, y: (-initLen * cpOut.y) / len };
            }
        } else {
            /* 源码 L180018-180022：等长反向 */
            next.cpIn = { x: -cpOut.x, y: -cpOut.y };
        }
    }
    delete next._skipCpIn;
    return next;
}

/** 两个点距离 */
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 某个锚点的手柄该不该显示。
 * 源码：L93923 `function vy(t, selectedIndices, n, r, draggingHandle, points_length, isClosed, c, editMode)`
 *
 * ★规则（照源码，一条不减）：
 *   ① 绘制模式（draw）→ **全部显示**（正在画，当然要看见自己刚拖出的柄）
 *   ② 该点正在被拖手柄 → 显示
 *   ③ 该点被选中 → 显示
 *   ④ 该点是悬停点 → 显示
 *   ⑤ 该点是"选中点的相邻点" → 显示（闭合时首尾互为相邻）
 *   ⑥ 悬停点的相邻点 → 显示
 *
 * ⚠ 这个函数**只管手柄**。锚点圆圈是无条件绘制的（源码 L94409 的 points.map 里没有这个门控）——
 *    源项目曾把可见性错加到锚点上，导致"进编辑态一个锚点都不显示"，这是踩过的坑。
 */
export function handleVisible(
    index: number,
    ctx: {
        editMode: "draw" | "move";
        selectedIndices?: Set<number>;
        hoverIndex?: number | null;
        draggingIndex?: number | null;
        isDraggingAnchor?: boolean;
        pointsLength: number;
        isClosed: boolean;
    },
): boolean {
    const selected = ctx.selectedIndices ?? new Set<number>();
    const hover = ctx.hoverIndex ?? null;

    /* ①②③④ */
    if (
        ctx.editMode === "draw" ||
        (ctx.draggingIndex !== null && ctx.draggingIndex !== undefined && ctx.draggingIndex === index) ||
        selected.has(index) ||
        hover === index
    ) {
        return true;
    }

    /* ⑤ 选中点的相邻点（闭合时首尾互为相邻）*/
    const n = ctx.pointsLength;
    for (const s of selected) {
        if (index === s - 1 || index === s + 1) return true;
        if (ctx.isClosed && n > 2 && (s === 0 && index === n - 1 || s === n - 1 && index === 0)) return true;
    }

    /* ⑥ 悬停点的相邻点 */
    if (hover != null) {
        if (index === hover - 1 || index === hover + 1) return true;
        if (ctx.isClosed && n > 2 && (hover === 0 && index === n - 1 || hover === n - 1 && index === 0)) return true;
    }

    return false;
}

/**
 * 橡皮筋线（从最后一个点到鼠标/首点）。
 * 源码：L94318-94333 的 4 分支。
 *
 * ★关键细节：鼠标靠近首点时（源码 L94316 的 `$`），橡皮筋**指向首点**而不是鼠标 ——
 *   这就是"闭合预览"的视觉反馈，让用户看见点下去会成环。
 *
 * 返回 path d 字符串；条件不满足（没点/没鼠标）返回 null。
 */
export function rubberBandPath(
    points: Anchor[],
    mouse: Vec2 | null,
    opts: { zoom: number; nearFirstThresholdPx?: number } = { zoom: 1 },
): string | null {
    if (points.length < 1 || !mouse) return null;
    const last = points[points.length - 1];
    const first = points[0];

    /* 是否靠近首点（≥2 点时才谈闭合预览）*/
    const threshold = (opts.nearFirstThresholdPx ?? HIT_BASE) / Math.max(opts.zoom, 0.01);
    const nearFirst =
        points.length >= 2 && first !== last && Math.hypot(mouse.x - first.x, mouse.y - first.y) <= threshold;

    /* 橡皮筋终点：靠近首点就吸附到首点，否则跟鼠标 */
    const end: Vec2 = nearFirst ? first : mouse;

    const lastHasOut = hasHandle(last.cpOut);
    const firstHasIn = nearFirst && hasHandle(first.cpIn);

    const f = (v: number) => v.toFixed(1); /* 源码 L94324-94332 用 toFixed(1) */

    if (lastHasOut && firstHasIn) {
        return `M ${f(last.x)} ${f(last.y)} C ${f(last.x + last.cpOut!.x)} ${f(last.y + last.cpOut!.y)}, ` +
            `${f(first.x + first.cpIn!.x)} ${f(first.y + first.cpIn!.y)}, ${f(end.x)} ${f(end.y)}`;
    }
    if (lastHasOut) {
        return `M ${f(last.x)} ${f(last.y)} C ${f(last.x + last.cpOut!.x)} ${f(last.y + last.cpOut!.y)}, ` +
            `${f(end.x)} ${f(end.y)}, ${f(end.x)} ${f(end.y)}`;
    }
    if (firstHasIn) {
        return `M ${f(last.x)} ${f(last.y)} C ${f(last.x)} ${f(last.y)}, ` +
            `${f(first.x + first.cpIn!.x)} ${f(first.y + first.cpIn!.y)}, ${f(end.x)} ${f(end.y)}`;
    }
    return `M ${f(last.x)} ${f(last.y)} L ${f(end.x)} ${f(end.y)}`;
}

/**
 * 绘制状态机主函数（纯函数：同样输入必得同样输出）。
 *
 * 逐条对照源码 L179074-179324 的判定顺序：
 *   ① Alt + 已有点 → 命中测试（进入编辑拖动，不新增点）
 *   ② 记时间/位置，判双击
 *   ③ Shift → 45° 吸附
 *   ④ 非双击 且 点首点 → 闭合（落库 closed=true）
 *   ⑤ 是双击 且 已有点 → 结束路径（落库 closed=false）
 *   ⑥ 点末点 → 拖该点手柄
 *   ⑦ 点中间点 → 删该点
 *   ⑧ 其余 → 追加新点
 */
export function reducePen(draft: PenDraft, event: PenEvent, zoom = 1): PenOutcome {
    switch (event.type) {
        case "esc":
            return { draft: emptyDraft() };

        case "enter": {
            /* 回车 = 主动结束当前路径（不闭合），有 ≥2 点才落库 */
            if (draft.points.length >= 2) {
                return {
                    draft: emptyDraft(),
                    commit: { points: draft.points.map((p) => ({ ...p })), closed: false },
                };
            }
            return { draft: emptyDraft() };
        }

        case "up": {
            /* 源码 L182711-182713：松手只是清 dragging */
            if (!draft.dragging) return { draft };
            return { draft: { ...draft, dragging: null } };
        }

        case "dblclick": {
            /* 双击（上层直接给 dblclick 时走这条）；已有点才落库 */
            if (draft.points.length >= 2) {
                return {
                    draft: emptyDraft(),
                    commit: { points: draft.points.map((p) => ({ ...p })), closed: false },
                };
            }
            return { draft: emptyDraft() };
        }

        case "move": {
            /* 没在拖 → 只更新橡皮筋线位置 */
            if (!draft.dragging) {
                return { draft: { ...draft, hover: event.at } };
            }
            const d = draft.dragging;
            const anchor = draft.points[d.index];
            if (!anchor) return { draft: { ...draft, dragging: null, hover: event.at } };

            const moved = dist(event.at, d.startAt);
            /* 源码 L179979：死区 —— (原来有柄 || 该点无 out 柄) 且位移 <20 → 不写柄 */
            const inDeadzone = (d.initialCpInLen > 0 || !hasHandle(anchor.cpOut)) && moved < HANDLE_DRAG_DEADZONE;
            if (!d.active && inDeadzone) {
                return { draft: { ...draft, hover: event.at } };
            }

            const updated = dragHandleTo(anchor, event.at, {
                shift: event.shift ?? false,
                initialCpInLen: d.initialCpInLen,
            });
            const points = [...draft.points];
            points[d.index] = updated;
            return {
                draft: {
                    ...draft,
                    points,
                    hover: event.at,
                    dragging: { ...d, active: true },
                },
            };
        }

        case "down": {
            const z = event.zoom ?? zoom;
            const now = event.now ?? Date.now();
            const r = hitRadius(z);

            /* ① Alt + 已有点 → 命中测试（源码 L179079-179125）*/
            if (event.alt && draft.points.length >= 1) {
                const hit = hitAnchorPart(draft.points, event.at, z);
                if (!hit) return { draft };
                const anchor = draft.points[hit.index];
                return {
                    draft: {
                        ...draft,
                        dragging: {
                            index: hit.index,
                            startAt: event.at,
                            initialCpInLen: anchor.cpIn ? Math.hypot(anchor.cpIn.x, anchor.cpIn.y) : 0,
                            active: false,
                        },
                    },
                    hit,
                };
            }

            /* ② 双击判定（源码 L179127-179132）*/
            const isDouble =
                now - draft.lastClickTime < DOUBLE_CLICK_MS &&
                !!draft.lastClickPos &&
                dist(event.at, draft.lastClickPos) < DOUBLE_CLICK_DIST;

            const withClick: PenDraft = { ...draft, lastClickTime: now, lastClickPos: event.at };

            /* ③ Shift → 45° 吸附（源码 L179138-179149）*/
            const p: Vec2 =
                event.shift && draft.points.length > 0
                    ? snap45(draft.points[draft.points.length - 1], event.at)
                    : event.at;

            const pts = draft.points;

            /* ④ 非双击 且 点首点 → 闭合（源码 L179150-179177）*/
            if (!isDouble && pts.length >= 2 && dist(p, pts[0]) <= r) {
                return {
                    draft: emptyDraft(),
                    commit: { points: pts.map((q) => ({ ...q })), closed: true },
                };
            }

            /* ⑤ 是双击 且 已有点 → 结束路径（源码 L179179-179199）*/
            if (isDouble && pts.length > 0) {
                if (pts.length >= 2) {
                    return {
                        draft: emptyDraft(),
                        commit: { points: pts.map((q) => ({ ...q })), closed: false },
                    };
                }
                /* 只有 1 点时双击 → 丢弃该点（画不出路径）*/
                return { draft: emptyDraft() };
            }

            /* ⑥ 点末点 → 拖该点手柄（源码 L179200-179236）*/
            if (pts.length >= 2 && dist(p, pts[pts.length - 1]) <= r) {
                const lastIdx = pts.length - 1;
                const last = pts[lastIdx];
                return {
                    draft: {
                        ...withClick,
                        dragging: {
                            index: lastIdx,
                            startAt: event.at,
                            initialCpInLen: last.cpIn ? Math.hypot(last.cpIn.x, last.cpIn.y) : 0,
                            active: false,
                        },
                    },
                };
            }

            /* ⑦ 点中间点 → 删该点（源码 L179238-179269）*/
            if (pts.length >= 3) {
                for (let i = 1; i < pts.length - 1; i += 1) {
                    if (dist(p, pts[i]) <= r) {
                        const next = pts.filter((_, idx) => idx !== i);
                        return {
                            draft: { ...withClick, points: next, hover: null },
                            deletedIndex: i,
                        };
                    }
                }
            }

            /* ⑧ 其余 → 追加新点，并进入准备拖手柄（源码 L179271-179323）*/
            const newPoint: Anchor = { x: p.x, y: p.y };
            const nextPoints = [...pts, newPoint];
            return {
                draft: {
                    ...withClick,
                    points: nextPoints,
                    dragging: {
                        index: nextPoints.length - 1,
                        startAt: event.at,
                        initialCpInLen: 0,
                        active: false,
                    },
                },
            };
        }

        default:
            return { draft };
    }
}
