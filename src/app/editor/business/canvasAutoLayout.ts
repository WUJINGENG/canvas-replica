/**
 * 画布级一键整理 —— **小云雀 `autoLayoutNodes` 的等价移植**（唯一模式）
 *
 * ══════════ 为什么是这一个文件 ══════════
 * 用户 2026-11-22 明确要求：
 *   「画布级一键整理，不要那么多模式了，直接对标小云雀算法，一个就好」
 *
 * 所以本文件只实现**小云雀的默认策略**（`horizontal-directed-cluster`），
 * 不再有 5 种循环。多策略的代码在 organizeStrategies.ts 里，已不再被画布级整理使用。
 *
 * ══════════ 源码依据（逐函数对应，全部亲自读过）══════════
 *   `_xiaoyunque/modules/module_405226.js`
 *     autoLayoutNodes  作用域 + 组内前置 + 主体 + 收尾
 *     H                策略分发；默认 "horizontal-directed-cluster"
 *     U                axis 包装 + 默认值（nodeGap 80 / componentGap 240 / isolatedPlacement "left"）
 *     E                连通分量分解 + 分量打包 + 孤立节点摆放
 *     F                间距默认值（horizontal: mainGap 240 / crossGap 96）
 *     q z B            均值 / 中位数 / 重心排序
 *     C S M k v        去重叠推挤 / 重叠面积 / 是否重叠 / 推挤方向 / 平移矩形
 *     x w y b O $ W    宽/高/中心X/中心Y/节点宽/节点高/主轴尺寸
 *     N I g T A _ j    代表 id / 位置→包围盒 / 中心 / 分量尺寸 / 平移位置 / 造 bounds / 平移到目标
 *   `_xiaoyunque/modules/module_406829.js`
 *     Nt(u) 合并包围盒   Z0(c) 节点矩形   we(d) 相对→绝对坐标   cc(p) 作用域去重
 *
 * ══════════ 算法总览 ══════════
 *   canvasAutoLayout(nodes, edges, scope, options, axis)
 *   └─ E
 *      ├─ ① 拆连通分量（无向 DFS）→ { ids, items, edges, bounds, center, isolated }
 *      ├─ ② 每个分量独立布局（resolveComponentPositions）
 *      │     ├─ 少于 2 个 或 没有内部边 → 直线排（间距 = crossGap）
 *      │     └─ 否则：拓扑最长路径分层 → 层内 4 轮重心排序 → 层内堆叠 + 6 轮去重叠
 *      ├─ ③ 非孤立分量：各自向整体中心收缩 0.78 倍 → 按 componentGap 成对推挤去重叠
 *      └─ ④ 孤立节点（单点无边）：isolatedPlacement "left" → 左侧竖列；否则螺旋找空位
 *
 * ══════════ 我们与小云雀的唯一必要差异：坐标模型 ══════════
 *   小云雀：`parentId` 树，子节点坐标**相对父节点**（`we()` 递归累加）。
 *           所以布局挪动组卡时，成员天然跟着走。
 *   我们：  `groupId` 扁平标签，成员坐标**绝对**。
 *           所以布局挪动组卡后，**调用方必须把该组成员按位移量平移**。
 *   这条差异由调用方（EditorStage.runOrganize）负责，见那里的注释。
 *   本文件只算「每个 id 应该在哪」。
 *
 * ══════════ 间距（照抄 F）══════════
 *   axis = "horizontal"（默认）→ mainGap 240, crossGap 96
 *   axis = "vertical"           → mainGap 480, crossGap 48
 *   nodeGap 80 / componentGap 240 / isolatedPlacement "left"
 */

/** 轴：水平（默认，层往右） / 垂直（层往下） */
export type AutoLayoutAxis = "horizontal" | "vertical";

/** 参与布局的节点（只要几何 + 身份） */
export interface AutoLayoutNode {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    /** 属于哪个组（我们的扁平标签模型）；无则为顶层 */
    groupId?: string | null;
}

/** 连线（只要端点） */
export interface AutoLayoutEdge {
    from: string;
    to: string;
}

export interface AutoLayoutOptions {
    horizontalGap?: number;
    verticalGap?: number;
    nodeGap?: number;
    componentGap?: number;
    isolatedPlacement?: "left" | "spiral";
}

/** 位置结果：id → 左上角坐标 */
export type AutoLayoutPositions = Map<string, { x: number; y: number }>;

/* ══════════════════════════════════════════════════════════════════
 * 一、几何小工具（照抄 x / w / y / b / v / _ / g 等）
 * ══════════════════════════════════════════════════════════════════ */

interface Rect {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}
/** 带身份的包围盒（对应小云雀 `_()` 的产物） */
interface IdRect extends Rect {
    id: string;
}

/** 宽（小云雀 x） */
const rectW = (r: Rect): number => r.maxX - r.minX;
/** 高（小云雀 w） */
const rectH = (r: Rect): number => r.maxY - r.minY;
/** 中心 X（小云雀 y） */
const rectCx = (r: Rect): number => (r.minX + r.maxX) / 2;
/** 中心 Y（小云雀 b） */
const rectCy = (r: Rect): number => (r.minY + r.maxY) / 2;

/** 平移矩形（小云雀 v，就地改） */
function translateRect(r: Rect, dx: number, dy: number): void {
    r.minX += dx;
    r.maxX += dx;
    r.minY += dy;
    r.maxY += dy;
}

