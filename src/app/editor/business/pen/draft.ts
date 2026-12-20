/**
 * draft.ts —— 钢笔状态机：绘制态 + 编辑态（层 L6，纯函数）
 *
 * ⚠ 纯函数层：不碰 DOM / React。上层把真实事件翻成 PenEvent 喂进来，
 *    它吐出「新状态」和「要不要落库 / 回写」。每条规则都能被 node 断言回放。
 *
 * ══════════════ 交互标准（用户 2026-11-26 拍板：按行业习惯，不再照搬研森）══════════════
 *   对照 Figma 矢量编辑 / Illustrator 钢笔 + 直接选择 / Sketch：
 *
 *   【绘制态】
 *     · 单击 = 尖角点；按下拖动 = 平滑点（拖出一对对称柄）
 *     · 拖动中**随时**按住 Alt = 断开对称，只动出柄（入柄冻结）
 *     · 拖动中按住空格 = 移动正在放的这个点（柄不变）
 *     · Shift = 新点 / 柄方向按 45° 吸附
 *     · 点（或按下拖）首点 = 闭合；拖动可调整闭合处的柄
 *     · 点末点再拖 = 只改出柄（不动入柄，上一段形状不变）
 *     · 点中间已有点 = **照常加点**（不删点 —— 删点只在编辑态做，且有撤销）
 *     · Alt + 点手柄 = 单独拖这根柄；Alt + 点锚点 = 去掉它的柄（转尖角）
 *     · Ctrl/⌘ + 拖锚点/手柄 = 临时移动已放下的点（Illustrator 的临时直接选择）
 *     · 双击 / 回车 / Esc = 结束并保留（"自动闭合"对勾开着就连回首点）
 *     · Backspace / Delete / Ctrl+Z = 撤一步（撤掉最后一个点或最后一次拖柄）；Ctrl+Shift+Z = 重做
 *
 *   【编辑态】（钢笔画的与自动提取的轮廓都能编辑；锁定 / 带孔 / 布尔组的拒绝并提示原因）
 *     · 面板顶栏「绘制 / 编辑锚点」切换，或按 M（编辑）/ P（绘制）
 *     · 点锚点 = 选中；Shift+点 = 加/减选；空白处拖 = 框选（Shift 加选）；空白处点 = 取消选择
 *     · 拖锚点 = 移动所有选中点（Shift 锁 45°）
 *     · 拖手柄 = 改曲率：平滑点对侧柄**保持长度、反向联动**；Alt = 断开（转尖角）
 *     · Alt + 拖锚点 = 从该点拉出一对对称柄；Alt + 单击锚点 = 去掉柄
 *     · 点线段 = 在该处插点（de Casteljau，曲线形状不变），按住可直接拖走
 *     · 双击锚点 = 尖角 ⇄ 平滑
 *     · Delete / Backspace = 删除选中点；方向键 = 微调 1px（Shift 10px）
 *     · Ctrl+Z = 撤销上一步编辑；Ctrl+Shift+Z / Ctrl+Y = 重做
 *     · Esc = 拖到一半时取消这次拖动；否则先取消选择，再退出编辑
 *     · 平滑 / 尖角以轮廓数据的 point.type 为准（锚点上的显式 smooth）：平滑点拖柄对侧联动，
 *       Alt 拖柄 = 转成尖角再单独拖
 *
 *   【阈值】全部是**屏幕像素**，进状态机后除以 zoom 换成图像单位 —— 缩放后手感不变。
 */

import {
    type Anchor,
    type Vec2,
    hasHandle,
    insertAnchorOnSegment,
    isSmoothAnchor,
    removeAnchors,
    toggleAnchorSmooth,
    translateAnchors,
    minAnchors,
    withSmooth,
} from "./geometry";
import { type PenHit, HIT_PX, anchorsInRect, hitRadius, hitTest, screenToUnits } from "./hitTest";
import { shouldCloseOnFinish } from "./land";

export { HIT_PX, hitRadius };

/** 双击判定：间隔 < 400ms 且位移 < 6 屏幕像素 */
export const DOUBLE_CLICK_MS = 400;
export const DOUBLE_CLICK_PX = 6;

/** 拖动阈值（屏幕像素）：按下后移动超过它才算"拖"（出柄 / 移点 / 框选）。行业常用 3–4px */
export const DRAG_THRESHOLD_PX = 3;

/** 45° 吸附步长 */
export const SNAP_STEP = Math.PI / 4;

/** 撤销栈上限（每条是一份锚点快照，量很小）*/
export const UNDO_LIMIT = 100;

/** 修饰键（拖动全程实时传入，不是只看按下那一刻）*/
export type PenMods = { shift: boolean; alt: boolean; mod: boolean; space: boolean };
export const NO_MODS: PenMods = { shift: false, alt: false, mod: false, space: false };

/** 正在进行的拖动 */
export type PenDrag =
    /** 刚放下的新点：拖出对称柄（Alt 断开、空格移点）*/
    | { kind: "newHandle"; index: number; start: Vec2; active: boolean; spaceFrom: { at: Vec2; x: number; y: number } | null }
    /** 末点再拖：只改出柄 */
    | { kind: "lastOut"; index: number; start: Vec2; active: boolean }
    /** 按在首点：松手闭合；拖动则调整首点的柄 */
    | { kind: "close"; start: Vec2; active: boolean }
    /** 拖某一根手柄 */
    | { kind: "handle"; index: number; side: "cpIn" | "cpOut"; start: Vec2; active: boolean; origin: Anchor }
    /** 移动一组锚点 */
    | { kind: "anchors"; indices: number[]; start: Vec2; active: boolean; origin: Anchor[]; clicked?: number }
    /** Alt + 锚点：拖 = 拉出对称柄；不拖 = 去掉柄 */
    | { kind: "convert"; index: number; start: Vec2; active: boolean }
    /** 框选 */
    | { kind: "marquee"; start: Vec2; current: Vec2; active: boolean; additive: boolean; base: number[] };

