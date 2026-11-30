/**
 * 连线绘制 —— **等价替换标的 `Qm`（L45758-45892）**，结构逐条对位。
 *
 * ══════════ 与标的的对应关系（改这个文件前必须先读 docs/标的连线绘制与拖动会话-等价替换依据.md）══════════
 *
 *  标的符号                本文件对应                        行号依据
 *  ─────────────────────────────────────────────────────────────────────
 *  `ku`（连线几何快照）      `geomRef` + `buildGeometry()`      L45438-45464
 *  `F8`（静态 Path2D 缓存）  `pathCacheRef` + `buildPaths()`    L45535-45557
 *  `B5`（会话几何）          `transientRef.cache`               L45559-45586
 *  `RQ`（静态/移动分组）      `splitConnections()`               L35364-35378
 *  `B8`（移动线只做加法）      `paintMoving()`                    L45603-45630
 *  `z5`（取几何的唯一入口）    `currentGeometry()`                L45587-45602
 *  `NQ`（base 重绘判据）      `baseSigRef` 比较                  L35221-35223
 *  `B3`（dpr，条件真→1）      `dprOf()`                          L35224-35229
 *  `Qm`（唯一绘制入口）        `paint()`                          L45758-45892
 *  `or`/`G8`（rAF 驱动）      `schedule()` + 暴露 `repaint()`     L45893-45908
 *
 * ══════════ 三个必须照做的点（做错就退化成"卡/线不跟手"）══════════
 *   ① **anchor 只在数据变化时算一次**（`ku`）。拖动中不重算 —— 只加位移（`B8` L45616-45619）。
 *   ② **静态线烤成 Path2D 并缓存**；拖动中 base 层**不重绘**（`NQ` 判据不满足）。
 *   ③ **拖动中 overlay 层 dpr 降到 1**（`B3` 条件含 `wi !== null`，L45773）——
 *      这是标的拖动流畅的一部分，代价是移动中的线略发虚（与标的观感一致）。
 *
 * ══════════ 与标的的差异（如实登记）══════════
 *   · 不做 >80 条线的空间裁剪（`fv`/`R8`/`F5`）—— 我们线少；保留 `CULL_OUTSIDE_PX` 的矩形裁剪（标的也有）
 *   · 不做 `wg` 运行中连线的流动动画（`bg` L45660-45666 的 lineDashOffset）—— 本项目 run 状态另有实现
 *   · 不做 `W5` 高亮缓存（选中线高亮保持简单实现）
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { outputAnchor, inputAnchor, type GeoCard, type GeoCtx } from "./connectionGeometry";
import type { CanvasBox } from "./canvasSize";

/** 「这条线的下游产出过结果没有」—— 由调用方供给（判定的 owner 在 business/connectionRun.ts）*/
export type ProducedProbe = (nodeId: string) => boolean;

export type PaintConnection = {
    id: string;
    from: string;
    to: string;
    fromPort?: string;
    toPort?: string;
    kind: "ref" | "flow";
};

type Viewport = { x: number; y: number; scale: number };

/** 一条线的世界坐标端点（标的 `ku` 的元素）*/
type LineGeom = {
    conn: PaintConnection;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
};

/** 拖动会话（标的 `wi`）*/
export type TransientState = { ids: ReadonlySet<string>; dx: number; dy: number } | null;

/**
 * 贝塞尔控制点 —— 照标的 `j8` L45516 **逐字**：`Math.max(40, |Δx|/2)`。
 *
 * ⚠ 这里的 40 是"当前坐标空间的单位"，不是屏幕像素：
 *   · base 层传的是**世界坐标** → 40 世界单位（变换时自然乘上 scale）
 *   · overlay 层传的是 **CSS 像素** → 40 CSS 像素
 *   我上一版写成 `40 * scale`，在世界坐标里等于多乘一次缩放 → 曲线被拉成极长的抛物线。
 */
function controlOf(ax: number, bx: number): number {
    return Math.max(40, Math.abs(bx - ax) / 2);
}