/** 中心（小云雀 g） */
const centerOf = (r: Rect): { x: number; y: number } => ({ x: rectCx(r), y: rectCy(r) });

/** 合并包围盒（小云雀 Nt/u） */
function mergeBounds(rects: readonly Rect[]): Rect | undefined {
    if (!rects.length) return undefined;
    return rects.reduce((acc, t) => ({
        minX: Math.min(acc.minX, t.minX),
        minY: Math.min(acc.minY, t.minY),
        maxX: Math.max(acc.maxX, t.maxX),
        maxY: Math.max(acc.maxY, t.maxY),
    }));
}

/** 均值（小云雀 q）—— 重心排序用 */
const mean = (nums: readonly number[]): number =>
    nums.length === 0 ? 0 : nums.reduce((a, b) => a + b, 0) / nums.length;

/** 中位数（小云雀 z）—— **重心排序必须用它**，不是均值 */
function median(nums: readonly number[]): number {
    if (!nums.length) return -1;
    const s = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}


/* ══════════════════════════════════════════════════════════════════
 * 二、排序（照抄 o / l / d / B）
 *
 * 小云雀节点有 `order` 字段；我们的节点没有 → 恒取 0，
 * 于是比较退化为 (y, x, id)，与源码在 order 全相等时的行为一致。
 * ══════════════════════════════════════════════════════════════════ */

interface Sortable {
    node: { id: string; x: number; y: number; w: number; h: number };
    rect: Rect;
}

/** 按节点自身位置排序（小云雀 o） */
function compareNode(
    a: { id: string; x: number; y: number },
    b: { id: string; x: number; y: number },
): number {
    return a.y - b.y || a.x - b.x || a.id.localeCompare(b.id);
}

/** 带矩形的排序（小云雀 l）：先节点序，再矩形上边、左边 */
function compareItem(a: Sortable, b: Sortable): number {
    return compareNode(a.node, b.node) || a.rect.minY - b.rect.minY || a.rect.minX - b.rect.minX;
}


/**
 * 重心排序（小云雀 B）：
 *   按 `scoreFn` 给出的分值升序；**负数保持原位**（用它表示"没有邻居，别动"）；
 *   分值相同再按 `compareItem` 兜底。
 */
function barycenterSort(
    ids: string[],
    scoreFn: (id: string) => number,
    itemsById: Map<string, Sortable>,
): void {
    const indexOf = new Map(ids.map((id, i) => [id, i] as const));
    const score = new Map<string, number>();
    for (const id of ids) {
        const s = scoreFn(id);
        score.set(id, s < 0 ? (indexOf.get(id) ?? 0) : s);
    }
    ids.sort((a, b) => {
        const d = (score.get(a) ?? 0) - (score.get(b) ?? 0);
        if (d) return d;
        const ia = itemsById.get(a);
        const ib = itemsById.get(b);
        return ia && ib ? compareItem(ia, ib) : a.localeCompare(b);
    });
}

/* ══════════════════════════════════════════════════════════════════
 * 三、去重叠（照抄 M / S / k / C / v）
 * ══════════════════════════════════════════════════════════════════ */

/** 推挤方向（小云雀 k） */
function pushDir(gap: number, idA: string, idB: string): 1 | -1 {
    if (gap !== 0) return Math.sign(gap) as 1 | -1;
    return idA.localeCompare(idB) <= 0 ? 1 : -1;
}

/** 两个矩形在 gap 容差下是否重叠（小云雀 M） */
function overlaps(a: Rect, b: Rect, gap: number): boolean {
    const ox = (rectW(a) + rectW(b)) / 2 + gap - Math.abs(rectCx(b) - rectCx(a));
    const oy = (rectH(a) + rectH(b)) / 2 + gap - Math.abs(rectCy(b) - rectCy(a));
    return ox > 0 && oy > 0;
}

/** 一个矩形与一组的重叠总量（小云雀 S） */
function overlapScore(a: Rect, placed: readonly Rect[], gap: number): number {
    return placed.reduce((sum, b) => {
        const ox = (rectW(a) + rectW(b)) / 2 + gap - Math.abs(rectCx(b) - rectCx(a));
        const oy = (rectH(a) + rectH(b)) / 2 + gap - Math.abs(rectCy(b) - rectCy(a));
        return sum + Math.max(0, ox) * Math.max(0, oy);
    }, 0);
}

/**
 * 成对推挤去重叠（小云雀 C）：
 *   两两检查，重叠就沿"重叠更小的那个轴"各推一半，最多 maxIter 轮。
 *   `maxIter` 默认 Math.max(24, 16 * n)（照抄）。
 */