/** 状态 */
export type PenDraft = {
    mode: "draw" | "edit";
    /** 绘制态 = 草稿点；编辑态 = 正在编辑的那条轮廓的点（图像像素坐标）*/
    points: Anchor[];
    /**
     * 子路径区间表 —— 轮廓可以由多条子路径组成（外环 + 每个孔各一条）。
     * 语义：`points` 仍是**扁平**数组（拖点/插点/删点/撤销/框选全按下标操作，这些逻辑一行不用改），
     *   subpaths 只描述"渲染要断在哪、命中不许跨段、提交怎么拆回 points/holes"。
     *
     * 【为什么派生而不另存一份点数组】（2026-12-01 架构决定）
     *   若改成 `Anchor[][]`，draft.ts 里 31 处 `.points` 访问、命中测试、撤销栈、选中集
     *   全部要跟着改，且两套结构迟早不同步。这里把"分组"降级成纯元数据：
     *   **唯一写入入口 subpathsOf()**，长度变化的地方（加点/删点/插点/撤销/进入编辑）都必须过它。
     *
     * 空数组 = 单路径（绘制态、普通轮廓）；此时行为与改造前完全一致。
     */
    subpaths: SubRange[];
    closed: boolean;
    /** 编辑态：正在编辑哪条轮廓 */
    targetId: string | null;
    /** 编辑态：选中的锚点下标（升序）*/
    selected: number[];
    hover: Vec2 | null;
    /** 鼠标下面是什么（光标反馈与手柄可见性都读它）*/
    hoverHit: PenHit | null;
    drag: PenDrag | null;
    /** 本次拖动开始前的锚点（拖完有变化才进撤销栈）*/
    dragBefore: Anchor[] | null;
    lastClickTime: number;
    lastClickPos: Vec2 | null;
    /** 撤销栈（绘制态：每步一份；编辑态：每次编辑一份）*/
    undo: Anchor[][];
    /** 重做栈（撤销时压入；任何新的一步都会清空它）*/
    redo: Anchor[][];
    /** 给用户的一句话提示（例如"至少保留 3 个点"）；没有 = null */
    notice: string | null;
};

/** 一条子路径在扁平 points 里的半开区间 [start, end) ; closed = 该子路径自身闭合 */
export type SubRange = { start: number; end: number; closed: boolean };

/**
 * 由"每条子路径的点数 + 闭合标记"生成区间表 —— **唯一构造入口**。
 * 不动点数的地方不许自己拼区间（否则会出现两张不一致的表）。
 */
export function subpathsOf(counts: readonly number[], closed: readonly boolean[]): SubRange[] {
    const out: SubRange[] = [];
    let at = 0;
    for (let i = 0; i < counts.length; i++) {
        const n = counts[i] ?? 0;
        if (n <= 0) continue;
        out.push({ start: at, end: at + n, closed: !!closed[i] });
        at += n;
    }
    return out;
}

/** 单路径（普通轮廓/绘制态）：整段一个区间 */
export function singleSubpath(total: number, closed: boolean): SubRange[] {
    return total > 0 ? [{ start: 0, end: total, closed }] : [];
}

/** 空区间表 = 单路径语义（兼容改造前的所有调用）*/
export const NO_SUBPATHS: readonly SubRange[] = [];

/** 该下标属于哪条子路径（-1 = 没有）*/
export function subpathIndexOf(subpaths: readonly SubRange[], index: number): number {
    for (let i = 0; i < subpaths.length; i++) {
        const s = subpaths[i];
        if (index >= s.start && index < s.end) return i;
    }
    return -1;
}

/**
 * 扁平下标 → (子路径序号, 子路径内序号)。
 * 区间表为空时退化成单路径，保证改造前后的调用方都拿到合理结果。
 */
export function localIndexOf(subpaths: readonly SubRange[], index: number): { sub: number; local: number } {
    if (!subpaths.length) return { sub: 0, local: index };
    const si = subpathIndexOf(subpaths, index);
    if (si < 0) return { sub: 0, local: index };
    return { sub: si, local: index - subpaths[si].start };
}

/** 子路径的点数列表（提交时拆回 points/holes 用）*/
export function subpathCounts(subpaths: readonly SubRange[]): number[] {
    if (!subpaths.length) return [];
    return subpaths.map((s) => s.end - s.start);
}

/**
 * 删点后重算区间表 —— **唯一的重映射入口**。
 * 输入旧区间表 + 被删的扁平下标集合，输出新区间表（start/end 按剩余点重新累计）。
 * 不校验"某段还剩几个点"（该判断在调用方：不足就整步拒绝，见 deleteSelected）——
 * 这里只做纯算术，保证 start/end 永不越界、永不重叠。
 */
export function remapSubpaths(subpaths: readonly SubRange[], removed: ReadonlySet<number>): SubRange[] {
    if (!subpaths.length) return [];
    const out: SubRange[] = [];
    let at = 0;
    for (const s of subpaths) {
        let kept = 0;
        for (let i = s.start; i < s.end; i++) if (!removed.has(i)) kept++;
        if (kept > 0) {
            out.push({ start: at, end: at + kept, closed: s.closed });
            at += kept;
        }
    }
    return out;
}

/** 每条子路径当前的点数（按扁平 points 与区间表对齐）*/
export function countsOf(subpaths: readonly SubRange[]): number[] {
    return subpaths.map((s) => s.end - s.start);
}

/**
 * 把扁平 points 拆回「一个环一个环」—— **渲染与命中唯一的取环出口**。
 *
 * 为什么必须有这一个出口：多子路径（带孔）如果把整串点当一条路径画，
 * 线条会从外环末点直接连到孔的首点（一条横穿零件的假线），命中也会跨环误判。
 * 拆环只在两处需要：画 path、算线段命中。两处各自 slice 一遍就必然分叉，
 * 所以统一收在这里。
 *
 * 单路径（subpaths 为空）时返回「整串一个环」，与改造前完全等价。
 */
export function subpathRingsOf(
    points: readonly Anchor[],
    subpaths: readonly SubRange[],
    closed: boolean,
): { points: Anchor[]; closed: boolean }[] {
    if (subpaths.length <= 1) return points.length ? [{ points: points as Anchor[], closed }] : [];
    return subpaths.map((s) => ({ points: points.slice(s.start, s.end) as Anchor[], closed: s.closed }));
}

/** 空白绘制态 */
export function emptyDraft(): PenDraft {
    return {
        mode: "draw",
        points: [],
        subpaths: NO_SUBPATHS.slice(),
        closed: false,
        targetId: null,
        selected: [],
        hover: null,
        hoverHit: null,
        drag: null,
        dragBefore: null,
        lastClickTime: 0,
        lastClickPos: null,
        undo: [],
        redo: [],
        notice: null,
    };
}

/**
 * 进入编辑态的初始状态。
 * @param holes 该轮廓的孔（每条孔一整串锚点）。传了就是多子路径：外环 + 每个孔。
 *              不传 = 单路径，与改造前完全一致。
 */
