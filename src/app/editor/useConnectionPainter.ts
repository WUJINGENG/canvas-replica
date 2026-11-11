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
import { useEffect, useRef } from "react";
import { outputAnchor, inputAnchor, type GeoCard, type GeoCtx } from "./connectionGeometry";
import type { CanvasBox } from "./canvasSize";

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

/** flow 且没结果 → 虚线（标的 `O8` L45512 / `B8` L45611 同一判据）*/
function isDashed(conn: PaintConnection): boolean {
    return conn.kind === "flow";
}

/** 标的 `B3` L35224：条件为真 → 1 */
function dprOf(full: number, reduce: boolean): number {
    if (reduce) return 1;
    return Math.max(1, Math.min(2, Number.isFinite(full) ? full : 1));
}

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
    /**
     * 拖动会话（`wi`）的**取值函数**。
     *
     * 为什么用函数而不是值：paint() 由 rAF 直接调用时 React 还没重渲染，
     *   传值会读到上一帧的旧快照（标的用模块级变量 `wi` 天然没有这个问题）。
     */
    transientOf?: () => TransientState;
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
    const pathCacheRef = useRef<{ key: string; solid: Path2D; dashed: Path2D } | null>(null);
    /** 拖动会话几何（标的 `wi` + `B5`）*/
    const transientCacheRef = useRef<{
        ids: ReadonlySet<string>;
        solid: Path2D;
        dashed: Path2D;
        moving: LineGeom[];
    } | null>(null);
    /** 主题色缓存（标的 `Zm`）*/
    const themeCacheRef = useRef<{ dark: boolean; base: string; accent: string } | null>(null);
    /** 诊断：拖动中移动线为 0 只报一次 */
    const warnedEmptyMovingRef = useRef(false);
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
        const { connections, cardById, nodesKey } = live.current;
        const c = geomRef.current;
        if (c.conns === connections && c.nodesKey === nodesKey) return c.lines;
        const lines: LineGeom[] = [];
        for (const conn of connections) {
            const from = cardById(conn.from);
            const to = cardById(conn.to);
            if (!from || !to) continue;
            const a = outputAnchor(from, conn.fromPort, live.current.geoCtx.visualH);
            const b = inputAnchor(to, conn.toPort, live.current.geoCtx);
            lines.push({ conn, startX: a.x, startY: a.y, endX: b.x, endY: b.y });
        }
        geomRef.current = { conns: connections, nodesKey, lines };
        geomVersionRef.current += 1; // 几何变了 → Path2D 缓存必须失效
        return lines;
    };

    /** ── 把一组线烤成两条 Path2D（世界坐标；标的 `F8`/`B5` 的 static 部分）── */
    const buildPaths = (lines: readonly LineGeom[]): { solid: Path2D; dashed: Path2D } => {
        const solid = new Path2D();
        const dashed = new Path2D();
        for (const g of lines) {
            const target = isDashed(g.conn) ? dashed : solid;
            const c = controlOf(g.startX, g.endX);
            target.moveTo(g.startX, g.startY);
            target.bezierCurveTo(g.startX + c, g.startY, g.endX - c, g.endY, g.endX, g.endY);
        }
        return { solid, dashed };
    };

    /** 世界 → canvas CSS 像素（标的 `toLocal`：`x * s + vp.x + k`）*/
    const toLocalOf = (vp: Viewport, k: number) => (x: number, y: number) => ({
        x: x * vp.scale + vp.x + k,
        y: y * vp.scale + vp.y + k,
    });

    /**
     * 诊断探针：拖动中统计**实际帧率**。
     * 60fps 预算 16.7ms；如果这里显示 30 左右 → 掉帧 → 手感一定发涩。
     */
    const fpsProbeRef = useRef({
        frames: 0,
        since: 0,
        basePaints: 0,
        totalMs: 0,
        maxMs: 0,
        lastRenders: 0,
    });
    /** 诊断：绘制耗时（连续超预算就告警一次）*/
    const slowFramesRef = useRef(0);

    /** ── 唯一绘制入口（标的 `Qm` L45758）── */
    const paint = (): void => {
        /* 每帧重新判定：本帧是否有需要持续动画的内容（标的 Qm 的返回值）*/
        needsAnimRef.current = false;
        const t0 = performance.now();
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
            box.bufW, box.bufH,
        ].join("|");

        /*
         * ── 诊断 ──
         * 拖动中如果一条"移动线"都没有，说明 transient.ids 与连线端点对不上：
         *   那样 base 层还画着线在旧位置、卡片却在动 → 视觉上"线离开了卡"。
         *   只报一次，避免刷屏。
         */
        if (transient && movingLines.length === 0 && allLines.length > 0) {
            if (!warnedEmptyMovingRef.current) {
                warnedEmptyMovingRef.current = true;
                console.warn("[连线诊断] 拖动中移动线为 0", {
                    transientIds: [...transient.ids].slice(0, 6),
                    lineCount: allLines.length,
                    lineFromTo: allLines.slice(0, 4).map((g) => [g.conn.from, g.conn.to]),
                });
            }
        } else if (!transient) {
            warnedEmptyMovingRef.current = false;
        }

        /* ── base 层 ── */
        const baseEl = a.baseCanvas.current;
        if (baseEl) {
            const bufScale = box.cssW ? box.bufW / box.cssW : 1;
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
                    const { solid, dashed } = pathCacheRef.current;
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
                    ctx.setLineDash([6 / scale, 5 / scale]);
                    ctx.stroke(dashed);
                    ctx.restore();
                    baseSigRef.current = sig;
                    fpsProbeRef.current.basePaints += 1;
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
            overlayScale = dprOf(dprFull, !!transient);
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
                    for (const dash of [false, true]) {
                        let any = false;
                        ctx.beginPath();
                        for (const g of movingLines) {
                            if (isDashed(g.conn) !== dash) continue;
                            const movesFrom = transient!.ids.has(g.conn.from);
                            const movesTo = transient!.ids.has(g.conn.to);
                            const sx = g.startX + (movesFrom ? transient!.dx : 0);
                            const sy = g.startY + (movesFrom ? transient!.dy : 0);
                            const ex = g.endX + (movesTo ? transient!.dx : 0);
                            const ey = g.endY + (movesTo ? transient!.dy : 0);
                            const c = controlOf(sx, ex);
                            ctx.moveTo(sx, sy);
                            ctx.bezierCurveTo(sx + c, sy, ex - c, ey, ex, ey);
                            any = true;
                        }
                        if (any) {
                            ctx.setLineDash(dash ? [6 / scale, 5 / scale] : []);
                            ctx.stroke();
                        }
                    }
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

        /*
         * ── 诊断：单帧绘制耗时 ──
         *   >10ms 说明这一帧大概率掉了（60fps 预算 16.7ms）。连续 5 帧只报一次。
         */
        const cost = performance.now() - t0;

        /* ── 帧率探针：只在拖动期间统计，每 1 秒报一次 ── */
        if (transient) {
            const probe = fpsProbeRef.current;
            probe.totalMs += cost;
            if (cost > probe.maxMs) probe.maxMs = cost;
            if (!probe.since) probe.since = performance.now();
            probe.frames += 1;
            const span = performance.now() - probe.since;
            if (span >= 600) {
                const win = window as unknown as { __esRenders?: number };
                const renders = win.__esRenders ?? 0;
                const renderDelta = renders - (fpsProbeRef.current.lastRenders ?? renders);
                fpsProbeRef.current.lastRenders = renders;
                const st = (window as unknown as {
                    __dragStats?: { pointerMoves: number; rafRuns: number; sumInterval: number; maxInterval: number; lastRafAt: number };
                }).__dragStats;
                const pm = st ? st.pointerMoves : -1;
                const avgInterval = st && st.rafRuns > 0 ? Math.round((st.sumInterval / st.rafRuns) * 10) / 10 : -1;
                const maxInterval = st ? Math.round(st.maxInterval * 10) / 10 : -1;
                if (st) {
                    st.pointerMoves = 0;
                    st.rafRuns = 0;
                    st.sumInterval = 0;
                    st.maxInterval = 0;
                }
                const causes = (window as unknown as { __renderCauses?: Record<string, number> }).__renderCauses ?? {};
                const causeText = Object.entries(causes)
                    .filter(([, v]) => v > 0)
                    .map(([k, v]) => k + "=" + v)
                    .join(" ");
                (window as unknown as { __renderCauses?: Record<string, number> }).__renderCauses = {};
                console.warn("[拖动探针] 每秒汇总", {
                    fps: Math.round((probe.frames * 1000) / span),
                    renderCauses: causeText || "(无)",
                    pointerMoves: pm,      // ← 浏览器给了多少 pointermove
                    rafAvgIntervalMs: avgInterval, // ← rAF 实际间隔（16.7=60fps）
                    rafMaxIntervalMs: maxInterval,
                    reactRendersPerSec: renderDelta,
                    baseRepaints: probe.basePaints,
                    paints: probe.frames,
                    avgMs: Math.round((probe.totalMs / Math.max(1, probe.frames)) * 10) / 10,
                    maxMs: Math.round(probe.maxMs * 10) / 10,
                    movingLines: movingLines.length,
                    overlayScale,
                });
                probe.frames = 0;
                probe.basePaints = 0;
                probe.totalMs = 0;
                probe.maxMs = 0;
                probe.since = performance.now();
            }
        } else {
            /*
             * 拖动结束 —— 补报这一窗（短拖动不足 600ms 时也能看到数据）。
             * 否则用户快速拖几下，Console 里一条汇总都没有。
             */
            const probe = fpsProbeRef.current;
            if (probe.frames > 0 && probe.since) {
                const span = performance.now() - probe.since;
                const win = window as unknown as { __esRenders?: number };
                const renders = win.__esRenders ?? 0;
                const renderDelta = renders - (probe.lastRenders ?? renders);
                probe.lastRenders = renders;
                console.warn("[拖动探针] 拖动结束汇总", {
                    durationMs: Math.round(span),
                    fps: Math.round((probe.frames * 1000) / Math.max(1, span)),
                    reactRendersPerSec: Math.round((renderDelta * 1000) / Math.max(1, span)),
                    baseRepaints: probe.basePaints,
                    paints: probe.frames,
                    avgMs: Math.round((probe.totalMs / Math.max(1, probe.frames)) * 10) / 10,
                    maxMs: Math.round(probe.maxMs * 10) / 10,
                });
            }
            probe.since = 0;
            probe.frames = 0;
            probe.basePaints = 0;
            probe.totalMs = 0;
            probe.maxMs = 0;
        }

        if (cost > 10) {
            slowFramesRef.current += 1;
            if (slowFramesRef.current === 5) {
                console.warn("[连线诊断] 单帧绘制持续超预算", {
                    lastMs: Math.round(cost * 10) / 10,
                    movingLines: movingLines.length,
                    staticLines: staticLines.length,
                    overlayScale,
                    transient: !!transient,
                });
            }
        } else if (slowFramesRef.current > 0) {
            slowFramesRef.current = 0;
        }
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

    /* 数据/视口/主题变化 → 重绘一次（等价标的的 watcher → or）*/
    useEffect(() => {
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