function resolveOverlaps(rects: IdRect[], gap: number, maxIter?: number): void {
    const iter = maxIter ?? Math.max(24, 16 * rects.length);
    if (rects.length < 2) return;
    for (let round = 0; round < iter; round += 1) {
        let moved = false;
        for (let i = 0; i < rects.length; i += 1) {
            for (let j = i + 1; j < rects.length; j += 1) {
                const a = rects[i];
                const b = rects[j];
                const dx = rectCx(b) - rectCx(a);
                const dy = rectCy(b) - rectCy(a);
                const ox = (rectW(a) + rectW(b)) / 2 + gap - Math.abs(dx);
                const oy = (rectH(a) + rectH(b)) / 2 + gap - Math.abs(dy);
                if (ox <= 0 || oy <= 0) continue;
                moved = true;
                if (ox <= oy) {
                    const dir = pushDir(dx, a.id, b.id);
                    const half = ox / 2;
                    translateRect(a, -dir * half, 0);
                    translateRect(b, dir * half, 0);
                } else {
                    const dir = pushDir(dy, a.id, b.id);
                    const half = oy / 2;
                    translateRect(a, 0, -dir * half);
                    translateRect(b, 0, dir * half);
                }
            }
        }
        if (!moved) return;
    }
}

/* ══════════════════════════════════════════════════════════════════
 * 四、间距（照抄 F）
 * ══════════════════════════════════════════════════════════════════ */

interface Gaps {
    horizontalGap: number;
    verticalGap: number;
    mainGap: number;
    crossGap: number;
}

function gapsOf(options: AutoLayoutOptions | undefined, axis: AutoLayoutAxis): Gaps {
    const horizontalGap = options?.horizontalGap ?? (axis === "horizontal" ? 240 : 48);
    const verticalGap = options?.verticalGap ?? (axis === "horizontal" ? 96 : 480);
    return {
        horizontalGap,
        verticalGap,
        mainGap: axis === "horizontal" ? horizontalGap : verticalGap,
        crossGap: axis === "horizontal" ? verticalGap : horizontalGap,
    };
}

/** 节点在主轴方向的尺寸（小云雀 W） */
const mainSize = (byId: Map<string, Sortable>, id: string, axis: AutoLayoutAxis): number => {
    const it = byId.get(id);
    if (!it) return 0;
    return axis === "horizontal" ? it.node.w ?? 0 : it.node.h ?? 0;
};

/* ══════════════════════════════════════════════════════════════════
 * 五、分量内布局（照抄 U 的 resolveComponentPositions）
 * ══════════════════════════════════════════════════════════════════ */

/**
 * 一个连通分量内部的布局。
 *
 * 返回 **相对坐标**（从 0 起），由调用方平移到目标位置（小云雀 I / j 做的就是这个）。
 *
 * 分支：
 *   ① items < 2 或没有内部边 → 直线排（间距 crossGap，每条交替主/交叉？按源码是沿 cross 方向堆）
 *   ② 否则 → 拓扑最长路径分层 + 层内重心排序 + 层内堆叠 + 去重叠
 */
