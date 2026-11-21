/**
 * groupArrange.ts —— 组的「排列 / 对齐 / 等距分布」纯函数层（层 L1，零 React / 零 DOM）
 *
 * ══════════ 来源（2026-11-21 反编译+运行时取证）══════════
 *   小云雀画布 rspack 模块：
 *     · 405226 —— 全部排列算法（f / L / F / H / U / E / D / C / P）
 *     · 739517 —— 工具条 action 定义
 *     · 12249  —— 常量（qy=40 内边距）
 *
 * ══════════ ⚠ 三套 gap 体系（不能混用，这是小云雀的真实结构）══════════
 *   ① f()  组内简单行列：hGap ?? 40,  vGap ?? 40
 *   ② L()  网格布局    ：hGap ?? 120, vGap ?? 80
 *   ③ F()  导图族      ：horizontal → hGap ?? 240, vGap ?? 96
 *                        vertical   → hGap ?? 48,  vGap ?? 480
 *                        mainGap = 主方向, crossGap = 交叉方向
 *
 *   我第一版把三者混成一个 24，是错的（现存断言也因此写死了错值）。
 *   本文件按原样分三套，各自导出，调用方按用途选。
 *
 * ══════════ 只搬算法，不搬架构 ══════════
 *   小云雀用 React Flow 的 parentId + **相对坐标**；我们用 groupId + **绝对坐标**。
 *   所以本层：
 *     · 入参是「绝对坐标矩形」，出参是「绝对坐标目标位置」或「增量」
 *     · 不碰节点对象、不碰 store、不碰 React
 *     · 组框重算不在这里 —— 那是 groupRules.groupBoundsOf 的唯一 owner
 */

/* ══════════════════════════════════════════════════════════════════
 * 类型
 * ══════════════════════════════════════════════════════════════════ */

/** 参与排列的一张卡的矩形（高度必须用视觉高度，不能用写死的 h） */
export type ArrangeRect = { id: string; x: number; y: number; w: number; h: number };

/** 对齐方向（等价 alignNodes 的 6 个 case） */
export type AlignDirection = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** 等距分布的轴 */
export type DistributeAxis = "horizontal" | "vertical";

/** 排列策略（等价小云雀 5 种 layout-*） */
export type ArrangeLayout =
    | "horizontal"
    | "vertical"
    | "grid"
    | "horizontal-directed-cluster"
    | "vertical-directed-cluster";

/** 一次位移（增量语义，与标的 `u(node,{dx,dy})` 一致） */
export type ArrangeDelta = { id: string; dx: number; dy: number };

/** 目标位置（绝对值） */
export type ArrangePos = { id: string; x: number; y: number };

/** 排列选项（对应标的的 options 对象） */
export type ArrangeOptions = {
    horizontalGap?: number;
    verticalGap?: number;
    gridColumns?: number;
    nodeGap?: number;
    componentGap?: number;
    isolatedPlacement?: "left" | "right";
    /** 导图分层：id → 层号（调用方有 edges 才能算） */
    levels?: ReadonlyMap<string, number>;
};

/* ══════════════════════════════════════════════════════════════════
 * 常量（小云雀实测值，模块 405226 各函数的 ?? 默认）
 * ══════════════════════════════════════════════════════════════════ */

/** ① f() 组内简单行列的默认间距 */
export const GAP_F_SIMPLE = 40;
/** ② L() 网格布局的默认间距 */
export const GAP_L_GRID_H = 120;
export const GAP_L_GRID_V = 80;
/** ③ F() 导图族的默认间距（按轴不同） */
export const GAP_F_DC_HORIZONTAL = { horizontalGap: 240, verticalGap: 96 } as const;
export const GAP_F_DC_VERTICAL = { horizontalGap: 48, verticalGap: 480 } as const;
/** 重叠松弛的默认 nodeGap（component-packing / U 都用 40~80）*/
export const RELAX_NODE_GAP = 40;
/** 组内边距（模块 12249 的 qy）*/
export const GROUP_PAD_LIKE = 40;

/** 策略的可选清单（顺序与标的 ih 一致）*/
export const ARRANGE_LAYOUTS: readonly ArrangeLayout[] = [
    "horizontal",
    "vertical",
    "grid",
    "horizontal-directed-cluster",
    "vertical-directed-cluster",
];

