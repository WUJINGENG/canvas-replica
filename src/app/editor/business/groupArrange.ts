/**
 * groupArrange.ts —— 组的「排列 / 对齐 / 等距分布」纯函数层（层 L1，零 React / 零 DOM）
 *
 * ══════════ 来源 ══════════
 *   等价翻译自小云雀画布（rspack 模块 405226 / 739517，2026-11-21 反编译取证）：
 *     · alignNodes      6 个方向（left/center/right/top/middle/bottom）的 dx/dy 公式
 *     · distributeNodes 首尾固定、中间等分
 *     · arrangeNodes    5 种策略：horizontal / vertical / grid /
 *                       horizontal-directed-cluster / vertical-directed-cluster
 *
 *   ⚠ 只搬**算法**，不搬它的架构：小云雀用 React Flow 的 parentId + 相对坐标，
 *     我们是自研内核 + groupId + 绝对坐标。所以这里全部输出「绝对坐标的位移量」，
 *     由调用方叠加到现有节点上 —— 与它 `u(node, {dx, dy})` 的增量语义一致。
 *
 * ══════════ 为什么单独一层 ══════════
 *   1. 纯函数可断言（不需要 DOM / React 就能验证公式对不对）
 *   2. 与 organizeStrategies.ts 同层同级：那个负责"整理画布"，这个负责"组内/选中集排列"，
 *      两者都是「算位置」，但作用域与策略来源不同，分开更清楚
 *   3. 组框重算不在这里 —— 那是 groupRules.groupBoundsOf 的 owner，
 *      本层只算成员位置，算完由 EditorStage 统一重算组框（避免第二处算组框）
 *
 * ══════════ 与小云雀的差异（等价替换点）══════════
 *   · 它读 `nodes` 字典 + `edges`（用于 directed-cluster 的分层）
 *   · 我们同样需要邻接信息，但用它的**调用方**决定传什么（这里只收 rect + ids）
 *   · 它用 `commands.arrangeNodes(ids, layout)` 走事务；我们的调用方走 patchNodes
 */

/** 参与排列的一张卡的矩形（高度必须用视觉高度，不能用写死的 h）*/
export type ArrangeRect = { id: string; x: number; y: number; w: number; h: number };

/** 对齐方向（小云雀 alignNodes 的 6 个 case：left/center/right/top/middle/bottom）*/
export type AlignDirection = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** 等距分布的轴 */
export type DistributeAxis = "horizontal" | "vertical";

/** 排列策略（小云雀 5 种，见模块 739517 的 ig 映射表）*/
export type ArrangeLayout =
    | "horizontal"
    | "vertical"
    | "grid"
    | "horizontal-directed-cluster"
    | "vertical-directed-cluster";

/** 一次位移（增量语义，与标的 `u(node,{dx,dy})` 一致）*/
export type ArrangeDelta = { id: string; dx: number; dy: number };

/** 间距（小云雀实测默认值：horizontalGap 24，对齐常量 Z.qy 取其一半作内边距）*/
export const ARRANGE_GAP = 24;
/** 宫格排列的列宽上限参考（超过就折行；与标的一致按"每行不超过 ceil(sqrt)"）*/
export const GRID_MIN_COLS = 1;

/** 包围盒（本文件内部用）*/
type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

function boundsOf(rects: readonly ArrangeRect[]): Bounds | null {
    if (!rects.length) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of rects) {
        if (r.x < minX) minX = r.x;
        if (r.y < minY) minY = r.y;
        if (r.x + r.w > maxX) maxX = r.x + r.w;
        if (r.y + r.h > maxY) maxY = r.y + r.h;
    }
    return { minX, minY, maxX, maxY };
}

/* ══════════════════════════════════════════════════════════════════
 * 对齐（等价 alignNodes）
 *
 * 小云雀原式（模块 405226）：
 *   case"left":   return {dx: t.minX - e.minX, dy: 0}
 *   case"center": return {dx: (t.minX+t.maxX)/2 - (e.minX+e.maxX)/2, dy: 0}
 *   case"right":  return {dx: t.maxX - e.maxX, dy: 0}
 *   case"top":    return {dx: 0, dy: t.minY - e.minY}
 *   case"middle": return {dx: 0, dy: (t.minY+t.maxY)/2 - (e.minY+e.maxY)/2}
 *   case"bottom": return {dx: 0, dy: t.maxY - e.maxY}
 *   其中 t = 全体选中项的包围盒，e = 当前项
 *
 * @returns 每项的位移；少于 2 张返回空（与标的 `if(n.length<2)return` 一致）
 */
