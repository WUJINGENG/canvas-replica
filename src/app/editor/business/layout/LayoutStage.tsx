/**
 * 排版画布（= 源项目 `Workspace.tsx` 的角色：把 mm 数据画到 SVG）
 *
 * ══════════ 坐标契约（照 Workspace.tsx:205 / 317-319，一字不改）══════════
 *   数据层（本组件输入）：虚拟条带 mm 坐标，**y 向上为正**
 *   世界（SVG）：x = xMm，y = **−yMm**
 *   零件：`translate(xMm, −yMm) rotate(−angleDeg) scale(1, −1)`
 *   板框：`x = plate.x, y = −plate.h, width = plate.w, height = plate.h`
 *     （Workspace.tsx:379 原文 `<rect x={x0} y={-W} width={L} height={W}/>`）
 *
 *   ⚠ 每个零件自己带 `scale(1,−1)`，**不做外层整组翻转** —— 这是源项目的做法。
 *     我上一版用"外层翻转+内层 translate/rotate"，数学上不等价（旋转中心与 y 方向都不同），
 *     导致零件乱飞。这一版严格照抄。
 *
 * ══════════ 三态 ══════════
 *   未排   → 零件按包围盒铺开展示
 *   排样中 → preview（中间解，可能重叠 —— 源项目文案"中间过程的排版可能有重叠"）
 *   已排   → result
 */
import { useMemo } from "react";
import { V } from "@/shared/scopes";
import type { BusinessLayoutParams, BusinessLayoutResult } from "../types";
import type { LayoutGroup, LayoutPart } from "../flow/queries";
import type { NestingPlacementOut, NestingPlateBox, NestingPreview } from "./types";
import { platesUsedMm, viewportOf } from "./virtualStrip";
import { nestLabelOf, plateHeaderOf } from "./metrics";

/** viewBox 内边距（mm）*/
const PAD_MM = 12;
/** 未排态零件铺开间距（mm）*/
const LOOSE_GAP_MM = 30;

type LocalShape = { d: string; w: number; h: number };

/** 零件轮廓 → 归零的点集路径（后端排样时把轮廓归一化到原点，画的时候也要同口径）*/
function localShapeOf(points: ReadonlyArray<readonly [number, number]>): LocalShape | null {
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
    if (!Number.isFinite(minX)) return null;
    const pts = points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    if (pts.length < 3) return null;
    let d = "";
    pts.forEach(([x, y], i) => {
        d += `${i === 0 ? "M" : "L"}${(x - minX).toFixed(2)} ${(y - minY).toFixed(2)} `;
    });
    return { d: `${d}Z`, w: maxX - minX, h: maxY - minY };
}