export function editDraft(targetId: string, points: Anchor[], closed: boolean, holes: readonly Anchor[][] = []): PenDraft {
    const groups = [points, ...holes];
    const flat: Anchor[] = [];
    for (const g of groups) for (const p of g) flat.push(p);
    return {
        ...emptyDraft(),
        mode: "edit",
        targetId,
        points: clone(flat),
        subpaths: subpathsOf(groups.map((g) => g.length), groups.map(() => true)),
        closed,
    };
}

/** 事件 */
export type PenEvent =
    | { type: "down"; at: Vec2; mods: PenMods; now: number }
    | { type: "move"; at: Vec2; mods: PenMods }
    /** 拖动中修饰键变了（按下/松开 Alt、Shift、空格）：用上一个鼠标位置重算 */
    | { type: "mods"; mods: PenMods }
    | { type: "up" }
    | { type: "dblclick"; at: Vec2 }
    | { type: "enter" }
    | { type: "esc" }
    | { type: "undo" }
    | { type: "redo" }
    /** 装配层要给一句提示（例如"这条轮廓带孔，暂不能编辑"）*/
    | { type: "notice"; text: string | null }
    | { type: "delete" }
    | { type: "deleteRing" }
    | { type: "nudge"; dx: number; dy: number }
    | { type: "beginEdit"; targetId: string; points: Anchor[]; closed: boolean; holes?: readonly Anchor[][] }
    | { type: "exitEdit" };

/** 状态机上下文 */
export type PenContext = {
    zoom: number;
    autoClose: boolean;
    /**
     * 网格吸附的间距（图像像素，未摆正/未校准前的原始图像坐标系，与 points 同一单位）。
     * 不传 / undefined → 不吸附（向后兼容：旧调用点行为不变）。
     * 由面板按当前缩放算出当前显示的网格疏密后传入（见 PenDrawOverlay gridStepOf）——
     * 吸附总是吸到"画面上正在画的那套网格线"上，不会出现"网格看着是 A，吸附却按 B"的错位。
     */
    gridStep?: number;
};

/** 输出 */
export type PenOutcome = {
    draft: PenDraft;
    /** 绘制完成：新建一条轮廓 */
    commit?: { points: Anchor[]; closed: boolean };
    /** 编辑完成一步：回写那条轮廓（holes 仅在多子路径时出现）*/
    persist?: { targetId: string; points: Anchor[]; closed: boolean; holes?: Anchor[][] };
    /** Esc 时既没草稿也没在编辑 → 上层可以关面板 */
    idleEsc?: boolean;
};

/* ══════════════ 小工具 ══════════════ */

const clone = (pts: Anchor[]): Anchor[] =>
    pts.map((p) => {
        const q: Anchor = { x: p.x, y: p.y };
        if (p.cpIn) q.cpIn = { x: p.cpIn.x, y: p.cpIn.y };
        if (p.cpOut) q.cpOut = { x: p.cpOut.x, y: p.cpOut.y };
        if (p.smooth !== undefined) q.smooth = p.smooth;
        return q;
    });
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
/** 记一步：快照进撤销栈，重做栈作废（新的一步之后不能再"重做"旧的分支）*/
const record = (draft: PenDraft, snap: Anchor[]): Pick<PenDraft, "undo" | "redo"> => ({
    undo: [...draft.undo, clone(snap)].slice(-UNDO_LIMIT),
    redo: [],
});
const samePoints = (a: Anchor[], b: Anchor[]) => JSON.stringify(a) === JSON.stringify(b);
/** 去掉柄 = 转尖角（带显式标记的点同步改成 corner）*/
const noHandles = (p: Anchor): Anchor => withSmooth({ x: p.x, y: p.y, ...(p.smooth !== undefined ? { smooth: p.smooth } : {}) }, false);

/** 沿 45° 整数倍吸附（长度保持）*/
export function snap45(from: Vec2, to: Vec2): Vec2 {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const ang = Math.atan2(dy, dx);
    const snapped = Math.round(ang / SNAP_STEP) * SNAP_STEP;
    const len = Math.hypot(dx, dy);
    return { x: from.x + Math.cos(snapped) * len, y: from.y + Math.sin(snapped) * len };
}

/** 吸附到网格交点（step ≤ 0 → 原样返回，不吸附） */
export function snapToGrid(p: Vec2, step: number | undefined): Vec2 {
    if (!(Number(step) > 0)) return p;
    return { x: Math.round(p.x / step!) * step!, y: Math.round(p.y / step!) * step! };
}

/** 网格基准间距（图像像素）。疏密自适应从这个数开始按 2 的幂次放大/缩小。 */
export const GRID_BASE_STEP_PX = 20;
/** 网格线在屏幕上的目标间距区间（CSS 像素）：小于下限就调粗一档，大于上限就调细一档。 */
const GRID_SCREEN_MIN_PX = 8;
const GRID_SCREEN_MAX_PX = 80;

/**
 * 当前该用多大的网格间距（图像像素），使网格线在屏幕上的间距落在
 * [GRID_SCREEN_MIN_PX, GRID_SCREEN_MAX_PX] 区间内——避免放大很多时网格消失在视野外、
 * 缩小很多时网格线挤成一片糊住画面。
 *
 * ★ 画网格（视觉）与网格吸附（手感）必须用同一个函数算出同一个数，
 *   否则会出现"眼睛看到的格子"和"手感吸到的格子"不一致——所以这是唯一入口，
 *   PenDrawOverlay 画线、usePenTool 算吸附都调用它，不各自重算。
 *
 * @param zoom 1 图像像素 = 多少屏幕像素（= ctx.zoom，= 1/unitPerScreenPx）
 */
export function gridStepOf(zoom: number): number {
    if (!(zoom > 0)) return GRID_BASE_STEP_PX;
    let step = GRID_BASE_STEP_PX;
    // 屏幕间距太小（画面缩得很小）→ 格子调大（图像像素间距变大，撑住屏幕间距下限）
    while (step * zoom < GRID_SCREEN_MIN_PX) step *= 2;
    // 屏幕间距太大（画面放得很大）→ 格子调小
    while (step * zoom > GRID_SCREEN_MAX_PX) step /= 2;
    return step;
}

