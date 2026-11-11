/**
 * 连线绘制 —— 往 `.camera-layer` 里**已存在的两个 canvas** 上画（源码 L45812/L45813 取上下文）。
 *
 * 为什么单独成文件：canvas 元素与尺寸（canvasBox/V8）已在 EditorStage/canvasSize 就位，
 * 这里只补"绘制"这一环，避免重复实现尺寸计算（曾差点造出第二个 owner）。
 *
 * 【绘制参数（逐条对应源码）】
 *   主层 L45836-45844：
 *     setTransform(dpr*s, 0, 0, dpr*s, dpr*(vp.x+k), dpr*(vp.y+k))
 *     strokeStyle = base；globalAlpha = alpha；lineWidth = 1/s；stroke(solid)
 *     setLineDash([6/s, 5/s])；stroke(dashed)
 *   高亮层 bg() L45631：strokeStyle = accent；globalAlpha = 1；lineWidth = 1.2
 *   颜色 L45822-45823：base = 深色 #737b86 / 浅色取 --canvas-connection；accent = --accent
 *   透明度 L45829：alpha = 深色 0.5 / 浅色 0.78
 *   控制点 L45631：le = max(40 * scale, |Δx| / 2)（屏幕像素）
 *   裁剪 L45631：两端点都超出视口 80px 以上 → 跳过
 *
 * 【几何同源】用 connectionGeometry 的 r0/u0（世界坐标），与 SVG 命中路径完全一致，
 *   保证"看到的线"与"能点到的线"是同一条。
 *
 * 【未实现（未定位，不假装）】
 *   - running 流动动画：dash [8,7] + lineDashOffset = -(t/21.7 % 30)（L45631）
 *   - related 高亮：wg（L45650）依赖选中卡两端与 H8 运行集合
 *   - 拖卡实时补偿 wi（L41041）：当前靠 React 重绘达成等价效果
 */