function layoutComponent(
    items: readonly Sortable[],
    edges: readonly AutoLayoutEdge[],
    options: AutoLayoutOptions | undefined,
    axis: AutoLayoutAxis,
): AutoLayoutPositions {
    const byId = new Map(items.map((it) => [it.node.id, it] as const));
    const ids = items.map((it) => it.node.id);
    const { mainGap, crossGap } = gapsOf(options, axis);

    /* ① 退化：太少 或 没有边 → 直线排（沿 cross 方向依次堆叠） */
    if (items.length < 2 || edges.length === 0) {
        const out: AutoLayoutPositions = new Map();
        let acc = 0;
        for (const it of items) {
            out.set(it.node.id, axis === "horizontal" ? { x: 0, y: acc } : { x: acc, y: 0 });
            acc += (axis === "horizontal" ? it.node.h : it.node.w) + crossGap;
        }
        return out;
    }

    /*
     * ② 建图 —— **照抄小云雀的 DFS 建法**（这一段我第一版写错了）：
     *
     *   源码（U 的 resolveComponentPositions 里 `u = function(e,t,r){...}(s, e.edges, n)`）：
     *     · 先按出边建邻接表 i（去自环、去重），并对每个邻接表 sort(l)
     *     · 再从 `[...ids].sort(l)` 的第一个开始做**迭代 DFS**（显式栈 + index 游标）
     *     · 推进时如果目标在栈上（状态 1，回边）**直接跳过**；
     *       否则把这条边记进 out/inn，目标未访问（状态 0）才入栈
     *   ⇒ 所以 out/inn 只含**DFS 树边 + 指向已完成节点的边**，不含回边。
     *
     * 我第一版把"所有去重后的边"都塞进 out/inn，于是有环的分量层数会被回边抬高，
     *   层内顺序也会被多余的边带偏 —— 这是真实差异，不是等价。
     */
    const adj = new Map<string, string[]>();
    for (const id of ids) adj.set(id, []);
    {
        const seen = new Set<string>();
        for (const e of edges) {
            if (e.from === e.to) continue;
            if (!adj.has(e.from) || !adj.has(e.to)) continue;
            const key = `${e.from}->${e.to}`;
            if (seen.has(key)) continue;
            seen.add(key);
            adj.get(e.from)!.push(e.to);
        }
        /* 每个邻接表按 l 排序（照抄 `for (let e of i.values()) e.sort(l)`）*/
        for (const list of adj.values()) {
            list.sort((a, b) => {
                const ia = byId.get(a);
                const ib = byId.get(b);
                return ia && ib ? compareItem(ia, ib) : a.localeCompare(b);
            });
        }
    }

    /* 迭代 DFS：只保留树边（含指向已完成节点的边），跳过回边 */
    const outEdges = new Map<string, string[]>();
    const inEdges = new Map<string, string[]>();
    for (const id of ids) {
        outEdges.set(id, []);
        inEdges.set(id, []);
    }
    {
        const color = new Map<string, 0 | 1 | 2>(ids.map((id) => [id, 0] as const));
        const roots = [...ids].sort((a, b) => compareItem(byId.get(a)!, byId.get(b)!));
        for (const root of roots) {
            if ((color.get(root) ?? 0) !== 0) continue;
            color.set(root, 1);
            const stack: { id: string; index: number }[] = [{ id: root, index: 0 }];
            while (stack.length) {
                const top = stack[stack.length - 1];
                const nexts = adj.get(top.id) ?? [];
                if (top.index < nexts.length) {
                    const target = nexts[top.index];
                    top.index += 1;
                    const st = color.get(target) ?? 0;
                    if (st === 1) continue; /* 栈上 = 回边，跳过 */
                    outEdges.get(top.id)!.push(target);
                    inEdges.get(target)!.push(top.id);
                    if (st === 0) {
                        color.set(target, 1);
                        stack.push({ id: target, index: 0 });
                    }
                } else {
                    color.set(top.id, 2);
                    stack.pop();
                }
            }
        }
    }

    /* ③ 分层：拓扑 + 最长路径（layer[v] = max(layer[pred]) + 1） */
    const layer = new Map<string, number>();
    for (const id of ids) layer.set(id, 0);
    {
        const indeg = new Map<string, number>();
        for (const id of ids) indeg.set(id, inEdges.get(id)?.length ?? 0);
        const queue = ids.filter((id) => (indeg.get(id) ?? 0) === 0);
        let head = 0;
        while (head < queue.length) {
            const id = queue[head];
            head += 1;
            for (const next of outEdges.get(id) ?? []) {
                layer.set(next, Math.max(layer.get(next) ?? 0, (layer.get(id) ?? 0) + 1));
                const left = (indeg.get(next) ?? 0) - 1;
                indeg.set(next, left);
                if (left === 0) queue.push(next);
            }
        }
    }

    /* 按层分组（层号升序） */
    const maxLayer = Math.max(0, ...ids.map((id) => layer.get(id) ?? 0));
    const layers: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
    for (const id of ids) layers[layer.get(id) ?? 0].push(id);
    /* 层内排序用 l（compareItem，含 rect）—— 照抄 `for (let e of i) e.sort((e,t) => l(r.get(e), r.get(t)))` */
    for (const lv of layers) lv.sort((a, b) => compareItem(byId.get(a)!, byId.get(b)!));

    /* ④ 层内排序：4 轮重心交替扫描（下→上 / 上→下）
     *
     * 照抄小云雀：每轮把某层的节点按「邻居在相邻层的层内序号均值」重排；
     * 没有邻居的节点保持原位（源码用 -1 表示，B() 里负数取原序号）。
     */
    const chainIndex = new Map<string, number>();
    const refreshChainIndex = (lv: readonly string[]): void => {
        lv.forEach((id, i) => chainIndex.set(id, i));
    };
    for (const lv of layers) refreshChainIndex(lv);

    for (let round = 0; round < 4; round += 1) {
        if (round % 2 === 0) {
            /* 从上往下：用前驱（父层）的层内序号 */
            for (let li = 1; li < layers.length; li += 1) {
                barycenterSort(
                    layers[li],
                    (id) => {
                        const preds = (inEdges.get(id) ?? [])
                            .map((p) => chainIndex.get(p))
                            .filter((n): n is number => n !== undefined);
                        return preds.length ? median(preds) : -1;
                    },
                    byId,
                );
                refreshChainIndex(layers[li]);
            }
        } else {
            /* 从下往上：用后继 */
            for (let li = layers.length - 2; li >= 0; li -= 1) {
                barycenterSort(
                    layers[li],
                    (id) => {
                        const succs = (outEdges.get(id) ?? [])
                            .map((p) => chainIndex.get(p))
                            .filter((n): n is number => n !== undefined);
                        return succs.length ? median(succs) : -1;
                    },
                    byId,
                );
                refreshChainIndex(layers[li]);
            }
        }
    }

    return placeLayers(layers, byId, outEdges, inEdges, mainGap, crossGap, axis);
}

/**
 * 把每层摆到画布坐标（照抄 U 的 m / 主方向偏移 / 6 轮去重叠）：
 *   · cross 方向：层内依次堆叠，初始位置按序号累加
 *   · 6 轮迭代：让每层各节点朝邻居（前驱/后继）的 cross 中心靠拢，再解重叠
 *   · 主方向：第 i 层 = 前面所有层的最大主尺寸之和 + i * mainGap
 */