/**
 * 落点吸附：**网格优先，Shift 时改用 45°**（用户 2026-12-19 口径）。
 *   · 没按 Shift、网格已启用 → 吸到网格交点；
 *   · 按住 Shift → 按原有角度吸附（45° 整数倍），网格让位——这是用户要"精确斜线"时的手动覆盖；
 *   · 网格未启用（ctx.gridStep 为空）且没按 Shift → 原样不动。
 * `from` 只在 45° 分支用得上（角度吸附要锚一个起点）；网格吸附是绝对坐标，不需要起点。
 */
function snapPoint(from: Vec2, to: Vec2, mods: Pick<PenMods, "shift">, ctx: PenContext): Vec2 {
    if (mods.shift) return snap45(from, to);
    return snapToGrid(to, ctx.gridStep);
}

/**
 * 拖一根手柄到 cursor。
 *   · 该侧柄 = 光标 - 锚点（Shift 先吸附 45°）
 *   · 拖动开始时是平滑点 且 没按 Alt → 对侧柄**保持原长度**、方向相反（行业通行：平滑点联动）
 *   · 按 Alt，或原本就是尖角 → 对侧柄不动（断开）
 */
export function moveHandle(origin: Anchor, side: "cpIn" | "cpOut", cursor: Vec2, mods: Pick<PenMods, "shift" | "alt">): Anchor {
    const target = mods.shift ? snap45(origin, cursor) : cursor;
    const v: Vec2 = { x: target.x - origin.x, y: target.y - origin.y };
    const smooth = isSmoothAnchor(origin);
    /* Alt 拖平滑点的柄 = 断开联动，这个点转成尖角（显式标记同步改）*/
    const next: Anchor = mods.alt && smooth ? withSmooth({ ...origin, [side]: v }, false) : { ...origin, [side]: v };
    const other = side === "cpOut" ? "cpIn" : "cpOut";
    const otherV = origin[other];
    if (!mods.alt && smooth && otherV) {
        const len = Math.hypot(v.x, v.y);
        const keep = Math.hypot(otherV.x, otherV.y);
        if (len > 1e-9) next[other] = { x: (-v.x / len) * keep, y: (-v.y / len) * keep };
    }
    return next;
}

/**
 * 某个锚点的手柄该不该显示。源码 L93923 `vy`（规则照旧）：
 *   ① 绘制态全部显示 ②正在拖 ③选中 ④悬停 ⑤选中点的邻点 ⑥悬停点的邻点（闭合时首尾相邻）
 * ⚠ 只管手柄；锚点圆圈无条件绘制。
 *
 * ★ subpaths（可选）：给了就按**环内**判相邻。多子路径（带孔）时整串下标相邻
 *   会把"外环末点"和"孔首点"当邻居（它们其实隔着整段外轮廓），
 *   导致选中孔首点时外环末点的手柄莫名显示。
 */
export function handleVisible(
    index: number,
    ctx: {
        editMode: "draw" | "move";
        selectedIndices?: Set<number>;
        hoverIndex?: number | null;
        draggingIndex?: number | null;
        pointsLength: number;
        isClosed: boolean;
        subpaths?: readonly SubRange[];
    },
): boolean {
    const selected = ctx.selectedIndices ?? new Set<number>();
    const hover = ctx.hoverIndex ?? null;
    if (ctx.editMode === "draw" || (ctx.draggingIndex != null && ctx.draggingIndex === index) || selected.has(index) || hover === index) {
        return true;
    }
    const n = ctx.pointsLength;
    const sp = ctx.subpaths;
    const adjacent = (s: number) => {
        if (sp && sp.length > 1) {
            const a = subpathIndexOf(sp, index);
            const b = subpathIndexOf(sp, s);
            if (a !== b || a < 0) return false; /* 不同环：永远不是邻居 */
            const range = sp[a];
            const len = range.end - range.start;
            const li = index - range.start;
            const ls = s - range.start;
            return li === ls - 1 || li === ls + 1 || (range.closed && len > 2 && ((ls === 0 && li === len - 1) || (ls === len - 1 && li === 0)));
        }
        return index === s - 1 || index === s + 1 || (ctx.isClosed && n > 2 && ((s === 0 && index === n - 1) || (s === n - 1 && index === 0)));
    };
    for (const s of selected) if (adjacent(s)) return true;
    return hover != null && adjacent(hover);
}

/** 当前状态下的手柄可见性（命中测试与渲染共用这一份）*/
export function handleVisibilityOf(draft: PenDraft): (index: number) => boolean {
    const hoverIndex = draft.hoverHit && draft.hoverHit.kind !== "segment" ? draft.hoverHit.index : null;
    const d = draft.drag;
    const draggingIndex = d && (d.kind === "handle" || d.kind === "convert") ? d.index : null;
    const selectedIndices = new Set(draft.selected);
    return (i) =>
        handleVisible(i, {
            editMode: draft.mode === "draw" ? "draw" : "move",
            selectedIndices,
            hoverIndex,
            draggingIndex,
            pointsLength: draft.points.length,
            isClosed: draft.closed,
            /* 多子路径：相邻必须按环内判（否则外环末点会被当成孔首点的邻居）*/
            ...(draft.subpaths.length > 1 ? { subpaths: draft.subpaths } : null),
        });
}

/**
 * 鼠标下面是什么（绘制态不看线段；编辑态看）。
 * ★ 多子路径（带孔）必须**逐环命中**：整串一起判会让线段跨越环间空隙
 *   （外环末点→孔首点那条假线可被点中），且孔内序号会被当成全局下标。
 *   逐环调用 + baseIndex 偏移，与渲染的一环一条 path 完全对应（同一个 subpathRingsOf）。
 */
function hitOf(draft: PenDraft, at: Vec2, zoom: number): PenHit | null {
    const r = hitRadius(zoom);
    const segments = draft.mode === "edit";
    const handleVisible = handleVisibilityOf(draft);
    if (draft.subpaths.length <= 1) {
        return hitTest(draft.points, draft.closed, at, r, { handleVisible, segments });
    }
    let best: PenHit | null = null;
    for (const s of draft.subpaths) {
        const ring = draft.points.slice(s.start, s.end);
        const hit = hitTest(ring, s.closed, at, r, { handleVisible, segments, baseIndex: s.start });
        if (hit && (!best || hit.dist < best.dist)) best = hit;
    }
    return best;
}

/** 绘制态：鼠标是否落在"闭合"位置（≥2 点且靠近首点）—— 光标、橡皮筋、按下判定共用 */
export function nearFirstPoint(draft: PenDraft, at: Vec2 | null, zoom: number): boolean {
    if (draft.mode !== "draw" || !at || draft.points.length < 2) return false;
    return dist(at, draft.points[0]) <= hitRadius(zoom);
}