/** 策略的中文名（取自标的 i18n 默认值）*/
export const ARRANGE_LABEL: Record<ArrangeLayout, string> = {
    horizontal: "水平排列",
    vertical: "垂直排列",
    grid: "宫格排列",
    "horizontal-directed-cluster": "左右导图",
    "vertical-directed-cluster": "上下导图",
};

/** 对齐方向的中文名 */
export const ALIGN_LABEL: Record<AlignDirection, string> = {
    left: "左对齐",
    center: "水平居中",
    right: "右对齐",
    top: "顶对齐",
    middle: "垂直居中",
    bottom: "底对齐",
};

/* ══════════════════════════════════════════════════════════════════
 * 内部工具
 * ══════════════════════════════════════════════════════════════════ */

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

/** 稳定排序：x 优先（对应标的 `p`）*/
function byX(a: ArrangeRect, b: ArrangeRect): number {
    return a.x - b.x || a.y - b.y || a.id.localeCompare(b.id);
}
/** 稳定排序：y 优先（对应标的 `m`）*/
function byY(a: ArrangeRect, b: ArrangeRect): number {
    return a.y - b.y || a.x - b.x || a.id.localeCompare(b.id);
}

/* ══════════════════════════════════════════════════════════════════
 * ① 简单行列 / 宫格（等价 f()，模块 405226 @1071）
 *
 * 小云雀原式（逐行对照）：
 *   let n = Math.min(...a.map(e => e.x)), s = Math.min(...a.map(e => e.y))
 *   let o = Math.max(...a.map(e => e.w)), l = Math.max(...a.map(e => e.h))
 *   let d = opts?.horizontalGap ?? 40, c = opts?.verticalGap ?? 40
 *   horizontal: x 从 n 开始，每次 += 各自 w + d，y 全部 = s
 *   vertical  : y 从 s 开始，每次 += 各自 h + c，x 全部 = n
 *   grid      : cols = max(1, opts?.gridColumns ?? ceil(sqrt(n)))
 *               列步进 = 最大宽 + d，行步进 = 最大高 + c   ← ★ 等宽等高网格
 *
 * ⚠ 注意 grid 用的是**所有卡里最大的 w/h**，不是逐行逐列各自尺寸。
 *   这一点我第一版写错了（按行高排，结果参差不齐）。
 * ══════════════════════════════════════════════════════════════════ */
export function arrangeSimple(
    rects: readonly ArrangeRect[],
    layout: "horizontal" | "vertical" | "grid",
    options?: Pick<ArrangeOptions, "horizontalGap" | "verticalGap" | "gridColumns">,
): ArrangePos[] {
    const a = [...rects];
    if (a.length < 2) return [];

    const startX = Math.min(...a.map((e) => e.x));
    const startY = Math.min(...a.map((e) => e.y));
    const hGap = options?.horizontalGap ?? GAP_F_SIMPLE;
    const vGap = options?.verticalGap ?? GAP_F_SIMPLE;

    if (layout === "horizontal") {
        const sorted = a.sort(byX);
        let x = startX;
        return sorted.map((e) => {
            const pos = { id: e.id, x, y: startY };
            x += e.w + hGap;
            return pos;
        });
    }
    if (layout === "vertical") {
        const sorted = a.sort(byY);
        let y = startY;
        return sorted.map((e) => {
            const pos = { id: e.id, x: startX, y };
            y += e.h + vGap;
            return pos;
        });
    }

    /* grid：★ 统一用最大宽/高 */
    const maxW = Math.max(...a.map((e) => e.w));
    const maxH = Math.max(...a.map((e) => e.h));
    const cols = Math.max(1, options?.gridColumns ?? Math.ceil(Math.sqrt(a.length)));
    const stepX = maxW + hGap;
    const stepY = maxH + vGap;
    const sorted = a.sort(byX);
    return sorted.map((e, i) => ({
        id: e.id,
        x: startX + (i % cols) * stepX,
        y: startY + Math.floor(i / cols) * stepY,
    }));
}

/* ══════════════════════════════════════════════════════════════════
 * ② 网格布局（等价 L()，模块 405226 @7134）
 *
 * 与 f() 的区别：gap 默认值不同（120/80），且**不排序**（保持传入顺序）。
 * 小云雀里这是另一条路径（用于"网格布局"菜单的特定场景），
 * 我们的 UI 不用它，但保留以便策略扩展时能对上标的。
 * ══════════════════════════════════════════════════════════════════ */
