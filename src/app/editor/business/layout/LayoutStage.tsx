/**
 * 排版画布（**只认一种形态：虚拟条带**）
 *
 * ══════════ 架构（照源项目 studio/src/workers/solver.worker.ts）══════════
 *   后端有两种坐标口径（条带绝对 / 板材板内），但画布**不做 if/else 分支**：
 *   布局换算全部在 business/layout/virtualStrip.ts（纯函数、可断言），
 *   这里只消费它的结果：
 *
 *     VirtualStrip { stripWidth, stripHeight, plates[], items[] }
 *       · stripWidth / stripHeight → viewBox
 *       · plates[]  → 板边界虚线（多张板沿 **X 横向并排**，不是上下排）
 *       · items[]   → 零件（坐标已含板位移与边距）
 *
 * ══════════ 三态 ══════════
 *   未排   → strip 为 null，把零件按包围盒铺开展示
 *   排样中 → 用中间解（preview）构条带，实时摆放
 *   已排   → 用最终结果（result）构条带
 */
import { useMemo } from "react";
import { V } from "@/shared/scopes";
import type { BusinessLayoutParams, BusinessLayoutResult } from "../types";
import type { LayoutGroup, LayoutPart } from "../flow/queries";
import type { NestingPlacementOut, NestingPreview } from "./types";
import { buildVirtualStrip, type VirtualStrip } from "./virtualStrip";

/** viewBox 内边距（mm）*/
const PAD_MM = 12;
/** 未排态零件铺开时的间距（mm）*/
const LOOSE_GAP_MM = 30;

/** 零件轮廓（已平移到自身包围盒左下角）*/
type LocalShape = { d: string; w: number; h: number };