/**
 * 橡皮筋线（末点 → 鼠标；靠近首点时吸附到首点 = 闭合预览）。源码 L94318-94333 的 4 分支。
 */
export function rubberBandPath(draft: PenDraft, zoom: number): string | null {
    const points = draft.points;
    const mouse = draft.hover;
    if (draft.mode !== "draw" || points.length < 1 || !mouse || draft.drag) return null;
    const last = points[points.length - 1];
    const first = points[0];
    const nearFirst = nearFirstPoint(draft, mouse, zoom);
    const end: Vec2 = nearFirst ? first : mouse;
    const lastHasOut = hasHandle(last.cpOut);
    const firstHasIn = nearFirst && hasHandle(first.cpIn);
    const f = (v: number) => v.toFixed(1);
    const c1 = lastHasOut ? `${f(last.x + last.cpOut!.x)} ${f(last.y + last.cpOut!.y)}` : `${f(last.x)} ${f(last.y)}`;
    const c2 = firstHasIn ? `${f(first.x + first.cpIn!.x)} ${f(first.y + first.cpIn!.y)}` : `${f(end.x)} ${f(end.y)}`;
    if (lastHasOut || firstHasIn) return `M ${f(last.x)} ${f(last.y)} C ${c1}, ${c2}, ${f(end.x)} ${f(end.y)}`;
    return `M ${f(last.x)} ${f(last.y)} L ${f(end.x)} ${f(end.y)}`;
}

/** 光标语义（penCursor.ts 把它映射成真正的 CSS cursor）*/
export type PenCursorKind = "pen" | "close" | "add" | "convert" | "move" | "handle" | "select" | "marquee";

/** 由"鼠标下面是什么 + 修饰键"决定光标（只读状态，不判第二遍）*/
export function penCursorKind(draft: PenDraft, mods: PenMods, zoom: number): PenCursorKind {
    const d = draft.drag;
    const hit = draft.hoverHit;
    if (draft.mode === "draw") {
        if (d) return d.kind === "anchors" ? "move" : d.kind === "handle" ? "handle" : "pen";
        if (mods.mod && hit) return hit.kind === "anchor" ? "move" : "handle";
        if (mods.alt && hit) return "convert";
        if (nearFirstPoint(draft, draft.hover, zoom)) return "close";
        return "pen";
    }
    if (d) return d.kind === "marquee" ? "marquee" : d.kind === "anchors" ? "move" : "handle";
    if (!hit) return "select";
    if (hit.kind === "segment") return "add";
    if (hit.kind === "handle") return "handle";
    return mods.alt ? "convert" : "move";
}

/**
 * 键盘 → 事件（面板打开期间键盘归钢笔面板所有，映射规则只在这里）。
 * 返回 null = 钢笔不处理这个键（但面板仍会拦住它，不让画布快捷键误触发）。
 */
export function keyToPenEvent(key: { key: string; shift: boolean; mod: boolean }, draft: PenDraft): PenEvent | null {
    const k = key.key;
    if (k === "Escape") return { type: "esc" };
    if (k === "Enter") return { type: "enter" };
    /* Ctrl/⌘ + Delete/Backspace （用户明确要求的“整条删除”。普通 Delete 仍是删选中的点，不加修饰键不改行为）*/
    if (key.mod && (k === "Backspace" || k === "Delete")) return { type: "deleteRing" };
    if (k === "Backspace" || k === "Delete") return { type: "delete" };
    if (key.mod && k.toLowerCase() === "z") return { type: key.shift ? "redo" : "undo" };
    if (key.mod && k.toLowerCase() === "y") return { type: "redo" };
    if (draft.mode === "edit" && !key.mod) {
        const step = key.shift ? 10 : 1;
        if (k === "ArrowLeft") return { type: "nudge", dx: -step, dy: 0 };
        if (k === "ArrowRight") return { type: "nudge", dx: step, dy: 0 };
        if (k === "ArrowUp") return { type: "nudge", dx: 0, dy: -step };
        if (k === "ArrowDown") return { type: "nudge", dx: 0, dy: step };
    }
    return null;
}

/** 当前鼠标下面是什么（装配层判断"是否点到了别的轮廓"时用，与状态机同一份命中）*/
export function penHitAt(draft: PenDraft, at: Vec2, zoom: number): PenHit | null {
    return hitOf(draft, at, zoom);
}

/* ══════════════ 主函数 ══════════════ */

export function reducePen(draft: PenDraft, event: PenEvent, ctx: PenContext): PenOutcome {
    const zoom = ctx.zoom;
    switch (event.type) {
        case "beginEdit": {
            /* 正在画的草稿先按"结束"收尾，再进编辑（不丢点）*/
            const finished = draft.mode === "draw" ? finishDraw(draft, ctx) : { draft };
            return { ...finished, draft: editDraft(event.targetId, event.points, event.closed, event.holes ?? []) };
        }
        case "exitEdit":
            return { draft: emptyDraft() };
        case "enter":
            return draft.mode === "draw" ? finishDraw(draft, ctx) : { draft: emptyDraft() };
        case "esc":
            if (draft.mode === "draw") {
                if (draft.points.length === 0) return { draft, idleEsc: true };
                return finishDraw(draft, ctx);
            }
            /* 拖到一半按 Esc = 取消这次拖动（回到按下前，包括"点线段插的点"），不进撤销栈、不回写 */
            if (draft.drag) {
                const points = draft.dragBefore ? clone(draft.dragBefore) : draft.points;
                const selected = draft.selected.filter((i) => i < points.length);
                return { draft: { ...draft, points, selected, drag: null, dragBefore: null, hoverHit: null } };
            }
            if (draft.selected.length) return { draft: { ...draft, selected: [], notice: null } };
            return { draft: emptyDraft() };
        case "undo":
        case "delete":
            if (draft.mode === "draw" || event.type === "undo") return undoStep(draft);
            return deleteSelected(draft);
        case "deleteRing":
            return deleteSelectedRing(draft);
        case "redo":
            return redoStep(draft);
        case "notice":
            return { draft: { ...draft, notice: event.text } };
        case "nudge":
            return nudge(draft, event.dx, event.dy);
        case "dblclick":
            if (draft.mode === "draw") return draft.points.length >= 2 ? finishDraw(draft, ctx) : { draft };
            return dblclickEdit(draft, event.at, zoom);
        case "down":
            return draft.mode === "draw" ? downDraw(draft, event, ctx) : downEdit(draft, event, zoom);
        case "move": {
            const next: PenDraft = { ...draft, hover: event.at };
            if (!next.drag) return { draft: { ...next, hoverHit: hitOf(next, event.at, zoom) } };
            return { draft: dragTo(next, event.at, event.mods, ctx) };
        }
        case "mods":
            if (!draft.drag || !draft.hover) return { draft };
            return { draft: dragTo(draft, draft.hover, event.mods, ctx) };
        case "up":
            return release(draft);
        default:
            return { draft };
    }
}