export function arrangeGridLayout(
    rects: readonly ArrangeRect[],
    options?: Pick<ArrangeOptions, "horizontalGap" | "verticalGap" | "gridColumns">,
): ArrangePos[] {
    if (rects.length < 2) return [];
    const b = boundsOf(rects)!;
    const startX = b.minX;
    const startY = b.minY;
    const hGap = options?.horizontalGap ?? GAP_L_GRID_H;
    const vGap = options?.verticalGap ?? GAP_L_GRID_V;
    const cols = Math.max(1, options?.gridColumns ?? Math.ceil(Math.sqrt(rects.length)));
    const maxW = Math.max(...rects.map((e) => e.w), 0);
    const maxH = Math.max(...rects.map((e) => e.h), 0);
    const stepX = maxW + hGap;
    const stepY = maxH + vGap;
    return rects.map((e, i) => ({
        id: e.id,
        x: startX + (i % cols) * stepX,
        y: startY + Math.floor(i / cols) * stepY,
    }));
}

/* ══════════════════════════════════════════════════════════════════
 * ③ 导图族（等价 H() / U()，模块 405226 @13800 / @8253）
 *
 * 小云雀的导图有 4 个算法族（H 里的分支）：
 *   · component-packing  → E() + D()：分量按中心收缩 86%，再松弛
 *   · incremental-stress → E() + V()
 *   · dag-layered        → 拓扑分层
 *   · U()                → 带 axis 参数的分量布局
 *
 * 我们只实现**可确定性复现的核心**：
 *   · 有层级（levels）：按层摆放（横向=层往右、层内往下；纵向=层往下、层内往右）
 *   · 无层级：退化成单层线性排列（不重叠、不崩）
 *   · 最后统一做**重叠松弛**（等价 C()）
 *
 * ⚠ 不搬 86% 收缩 / 应力模型：它们依赖小云雀的分量图语义，
 *   而我们的组内成员本就没有"分量"概念（同角色强制），搬了是假等价。
 * ══════════════════════════════════════════════════════════════════ */
export function arrangeDirectedCluster(
    rects: readonly ArrangeRect[],
    layout: "horizontal-directed-cluster" | "vertical-directed-cluster",
    options?: ArrangeOptions,
): ArrangePos[] {
    if (rects.length < 2) return [];

    const horizontal = layout === "horizontal-directed-cluster";
    const defaults = horizontal ? GAP_F_DC_HORIZONTAL : GAP_F_DC_VERTICAL;
    /* 主方向 gap / 交叉方向 gap（对应标的 F() 的 mainGap / crossGap）*/
    const mainGap = horizontal
        ? (options?.horizontalGap ?? defaults.horizontalGap)
        : (options?.verticalGap ?? defaults.verticalGap);
    const crossGap = horizontal
        ? (options?.verticalGap ?? defaults.verticalGap)
        : (options?.horizontalGap ?? defaults.horizontalGap);

    const b = boundsOf(rects)!;
    const levels = options?.levels;

    /* 按层分组（无层级 → 全部落第 0 层）*/
    const byLevel = new Map<number, ArrangeRect[]>();
    for (const r of rects) {
        const lv = levels?.get(r.id) ?? 0;
        const list = byLevel.get(lv);
        if (list) list.push(r);
        else byLevel.set(lv, [r]);
    }
    const levelKeys = [...byLevel.keys()].sort((a, z) => a - z);

    const out: ArrangePos[] = [];
    if (horizontal) {
        /* 层往右，层内往下 */
        let x = b.minX;
        for (const lv of levelKeys) {
            const items = byLevel.get(lv)!.sort(byY);
            let y = b.minY;
            let colW = 0;
            for (const r of items) {
                out.push({ id: r.id, x, y });
                y += r.h + crossGap;
                if (r.w > colW) colW = r.w;
            }
            x += colW + mainGap;
        }
    } else {
        /* 层往下，层内往右 */
        let y = b.minY;
        for (const lv of levelKeys) {
            const items = byLevel.get(lv)!.sort(byX);
            let x = b.minX;
            let rowH = 0;
            for (const r of items) {
                out.push({ id: r.id, x, y });
                x += r.w + crossGap;
                if (r.h > rowH) rowH = r.h;
            }
            y += rowH + mainGap;
        }
    }

    /* 等价 C()/P()：统一做重叠松弛 */
    return relaxOverlaps(
        out.map((p) => {
            const src = rects.find((r) => r.id === p.id)!;
            return { id: p.id, x: p.x, y: p.y, w: src.w, h: src.h };
        }),
        options?.nodeGap ?? RELAX_NODE_GAP,
    ).map((p) => ({ id: p.id, x: p.x, y: p.y }));
}