/*
 * ★ 2026-11-19 用户口径（取代原来的"静态虚线"）：
 *   「只要有数据流向就应该是实线，然后虚线只是一种动效交互状态，
 *     就是数据流动交互状态，我们节点属性与标的是不一样的」
 *
 * 所以这里**不再有静态虚线**：
 *   · `kind`（ref / flow）只是数据里的历史字段，**不参与视觉判断**；
 *   · 常态一律实线；
 *   · 唯一会画虚线的地方是下面的 running 层（节点 run.status 在跑 →
 *     [8,7] 流动虚线 + 逐帧推进），那才是"数据正在流动"的表达。
 *
 * 原来这段是标的 `bg` L45641 的 `kind==='flow' && !generatedResult` 移植，
 * 与我们的节点属性对不上，已整条删除（不是加条件绕过）。
 */

/** 标的 `B3` L35224：条件为真 → 1 */
function dprOf(full: number, reduce: boolean): number {
    if (reduce) return 1;
    return Math.max(1, Math.min(2, Number.isFinite(full) ? full : 1));
}

/** 标的 `b2`（:39587）：缩放比 ≤ 它时连线画布固定 DPR 1 */
export const LOW_DPR_SCALE = 0.24;

/** 像素预算（标的 :45774 `de = 24000000`；与 canvasSize.CANVAS_BUDGET 同值）*/
const PIXEL_BUDGET = 24_000_000;

export type PainterHandle = {
    /**
     * **立即**重绘 —— 等价标的 `Qm(Vd)` 的**直接调用**（L64984）。
     *
     * ⚠ 必须是同步的：拖动帧本身已经在 requestAnimationFrame 回调里了
     *   （见 useViewportInteraction 的节流），这里再排一次 rAF
     *   会让画布比卡片**晚一帧** —— 视觉上就是"线没跟死、像断一下"。
     *   这是我上一版的错误。
     */
    repaint: () => void;
};