/** 结束绘制：≥2 点落库（对勾开着就闭合），1 点丢弃 */
function finishDraw(draft: PenDraft, ctx: PenContext): PenOutcome {
    const pts = draft.points;
    if (pts.length >= 2) {
        return { draft: emptyDraft(), commit: { points: clone(pts), closed: shouldCloseOnFinish(ctx.autoClose, pts.length) } };
    }
    return { draft: emptyDraft() };
}

/** 撤一步（绘制态：回到上一步草稿；编辑态：回到上一次编辑前并回写）*/
function undoStep(draft: PenDraft): PenOutcome {
    if (draft.drag) return { draft };
    if (draft.undo.length === 0) {
        if (draft.mode === "draw" && draft.points.length) return { draft: { ...emptyDraft(), hover: draft.hover } };
        return { draft };
    }
    const prev = draft.undo[draft.undo.length - 1];
    const next: PenDraft = {
        ...draft,
        points: clone(prev),
        undo: draft.undo.slice(0, -1),
        redo: [...draft.redo, clone(draft.points)].slice(-UNDO_LIMIT),
        selected: draft.selected.filter((i) => i < prev.length),
        hoverHit: null,
        notice: null,
    };
    if (draft.mode === "draw") return { draft: next };
    return { draft: next, persist: persistOf(next) };
}

/** 重做一步（撤销的逆操作；编辑态同样回写）*/
function redoStep(draft: PenDraft): PenOutcome {
    if (draft.drag || draft.redo.length === 0) return { draft };
    const again = draft.redo[draft.redo.length - 1];
    const next: PenDraft = {
        ...draft,
        points: clone(again),
        undo: [...draft.undo, clone(draft.points)].slice(-UNDO_LIMIT),
        redo: draft.redo.slice(0, -1),
        selected: draft.selected.filter((i) => i < again.length),
        hoverHit: null,
        notice: null,
    };
    if (draft.mode === "draw") return { draft: next };
    return { draft: next, persist: persistOf(next) };
}

function persistOf(d: PenDraft): PenOutcome["persist"] {
    if (!d.targetId) return undefined;
    /* 多子路径（带孔）时，按区间把扁平点拆回「外环 + 每个孔」——写回的唯一出口。
       区间表为空 = 单路径（改造前语义），holes 缺省。 */
    if (d.subpaths.length > 1) {
        const groups = d.subpaths.map((s) => clone(d.points.slice(s.start, s.end)));
        return { targetId: d.targetId, points: groups[0] ?? [], closed: d.closed, holes: groups.slice(1) };
    }
    return { targetId: d.targetId, points: clone(d.points), closed: d.closed };
}

/** 编辑态：一步编辑完成（进撤销栈 + 回写）*/
function commitEdit(draft: PenDraft, before: Anchor[], points: Anchor[], selected: number[], subpaths?: SubRange[]): PenOutcome {
    if (samePoints(before, points)) return { draft: { ...draft, points, selected } };
    const next: PenDraft = {
        ...draft,
        points,
        selected,
        ...(subpaths ? { subpaths } : null),
        ...record(draft, before),
        notice: null,
    };
    return { draft: next, persist: persistOf(next) };
}

function deleteSelected(draft: PenDraft): PenOutcome {
    if (draft.drag || draft.selected.length === 0) return { draft };
    const drop = new Set(draft.selected);
    /* 多子路径（带孔）：保底必须**逐条子路径**判 —— 整体判会允许把一个孔删空，
       而空的孔在回写时要么消失、要么变成退化路径（用户明确要求"孔要动、也要能编"）。*/
    if (draft.subpaths.length > 1) {
        const need = minAnchors(true);
        for (const s of draft.subpaths) {
            let kept = 0;
            for (let i = s.start; i < s.end; i++) if (!drop.has(i)) kept++;
            if (kept < need) {
                return { draft: { ...draft, notice: `每个环至少要保留 ${need} 个点` } };
            }
        }
        const points = draft.points.filter((_, i) => !drop.has(i)).map((p) => ({ ...p }));
        const subpaths = remapSubpaths(draft.subpaths, drop);
        return commitEdit(draft, draft.points, points, [], subpaths);
    }
    const next = removeAnchors(draft.points, draft.closed, draft.selected);
    if (!next) {
        return { draft: { ...draft, notice: `${draft.closed ? "闭合" : "开放"}路径至少要保留 ${minAnchors(draft.closed)} 个点` } };
    }
    return commitEdit(draft, draft.points, next, []);
}

/**
 * ★ 2026-12-19 整条整环删除（用户明确要求：提取出来的孔是错的，要整条删掉）。
 *
 * 与 deleteSelected 的区别：deleteSelected 是“删选中的点”，每个环都强制保留≥minAnchors(true)
 * 个点，故意不让你把一个环删成残渣；这里是明确意图“整环一起走”，不受那条保护规则约束。
 *
 * 规则：
 *   · 必须多子路径（带孔），否则没有“环”概念可说
 *   · 选中的点必须全都在同一条子路径上（跨环选中时语义不明，拒绝并提示，不猜哪一个）
 *   · 不能删外环（第 0 段）——删整条轮廓是另一个已有的操作，不由这条路径负责
 *   · 无选中时回退到 hoverHit 所在的子路径（鼠标停在哪条孔的边/锚点上就删哪条，不必先框选）
 */