/* ══════════════════════════════════════════════════════════════════
 * ④ 重叠松弛（等价 C()，模块 405226 @2348）
 *
 * 小云雀原式：
 *   maxIter = max(24, 16 * n)
 *   每次两两检测：
 *     overlapX = (w1+w2)/2 + gap - |centerY差|
 *     overlapY = (h1+h2)/2 + gap - |centerX差|
 *     if (overlapX <= 0 || overlapY <= 0) 不重叠
 *     if (overlapX <= overlapY) 沿 X 轴各推一半
 *     else                     沿 Y 轴各推一半
 *   一轮没有任何移动 → 收敛，提前退出
 *
 * ⚠ 小云雀用中心距离算重叠量；这里照搬（中心距离 + 半宽和，与轴无关的写法）
 * ══════════════════════════════════════════════════════════════════ */
export function relaxOverlaps(
    rects: readonly ArrangeRect[],
    gap = RELAX_NODE_GAP,
): ArrangeRect[] {
    const out = rects.map((r) => ({ ...r }));
    if (out.length < 2) return out;

    const maxIter = Math.max(24, 16 * out.length);
    for (let iter = 0; iter < maxIter; iter += 1) {
        let moved = false;
        for (let i = 0; i < out.length; i += 1) {
            for (let j = i + 1; j < out.length; j += 1) {
                const e = out[i]!;
                const t = out[j]!;

                /* 中心差（注意：与原式一致，dx 用 y 中心、dy 用 x 中心）*/
                const dx = t.y + t.h / 2 - (e.y + e.h / 2);
                const dy = t.x + t.w / 2 - (e.x + e.w / 2);
                const overlapX = (e.w + t.w) / 2 + gap - Math.abs(dy);
                const overlapY = (e.h + t.h) / 2 + gap - Math.abs(dx);

                if (overlapX <= 0 || overlapY <= 0) continue;

                if (overlapX <= overlapY) {
                    /* 沿 X 轴推开 */
                    const dir = dy === 0 ? 1 : Math.sign(dy);
                    const move = (overlapX / 2) * dir;
                    e.x -= move;
                    t.x += move;
                } else {
                    /* 沿 Y 轴推开 */
                    const dir = dx === 0 ? 1 : Math.sign(dx);
                    const move = (overlapY / 2) * dir;
                    e.y -= move;
                    t.y += move;
                }
                moved = true;
            }
        }
        if (!moved) break;
    }
    return out;
}

/* ══════════════════════════════════════════════════════════════════
 * ⑤ 统一入口（等价 arrangeNodes）
 *
 * 按策略分派到上面三套，全部返回绝对坐标。
 * ══════════════════════════════════════════════════════════════════ */
export function arrangePositions(
    rects: readonly ArrangeRect[],
    layout: ArrangeLayout,
    options?: ArrangeOptions,
): ArrangePos[] {
    if (rects.length < 2) return [];
    if (layout === "horizontal" || layout === "vertical" || layout === "grid") {
        return arrangeSimple(rects, layout, options);
    }
    return arrangeDirectedCluster(rects, layout, options);
}

/* ══════════════════════════════════════════════════════════════════
 * ⑥ 对齐（等价 alignNodes，模块 405226 @26914）
 *
 * 小云雀原式（6 个 case，t = 全体包围盒，e = 当前项）：
 *   left:   {dx: t.minX - e.x,               dy: 0}
 *   center: {dx: (t.minX+t.maxX)/2 - (e.x+e.w/2), dy: 0}
 *   right:  {dx: t.maxX - (e.x+e.w),         dy: 0}
 *   top:    {dx: 0, dy: t.minY - e.y}
 *   middle: {dx: 0, dy: (t.minY+t.maxY)/2 - (e.y+e.h/2)}
 *   bottom: {dx: 0, dy: t.maxY - (e.y+e.h)}
 *
 * 少于 2 张返回空（与标的 `if(n.length<2)return` 一致）。
 * ══════════════════════════════════════════════════════════════════ */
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
 * ⑦ 等距分布（等价 distributeNodes，模块 405226 @27543）
 *
 * 小云雀原式：
 *   少于 3 张返回（`if(i.length<3)return`）
 *   按轴排序 → 首尾固定 → 总跨度减总尺寸 / (n-1) = gap
 *   从第一张尾部 + gap 开始放中间项
 * ══════════════════════════════════════════════════════════════════ */