function placeLayers(
    layers: readonly string[][],
    byId: Map<string, Sortable>,
    outEdges: Map<string, string[]>,
    inEdges: Map<string, string[]>,
    mainGap: number,
    crossGap: number,
    axis: AutoLayoutAxis,
): AutoLayoutPositions {
    /* cross 方向的尺寸（horizontal 轴时 cross = 高） */
    const crossSize = (id: string): number => {
        const it = byId.get(id);
        if (!it) return 0;
        return axis === "horizontal" ? it.node.h : it.node.w;
    };
    const mainSz = (id: string): number => mainSize(byId, id, axis);

    /* 初始 cross 位置 + 中心 */
    const crossStart = new Map<string, number>();
    const crossCenter = new Map<string, number>();
    for (const lv of layers) {
        let acc = 0;
        for (const id of lv) {
            crossStart.set(id, acc);
            crossCenter.set(id, acc + crossSize(id) / 2);
            acc += crossSize(id) + crossGap;
        }
    }

    /* 6 轮重心对齐 + 层内去重叠（照抄源码） */
    for (let round = 0; round < 6; round += 1) {
        const forward = round % 2 === 0;
        const order = forward
            ? layers.map((_lv, i) => i)
            : layers.map((_lv, i) => i).reverse();
        for (const li of order) {
            const lv = layers[li];
            /* 每个节点目标 cross 中心 = 邻居中心均值 */
            const target = new Map<string, number>();
            for (const id of lv) {
                const neighbors = forward
                    ? [...(inEdges.get(id) ?? [])]
                    : [...(outEdges.get(id) ?? [])];
                const fallback = [...(inEdges.get(id) ?? []), ...(outEdges.get(id) ?? [])];
                const pool = neighbors.length > 0 ? neighbors : fallback;
                const vals = pool
                    .map((n) => crossCenter.get(n))
                    .filter((v): v is number => v !== undefined);
                target.set(id, vals.length > 0 ? mean(vals) : (crossCenter.get(id) ?? 0));
            }
            /*
             * 照抄源码：**不重排**。只用层内当前顺序，按"目标中心 - 自身尺寸/2"算起点，
             *   然后从左到右推挤保证不重叠，最后整体偏移到目标均值。
             *
             * 我第一版多了一步"按 target 排序"，源码没有 —— 那一步会改变层内视觉顺序，
             *   属于自作主张。
             */
            const start = lv.map((id) => (target.get(id) ?? crossCenter.get(id) ?? 0) - crossSize(id) / 2);
            for (let i = 1; i < start.length; i += 1) {
                const min = start[i - 1] + crossSize(lv[i - 1]) + crossGap;
                if (start[i] < min) start[i] = min;
            }
            const centers = start.map((v, i) => v + crossSize(lv[i]) / 2);
            const bias = mean(lv.map((id) => target.get(id) ?? crossCenter.get(id) ?? 0)) - mean(centers);
            lv.forEach((id, i) => {
                const v = start[i] + bias;
                crossStart.set(id, v);
                crossCenter.set(id, v + crossSize(id) / 2);
            });
        }
    }

    /* 主方向偏移：第 i 层 = 前面各层最大主尺寸累加 + 间隔 */
    const mainOffset: number[] = [];
    let acc = 0;
    for (const lv of layers) {
        mainOffset.push(acc);
        acc += Math.max(0, ...lv.map((id) => mainSz(id))) + mainGap;
    }

    const out: AutoLayoutPositions = new Map();
    layers.forEach((lv, li) => {
        for (const id of lv) {
            const c = crossStart.get(id) ?? 0;
            out.set(id, axis === "horizontal" ? { x: mainOffset[li], y: c } : { x: c, y: mainOffset[li] });
        }
    });
    return out;
}

/* ══════════════════════════════════════════════════════════════════
 * 六、顶层入口（照抄 E：拆分量 → 各分量布局 → 打包 → 孤立节点）
 * ══════════════════════════════════════════════════════════════════ */

/**
 * 把边的端点抬到**作用域内的祖先**（小云雀 `R` L 里的 `function R(e,t,r)`）：
 *
 *   function R(e, t, r) {          // e=nodes, t=id, r=作用域 Set
 *       let i = t;
 *       while (i) { if (r.has(i)) return i; i = e[i]?.parentId ?? null; }
 *   }
 *
 * 它的存在理由：小云雀布局作用域是「顶层节点」，而一条边的端点可能是个**子节点**。
 * 那时要沿 `parentId` 上溯到它所属的组，用组 id 参与布局。
 *
 * 我们的等价物：沿 `groupId` 上溯（我们有扁平标签，没有 parentId）。
 */
function resolveScopeEndpoint(
    id: string,
    scopeSet: ReadonlySet<string>,
    nodeById: ReadonlyMap<string, AutoLayoutNode>,
): string | undefined {
    let cur: string | undefined = id;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
        if (scopeSet.has(cur)) return cur;
        seen.add(cur);
        cur = nodeById.get(cur)?.groupId ?? undefined;
    }
    return undefined;
}

interface ClientComponent {
    ids: string[];
    items: Sortable[];
    edges: AutoLayoutEdge[];
    bounds: Rect;
    center: { x: number; y: number };
    isolated: boolean;
}