function deleteSelectedRing(draft: PenDraft): PenOutcome {
    if (draft.drag) return { draft };
    if (draft.subpaths.length <= 1) return { draft: { ...draft, notice: "这条轮廓没有孔，没有环可以整条删" } };

    let ringIndex: number;
    if (draft.selected.length) {
        const rings = new Set(draft.selected.map((i) => subpathIndexOf(draft.subpaths, i)));
        if (rings.size > 1) return { draft: { ...draft, notice: "选中的点跨了多个环，请只选哪一个孔的点再删" } };
        ringIndex = [...rings][0]!;
    } else if (draft.hoverHit) {
        ringIndex = subpathIndexOf(draft.subpaths, draft.hoverHit.index);
    } else {
        return { draft: { ...draft, notice: "先选中或指到要删的那个孔的任一点" } };
    }
    if (ringIndex < 0) return { draft };
    if (ringIndex === 0) return { draft: { ...draft, notice: "外环不能这样删，要删整条轮廓请用删除轮廓" } };

    const s = draft.subpaths[ringIndex];
    const drop = new Set<number>();
    for (let i = s.start; i < s.end; i++) drop.add(i);
    const points = draft.points.filter((_, i) => !drop.has(i)).map((p) => ({ ...p }));
    const subpaths = remapSubpaths(draft.subpaths, drop);
    const selected = draft.selected.filter((i) => !drop.has(i)).map((i) => (i > s.end ? i - (s.end - s.start) : i));
    return commitEdit(draft, draft.points, points, selected, subpaths);
}

function nudge(draft: PenDraft, dx: number, dy: number): PenOutcome {
    if (draft.mode !== "edit" || draft.drag || draft.selected.length === 0) return { draft };
    return commitEdit(draft, draft.points, translateAnchors(draft.points, draft.selected, dx, dy), draft.selected);
}

function dblclickEdit(draft: PenDraft, at: Vec2, zoom: number): PenOutcome {
    const hit = hitOf(draft, at, zoom);
    if (!hit || hit.kind !== "anchor") return { draft };
    return commitEdit(draft, draft.points, toggleAnchorSmooth(draft.points, draft.closed, hit.index), [hit.index]);
}

/* ── 绘制态按下 ── */
function downDraw(draft: PenDraft, event: Extract<PenEvent, { type: "down" }>, ctx: PenContext): PenOutcome {
    const { at, mods, now } = event;
    const zoom = ctx.zoom;
    const pts = draft.points;
    const base: PenDraft = { ...draft, hover: at, lastClickTime: now, lastClickPos: at, notice: null };

    /* ① Ctrl/⌘ 或 Alt 命中已放下的点/柄 → 编辑草稿（不加点）*/
    if ((mods.mod || mods.alt) && pts.length) {
        const hit = hitTest(pts, false, at, hitRadius(zoom));
        if (hit && hit.kind === "handle") {
            return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "handle", index: hit.index, side: hit.side, start: at, active: false, origin: { ...pts[hit.index] } } } };
        }
        if (hit && hit.kind === "anchor") {
            if (mods.mod) {
                return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "anchors", indices: [hit.index], start: at, active: false, origin: clone(pts) } } };
            }
            /* Alt + 点锚点 = 去掉柄（转尖角），一步可撤 */
            const next = pts.map((p, i) => (i === hit.index ? noHandles(p) : { ...p }));
            if (samePoints(next, pts)) return { draft: base };
            return { draft: { ...base, points: next, ...record(draft, pts) } };
        }
        if (mods.mod) return { draft: base };
    }

    /* ② 双击（间隔 + 屏幕像素距离）→ 结束 */
    const isDouble =
        now - draft.lastClickTime < DOUBLE_CLICK_MS && !!draft.lastClickPos && dist(at, draft.lastClickPos) < screenToUnits(DOUBLE_CLICK_PX, zoom);
    if (isDouble && pts.length > 0) return finishDraw(draft, ctx);

    /* ③ 按在首点（用鼠标原始位置判，不受 Shift 吸附影响）→ 准备闭合 */
    if (nearFirstPoint(draft, at, zoom)) {
        return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "close", start: at, active: false } } };
    }

    /* ④ 按在末点 → 只改出柄 */
    if (pts.length >= 1 && dist(at, pts[pts.length - 1]) <= hitRadius(zoom)) {
        return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "lastOut", index: pts.length - 1, start: at, active: false } } };
    }

    /* ⑤ 其余（包括点在中间已有点上）→ 加新点，准备拖柄（落点：网格优先，Shift 时 45°，见 snapPoint） */
    const p = pts.length > 0 ? snapPoint(pts[pts.length - 1], at, mods, ctx) : snapToGrid(at, ctx.gridStep);
    const nextPoints = [...clone(pts), { x: p.x, y: p.y }];
    return {
        draft: {
            ...base,
            points: nextPoints,
            ...record(draft, pts),
            dragBefore: null,
            drag: { kind: "newHandle", index: nextPoints.length - 1, start: p, active: false, spaceFrom: null },
        },
    };
}

function downEdit(draft: PenDraft, event: Extract<PenEvent, { type: "down" }>, zoom: number): PenOutcome {
    const { at, mods, now } = event;
    const pts = draft.points;
    const base: PenDraft = { ...draft, hover: at, lastClickTime: now, lastClickPos: at, notice: null, dragBefore: clone(pts) };
    const hit = hitOf(draft, at, zoom);

    if (!hit) {
        return { draft: { ...base, drag: { kind: "marquee", start: at, current: at, active: false, additive: mods.shift, base: mods.shift ? draft.selected : [] } } };
    }
    if (hit.kind === "handle") {
        return { draft: { ...base, drag: { kind: "handle", index: hit.index, side: hit.side, start: at, active: false, origin: { ...pts[hit.index] } } } };
    }
    if (hit.kind === "segment") {
        /* 点线段 = 插点（形状不变），并直接进入"拖这个新点"—— 松手没拖也算一步编辑 */
        const next = insertAnchorOnSegment(pts, hit.index, hit.t);
        const idx = hit.index + 1;
        const selected = [idx];
        return {
            draft: {
                ...base,
                points: next,
                selected,
                hoverHit: { kind: "anchor", index: idx, dist: 0 },
                drag: { kind: "anchors", indices: selected, start: at, active: false, origin: clone(next) },
            },
        };
    }
    /* 锚点 */
    if (mods.alt) {
        return { draft: { ...base, selected: [hit.index], drag: { kind: "convert", index: hit.index, start: at, active: false } } };
    }
    let selected: number[];
    if (mods.shift) {
        selected = draft.selected.includes(hit.index) ? draft.selected.filter((i) => i !== hit.index) : [...draft.selected, hit.index].sort((a, b) => a - b);
    } else {
        selected = draft.selected.includes(hit.index) ? draft.selected : [hit.index];
    }
    const indices = selected.includes(hit.index) ? selected : [];
    if (!indices.length) return { draft: { ...base, selected, dragBefore: null } };
    return {
        draft: {
            ...base,
            selected,
            drag: { kind: "anchors", indices, start: at, active: false, origin: clone(pts), clicked: mods.shift ? undefined : hit.index },
        },
    };
}

