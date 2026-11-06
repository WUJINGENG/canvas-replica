/**
 * DxfVectorCanvas —— DXF 裁片的**矢量轮廓内容**。
 *
 * 【移植来源】标的业务流程参考实现 `dxf-vector-canvas.tsx`（CanvasStudio），绘制口径逐条照抄：
 *   · 固定 viewBox（"整图"那一帧，单位 mm，y 轴已翻转）+ 像素变换 {tx,ty,z}
 *   · 线宽：**屏幕像素常量 + non-scaling-stroke**（不随缩放变化，绝不因测量异常变粗）
 *   · `<path>` 而不是 `<polygon>`：点很密时接缝不会叠粗发毛
 *   · shapeRendering="geometricPrecision"：不做像素对齐，细线不被吸成 1px 灰边
 *
 * 【手势纪律 —— 与源项目的唯一差别（本项目新增「点选裁片」）】
 *   源项目：svg 与内部一律 `pointer-events: none`，指针**全归原生画布**
 *          （源码原话：以前自己接管滚轮，导致「画布放大时轮廓反而缩小」＝两个 owner 抢手势）。
 *   本项目：用户 2026-11-06 要求「选中某个裁片 → 点算空余按钮」，
 *          所以**只放开「点击裁片」**这一个手势：
 *            · 每个裁片盖一条**透明粗描边命中区**接 onClick（可见线仍然 pointer-events:none）
 *            · **不挂** wheel / pointerdown / pointermove / keydown，也不 stopPropagation
 *            · 因此滚轮缩放、拖动卡片、框选仍全部归原生画布（拖过裁片照样拖卡）
 *
 * 【颜色】用本项目设计令牌（--ink / --ink-faint / --accent），不用源项目的 canvasThemes。
 */
import { useEffect, useMemo, useRef, useState } from "react";

import { toPathAttr } from "./svg-path.js";
import { IDENTITY, fitBBox, zoomAtPoint } from "./view-math.js";
import type { DxfPart } from "./parts.js";
import { V } from "@/shared/scopes";

/** 线宽口径：屏幕像素常量，配合 SVG 的 non-scaling-stroke（照抄源项目 2026-11-02 的改法） */
const STROKE_PX = 1; // 普通轮廓：1 屏幕像素
const ACTIVE_STROKE_PX = 2; // 高亮裁片：2 屏幕像素
/** 命中区描边宽度（透明，只为好点中；细线轮廓本身太难点） */
const HIT_STROKE_PX = 12;
const num = (n: number) => Math.round(n * 100) / 100;

/** 所有裁片（含内孔）在数据坐标里的并集范围 → "整图"那一帧 */
function boundsOf(parts: DxfPart[]) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const acc = (points: Array<[number, number]> | undefined) => {
        for (const p of points || []) {
            if (p[0] < minX) minX = p[0];
            if (p[0] > maxX) maxX = p[0];
            if (p[1] < minY) minY = p[1];
            if (p[1] > maxY) maxY = p[1];
        }
    };
    for (const part of parts || []) {
        acc(part.points);
        (part.holes || []).forEach((hole) => acc(hole.points));
    }
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 100, maxY: 100, w: 100, h: 100, cx: 50, cy: 50 };
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

