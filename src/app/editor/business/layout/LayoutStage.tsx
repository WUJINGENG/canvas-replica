/**
 * 排版画布（阶段 2：三态渲染，交互在阶段 3）
 *
 * ══════════ 三态 ══════════
 *   ① 未排   —— 零件按包围盒铺开展示（让你确认形状/尺寸对不对）
 *   ② 排样中 —— 按后端推来的中间解实时摆放（Exploration 过程可见）
 *   ③ 已排   —— 按最终 placements 摆放，逐张标注件数与利用率
 *
 * ══════════ 坐标系（关键，容易搞反）══════════
 *   后端 `binWidth`  = 材料**宽度** = 一张板的**高**（y 方向）
 *   后端 `binLength` = 材料**长度** = 一张板的**宽**（x 方向）
 *   依据：sparrowNativeService.js:167 `strip_height = binWidth - 2*edge`
 *         sparrowNativeService.js:460 `sheetIndex = floor(cx / binLength)`  ← 沿 x 每 binLength 切一张
 *   板 i 的摆法：`sparrowNativeService.js:957` 注释原文 ——
 *     「板 i 整体平移 i × 板宽 → 两张板**上下平行**排列（横向 extent 就是一张板长）」
 *   → 画布上：第 i 张板占 x∈[0,binLength]、y∈[i*binWidth, (i+1)*binWidth]
 *
 *   件坐标换算：
 *     sparrow 的 x/y 是**条带绝对坐标**（x 沿总长）→ 板内 x = x - bin*binLength
 *     nestfab 的 x/y 是**板内坐标**（CSV 每行是板内位置）→ 直接可用
 *
 * ══════════ SVG 与 mm 的翻转 ══════════
 *   mm 是 y 向上，SVG 是 y 向下 → 整组用 `scale(1,-1)` 翻转，
 *   这样画的时候可以全程用 mm 坐标（不必逐点取负）。
 */
import { useMemo } from "react";
import { V } from "@/shared/scopes";
import type { BusinessLayoutParams, BusinessLayoutResult } from "../types";
import type { LayoutGroup, LayoutPart } from "../flow/queries";
import type { NestingPlacementOut, NestingPreview } from "./types";

/** 板与板之间的视觉间隔（mm；只影响画布观感，不参与排样计算）*/
const BIN_GAP_MM = 20;
/** viewBox 内边距（mm）*/
const PAD_MM = 12;

type DrawPlacement = {
    rid: string;
    copyIndex: number;
    /** 板内坐标（mm）*/
    xInBin: number;
    yInBin: number;
    /** 角度（度）*/
    angle: number;
    bin: number;
    /** 这件的轮廓（已归零，相对件原点）*/
    points: Array<[number, number]> | null;
};

/**
 * 把 placements 统一成「板内坐标 + 板号」。
 *
 * 统一在这里做，而不是在 client 归一化里做 —— 因为换算需要 binLength（参数），
 * 而 client 只消费后端事件、不持有参数（职责分离）。
 */
function toDrawPlacements(
    src: ReadonlyArray<NestingPlacementOut>,
    binLength: number,
    engine: "sparrow" | "nestfab",
    partsByRid: Map<string, LayoutPart>,
): DrawPlacement[] {
    return src.map((p) => {
        const bin = Math.max(0, p.bin);
        /* sparrow 是条带绝对坐标：x 要减掉前面板的长度；nestfab 已经是板内坐标 */
        const xInBin = engine === "sparrow" ? p.x - bin * binLength : p.x;
        const part = partsByRid.get(p.rid);
        return {
            rid: p.rid,
            copyIndex: p.copyIndex,
            xInBin,
            yInBin: p.y,
            angle: p.angle,
            bin,
            points: part?.points ? normalizePoints(part.points) : null,
        };
    });
}

/** 把轮廓平移到自己包围盒左下角（mm）*/
function normalizePoints(points: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
    let minX = Infinity;
    let minY = Infinity;
    for (const [x, y] of points) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
    }
    if (!Number.isFinite(minX)) return [];
    return points
        .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
        .map(([x, y]) => [x - minX, y - minY] as [number, number]);
}