import { useEffect } from "react";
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
    selectedId?: string | null;
    /**
     * ★ transient 拖动位移（2026-11-11，照标的 jP L41054 与 RQ L35364）
     *
     * 拖动期间卡片位置只写在 DOM transform 上，nodes 里的坐标还没变。
     * 所以画线时要**把这份位移叠加到 anchor**，线才跟着卡片走。
     *
     * movingIds：哪些卡片在动（只有一端的线需要重算）
     */
    transientDelta?: { ids: ReadonlySet<string>; dx: number; dy: number } | null;
    /** 拖动中每帧递增，作为重绘节拍（不参与计算）*/
    repaintTick?: number;
}) {
    const {
        baseCanvas,
        overlayCanvas,
        box,
        margin: k,
        viewport,
        connections,
        cardById,
        geoCtx,
        dark,
        selectedId = null,
        transientDelta = null,
        repaintTick = 0,
    } = args;

    useEffect(() => {
        const s = Math.max(Number.MIN_VALUE, viewport.scale);
        const root = getComputedStyle(document.documentElement);
        const base = dark ? "#737b86" : (root.getPropertyValue("--canvas-connection").trim() || "#798392");
        const accent = root.getPropertyValue("--accent").trim() || "#2698ff";
        const alpha = dark ? 0.5 : 0.78;
        // canvasSize 已按预算算好缓冲缩放（bufW = M * scale'），这里取实际缩放
        const bufScale = box.cssW ? box.bufW / box.cssW : 1;

        /** 世界坐标 → canvas CSS 像素（源码把 k 含进平移量） */
        const toLocal = (x: number, y: number) => ({ x: x * s + viewport.x + k, y: y * s + viewport.y + k });

        const geom = connections
            .map((c) => {
                const from = cardById(c.from);
                const to = cardById(c.to);
                if (!from || !to) return null;
                const a0 = outputAnchor(from, c.fromPort, geoCtx.visualH);
                const b0 = inputAnchor(to, c.toPort, geoCtx);
                /*
                 * 拖动的卡片：DOM 已经用 transform 挪了，数据还没改
                 * （transientDrag.ts 的设计）。这里把位移叠加到锚点上，
                 * 线才和卡片在同一位置 —— 这是"跟手"的关键。
                 */
                const dFrom = transientDelta && transientDelta.ids.has(c.from) ? transientDelta : null;
                const dTo = transientDelta && transientDelta.ids.has(c.to) ? transientDelta : null;
                const a = { x: a0.x + (dFrom ? dFrom.dx : 0), y: a0.y + (dFrom ? dFrom.dy : 0) };
                const b = { x: b0.x + (dTo ? dTo.dx : 0), y: b0.y + (dTo ? dTo.dy : 0) };
                const p1 = toLocal(a.x, a.y);
                const p2 = toLocal(b.x, b.y);
                // 源码 L45631 裁剪：两端都在视口外 80px 以上则跳过
                const w = box.cssW - k * 2;
                const h = box.cssH - k * 2;
                if (Math.max(p1.x, p2.x) < -80 || Math.max(p1.y, p2.y) < -80 || Math.min(p1.x, p2.x) > w + 80 || Math.min(p1.y, p2.y) > h + 80) {
                    return null;
                }
                return { c, p1, p2, dashed: c.kind === "flow" };
            })
            .filter(Boolean) as { c: PaintConnection; p1: { x: number; y: number }; p2: { x: number; y: number }; dashed: boolean }[];

        const drawPath = (ctx: CanvasRenderingContext2D, g: { p1: { x: number; y: number }; p2: { x: number; y: number } }) => {
            const cp = Math.max(40 * s, Math.abs(g.p2.x - g.p1.x) / 2);
            ctx.moveTo(g.p1.x, g.p1.y);
            ctx.bezierCurveTo(g.p1.x + cp, g.p1.y, g.p2.x - cp, g.p2.y, g.p2.x, g.p2.y);
        };

        // ---- 主层 ----
        const baseEl = baseCanvas.current;
        if (baseEl) {
            const ctx = baseEl.getContext("2d");
            if (ctx) {
                ctx.setTransform(bufScale, 0, 0, bufScale, 0, 0);
                ctx.clearRect(0, 0, box.cssW, box.cssH);
                ctx.lineCap = "round";
                for (const dashed of [false, true]) {
                    const list = geom.filter((g) => g.dashed === dashed);
                    if (!list.length) continue;
                    ctx.save();
                    ctx.strokeStyle = base;
                    ctx.globalAlpha = alpha;
                    ctx.lineWidth = 1; // 屏幕像素（源码 lineWidth=1/s 在世界变换下等价）
                    ctx.setLineDash(dashed ? [6, 5] : []);
                    ctx.beginPath();
                    for (const g of list) drawPath(ctx, g);
                    ctx.stroke();
                    ctx.restore();
                }
            }
        }

        // ---- 高亮层（accent，L45631）----
        const overlayEl = overlayCanvas.current;
        if (overlayEl) {
            const ctx = overlayEl.getContext("2d");
            if (ctx) {
                ctx.setTransform(bufScale, 0, 0, bufScale, 0, 0);
                ctx.clearRect(0, 0, box.cssW, box.cssH);
                ctx.lineCap = "round";
                const list = geom.filter((g) => g.c.id === selectedId);
                if (list.length) {
                    ctx.strokeStyle = accent;
                    ctx.globalAlpha = 1;
                    ctx.lineWidth = 1.2;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    for (const g of list) drawPath(ctx, g);
                    ctx.stroke();
                }
            }
        }
        /*
         * 依赖说明（2026-11-11）：
         *   · 加 repaintTick —— 拖动中每帧重绘（cardById/geoCtx 是新建闭包，
         *     不能靠它们触发，否则每帧都重算全部连线，反而更慢）
         *   · transientDelta 故意**不进依赖**：它每帧都变，进依赖等于每帧强制重建；
         *     重绘时机由 repaintTick 精确控制（拖动中）或 connections/box 变化（其它情况）。
         */
        void transientDelta;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [baseCanvas, overlayCanvas, box, k, viewport, connections, dark, selectedId, repaintTick]);
}