export function LayoutStage({
    group,
    params,
    result,
    preview,
    emptyText,
}: {
    group: LayoutGroup | null;
    params: BusinessLayoutParams;
    /** 已落库的最终结果（按分类取）*/
    result?: BusinessLayoutResult;
    /** 运行中的中间解（有它就用它 → 边排边看）*/
    preview?: NestingPreview | null;
    emptyText: string;
}) {
    /** 零件几何索引：rid → 归零后的轮廓 */
    const shapes = useMemo(() => {
        const map = new Map<string, LocalShape>();
        for (const p of group?.parts ?? []) {
            if (!p.points || p.points.length < 3) continue;
            const local = normalizeToOrigin(p.points);
            if (local.points.length < 3) continue;
            map.set(p.rid, { d: pathOf(local.points), w: local.w, h: local.h });
        }
        return map;
    }, [group]);

    /**
     * 虚拟条带（有结果/中间解才有）。
     *
     * mode 取值顺序：中间解 → 最终结果 → 按容器形态推断
     * （容器"条带"→ strip；板材/不规则 → sheets）
     */
    const strip: VirtualStrip | null = useMemo(() => {
        const placements: ReadonlyArray<NestingPlacementOut> | null =
            preview && preview.placements.length
                ? preview.placements
                : result && result.placements.length
                  ? result.placements
                  : null;
        if (!placements) return null;

        const mode = preview?.mode ?? result?.mode ?? (params.containerKind === "strip" ? "strip" : "sheets");
        const sheets = preview?.sheets ?? result?.sheets ?? 1;

        return buildVirtualStrip(placements, mode, params.binLength, params.binWidth, params.margin, sheets);
    }, [preview, result, params.binLength, params.binWidth, params.margin, params.containerKind]);

    /* ── 未排：把零件铺开 ── */
    const loose = useMemo(() => {
        if (strip) return null;
        const parts: LayoutPart[] = (group?.parts ?? []).filter((p) => p.points && p.points.length >= 3);
        if (!parts.length) return null;

        /* 按行铺开（列数取 √(n*1.8)，避免一行太长）*/
        const perRow = Math.max(1, Math.round(Math.sqrt(parts.length * 1.8)));
        let x = 0;
        let y = 0;
        let rowH = 0;
        let col = 0;
        const items: { key: string; x: number; y: number; d: string }[] = [];
        let totalW = 0;

        for (const p of parts) {
            const shape = shapes.get(p.rid);
            if (!shape) continue;
            if (col >= perRow) {
                x = 0;
                y += rowH + LOOSE_GAP_MM;
                rowH = 0;
                col = 0;
            }
            items.push({ key: p.rid, x, y, d: shape.d });
            x += shape.w + LOOSE_GAP_MM;
            if (x > totalW) totalW = x;
            rowH = Math.max(rowH, shape.h);
            col += 1;
        }
        if (!items.length) return null;
        return { items, w: Math.max(1, totalW), h: Math.max(1, y + rowH) };
    }, [strip, group, shapes]);

    /* ── 什么都没有 → 空态 ── */
    if (!strip && !loose) {
        return (
            <div className="layout-stage" {...V}>
                <div className="layout-canvas-empty" {...V}>
                    {emptyText}
                </div>
            </div>
        );
    }

    const worldW = strip ? strip.stripWidth : loose!.w;
    const worldH = strip ? strip.stripHeight : loose!.h;
    const vbW = worldW + PAD_MM * 2;
    const vbH = worldH + PAD_MM * 2;

    return (
        <div className="layout-stage" {...V}>
            <svg className="layout-stage-svg" viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet" {...V}>
                {/* 整组翻转：mm 的 y 向上 → SVG 的 y 向下；并把原点移到左上留出边距 */}
                <g transform={`translate(${PAD_MM}, ${vbH - PAD_MM}) scale(1, -1)`}>
                    {/* 板边界（多张板沿 X 横向并排）*/}
                    {strip?.plates.map((plate) => (
                        <rect
                            key={`plate-${plate.index}`}
                            x={plate.x}
                            y={0}
                            width={plate.w}
                            height={plate.h}
                            fill="none"
                            stroke="var(--ink-faint)"
                            strokeDasharray="8 5"
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                            {...V}
                        />
                    ))}

                    {/* 已排/排中：零件 */}
                    {strip?.items.map((it) => {
                        const shape = shapes.get(it.rid);
                        if (!shape) return null;
                        return (
                            <g
                                key={`${it.rid}-${it.copyIndex}`}
                                transform={`translate(${it.x}, ${it.y}) rotate(${-it.angle})`}
                            >
                                <path
                                    d={shape.d}
                                    fill="var(--canvas-param-fill)"
                                    stroke="var(--accent)"
                                    strokeWidth={1}
                                    vectorEffect="non-scaling-stroke"
                                    {...V}
                                />
                            </g>
                        );
                    })}

                    {/* 未排：零件铺开 */}
                    {loose?.items.map((it) => (
                        <path
                            key={it.key}
                            d={it.d}
                            transform={`translate(${it.x}, ${it.y})`}
                            fill="var(--canvas-param-fill)"
                            stroke="var(--accent)"
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                            {...V}
                        />
                    ))}
                </g>
            </svg>

            {/* 右下角状态角标 */}
            <div className="layout-stage-badge" {...V}>
                {!strip
                    ? `待排版 · ${loose!.items.length} 种`
                    : preview
                      ? `探索中 · ${strip.plates.length} 张 · ${strip.items.length} 件`
                      : `已排 · ${strip.plates.length} 张 · ${((result?.utilization ?? 0) * 100).toFixed(1)}%`}
            </div>
        </div>
    );
}

/* ══════════════ 几何小工具 ══════════════ */

/** 把轮廓平移到自身包围盒左下角，并返回宽高 */
function normalizeToOrigin(points: ReadonlyArray<readonly [number, number]>): {
    points: Array<[number, number]>;
    w: number;
    h: number;
} {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of points) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX)) return { points: [], w: 0, h: 0 };
    const out = points
        .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
        .map(([x, y]) => [x - minX, y - minY] as [number, number]);
    return { points: out, w: maxX - minX, h: maxY - minY };
}

/** 点集 → SVG path */
function pathOf(points: Array<[number, number]>): string {
    if (points.length < 3) return "";
    let d = "";
    for (let i = 0; i < points.length; i += 1) {
        const [x, y] = points[i];
        d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)} `;
    }
    return `${d}Z`;
}