/** 从落库结果还原板框（板材 N 个 / 条带 1 个）*/
function platesOfResult(result: BusinessLayoutResult, params: BusinessLayoutParams): NestingPlateBox[] {
    const L = Number(result.costproPlateL) || Number(params.binLength) || 1;
    const H = Number(result.costproPlateW) || Number(params.binWidth) || 1;
    const gap = Number(result.costproGap) || 0;
    const n = Math.max(1, Number(result.costproSheets) || 1);
    /* 条带模式：costproGap=0 且给了 stripLength → 只 1 个框，宽 = 材料长度 */
    if (gap <= 0 && result.costproStripLength) {
        return [{ index: 0, x: 0, w: Math.max(1, result.costproStripLength), h: H }];
    }
    return Array.from({ length: n }, (_, i) => ({ index: i, x: i * (L + gap), w: L, h: H }));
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
    result?: BusinessLayoutResult;
    preview?: NestingPreview | null;
    emptyText: string;
}) {
    /** 零件几何索引：rid → 归零轮廓 */
    const shapes = useMemo(() => {
        const map = new Map<string, LocalShape>();
        for (const p of group?.parts ?? []) {
            if (!p.points || p.points.length < 3) continue;
            const shape = localShapeOf(p.points);
            if (shape) map.set(p.rid, shape);
        }
        return map;
    }, [group]);

    /* 当前要画的摆放与板框（排样中优先）*/
    const plan = useMemo(() => {
        const placements: ReadonlyArray<NestingPlacementOut> | null =
            preview && preview.placements.length
                ? preview.placements
                : result && result.placements.length
                  ? result.placements
                  : null;
        if (!placements) return null;

        const plates: NestingPlateBox[] =
            preview && preview.plates.length ? preview.plates : result ? platesOfResult(result, params) : [];

        /* 每板已排长度（画虚线 + 文案；platesUsedMm 纯函数，断言覆盖）*/
        const used = platesUsedMm(placements, plates);

        /*
         * 统计源（**两种帧结构不同**，见 types.ts NestingPreview.stats 注释）：
         *   preview.stats —— candidate 帧才有（live 帧没有）
         *   result.costproPlates —— 最终结果的 bins
         * 都没有 → null → 呈现层不画 Nest 行（绝不显示 0.00%）
         */
        const stats = preview?.stats ?? result?.costproPlates ?? null;

        return { placements, plates, used, stats, isLive: !!preview };
    }, [preview, result, params]);

    /* 未排：把零件铺开（世界坐标，y 取负后由外层 viewBox 处理）*/
    const loose = useMemo(() => {
        if (plan) return null;
        const parts: LayoutPart[] = (group?.parts ?? []).filter((p) => p.points && p.points.length >= 3);
        if (!parts.length) return null;
        const perRow = Math.max(1, Math.round(Math.sqrt(parts.length * 1.8)));
        const items: { key: string; x: number; y: number; d: string }[] = [];
        let x = 0;
        let y = 0;
        let rowH = 0;
        let col = 0;
        let maxX = 0;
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
            if (x > maxX) maxX = x;
            rowH = Math.max(rowH, shape.h);
            col += 1;
        }
        if (!items.length) return null;
        return { items, w: Math.max(1, maxX), h: Math.max(1, y + rowH) };
    }, [plan, group, shapes]);

    if (!plan && !loose) {
        return (
            <div className="layout-stage" {...V}>
                <div className="layout-canvas-empty" {...V}>
                    {emptyText}
                </div>
            </div>
        );
    }

    /*
     * 世界范围（x >= 0, y <= 0）。两套尺寸必须分开算（这是我上一版的 bug）：
     *   plateW/plateH      = 板框尺寸（画虚线框用，图纸尺寸）
     *   contentW/contentH  = 实际内容外接（含超出板框的零件）
     * 混用会让框和内容比例不一致 → 框看起来被压扁、歪。
     */
    const plateW = plan ? Math.max(...plan.plates.map((p) => p.x + p.w), 1) : loose!.w;
    const plateH = plan ? Math.max(...plan.plates.map((p) => p.h), 1) : loose!.h;
    /* 内容外接：只用于撑大 viewBox，不改框 */
    const contentW = plan
        ? Math.max(plateW, ...plan.placements.map((p) => p.xMm + (shapes.get(p.rid)?.w ?? 0)), 1)
        : loose!.w;
    const contentH = plan
        ? Math.max(plateH, ...plan.placements.map((p) => p.yMm + (shapes.get(p.rid)?.h ?? 0)), 1)
        : loose!.h;

    /* 字号只跟板尺寸挂钩（不跟溢出内容挂钩 → 字号稳定不跳）*/
    const fpx = Math.max(plateW, plateH) / 70;

    /* 视口计算唯一入口（纯函数，断言见 assert-layout-strip）*/
    const TEXT_H = fpx * 2.4;                     /* 顶部两行文字（总览 + 逐张）*/
    const vp = viewportOf(plateW, plateH, contentW, contentH, PAD_MM, TEXT_H);

    return (
        <div className="layout-stage" {...V}>
            <svg
                className="layout-stage-svg"
                /* 世界坐标 y 是负的 → viewBox 从 −(H+pad) 开始 */
                viewBox={`${vp.x} ${vp.y} ${vp.w} ${vp.h}`}
                preserveAspectRatio="xMidYMid meet"
                {...V}
            >
                {/* 板框（照 Workspace.tsx:379 逐字）：**实线**主题色，不是虚线！
                    ⚠ 我之前写成 strokeDasharray="8 5" 是抄错了 —— 源项目只有"已排长度"那条
                      竖线才是虚线（:382/:398），板框永远是实线。
                      描边宽：源项目 2.5px（全屏画布）→ 卡片按比例取 1.5px。 */}
                {plan?.plates.map((plate) => (
                    <rect
                        key={`plate-${plate.index}`}
                        x={plate.x}
                        y={-plate.h}
                        width={plate.w}
                        height={plate.h}
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth={1.5}
                        vectorEffect="non-scaling-stroke"
                        {...V}
                    />
                ))}

                {/* ── 余料灰区（照 Workspace.tsx:377）：从已排长度到板尾，淡灰 ── */}
                {plan?.plates.map((plate, i) => {
                    const u = plan.used[i] ?? 0;
                    if (u <= 0 || u >= plate.w) return null;
                    return (
                        <rect
                            key={`waste-${plate.index}`}
                            x={plate.x + u}
                            y={-plate.h}
                            width={plate.w - u}
                            height={plate.h}
                            fill="var(--ink-faint)"
                            opacity={0.1}
                            pointerEvents="none"
                            {...V}
                        />
                    );
                })}

                {/* ── 已排长度虚线（照 Workspace.tsx:382/398）：dash 8 6、宽 2、透明度 .35，上下探出板外 ── */}
                {plan?.plates.map((plate, i) => {
                    const u = plan.used[i] ?? 0;
                    if (u <= 0) return null;
                    return (
                        <line
                            key={`used-${plate.index}`}
                            x1={plate.x + u}
                            x2={plate.x + u}
                            y1={-plate.h - fpx}
                            y2={fpx}
                            stroke="var(--accent)"
                            strokeWidth={2}
                            strokeDasharray="8 6"
                            opacity={0.35}
                            vectorEffect="non-scaling-stroke"
                            pointerEvents="none"
                            {...V}
                        />
                    );
                })}

                {/* ── 板材/条带 文字区（照 Workspace.tsx:495-520 逐行）── */}
                {/* ① 总览行：板材 `2000 mm × 1000 mm · used 1950 / 800 mm`（L498-502）
                      条带 `4880.00 mm × 1000 mm`（L520）*/}
                {plan && (
                    <text
                        x={0}
                        y={-plateH - fpx * 1.45}
                        fontSize={fpx}
                        fill="var(--ink-faint)"
                        pointerEvents="none"
                        {...V}
                    >
                        {plateHeaderOf(
                            plan.plates[0]?.w ?? 0,
                            plan.plates[0]?.h ?? 0,
                            plan.used,
                            plan.plates.length === 1,
                        )}
                    </text>
                )}
                {/* ② 逐张 Nest 标注（照 L506-518）：`Nest 1 (x1): 'Sheet 1' (85.09%, 1797mm)`
                      官方位次最后一张 → `(67.44% / 83.54%, 1519mm)`（L513 判据 isLast&&fill>0）*/}
                {plan && plan.stats
                    ? plan.plates.map((plate, i) => (
                          <text
                              key={`nest-${i}`}
                              x={plate.x + 2}
                              y={-plate.h - fpx * 0.42}
                              fontSize={fpx * 0.82}
                              fill="var(--ink-faint)"
                              opacity={0.85}
                              pointerEvents="none"
                              {...V}
                          >
                              {nestLabelOf(plan.stats?.[i], i)}
                          </text>
                      ))
                    : null}
                {/* 已排 / 排中：零件 */}
                {plan?.placements.map((p) => {
                    const shape = shapes.get(p.rid);
                    if (!shape) return null;
                    return (
                        <g
                            key={`${p.rid}-${p.copyIndex}-${p.bin}`}
                            /* 照 Workspace.tsx:205：translate(x, −y) rotate(−θ) scale(1, −1) */
                            transform={`translate(${p.xMm} ${-p.yMm}) rotate(${-p.angleDeg}) scale(1 -1)`}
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

                {/* 未排：铺开（同样每个零件自带翻转，保证形状不变形）*/}
                {loose?.items.map((it) => (
                    <g key={it.key} transform={`translate(${it.x} ${-it.y}) scale(1 -1)`}>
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
            </svg>

            {/*
             * 画布底部状态提示 —— 照 Workspace.tsx:540 的三态原文（文案中文化）：
             *   Live search · overlapping areas shown in red.  ← 求解中
             *   Geometry checked.                             ← 有结果
             *   Preparing search…                             ← 准备中
             * ⚠ 源项目画布没有「N 张 / 利用率%」这类角标（指标在面板 metrics 与逐张 Nest 标注里），
             *   之前那个角标是我杜撰的，已删。
             */}
            <div className="layout-stage-hint" {...V}>
                {plan?.isLive ? "实时搜索 · 重叠区域标红" : result ? "几何已校验" : "准备排样…"}
            </div>
        </div>
    );
}