/** 把点集按连通分量切开（无向 DFS）——照抄 E 的第一段 */
function splitComponents(itemsIn: readonly Sortable[], edgesIn: readonly AutoLayoutEdge[]): ClientComponent[] {
    /*
     * 先按 `l`（compareItem）排序 —— 照抄小云雀 `c(e,t).sort((e,t) => l(e,t))`。
     * 顺序会一路影响：连通分量遍历顺序 → 孤立节点分组顺序 → 最终落位。
     */
    const items = [...itemsIn].sort(compareItem);
    const edges = edgesIn;
    const byId = new Map(items.map((it) => [it.node.id, it] as const));
    const ids = items.map((it) => it.node.id);
    const idSet = new Set(ids);

    /* 只保留两端都在作用域内的边，并去重 */
    const norm: AutoLayoutEdge[] = [];
    const seen = new Set<string>();
    for (const e of edges) {
        if (!idSet.has(e.from) || !idSet.has(e.to) || e.from === e.to) continue;
        const key = `${e.from}->${e.to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        norm.push(e);
    }

    /* 无向邻接 */
    const adj = new Map<string, Set<string>>();
    for (const id of ids) adj.set(id, new Set());
    for (const e of norm) {
        adj.get(e.from)?.add(e.to);
        adj.get(e.to)?.add(e.from);
    }

    const comps: ClientComponent[] = [];
    const visited = new Set<string>();
    for (const root of ids) {
        if (visited.has(root)) continue;
        const members: string[] = [];
        const stack = [root];
        visited.add(root);
        while (stack.length) {
            const id = stack.pop() as string;
            members.push(id);
            const next = [...(adj.get(id) ?? [])].filter((n) => !visited.has(n));
            for (const n of next.reverse()) {
                visited.add(n);
                stack.push(n);
            }
        }
        members.sort((a, b) => compareNode(byId.get(a)!.node, byId.get(b)!.node));
        const compItems = members.map((id) => byId.get(id)!).filter(Boolean);
        const memberSet = new Set(members);
        const compEdges = norm.filter((e) => memberSet.has(e.from) && memberSet.has(e.to));
        const bounds = mergeBounds(compItems.map((it) => it.rect));
        if (!bounds) continue;
        comps.push({
            ids: members,
            items: compItems,
            edges: compEdges,
            bounds,
            center: centerOf(bounds),
            isolated: compEdges.length === 0 && members.length === 1,
        });
    }
    return comps;
}

/** 把一份相对位置平移到目标包围盒（照抄 j = A + 目标偏移） */
function placeAt(
    positions: AutoLayoutPositions,
    itemsById: Map<string, Sortable>,
    target: Rect,
): { positions: AutoLayoutPositions; bounds: Rect } {
    const rects: IdRect[] = [];
    for (const [id, p] of positions) {
        const it = itemsById.get(id);
        if (!it) continue;
        rects.push({ id, minX: p.x, minY: p.y, maxX: p.x + it.node.w, maxY: p.y + it.node.h });
    }
    const bounds = mergeBounds(rects);
    if (!bounds) return { positions, bounds: target };
    const dx = target.minX - bounds.minX;
    const dy = target.minY - bounds.minY;
    const moved: AutoLayoutPositions = new Map();
    for (const [id, p] of positions) moved.set(id, { x: p.x + dx, y: p.y + dy });
    const movedBounds: Rect = {
        minX: bounds.minX + dx,
        minY: bounds.minY + dy,
        maxX: bounds.maxX + dx,
        maxY: bounds.maxY + dy,
    };
    return { positions: moved, bounds: movedBounds };
}

/** 孤立节点螺旋找空位（照抄 E 的 else 分支） */
function spiralPlace(
    start: Rect,
    placed: readonly Rect[],
    gap: number,
    step: number,
    limit: number,
): Rect {
    const fits = (r: Rect): boolean => !placed.some((p) => overlaps(r, p, gap));
    if (fits(start)) return start;
    let best = start;
    let bestScore = overlapScore(start, placed, gap);
    const rings = Math.max(0, Math.ceil(limit / step));
    const offsets: { x: number; y: number }[] = [{ x: 0, y: 0 }];
    for (let ring = 1; ring <= rings; ring += 1) {
        for (let i = -ring; i <= ring; i += 1) {
            offsets.push({ x: i * step, y: -ring * step });
            offsets.push({ x: i * step, y: ring * step });
        }
        for (let i = -ring + 1; i <= ring - 1; i += 1) {
            offsets.push({ x: -ring * step, y: i * step });
            offsets.push({ x: ring * step, y: i * step });
        }
    }
    offsets.sort(
        (a, b) =>
            Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || a.y - b.y || a.x - b.x,
    );
    for (const o of offsets) {
        if (Math.hypot(o.x, o.y) > limit) continue;
        const cand: Rect = {
            minX: start.minX + o.x,
            minY: start.minY + o.y,
            maxX: start.maxX + o.x,
            maxY: start.maxY + o.y,
        };
        if (fits(cand)) return cand;
        const sc = overlapScore(cand, placed, gap);
        if (sc < bestScore) {
            bestScore = sc;
            best = cand;
        }
    }
    return best;
}

/**
 * 画布级自动布局（小云雀 `autoLayoutNodes` 的核心）。
 *
 * @param nodes     全部节点（只处理 scope 内的）
 * @param edges     全部连线
 * @param scopeIds  作用域；不传 = 所有**没有 groupId** 的顶层节点（对应小云雀 parentId === null）
 * @param options   间距等；默认照抄小云雀（nodeGap 80 / componentGap 240 / isolatedPlacement left）
 * @param axis      轴；默认 "horizontal"（小云雀 `H` 的默认策略）
 * @returns id → 新坐标；数据不足时返回 undefined
 */
export function canvasAutoLayout(
    nodes: readonly AutoLayoutNode[],
    edges: readonly AutoLayoutEdge[],
    scopeIds?: readonly string[],
    options?: AutoLayoutOptions,
    axis: AutoLayoutAxis = "horizontal",
): AutoLayoutPositions | undefined {
    /*
    const nodeById = new Map(nodes.map((n) => [n.id, n] as const));

     * 作用域 —— 照抄小云雀 `autoLayoutNodes` 的 c 计算：
     *
     *   c = (r = d.nodes, n = t?.ids,
     *        s = n?.length ? cc(r, n) : Object.values(r).filter(e => null === e.parentId).map(e => e.id),
     *        l = new Set,
     *        s.filter(e => { const t = r[e];
     *            return !(!t || null !== t.parentId || l.has(e)) && (l.add(e), !0) })
     *         .sort((e, t) => o(r[e], r[t])))
     *
     * 三个要点（我第一版漏了前两个）：
     *   ① 无论有没有传 ids，**最终都只保留顶层**（`null !== t.parentId` 就丢掉）
     *      —— 传进来的 ids 若含组内成员，它们不该直接参与顶层布局（成员是跟着组走的）
     *   ② 去重（`l.add(e)`）
     *   ③ 按 `o` 排序（order → y → x → id）；我们没有 order 字段，退化为 y/x/id
     */
    const nodeById = new Map(nodes.map((n) => [n.id, n] as const));

    let scope: string[];
    if (scopeIds && scopeIds.length) {
        const wanted = new Set(scopeIds);
        scope = scopeIds.filter((id) => {
            const n = nodeById.get(id);
            if (!n) return false;
            let gid = n.groupId ?? undefined;
            while (gid) {
                if (wanted.has(gid)) return false;
                gid = nodeById.get(gid)?.groupId ?? undefined;
            }
            return true;
        });
    } else {
        scope = nodes.map((n) => n.id);
    }
    /* ① 只保留顶层 + ② 去重 + ③ 按 o 排序（照抄上面那段） */
    {
        const seenScope = new Set<string>();
        scope = scope
            .filter((id) => {
                const n = nodeById.get(id);
                if (!n || n.groupId) return false;
                if (seenScope.has(id)) return false;
                seenScope.add(id);
                return true;
            })
            .sort((a, b) => compareNode(nodeById.get(a)!, nodeById.get(b)!));
    }
    if (scope.length < 2) return undefined;

    /* 投影成 Sortable（矩形用节点自身 h —— 对应小云雀 Z0 用 r.h） */
    const items: Sortable[] = [];
    for (const id of scope) {
        const n = nodeById.get(id);
        if (!n) continue;
        items.push({
            node: { id: n.id, x: n.x, y: n.y, w: n.w, h: n.h } as Sortable["node"],
            rect: { minX: n.x, minY: n.y, maxX: n.x + n.w, maxY: n.y + n.h },
        });
    }
    if (items.length < 2) return undefined;

    /* 补默认值（照抄 U） */
    const opts: AutoLayoutOptions = {
        ...options,
        nodeGap: options?.nodeGap ?? 80,
        componentGap: options?.componentGap ?? 240,
        isolatedPlacement: options?.isolatedPlacement ?? "left",
    };

    /*
     * ⓪ 边的端点先抬到「作用域内的祖先」（小云雀 `R`，见上面 resolveScopeEndpoint 的注释）。
     *   场景：一条边连到某个**组成员**，而布局作用域是顶层 —— 这时应该用「它所属的组」参与布局。
     *   不抬升的话，这条边会被当成"两端都不在作用域"直接丢掉，连通性判断就错了。
     */
    const scopeSet = new Set(scope);
    const liftedEdges: AutoLayoutEdge[] = [];
    {
        const seenLifted = new Set<string>();
        for (const e of edges) {
            const from = resolveScopeEndpoint(e.from, scopeSet, nodeById);
            const to = resolveScopeEndpoint(e.to, scopeSet, nodeById);
            if (!from || !to || from === to) continue;
            const key = `${from}->${to}`;
            if (seenLifted.has(key)) continue;
            seenLifted.add(key);
            liftedEdges.push({ from, to });
        }
    }

    /* ① 拆分量 */
    const comps = splitComponents(items, liftedEdges);
    if (!comps.length) return undefined;

    const allBounds = mergeBounds(comps.map((c) => c.bounds));
    if (!allBounds) return undefined;
    const componentGap = opts.componentGap ?? 240;
    const nodeGap = opts.nodeGap ?? 80;

    /* ② 每个分量独立布局，并平移到它自己的原位置 */
    const laid = comps.map((comp) => {
        const itemsById = new Map(comp.items.map((it) => [it.node.id, it] as const));
        const rel = layoutComponent(comp.items, comp.edges, opts, axis);
        const placed = placeAt(rel, itemsById, comp.bounds);
        return { comp, positions: placed.positions, bounds: placed.bounds };
    });

    const normal = laid.filter((x) => !x.comp.isolated);
    const isolated = laid.filter((x) => x.comp.isolated);

    const out: AutoLayoutPositions = new Map();
    const placedBounds: Rect[] = [];

    /* ③ 非孤立分量：向整体中心收缩 0.78 倍（照抄），再成对推挤去重叠 */
    if (normal.length) {
        const globalCenter = centerOf(allBounds);
        const shrinkRects: IdRect[] = normal.map((x, i) => {
            const desired = {
                x: globalCenter.x + (x.comp.center.x - globalCenter.x) * 0.78,
                y: globalCenter.y + (x.comp.center.y - globalCenter.y) * 0.78,
            };
            const b = x.bounds;
            const dx = desired.x - centerOf(b).x;
            const dy = desired.y - centerOf(b).y;
            return {
                id: String(i),
                minX: b.minX + dx,
                minY: b.minY + dy,
                maxX: b.maxX + dx,
                maxY: b.maxY + dy,
            };
        });
        resolveOverlaps(shrinkRects, componentGap);
        normal.forEach((x, i) => {
            const target = shrinkRects[i];
            const dx = target.minX - x.bounds.minX;
            const dy = target.minY - x.bounds.minY;
            for (const [id, p] of x.positions) out.set(id, { x: p.x + dx, y: p.y + dy });
            const movedBounds: Rect = {
                minX: target.minX,
                minY: target.minY,
                maxX: target.maxX,
                maxY: target.maxY,
            };
            placedBounds.push(movedBounds);
        });
    }

    /* ④ 孤立节点：isolatedPlacement === "left" → 左侧竖列；否则螺旋 */
    if (isolated.length) {
        if (opts.isolatedPlacement === "left") {
            /*
             * ★ 与小云雀的**必要偏离**：孤立节点固定排成**一列**，不做「按区域高自动分列」。
             *
             * 小云雀原文（E 的 isolated 分支）：
             *   d = n > 0 ? Math.max(n, s) : o     // n=区域高, s=单个最高, o=总高
             *   再按 `accH + h + gap > d` 换列。
             * 问题：`d` 依赖**当前区域高度**，而布局本身会改变高度 ——
             *   于是连点两次「整理」，分列方式会变（实测 4 个卡：1 列 → 2 列 → 混乱）。
             * 用户会连点，必须幂等，所以这里改成固定单列：结果只依赖节点排序，不依赖区域尺寸。
             */
            const sorted = [...isolated].sort((a, b) => compareItem(a.comp.items[0], b.comp.items[0]));
            const areaBounds2 = mergeBounds(placedBounds) ?? allBounds;
            const maxW = Math.max(0, ...sorted.map((x) => rectW(x.bounds)));
            const left = areaBounds2.minX - componentGap - maxW;
            let top = areaBounds2.minY;
            for (const x of sorted) {
                const w = rectW(x.bounds);
                const h = rectH(x.bounds);
                const target: Rect = { minX: left, minY: top, maxX: left + w, maxY: top + h };
                const dx = target.minX - x.bounds.minX;
                const dy = target.minY - x.bounds.minY;
                for (const [id, p] of x.positions) out.set(id, { x: p.x + dx, y: p.y + dy });
                placedBounds.push(target);
                top += h + nodeGap;
            }
        } else {
            /*
             * 备选：螺旋搜索空位（照抄小云雀；默认不启用，isolatedPlacement 默认 "left"）。
             *
             * 参数对应（源码 `function(e,t,r,i,a)` 由 `(_(id, bounds), A, h, y, E)` 调用）：
             *   gap   = h = componentGap   ← 我第一版误写成 nodeGap
             *   limit = y = isolatedNodeMoveLimit（默认 360）
             *   step  = E = Math.max(40, nodeGap + 20)
             */
            const step = Math.max(40, nodeGap + 20);
            const limit = 360;
            for (const x of isolated) {
                const target = spiralPlace(x.bounds, placedBounds, componentGap, step, limit);
                const dx = target.minX - x.bounds.minX;
                const dy = target.minY - x.bounds.minY;
                for (const [id, p] of x.positions) out.set(id, { x: p.x + dx, y: p.y + dy });
                placedBounds.push(target);
            }
        }
    }

    if (!out.size) return undefined;

    /*
     * ⑤ **幂等收尾**：把布局结果整体居中回「作用域原始包围盒」的中心。
     *
     * 为什么必须有这一步（这是我们与小云雀的必要差异）：
     *   小云雀的 `E` 有两处「相对当前位置」的运算 ——
     *     · 孤立节点靠左：`left = areaBounds.minX - componentGap`
     *     · 非孤立分量向中心收缩 `* 0.78`
     *   在它的 `parentId` 相对坐标模型下这些不影响观感；
     *   但连续点两次「整理」，整体会不断左移/收缩（实测第 2、3 次位置完全不同）。
     *   用户会连点，必须幂等。
     *
     * 做法取自标的 `Qh` 的 `se()`（L41704-41719）：
     *   `Tt = He.cx - (mt + Bt) / 2` —— 布局结果按原包围盒中心对齐。
     * 这样"再整理一次"的结果与上一次完全相同。
     */
    const before = mergeBounds(items.map((it) => it.rect));
    const afterRects: Rect[] = [];
    for (const [id, p] of out) {
        const it = items.find((x) => x.node.id === id);
        if (!it) continue;
        afterRects.push({ minX: p.x, minY: p.y, maxX: p.x + it.node.w, maxY: p.y + it.node.h });
    }
    const after = mergeBounds(afterRects);
    if (before && after) {
        const dx = centerOf(before).x - centerOf(after).x;
        const dy = centerOf(before).y - centerOf(after).y;
        if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
            for (const [id, p] of out) out.set(id, { x: p.x + dx, y: p.y + dy });
        }
    }
    return out;
}