export function DxfVectorCanvas({
    parts,
    activePartId = null,
    showNames = true,
    onPickPart,
}: {
    parts: DxfPart[];
    /** 被选中的裁片 id（只改描边色 + 淡化其它片） */
    activePartId?: number | null;
    showNames?: boolean;
    /** 点击裁片回调（**唯一的卡内手势**；不传则整张图只画不接事件） */
    onPickPart?: (partId: number) => void;
}) {
    const [view, setView] = useState(IDENTITY);
    const viewBox = useMemo(() => fitBBox(boundsOf(parts)), [parts]);
    const canvasRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef(view);

    useEffect(() => {
        viewRef.current = view;
    }, [view]);

    // 换数据时回到"整图"
    useEffect(() => {
        setView(IDENTITY);
    }, [parts]);

    const zoomBy = (factor: number) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        const width = rect?.width || 1;
        const height = rect?.height || 1;
        setView(zoomAtPoint(viewRef.current, width / 2, height / 2, factor));
    };

    const zoomPct = Math.round(view.z * 100);

    return (
        <div className="biz-dxf-vector" {...V}>
            <div ref={canvasRef} className="biz-dxf-vector-canvas" {...V}>
                <svg
                    viewBox={`${num(viewBox.x)} ${num(viewBox.y)} ${num(viewBox.w)} ${num(viewBox.h)}`}
                    preserveAspectRatio="xMidYMid meet"
                    shapeRendering="geometricPrecision"
                    style={{
                        width: "100%",
                        height: "100%",
                        transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.z})`,
                        transformOrigin: "0 0",
                        // 根节点不接事件（滚轮/拖动归原生画布）；
                        // 子节点用 pointer-events 覆盖回「可点」，只有裁片命中区会被点中
                        pointerEvents: "none",
                    }}
                    {...V}
                >
                    {parts.map((part) => {
                        const isActive = part.id === activePartId;
                        const dimmed = activePartId != null && !isActive;
                        return (
                            <g key={part.id} style={{ opacity: dimmed ? 0.28 : 1 }} {...V}>
                                {/*
                                  命中区：透明粗描边，只负责「被点中」。
                                  这是本项目唯一放开的卡内手势（见文件头「手势纪律」）。
                                  不 stopPropagation —— 从裁片上拖仍然是拖卡片（归原生画布）。
                                */}
                                {onPickPart ? (
                                    <path
                                        d={toPathAttr(part.points)}
                                        fill="none"
                                        stroke="transparent"
                                        strokeWidth={HIT_STROKE_PX}
                                        vectorEffect="non-scaling-stroke"
                                        style={{ pointerEvents: "stroke", cursor: "pointer" }}
                                        onClick={() => onPickPart(part.id)}
                                        {...V}
                                    />
                                ) : null}
                                {/* 可见轮廓（不接事件） */}
                                <path
                                    d={toPathAttr(part.points)}
                                    fill="none"
                                    stroke={isActive ? "var(--accent)" : "var(--ink)"}
                                    strokeWidth={isActive ? ACTIVE_STROKE_PX : STROKE_PX}
                                    vectorEffect="non-scaling-stroke"
                                    strokeLinejoin="round"
                                    strokeLinecap="round"
                                    style={{ pointerEvents: "none" }}
                                    {...V}
                                />
                                {(part.holes || []).map((hole, index) => (
                                    <path
                                        key={index}
                                        d={toPathAttr(hole.points)}
                                        fill="none"
                                        stroke={isActive ? "var(--accent)" : "var(--ink-faint)"}
                                        strokeWidth={STROKE_PX}
                                        vectorEffect="non-scaling-stroke"
                                        strokeLinejoin="round"
                                        strokeLinecap="round"
                                        style={{ pointerEvents: "none" }}
                                        {...V}
                                    />
                                ))}
                            </g>
                        );
                    })}
                    {showNames
                        ? parts.map((part) =>
                              part.pieceName ? (
                                  <text
                                      key={`t-${part.id}`}
                                      x={num(part.bbox.cx)}
                                      y={num(-part.bbox.cy)}
                                      fontSize={num(Math.max(part.bbox.h * 0.16, 4))}
                                      textAnchor="middle"
                                      dominantBaseline="middle"
                                      fill="var(--ink-faint)"
                                      style={{ pointerEvents: "none", userSelect: "none" }}
                                      {...V}
                                  >
                                      {part.pieceName}
                                  </text>
                              ) : null,
                          )
                        : null}
                </svg>
            </div>

            {/* 工具条（按钮不是手势，不抢原生）：− / 百分比 / ＋ / 适配整图 */}
            <div className="biz-dxf-zoom" {...V}>
                <button type="button" title="缩小" onClick={() => zoomBy(1 / 1.25)} {...V}>
                    −
                </button>
                <span {...V}>{zoomPct}%</span>
                <button type="button" title="放大" onClick={() => zoomBy(1.25)} {...V}>
                    ＋
                </button>
                <i {...V} />
                <button type="button" title="适配整图" aria-label="适配整图" onClick={() => setView(IDENTITY)} {...V}>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" width="12" height="12">
                        <path d="M216,48V96a8,8,0,0,1-16,0V64H168a8,8,0,0,1,0-16h40A8,8,0,0,1,216,48ZM88,192H56V160a8,8,0,0,0-16,0v40a8,8,0,0,0,8,8H88a8,8,0,0,0,0-16ZM216,160a8,8,0,0,0-8,8v24H184a8,8,0,0,0,0,16h40a8,8,0,0,0,8-8V168A8,8,0,0,0,216,160ZM88,48H48a8,8,0,0,0-8,8V96a8,8,0,0,0,16,0V64H88a8,8,0,0,0,0-16Z" />
                    </svg>
                </button>
            </div>
        </div>
    );
}