/** 点到 SVG 路径 */
function pathOf(points: Array<[number, number]>): string {
    if (points.length < 3) return "";
    let d = "";
    points.forEach(([x, y], i) => {
        d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)} `;
    });
    return `${d}Z`;
}

/** 角度转 SVG rotate（SVG y 向下、我们整组已翻转 → 角度取负）*/
function svgRotate(angleDeg: number): number {
    return -angleDeg;
}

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
    /** 运行中的中间解（有它就用它，实现"边排边看"）*/
    preview?: NestingPreview | null;
    emptyText: string;
}) {
    const scene = useMemo(() => {
        const parts = (group?.parts ?? []).filter((p) => p.points && p.points.length >= 3);
        const partsByRid = new Map((group?.parts ?? []).map((p) => [p.rid, p]));

        /** 板尺寸：宽 = binLength（x），高 = binWidth（y）—— 见文件头坐标系说明 */
        const binW = Math.max(1, params.binLength);
        const binH = Math.max(1, params.binWidth);

        /* ── 有摆放（运行中优先）→ 已排/排中 ── */
        const rawPlacements: ReadonlyArray<NestingPlacementOut> | null =
            preview && preview.placements.length
                ? preview.placements
                : result && result.placements.length
                  ? result.placements
                  : null;

        if (rawPlacements) {
            const draws = toDrawPlacements(rawPlacements, binW, result?.placements.length ? params.engine : params.engine, partsByRid);
            const sheetCount = Math.max(
                1,
                Math.max(...draws.map((d) => d.bin)) + 1,
                preview?.sheets ?? result?.sheets ?? 1,
            );

            /* 每张板在画布上垂直排开：板 i 的 y 起点 = i*(binH + gap) */
            const bins = Array.from({ length: sheetCount }, (_, i) => ({
                index: i,
                x: 0,
                y: i * (binH + BIN_GAP_MM),
                w: binW,
                h: binH,
            }));

            const items = draws
                .filter((d) => d.points && d.points.length >= 3)
                .map((d) => ({
                    key: `${d.rid}-${d.copyIndex}-${d.bin}`,
                    x: d.xInBin,
                    y: bins[Math.min(d.bin, bins.length - 1)].y + d.yInBin,
                    angle: d.angle,
                    d: pathOf(d.points!),
                    rid: d.rid,
                }));

            const totalH = sheetCount * binH + (sheetCount - 1) * BIN_GAP_MM;
            return { mode: "placed" as const, binW, binH, bins, items, totalH, parts };
        }

        /* ── 没摆放 → 未排：把零件铺开展示 ── */
        if (!parts.length) return null;

        let maxW = 0;
        let sumW = 0;
        let maxH = 0;
        for (const p of parts) {
            const box = boxOf(p.points!);
            maxW = Math.max(maxW, box.w);
            maxH = Math.max(maxH, box.h);
            sumW += box.w;
        }

        /* 一行铺开（超出就换行）*/
        const perRow = Math.max(1, Math.min(parts.length, Math.floor(Math.sqrt(parts.length * 1.8))));
        let cursorX = 0;
        let cursorY = 0;
        let rowH = 0;
        const loose = parts.map((p) => {
            const box = boxOf(p.points!);
            if (cursorX > 0 && cursorX + box.w > Math.max(sumW / perRow, maxW) * 1.2) {
                cursorX = 0;
                cursorY += rowH + BIN_GAP_MM;
                rowH = 0;
            }
            const item = {
                key: p.rid,
                x: cursorX,
                y: cursorY,
                angle: 0,
                d: pathOf(normalizePoints(p.points!)),
                rid: p.rid,
            };
            cursorX += box.w + BIN_GAP_MM;
            rowH = Math.max(rowH, box.h);
            return item;
        });

        const totalH = cursorY + rowH;
        const totalW = Math.max(maxW, cursorX);
        return {
            mode: "loose" as const,
            binW: Math.max(1, totalW),
            binH: Math.max(1, totalH),
            bins: [],
            items: loose,
            totalH,
            parts,
        };
    }, [group, params.binWidth, params.binLength, params.engine, result, preview]);

    if (!scene) {
        return (
            <div className="layout-stage" {...V}>
                <div className="layout-canvas-empty" {...V}>
                    {emptyText}
                </div>
            </div>
        );
    }

    /* viewBox：mm → 视口（等比适配，y 已由整组 scale(1,-1) 翻转后的坐标范围）*/
    const vbW = scene.binW + PAD_MM * 2;
    const vbH = scene.totalH + PAD_MM * 2;

    return (
        <div className="layout-stage" {...V}>
            <svg
                className="layout-stage-svg"
                viewBox={`0 0 ${vbW} ${vbH}`}
                preserveAspectRatio="xMidYMid meet"
                {...V}
            >
                {/* 整组翻转：mm 的 y 向上 → SVG 的 y 向下；再用 translate 把原点移到左上 */}
                <g transform={`translate(${PAD_MM}, ${vbH - PAD_MM}) scale(1, -1)`}>
                    {/* 板框（已排/排中才有）*/}
                    {scene.bins.map((b) => (
                        <rect
                            key={`bin-${b.index}`}
                            x={b.x + PAD_MM}
                            y={b.y}
                            width={b.w}
                            height={b.h}
                            fill="none"
                            stroke="var(--ink-faint)"
                            strokeDasharray="6 4"
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                            {...V}
                        />
                    ))}
                    {/* 零件 */}
                    {scene.items.map((it) => (
                        <g key={it.key} transform={`translate(${it.x + PAD_MM}, ${it.y}) rotate(${svgRotate(it.angle)})`}>
                            <path
                                d={it.d}
                                fill="var(--canvas-param-fill)"
                                stroke="var(--accent)"
                                strokeWidth={1}
                                vectorEffect="non-scaling-stroke"
                                {...V}
                            />
                        </g>
                    ))}
                </g>
            </svg>

            {/* 角标：状态与统计（纯展示）*/}
            <div className="layout-stage-badge" {...V}>
                {scene.mode === "loose"
                    ? `待排版 · ${scene.parts.length} 种`
                    : `${preview ? "探索中" : "已排"} · ${scene.bins.length} 张`}
                {result && !preview ? ` · ${(result.utilization * 100).toFixed(1)}%` : ""}
            </div>
        </div>
    );
}

/** 包围盒 */
function boxOf(points: ReadonlyArray<readonly [number, number]>): { w: number; h: number } {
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
    if (!Number.isFinite(minX)) return { w: 0, h: 0 };
    return { w: maxX - minX, h: maxY - minY };
}