export function alignDeltas(rects: readonly ArrangeRect[], direction: AlignDirection): ArrangeDelta[] {
    if (rects.length < 2) return [];
    const t = boundsOf(rects);
    if (!t) return [];
    return rects.map((e) => {
        switch (direction) {
            case "left":
                return { id: e.id, dx: t.minX - e.x, dy: 0 };
            case "center":
                return { id: e.id, dx: (t.minX + t.maxX) / 2 - (e.x + e.w / 2), dy: 0 };
            case "right":
                return { id: e.id, dx: t.maxX - (e.x + e.w), dy: 0 };
            case "top":
                return { id: e.id, dx: 0, dy: t.minY - e.y };
            case "middle":
                return { id: e.id, dx: 0, dy: (t.minY + t.maxY) / 2 - (e.y + e.h / 2) };
            case "bottom":
                return { id: e.id, dx: 0, dy: t.maxY - (e.y + e.h) };
        }
    });
}

/* ══════════════════════════════════════════════════════════════════
 * 等距分布（等价 distributeNodes）
 *
 * 小云雀原式（模块 405226）：
 *   ① 少于 3 张直接返回（`if(i.length<3)return`）
 *   ② 按轴排序
 *   ③ 首尾固定，总长减去所有卡片自身尺寸 = 可分配空隙，除以 (n-1) 得 gap
 *   ④ 从第一张的尾部开始，依次放置中间项
 *
 * 注意：**首尾不动**是它的设计（用户拖的两个端点不该被挪），照搬。
 */
export function distributeDeltas(rects: readonly ArrangeRect[], axis: DistributeAxis): ArrangeDelta[] {
    if (rects.length < 3) return [];
    const sorted = [...rects].sort((a, b) => (axis === "horizontal" ? a.x - b.x : a.y - b.y));
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    /* 所有卡片自身占的总长 */
    const used = sorted.reduce((sum, r) => sum + (axis === "horizontal" ? r.w : r.h), 0);
    /* 首尾之间可用于空隙的总长 */
    const span =
        axis === "horizontal" ? last.x + last.w - first.x : last.y + last.h - first.y;
    const gap = (span - used) / (sorted.length - 1);

    const out: ArrangeDelta[] = [];
    /* 游标：从第一张尾部 + gap 开始 */
    let cursor = axis === "horizontal" ? first.x + first.w + gap : first.y + first.h + gap;
    for (let i = 1; i < sorted.length - 1; i += 1) {
        const r = sorted[i]!;
        if (axis === "horizontal") {
            out.push({ id: r.id, dx: cursor - r.x, dy: 0 });
            cursor += r.w + gap;
        } else {
            out.push({ id: r.id, dx: 0, dy: cursor - r.y });
            cursor += r.h + gap;
        }
    }
    /* 首尾显式补 0 位移（调用方统一处理，避免它以为漏了）*/
    out.push({ id: first.id, dx: 0, dy: 0 });
    out.push({ id: last.id, dx: 0, dy: 0 });
    return out;
}

/* ══════════════════════════════════════════════════════════════════
 * 排列（等价 arrangeNodes 的 5 种策略）
 *
 * 小云雀的 5 种策略（模块 739517 ig 映射）：
 *   layout-horizontal                    → horizontal
 *   layout-vertical                      → vertical
 *   layout-grid                          → grid
 *   layout-horizontal-directed-cluster    → horizontal-directed-cluster
 *   layout-vertical-directed-cluster      → vertical-directed-cluster
 *
 * 前三种是**网格族**：按行列摆放，间距固定。
 * 后两种是**导图族**：按层级摆放（它的实现依赖 edges 分层，本函数通过 levels 参数注入）。
 *
 * @param rects  参与排列的卡
 * @param layout 策略
 * @param levels 导图族的层级（id → 层号；不传则全部当第 0 层，退化成横向平铺）
 * @param gap    间距，默认 ARRANGE_GAP(24)
 * @returns 每项的目标**绝对位置**（不是增量 —— 排列是重排，用绝对值更直白）
 */