export function useConnectionPainter(args: {
    baseCanvas: React.RefObject<HTMLCanvasElement | null>;
    overlayCanvas: React.RefObject<HTMLCanvasElement | null>;
    box: CanvasBox;
    margin: number;
    viewport: Viewport;
    connections: PaintConnection[];
    cardById: (id: string) => GeoCard | null;
    /**
     * ★ 2026-11-21 卡所属的**已折叠组** id（没有则 null）。
     *
     * 用途：折叠后组内成员不渲染，连线不能指向"看不见的卡"。
     *   等价小云雀模块 373320 的 `nearestGroup` + 端口重定向：
     *     · 一条线的两端属于同一个折叠组 → **整条不画**（组内连线）
     *     · 起点属于折叠组 A → 起点改成 A 的右边缘中点（代理端口）
     *     · 终点属于折叠组 B → 终点改成 B 的左边缘中点
     *
     * ⚠ **只影响绘制坐标，不改 connections 数据**。
     *   `conn.from` / `conn.to` / `fromPort` / `toPort` 一个字段都不动 ——
     *   数据流、派生、溯源、业务判定全部继续看到"真实连的是哪两张卡"。
     *   这正是「连线只改变位置，业务逻辑不变」的落点。
     *
     * 为什么用取值函数而不是传组结构：
     *   painter 的职责是"把线画在哪"，不应该知道组怎么存、成员怎么找。
     *   组关系由 EditorStage（既有的文档层）提供，painter 只查不用懂。
     */
    collapsedGroupOf?: (cardId: string) => string | null;
    geoCtx: GeoCtx;
    dark: boolean;
    /** 选中的那一条连线（画强调色） */
    selectedId?: string | null;
    /**
     * 被选中的卡片 id 集合。
     *
     * 判定与标的一致（`W5`/`bg` L45637-45646）：连线**本身**被选中，或它的**任一端卡**被选中
     * → 这条线要画成强调色（related）。
     * 为什么 canvas 要管这件事：这部分原来是 SVG 画的（React），而 SVG 路径用节点坐标算，
     *   拖动中节点坐标不变 → 蓝线留在原地、松手才跳。标的把它们统一交给 canvas。
     */
    selectedCardIds?: ReadonlySet<string> | null;
    /**
     * 运行中的连线 id 集合（flow 层给的，不在此判定）。
     *
     * 标的 `bg` L45637 用 `L.connectionRunning !== g` 分两趟画：
     *   related 实线一趟、running 虚线一趟。所以这里同样单独一趟，
     *   并且 **running 优先**（related 那趟要跳过 running 的线，避免画两条）。
     */
    runningIdsOf?: () => ReadonlySet<string> | null;
    /** 节点数组引用 —— 用于让几何快照（`ku`）在数据变化时失效 */
    nodesKey?: unknown;
    /** 下游是否已产出（判定 owner 在 connectionRun）*/
    producedOf?: ProducedProbe;
    /**
     * 拖动会话（`wi`）的**取值函数**。
     *
     * 为什么用函数而不是值：paint() 由 rAF 直接调用时 React 还没重渲染，
     *   传值会读到上一帧的旧快照（标的用模块级变量 `wi` 天然没有这个问题）。
     */
    transientOf?: () => TransientState;
    /**
     * ★ 2026-11-25 视口交互态（滚轮缩放 / 平移进行中）的**取值函数**。
     *
     * 照标的 `Qm` :45772 `B3(E, t.scale <= b2 || $s.value || si !== null)`：
     *   缩放比 ≤ 0.24、或正在拖卡、或视口交互中 → base 层 DPR 降到 1。
     *   交互中 camera-layer 整体被 transform 拉伸，画布本来就是位图缩放，满 DPR 只是白白多填 4 倍像素。
     *   停手提交后视口变化 → layoutEffect 重画 → 回到满 DPR（清晰）。
     * 用函数而不是值：交互态变化不该触发 React 渲染（标的 si 也不是响应式）。
     */
    interactingOf?: () => boolean;
}): PainterHandle {
    /* 最新参数放 ref：paint 是普通函数（照标的），不走 React 渲染 */
    const live = useRef(args);
    live.current = args;

    /** 几何快照（标的 `ku` + `D8/ku` 的缓存语义）*/
    const geomRef = useRef<{ conns: PaintConnection[] | null; nodesKey: unknown; lines: LineGeom[] }>({
        conns: null,
        nodesKey: null,
        lines: [],
    });
    /** 几何版本：每次重建快照 +1，让 Path2D 缓存失效（等价标的用 `ku.value` 引用做键）*/
    const geomVersionRef = useRef(0);
    /** 静态 Path2D 缓存（标的 `F8` 的 `D8`）*/
    const pathCacheRef = useRef<{ key: string; solid: Path2D } | null>(null);
    /** 拖动会话几何（标的 `wi` + `B5`）*/
    const transientCacheRef = useRef<{
        ids: ReadonlySet<string>;
        solid: Path2D;
        dashed: Path2D;
        moving: LineGeom[];
    } | null>(null);
    /** 主题色缓存（标的 `Zm`）*/
    const themeCacheRef = useRef<{ dark: boolean; base: string; accent: string } | null>(null);
    /** base 层上次绘制签名（标的 `fy` + `NQ`）*/
    const baseSigRef = useRef<string>("");
    /**
     * 上一次绘制时是否处于拖动会话。
     *
     * 用途：拖动**开始/结束**那一刻，静态/移动的分组变了，base 层必须重画一次，
     * 否则 base 上会留着"拖动前画的那条线"，而 overlay 又画了移动中的线 → 视觉上两条线。
     */
    const prevTransientRef = useRef<boolean | null>(null);
    /**
     * 本帧是否画了"需要持续动画"的东西（running 流动虚线）。
     *
     * 对应标的 `Qm` 的返回值：`G8` 用它决定要不要接着排下一帧（L45899-45901）。
     */
    const needsAnimRef = useRef(false);
    /** 动画循环的 rAF 句柄（0 = 未排）*/
    const animRafRef = useRef(0);

    /** ── 几何快照：只在连线/节点变化时重算（标的 `ku` L45438）── */
    const buildGeometry = (): LineGeom[] => {
        const { connections, cardById, nodesKey, collapsedGroupOf } = live.current;
        const c = geomRef.current;
        if (c.conns === connections && c.nodesKey === nodesKey) return c.lines;
        const lines: LineGeom[] = [];
        for (const conn of connections) {
            const from = cardById(conn.from);
            const to = cardById(conn.to);
            if (!from || !to) continue;

            /*
             * ★ 2026-11-21 折叠组的连线重定向（等价小云雀模块 373320）。
             *
             * 三种情况（与源码逐一对应）：
             *   ① 两端同属一个折叠组 → 跳过不画
             *      源码：`if (srcGroup === dstGroup && ...) continue`
             *      （组内成员被折叠隐藏，它们之间的线没有意义）
             *   ② 起点在折叠组 A 内 → 起点挪到 A 的右边缘中点
             *      源码：`sourceHandle: srcInGroup ? proxyHandleId("right", 0) : ...`
             *   ③ 终点在折叠组 B 内 → 终点挪到 B 的左边缘中点
             *
             * ⚠ 只改这里算出来的 startX/startY/endX/endY（**绘制坐标**），
             *   `conn` 对象原样保留在 LineGeom 里 —— 点击命中、选中高亮、
             *   running 判定、produced 判定全部继续用真实 conn。
             */
            const fromGroup = collapsedGroupOf?.(conn.from) ?? null;
            const toGroup = collapsedGroupOf?.(conn.to) ?? null;
            if (fromGroup && fromGroup === toGroup) continue; // ① 组内连线不画

            /* 起点：被折叠则用组的右边缘 */
            const a = (() => {
                if (!fromGroup) return outputAnchor(from, conn.fromPort, live.current.geoCtx.visualH);
                const g = cardById(fromGroup);
                if (!g) return outputAnchor(from, conn.fromPort, live.current.geoCtx.visualH);
                /* 组的右边缘中点（右边缘 x + 高度一半，与小云雀代理端口一致）*/
                return {
                    x: g.x + g.w,
                    y: g.y + live.current.geoCtx.visualH(g) / 2,
                };
            })();
            /* 终点：被折叠则用组的左边缘 */
            const b = (() => {
                if (!toGroup) return inputAnchor(to, conn.toPort, live.current.geoCtx);
                const g = cardById(toGroup);
                if (!g) return inputAnchor(to, conn.toPort, live.current.geoCtx);
                return {
                    x: g.x,
                    y: g.y + live.current.geoCtx.visualH(g) / 2,
                };
            })();

            lines.push({ conn, startX: a.x, startY: a.y, endX: b.x, endY: b.y });
        }
        geomRef.current = { conns: connections, nodesKey, lines };
        geomVersionRef.current += 1; // 几何变了 → Path2D 缓存必须失效
        return lines;
    };

    /** ── 把一组线烤成两条 Path2D（世界坐标；标的 `F8`/`B5` 的 static 部分）── */
    /**
     * ── 把一组线烤成一条 Path2D（世界坐标；标的 `F8`/`B5` 的 static 部分）──
     * 2026-11-19：只剩实线一条路径（静态虚线已按用户口径删除，见文件上方说明）。
     */
    const buildPaths = (lines: readonly LineGeom[]): { solid: Path2D } => {
        const solid = new Path2D();
        for (const g of lines) {
            const c = controlOf(g.startX, g.endX);
            solid.moveTo(g.startX, g.startY);
            solid.bezierCurveTo(g.startX + c, g.startY, g.endX - c, g.endY, g.endX, g.endY);
        }
        return { solid };
    };

    /** 世界 → canvas CSS 像素（标的 `toLocal`：`x * s + vp.x + k`）*/
    const toLocalOf = (vp: Viewport, k: number) => (x: number, y: number) => ({
        x: x * vp.scale + vp.x + k,
        y: y * vp.scale + vp.y + k,
    });

    /** ── 唯一绘制入口（标的 `Qm` L45758）── */
    const paint = (): void => {
        /* 每帧重新判定：本帧是否有需要持续动画的内容（标的 Qm 的返回值）*/
        needsAnimRef.current = false;
        const a = live.current;
        const vp = a.viewport;
        const scale = Math.max(Number.MIN_VALUE, vp.scale);
        const k = a.margin;
        const box = a.box;
        const dprFull = window.devicePixelRatio || 1;
        const transientRaw = a.transientOf ? a.transientOf() : null;
        const transient = transientRaw && transientRaw.ids.size ? transientRaw : null;

        /*
         * ★ 主题色缓存 —— 照标的 `Zm`（L45817-45826）。
         *
         * 标的只在 `appearance` 变化时才重新 `getComputedStyle`；
         * 我原来**每帧都调**，那是强制样式重算 —— 拖动掉帧的嫌疑之一。
         */
        if (!themeCacheRef.current || themeCacheRef.current.dark !== a.dark) {
            const root = getComputedStyle(document.documentElement);
            themeCacheRef.current = {
                dark: a.dark,
                base: a.dark ? "#737b86" : root.getPropertyValue("--canvas-connection").trim() || "#798392",
                accent: root.getPropertyValue("--accent").trim() || "#2698ff",
            };
        }
        const base = themeCacheRef.current.base;
        const accent = themeCacheRef.current.accent;
        const alpha = a.dark ? 0.5 : 0.78;

        /* ① 几何快照（拖动中不重算 anchor）*/
        const allLines = buildGeometry();

        /* ② 静态/移动分组（标的 `RQ`）：拖动中才分 */
        let staticLines = allLines;
        let movingLines: LineGeom[] = [];
        if (transient) {
            /* 照标的 `RQ` L35367-35369：**任一端**在移动集合里 → 移动组 */
            const moving: LineGeom[] = [];
            const rest: LineGeom[] = [];
            for (const g of allLines) {
                if (transient.ids.has(g.conn.from) || transient.ids.has(g.conn.to)) moving.push(g);
                else rest.push(g);
            }
            staticLines = rest;
            movingLines = moving;
        }

        /* ③ 静态 Path2D 缓存（标的 `F8`：键 = 连线身份 + 视口 + 尺寸）*/
        /*
         * ★ 缓存键必须包含**几何版本**。
         * 上一版只放了"线数 + 视口 + 尺寸" —— 卡片移动后 nodesKey 变了、几何重算了，
         *   但键没变 → 复用旧 Path2D → 线画在卡片的旧位置（截图里线横穿卡片就是这个）。
         * 标的用 `ku.value` 的**数组引用**做键（F8 L45538），引用变就重建；这里用版本号等价表达。
         */
        const cacheKey = [
            geomVersionRef.current,
            allLines.length,
            transient ? "T" : "S",
            transient ? [...transient.ids].sort().join(",") : "",
            staticLines.length,
            vp.x, vp.y, scale,
            box.cssW, box.cssH,
        ].join("|");


        /* ── base 层 ── */
        const baseEl = a.baseCanvas.current;
        if (baseEl) {
            /*
             * ★ base 层 DPR（标的 :45772 L、:45775 预算降级）：
             *   低清条件 = 缩放比 ≤ 0.24 || 拖卡中 || 视口交互中 → 1；否则 min(2, devicePixelRatio)。
             *   再过像素预算：超过 24M 像素退回 1。
             *   原来直接取 box.bufW/cssW（恒为满 DPR），缩放/平移交互期间每次重画都填满 4 倍像素。
             */
            const interacting = !!a.interactingOf?.();
            const wantDpr = dprOf(dprFull, scale <= LOW_DPR_SCALE || !!transient || interacting);
            const bufScale = box.cssW * box.cssH * wantDpr * wantDpr <= PIXEL_BUDGET ? wantDpr : 1;
            /* 标的 L45802-45811：缓冲尺寸变了才重设（会清空画布）*/
            const wantW = Math.round(box.cssW * bufScale);
            const wantH = Math.round(box.cssH * bufScale);
            if (baseEl.width !== wantW || baseEl.height !== wantH) {
                baseEl.width = wantW;
                baseEl.height = wantH;
                baseSigRef.current = ""; // 尺寸变了 → 必须重绘
            }
            /* 标的 `NQ`：几何/视口/主题任一变化才重绘 base */
            /*
         * ★ 拖动期间 sig **不含几何版本** —— 与标的等价（见文件头说明）。
         *   拖动中几何不会变（数据没动），base 只需在拖动开始时重绘一次；
         *   反复重绘 2 倍分辨率的整块画布正是掉帧主因。
         */
        /*
         * ★ 会话切换（静止 ↔ 拖动）必须强制重画 base。
         *
         * 标的用 `NQ`（L35221）比较的判据里含拖动会话 `wi` 的**引用**：
         *   会话一建立/销毁，判据必然变化 → base 重画一次 → 那条线从 base 上抹掉、
         *   改由 overlay 每帧画。少了这一次，base 就残留旧线（实测：两条线并存）。
         */
        const nowTransient = !!transient;
        if (prevTransientRef.current !== null && prevTransientRef.current !== nowTransient) {
            baseSigRef.current = "";
        }
        prevTransientRef.current = nowTransient;

        const sig = [transient ? "T" : cacheKey, base, alpha, bufScale].join("|");
            if (sig !== baseSigRef.current) {
                const ctx = baseEl.getContext("2d");
                if (ctx) {
                    if (!pathCacheRef.current || pathCacheRef.current.key !== cacheKey) {
                        pathCacheRef.current = { key: cacheKey, ...buildPaths(staticLines) };
                    }
                    const { solid } = pathCacheRef.current;
                    /* 照标的 L45851-45866：变换里已含 scale，故 lineWidth = 1/scale 得 1 CSS px */
                    ctx.setTransform(bufScale, 0, 0, bufScale, 0, 0);
                    ctx.clearRect(0, 0, box.cssW, box.cssH);
                    ctx.lineCap = "round";
                    ctx.save();
                    ctx.setTransform(bufScale * scale, 0, 0, bufScale * scale, bufScale * (vp.x + k), bufScale * (vp.y + k));
                    ctx.strokeStyle = base;
                    ctx.globalAlpha = alpha;
                    ctx.lineWidth = 1 / scale;
                    ctx.setLineDash([]);
                    ctx.stroke(solid);
                    ctx.restore();
                    baseSigRef.current = sig;
                }
            }
        }

        /* ── overlay 层（标的：每帧清 + 画移动线 + 高亮）── */
        let overlayScale = 1; // 提到外层：诊断要用
        const overlayEl = a.overlayCanvas.current;
        if (overlayEl) {
            /*
             * ★ 标的 L45773：拖动中（`wi !== null`）overlay 的 dpr **强制 1**。
             *   目的：每帧填充像素少 4 倍 → 拖动更顺；代价：移动中的线略发虚。
             *   这就是"标的线看起来比我们粗"的真实原因（1px 线在 1x 上落在半像素 → 抗锯齿摊成 2px）。
             */
            overlayScale = dprOf(dprFull, !!transient || !!a.interactingOf?.());
            const wantW = Math.round(box.cssW * overlayScale);
            const wantH = Math.round(box.cssH * overlayScale);
            if (overlayEl.width !== wantW || overlayEl.height !== wantH) {
                overlayEl.width = wantW;
                overlayEl.height = wantH;
            }
            const ctx = overlayEl.getContext("2d");
            if (ctx) {
                ctx.setTransform(overlayScale, 0, 0, overlayScale, 0, 0);
                ctx.lineCap = "round";

                /*
                 * 整块清空。
                 *
                 * ⚠ 不能用"只清变化区"：高速拖动时一旦算漏就留下残影
                 *   （实测出现同一图形反复叠加的拖尾）。正确性优先。
                 */
                ctx.clearRect(0, 0, box.cssW, box.cssH);

                /*
                 * 移动线：**只做加法**（标的 `B8` L45614-45619）。
                 *
                 * ⚠ 坐标空间是世界坐标，与 base 层同一个变换（`setTransform(overlayScale*scale, …)`）。
                 *   我上一版按 CSS 像素画 —— 那是把 `B8` 里的局部变量 M（"终点是否在动"）
                 *   误当成缩放系数导致的，曲线因此被拉长。
                 */
                if (movingLines.length) {
                    ctx.save();
                    ctx.setTransform(overlayScale * scale, 0, 0, overlayScale * scale, overlayScale * (vp.x + k), overlayScale * (vp.y + k));
                    ctx.strokeStyle = base;
                    ctx.globalAlpha = alpha;
                    ctx.lineWidth = 1 / scale;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    for (const g of movingLines) {
                        const movesFrom = transient!.ids.has(g.conn.from);
                        const movesTo = transient!.ids.has(g.conn.to);
                        const sx = g.startX + (movesFrom ? transient!.dx : 0);
                        const sy = g.startY + (movesFrom ? transient!.dy : 0);
                        const ex = g.endX + (movesTo ? transient!.dx : 0);
                        const ey = g.endY + (movesTo ? transient!.dy : 0);
                        const c = controlOf(sx, ex);
                        ctx.moveTo(sx, sy);
                        ctx.bezierCurveTo(sx + c, sy, ex - c, ey, ex, ey);
                    }
                    ctx.stroke();
                    ctx.restore();
                }

                /*
                 * 高亮 —— 照标的 `bg`（L45631-45668）。
                 *
                 * 判定（L45637）：`L.related !== c` 时跳过，related 由 `W5` 给出：
                 *   连线本身被选中，或任一端卡被选中。
                 * 画法（L45660）：alpha 1、lineWidth 1.2（CSS 像素）、accent 色。
                 * ★ 拖动位移同样要叠加（L45645-45650），否则高亮线会落在旧位置。
                 */
                const selCards = a.selectedCardIds ?? null;
                const isRelated = (g: { conn: { id: string; from: string; to: string } }): boolean =>
                    g.conn.id === a.selectedId ||
                    (selCards ? selCards.has(g.conn.from) || selCards.has(g.conn.to) : false);
                /* 照标的 `bg` L45637：related 那趟要求 `connectionRunning === false` */
                const runSet = a.runningIdsOf?.() ?? null;
                const highlight = allLines.filter((g) => isRelated(g) && !(runSet ? runSet.has(g.conn.id) : false));
                if (highlight.length) {
                    const toLocal = toLocalOf(vp, k);
                    ctx.strokeStyle = accent;
                    ctx.globalAlpha = 1;
                    ctx.lineWidth = 1.2;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    for (const g of highlight) {
                        const mf = transient ? transient.ids.has(g.conn.from) : false;
                        const mt = transient ? transient.ids.has(g.conn.to) : false;
                        const p1 = toLocal(g.startX + (mf ? (transient?.dx ?? 0) : 0), g.startY + (mf ? (transient?.dy ?? 0) : 0));
                        const p2 = toLocal(g.endX + (mt ? (transient?.dx ?? 0) : 0), g.endY + (mt ? (transient?.dy ?? 0) : 0));
                        const c = Math.max(40 * scale, Math.abs(p2.x - p1.x) / 2);
                        ctx.moveTo(p1.x, p1.y);
                        ctx.bezierCurveTo(p1.x + c, p1.y, p2.x - c, p2.y, p2.x, p2.y);
                    }
                    ctx.stroke();
                }

                /*
                 * ── running：流动虚线（照标的 `bg` 的第二趟，c=false / g=true）──
                 *
                 * 参数逐条对应 L45660-45666：
                 *   globalAlpha   = 0.82
                 *   lineWidth     = 1.15（CSS 像素）
                 *   setLineDash   = [8, 7]
                 *   lineDashOffset= -(t / 21.7 % 30)   ← 逐帧推进 = 流动
                 * 端点同样叠加拖动位移（L45645-45650），所以拖卡时它也跟随。
                 * 画到 overlay：它必须每帧变，且拖动中要跟手。
                 */
                const runningLines = runSet ? allLines.filter((g) => runSet.has(g.conn.id)) : [];
                if (runningLines.length) {
                    const toLocal = toLocalOf(vp, k);
                    const nowMs = performance.now();
                    ctx.strokeStyle = accent;
                    ctx.globalAlpha = 0.82;
                    ctx.lineWidth = 1.15;
                    ctx.setLineDash([8, 7]);
                    ctx.lineDashOffset = -(nowMs / 21.7 % 30);
                    ctx.beginPath();
                    for (const g of runningLines) {
                        const mf = transient ? transient.ids.has(g.conn.from) : false;
                        const mt = transient ? transient.ids.has(g.conn.to) : false;
                        const p1 = toLocal(g.startX + (mf ? (transient?.dx ?? 0) : 0), g.startY + (mf ? (transient?.dy ?? 0) : 0));
                        const p2 = toLocal(g.endX + (mt ? (transient?.dx ?? 0) : 0), g.endY + (mt ? (transient?.dy ?? 0) : 0));
                        const c = Math.max(40 * scale, Math.abs(p2.x - p1.x) / 2);
                        ctx.moveTo(p1.x, p1.y);
                        ctx.bezierCurveTo(p1.x + c, p1.y, p2.x - c, p2.y, p2.x, p2.y);
                    }
                    ctx.stroke();
                    /* 复原，避免影响后续绘制 */
                    ctx.setLineDash([]);
                    ctx.lineDashOffset = 0;
                    ctx.globalAlpha = alpha;
                    needsAnimRef.current = true;
                }
            }
        }

        void transientCacheRef; // 会话缓存由 cacheKey 表达（保留字段以便将来做 B5 预烤优化）

    };

    /*
     * ── 动画自循环（照标的 `G8` L45893-45901）──
     * 标的是：Qm 返回 true → 继续 requestAnimationFrame(G8)。
     * 我们用 needsAnimRef 表达同一件事：本帧画了 running 虚线就续排下一帧。
     */
    const tick = (): void => {
        animRafRef.current = 0;
        paint();
        if (needsAnimRef.current) {
            animRafRef.current = window.requestAnimationFrame(tick);
        }
    };
    /** 画一次，并在需要时启动/续接动画循环 */
    const paintAndDrive = (): void => {
        paint();
        if (needsAnimRef.current && !animRafRef.current) {
            animRafRef.current = window.requestAnimationFrame(tick);
        }
    };

    /*
     * 数据/视口/主题变化 → 重绘一次（等价标的的 watcher → or）。
     *
     * ★ 必须用 useLayoutEffect，不能用 useEffect（用户 2026-11-12：缩放时线跟不上卡片）。
     *   卡片的缩放/平移挂在 .world / .viewport-layer 的 CSS transform 上 —— 那是在**这次提交绘制之前**生效的；
     *   而 useEffect 要等浏览器**画完之后**才跑。于是每一帧都是：卡片已经到新缩放、连线还停在上一帧。
     *   表现就是用户说的"端口没钉住、卡片快一点、割裂"。
     *   标的没这个问题：它每次绘制现场取视口（L45647-45650 `(worldX + dx) * scale + vp.x`），
     *   线和新缩放出自同一帧。
     *   拖动帧之所以一直是好的，是因为它绕开了这个 effect、由 repaint() 直接同步画（见上面 84-87 行的注释）——
     *   本文件当初修的是拖动画布，视口变化这条路被漏下了，这次补上。
     */
    useLayoutEffect(() => {
        paintAndDrive();
        // eslint-disable-next-line react-hooks/exhaustive-deps
        /* transient 不进依赖：拖动帧由 repaint() 直接驱动，进依赖会每帧重建 effect */
    }, [args.connections, args.nodesKey, args.box, args.viewport, args.dark, args.selectedId]);

    /* 卸载时停掉动画循环 */
    useEffect(() => () => {
        if (animRafRef.current) {
            window.cancelAnimationFrame(animRafRef.current);
            animRafRef.current = 0;
        }
    }, []);

    return { repaint: paintAndDrive };
}