/* ── 拖动（move 与 mods 共用）── */
function dragTo(draft: PenDraft, at: Vec2, mods: PenMods, ctx: PenContext): PenDraft {
    const zoom = ctx.zoom;
    const d = draft.drag!;
    const moved = dist(at, d.start);
    const active = d.active || moved >= screenToUnits(DRAG_THRESHOLD_PX, zoom);
    if (!active) return draft;
    const pts = draft.points;

    switch (d.kind) {
        case "newHandle": {
            const anchor = pts[d.index];
            /* 空格：移动这个点本身（柄不变）*/
            if (mods.space) {
                const from = d.spaceFrom ?? { at, x: anchor.x, y: anchor.y };
                const moved2 = { ...anchor, x: from.x + (at.x - from.at.x), y: from.y + (at.y - from.at.y) };
                const points = pts.map((p, i) => (i === d.index ? moved2 : p));
                return { ...draft, points, drag: { ...d, active: true, spaceFrom: from } };
            }
            const target = mods.shift ? snap45(anchor, at) : at;
            const v = { x: target.x - anchor.x, y: target.y - anchor.y };
            const next: Anchor = { ...anchor, cpOut: v };
            /* 没按 Alt：对称柄；按了 Alt：入柄冻结在当前值（断开）*/
            if (!mods.alt) next.cpIn = { x: -v.x, y: -v.y };
            const points = pts.map((p, i) => (i === d.index ? next : p));
            return { ...draft, points, drag: { ...d, active: true, spaceFrom: null } };
        }
        case "lastOut": {
            const anchor = pts[d.index];
            const target = mods.shift ? snap45(anchor, at) : at;
            const points = pts.map((p, i) => (i === d.index ? { ...p, cpOut: { x: target.x - anchor.x, y: target.y - anchor.y } } : p));
            return { ...draft, points, drag: { ...d, active: true } };
        }
        case "close": {
            /* 在首点上拖：拖动方向 = 闭合处的出方向 → 入柄反向；没按 Alt 时出柄对称 */
            const first = pts[0];
            const target = mods.shift ? snap45(first, at) : at;
            const v = { x: target.x - first.x, y: target.y - first.y };
            const next: Anchor = { ...first, cpIn: { x: -v.x, y: -v.y } };
            if (!mods.alt) next.cpOut = { x: v.x, y: v.y };
            const points = pts.map((p, i) => (i === 0 ? next : p));
            return { ...draft, points, drag: { ...d, active: true } };
        }
        case "handle": {
            /* 平滑点联动、Alt 断开 —— 规则在 moveHandle（Alt 实时读，拖到一半按下也生效）*/
            const points = pts.map((p, i) => (i === d.index ? moveHandle(d.origin, d.side, at, mods) : p));
            return { ...draft, points, drag: { ...d, active: true } };
        }
        case "anchors": {
            let delta = { x: at.x - d.start.x, y: at.y - d.start.y };
            if (mods.shift) {
                const s = snap45({ x: 0, y: 0 }, delta);
                delta = { x: s.x, y: s.y };
            } else if (Number(ctx.gridStep) > 0 && d.origin.length > 0) {
                /* 网格吸附整组平移：只吸附一个基准锚点（d.origin[0] 原始位置 + 本次位移后的目标点），
                   再把"基准点吸到网格所需的位移"套用到全部选中锚点——这样形状/相对间距不变，
                   只是整组对齐到网格；绝不能逐点各自吸附，那会把形状拉变形。*/
                const ref = d.origin[0];
                const target = snapToGrid({ x: ref.x + delta.x, y: ref.y + delta.y }, ctx.gridStep);
                delta = { x: target.x - ref.x, y: target.y - ref.y };
            }
            return { ...draft, points: translateAnchors(d.origin, d.indices, delta.x, delta.y), drag: { ...d, active: true } };
        }
        case "convert": {
            const anchor = pts[d.index];
            const target = mods.shift ? snap45(anchor, at) : at;
            const v = { x: target.x - anchor.x, y: target.y - anchor.y };
            /* 拉出的是一对对称柄 → 平滑点 */
            const points = pts.map((p, i) =>
                i === d.index ? withSmooth({ x: p.x, y: p.y, cpIn: { x: -v.x, y: -v.y }, cpOut: v, ...(p.smooth !== undefined ? { smooth: p.smooth } : {}) }, true) : p,
            );
            return { ...draft, points, drag: { ...d, active: true } };
        }
        case "marquee": {
            const inside = anchorsInRect(pts, d.start, at);
            const selected = d.additive ? [...new Set([...d.base, ...inside])].sort((a, b) => a - b) : inside;
            return { ...draft, selected, drag: { ...d, current: at, active: true } };
        }
    }
}

/* ── 松开 ── */
function release(draft: PenDraft): PenOutcome {
    const d = draft.drag;
    if (!d) return { draft };
    const before = draft.dragBefore;
    const cleared: PenDraft = { ...draft, drag: null, dragBefore: null };

    if (draft.mode === "draw") {
        if (d.kind === "close") {
            return { draft: emptyDraft(), commit: { points: clone(draft.points), closed: true } };
        }
        /* 新点的柄属于"加点"这一步（按下时已进栈）；其余拖动有变化才进栈 */
        if (d.kind !== "newHandle" && before && !samePoints(before, draft.points)) {
            return { draft: { ...cleared, ...record(draft, before) } };
        }
        return { draft: cleared };
    }

    /* 编辑态 */
    if (d.kind === "marquee") {
        const selected = d.active ? draft.selected : d.additive ? draft.selected : [];
        return { draft: { ...cleared, selected } };
    }
    if (d.kind === "anchors" && !d.active && d.clicked != null) {
        /* 多选里单击某点（没拖、没按 Shift）= 只选它（Figma / Illustrator 同口径）*/
        return commitEdit(cleared, before ?? draft.points, draft.points, [d.clicked]);
    }
    if (d.kind === "convert" && !d.active) {
        /* Alt + 单击锚点（没拖）= 去掉柄 */
        const points = draft.points.map((p, i) => (i === d.index ? noHandles(p) : p));
        return commitEdit(cleared, before ?? draft.points, points, draft.selected);
    }
    return commitEdit(cleared, before ?? draft.points, draft.points, draft.selected);
}