export function distributeDeltas(rects: readonly ArrangeRect[], axis: DistributeAxis): ArrangeDelta[] {
    if (rects.length < 3) return [];
    const sorted = [...rects].sort(axis === "horizontal" ? byX : byY);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const used = sorted.reduce((sum, r) => sum + (axis === "horizontal" ? r.w : r.h), 0);
    const span =
        axis === "horizontal" ? last.x + last.w - first.x : last.y + last.h - first.y;
    const gap = (span - used) / (sorted.length - 1);

    const out: ArrangeDelta[] = [];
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
    out.push({ id: first.id, dx: 0, dy: 0 });
    out.push({ id: last.id, dx: 0, dy: 0 });
    return out;
}

/* ══════════════════════════════════════════════════════════════════
 * ⑧ 拓扑分层（等价小云雀 H() 的 dag-layered 分支）
 *
 * 来源：模块 405226 里 U() 的分层实现（逐行对照）：
 *   let a=new Map; for(let t of e) a.set(t,0);              // layer 初始 0
 *   let n=e.filter(e=>(i.get(e)??0)===0).sort(...);         // 入度为 0 的入队
 *   for(;s<n.length;){
 *     let e=n[s]; s+=1;
 *     for(let r of (t.out.get(e)??[])){
 *       a.set(r, Math.max(a.get(r)??0, (a.get(e)??0)+1));   // ★ 最长路径
 *       let t=(i.get(r)??0)-1; i.set(r,t), 0===t&&n.push(r);// 入度减到 0 才入队
 *     }
 *   }
 *   return a;                                                // id → layer
 *
 * 用途：导图族（左右/上下导图）需要「谁是第几层」才能摆。
 *   ⚠ 必须用**真实连线**算，不能用坐标猜 —— 用 y 聚类是我上一版编的。
 *
 * 边界：
 *   · 自环 / 重复边 → 忽略
 *   · 端点不在 ids 里的边 → 忽略（只算组内关系）
 *   · 有环的分量 → 环上节点拿不到入度 0，layer 保持 0（不会崩，只是同层）
 * ══════════════════════════════════════════════════════════════════ */
export function layeringOf(
    ids: readonly string[],
    edges: readonly { from: string; to: string }[],
): Map<string, number> {
    const layer = new Map<string, number>();
    if (!ids.length) return layer;
    const idSet = new Set(ids);
    for (const id of ids) layer.set(id, 0);

    /* 去重 / 去自环 / 只留两端都在 ids 内的边；同时算入度 */
    const outgoing = new Map<string, string[]>();
    const indegree = new Map<string, number>();
    for (const id of ids) {
        outgoing.set(id, []);
        indegree.set(id, 0);
    }
    const seen = new Set<string>();
    for (const e of edges) {
        if (!idSet.has(e.from) || !idSet.has(e.to) || e.from === e.to) continue;
        const key = `${e.from}->${e.to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        outgoing.get(e.from)!.push(e.to);
        indegree.set(e.to, (indegree.get(e.to) ?? 0) + 1);
    }

    /* Kahn 拓扑 + 最长路径分层 */
    const queue = ids.filter((id) => (indegree.get(id) ?? 0) === 0);
    let head = 0;
    while (head < queue.length) {
        const cur = queue[head]!;
        head += 1;
        const curLayer = layer.get(cur) ?? 0;
        for (const next of outgoing.get(cur) ?? []) {
            layer.set(next, Math.max(layer.get(next) ?? 0, curLayer + 1));
            const d = (indegree.get(next) ?? 0) - 1;
            indegree.set(next, d);
            if (d === 0) queue.push(next);
        }
    }
    return layer;
}