export function arrangePositions(
    rects: readonly ArrangeRect[],
    layout: ArrangeLayout,
    levels?: ReadonlyMap<string, number>,
    gap: number = ARRANGE_GAP,
): { id: string; x: number; y: number }[] {
    if (rects.length < 2) return [];

    /* ── 网格族：horizontal / vertical / grid ── */
    if (layout === "horizontal" || layout === "vertical" || layout === "grid") {
        /*
         * 与标的等价的做法：
         *   · horizontal = 1 行（全部横排）
         *   · vertical   = 1 列（全部竖排）
         *   · grid       = 按 sqrt 折行
         * 起点取原有包围盒左上角 —— 排完之后整体位置不乱跳（用户不会看到整块飘走）。
         */
        const b = boundsOf(rects)!;
        const order = [...rects];
        if (layout === "horizontal") {
            let cursor = b.minX;
            return order.map((r) => {
                const pos = { id: r.id, x: cursor, y: b.minY };
                cursor += r.w + gap;
                return pos;
            });
        }
        if (layout === "vertical") {
            let cursor = b.minY;
            return order.map((r) => {
                const pos = { id: r.id, x: b.minX, y: cursor };
                cursor += r.h + gap;
                return pos;
            });
        }
        /* grid：列数 = ceil(sqrt(n))，每行高度取该行最高 */
        const cols = Math.max(GRID_MIN_COLS, Math.ceil(Math.sqrt(order.length)));
        const out: { id: string; x: number; y: number }[] = [];
        let y = b.minY;
        for (let i = 0; i < order.length; i += cols) {
            const rowItems = order.slice(i, i + cols);
            let x = b.minX;
            let rowH = 0;
            for (const r of rowItems) {
                out.push({ id: r.id, x, y });
                x += r.w + gap;
                if (r.h > rowH) rowH = r.h;
            }
            y += rowH + gap;
        }
        return out;
    }

    /* ── 导图族：directed-cluster ── */
    /*
     * 分层摆放：
     *   · horizontal-directed-cluster（左右导图）：同层竖排，层与层横向排列
     *   · vertical-directed-cluster（上下导图）  ：同层横排，层与层纵向排列
     * 层号由调用方算（它才有 edges）；没有层信息时全部落第 0 层，
     * 退化成"单层平铺"—— 不会把卡片叠在一起。
     */
    const b = boundsOf(rects)!;
    const byLevel = new Map<number, ArrangeRect[]>();
    for (const r of rects) {
        const lv = levels?.get(r.id) ?? 0;
        const list = byLevel.get(lv);
        if (list) list.push(r);
        else byLevel.set(lv, [r]);
    }
    const levelKeys = [...byLevel.keys()].sort((a, z) => a - z);
    const out: { id: string; x: number; y: number }[] = [];

    if (layout === "horizontal-directed-cluster") {
        /* 层往右排，层内往下排 */
        let x = b.minX;
        for (const lv of levelKeys) {
            const items = byLevel.get(lv)!;
            let y = b.minY;
            let colW = 0;
            for (const r of items) {
                out.push({ id: r.id, x, y });
                y += r.h + gap;
                if (r.w > colW) colW = r.w;
            }
            x += colW + gap;
        }
        return out;
    }

    /* vertical-directed-cluster：层往下排，层内往右排 */
    let y = b.minY;
    for (const lv of levelKeys) {
        const items = byLevel.get(lv)!;
        let x = b.minX;
        let rowH = 0;
        for (const r of items) {
            out.push({ id: r.id, x, y });
            x += r.w + gap;
            if (r.h > rowH) rowH = r.h;
        }
        y += rowH + gap;
    }
    return out;
}

/** 策略的可选清单（供 UI 显示；顺序与标的 ih 一致）*/
export const ARRANGE_LAYOUTS: readonly ArrangeLayout[] = [
    "horizontal",
    "vertical",
    "grid",
    "horizontal-directed-cluster",
    "vertical-directed-cluster",
];

/** 策略的中文名（取自标的 i18n 默认值，模块 373320）*/
export const ARRANGE_LABEL: Record<ArrangeLayout, string> = {
    horizontal: "水平排列",
    vertical: "垂直排列",
    grid: "宫格排列",
    "horizontal-directed-cluster": "左右导图",
    "vertical-directed-cluster": "上下导图",
};

/** 对齐方向的中文名（我们自己定，标的没给完整表）*/
export const ALIGN_LABEL: Record<AlignDirection, string> = {
    left: "左对齐",
    center: "水平居中",
    right: "右对齐",
    top: "顶对齐",
    middle: "垂直居中",
    bottom: "底对齐",
};
