/**
 * ContourPreview.tsx —— 轮廓预览（**当前帧**：底图 + 轮廓 + 选中那条的「外接矩形」）
 *
 * 【为什么只画当前帧】（用户 2026-11-08：多图之间用分段控件"跳转"看）
 *   上下同时铺多张图，360 宽卡里每张只剩邮票大；改成一次一帧 + 上方分段控件切换。
 *   数据上仍是多帧全收（铁律一），切换只是**视图选择**，不影响任何几何/绑定。
 *
 * 【外接矩形照源项目 contour-canvas.tsx L447-486】
 *   条件：有 rect 且不是钢笔工具（本卡没有钢笔，所以恒成立）
 *   虚线 setLineDash([baseW*3, baseW*3])、线宽 max(1, baseW*0.8)、颜色 oklch(.54 .01 70 / 0.5)
 *   中心实心点 r=max(1.5, baseW)、文字「外接矩形」oklch(.42 .012 60 / 0.7) / bold max(12, baseW*4)px
 *   文字位置：远离画布中线（cy > H/2 就往上偏 20，否则往下 20）
 *   baseW = max(2, 图像宽/500)（源项目 contourBaseWidth）
 */
import { useEffect, useRef, useState } from "react";

import { attachmentPreviewUrl } from "../upload";
import type { ContourData } from "./algo/contourPipeline";
import {
    BOUNDING_BOX_LINE,
    BOUNDING_BOX_STYLE,
    CONTOUR_DEFAULT_STROKE,
    contourBaseWidth,
    contourBoundingBox,
    contourFill,
    contourPathD,
    contourStroke,
    contourStrokeWidth,
    contourVisible,
} from "./render";

/** 一帧要画的东西（卡片从 business.contour.frames 直接映射过来） */
export type ContourPreviewFrame = {
    id: string;
    /** 底图附件路径；空 = 这一帧还没图 */
    imagePath?: string;
    imageMimeType?: string;
    /** 底图原始像素尺寸（这一帧的轮廓点就是这套坐标） */
    imageWidth: number;
    imageHeight: number;
    contours: readonly Partial<ContourData>[];
    /** 这一帧的提示文案（加载失败/没提到轮廓时显示） */
    note?: string;
};

export function ContourPreview({
    frames,
    activeFrameId,
    activeId,
    onSelect,
    onPickPoint,
    emptyText,
    className,
    frameHeight = 170,
}: {
    frames: readonly ContourPreviewFrame[];
    /** 当前显示哪一帧（多图时由分段控件决定；为空则第一帧） */
    activeFrameId?: string | null;
    activeId?: string | null;
    /** 点一条轮廓 → 上报 id */
    onSelect?: (id: string) => void;
    /** 点画布任意位置 → 上报**哪一帧 + 该帧底图像素坐标**（手动拉直用） */
    onPickPoint?: (frameId: string, point: { x: number; y: number }) => void;
    /** 一帧都没有时的说明（"为什么没有底图"只有卡片知道） */
    emptyText?: string;
    className?: string;
    /** 帧高度（屏幕像素） */
    frameHeight?: number;
}) {
    const frame = frames.find((f) => f.id === activeFrameId) ?? frames[0] ?? null;
    if (!frame) {
        return (
            <div className={`contour-preview${className ? ` ${className}` : ""}`}>
                <div className="contour-preview-empty">{emptyText ?? "还没有底图 · 从模板图片或核对表连线过来"}</div>
            </div>
        );
    }
    return (
        <div className={`contour-preview-frames${className ? ` ${className}` : ""}`}>
            <FrameView
                frame={frame}
                activeId={activeId}
                onSelect={onSelect}
                onPickPoint={onPickPoint}
                emptyText={emptyText}
                height={frameHeight}
            />
        </div>
    );
}

/** 单帧：自己的底图（带 Bearer 取字节 + revoke）+ 自己的轮廓 + 选中那条的外接矩形 */
function FrameView({
    frame,
    activeId,
    onSelect,
    onPickPoint,
    emptyText,
    height,
}: {
    frame: ContourPreviewFrame;
    activeId?: string | null;
    onSelect?: (id: string) => void;
    onPickPoint?: (frameId: string, point: { x: number; y: number }) => void;
    emptyText?: string;
    height: number;
}) {
    const [src, setSrc] = useState("");
    const [failed, setFailed] = useState(false);
    const urlRef = useRef("");

    /** 取底图：走 attachmentPreviewUrl（带 Bearer 取字节），旧 URL 必须 revoke */
    useEffect(() => {
        let alive = true;
        const prev = urlRef.current;
        urlRef.current = "";
        setSrc("");
        setFailed(false);
        if (!frame.imagePath) {
            if (prev) URL.revokeObjectURL(prev);
            return () => {
                alive = false;
            };
        }
        attachmentPreviewUrl(frame.imagePath, frame.imageMimeType || "image/png")
            .then((url) => {
                if (!alive) {
                    URL.revokeObjectURL(url);
                    return;
                }
                urlRef.current = url;
                setSrc(url);
            })
            .catch(() => {
                if (alive) setFailed(true);
            });
        return () => {
            alive = false;
            if (urlRef.current) {
                URL.revokeObjectURL(urlRef.current);
                urlRef.current = "";
            }
        };
    }, [frame.imagePath, frame.imageMimeType]);

    const W = Number(frame.imageWidth) || 0;
    const H = Number(frame.imageHeight) || 0;
    const hasGeometry = W > 0 && H > 0;

    /** 选中那条的外接矩形（源项目：有 rect 才画） */
    const activeContour = (frame.contours || []).find((c) => String((c as { id?: unknown }).id ?? "") === activeId) ?? null;
    const bbox = activeContour ? contourBoundingBox(activeContour, H) : null;
    const baseW = contourBaseWidth(W);

    return (
        <div className="contour-preview-frame single" style={{ height }}>
            {!hasGeometry ? (
                <div className="contour-preview-empty">
                    {frame.note ?? emptyText ?? (frame.imagePath ? "等待提取…" : "这一帧还没有底图")}
                </div>
            ) : (
                <svg
                    className="contour-preview-svg"
                    viewBox={`0 0 ${W} ${H}`}
                    preserveAspectRatio="xMidYMid meet"
                    role="img"
                    style={onPickPoint ? { cursor: "crosshair" } : undefined}
                    onPointerDown={
                        onPickPoint
                            ? (event) => {
                                  const svg = event.currentTarget;
                                  const ctm = svg.getScreenCTM();
                                  if (!ctm) return;
                                  const pt = svg.createSVGPoint();
                                  pt.x = event.clientX;
                                  pt.y = event.clientY;
                                  const p = pt.matrixTransform(ctm.inverse());
                                  onPickPoint(frame.id, { x: p.x, y: p.y });
                              }
                            : undefined
                    }
                >
                    {src ? <image href={src} x={0} y={0} width={W} height={H} style={{ pointerEvents: "none" }} /> : null}
                    {failed ? (
                        <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={Math.max(10, W / 40)} fill="#999">
                            底图加载失败
                        </text>
                    ) : null}

                    {/* 轮廓（先画，矩形压在它上面 —— 源项目里矩形是最后画的） */}
                    {(frame.contours || []).map((contour) => {
                        const id = String((contour as { id?: unknown }).id ?? "");
                        if (!id) return null;
                        if (!contourVisible(contour)) return null;
                        const selected = !!activeId && activeId === id;
                        return (
                            <path
                                key={id}
                                d={contourPathD(contour)}
                                fill={contourFill(contour, selected)}
                                fillRule="evenodd"
                                /**
                                 * 线宽 = 图像单位（与矩形同一基准：baseW×0.75，比矩形略细）。
                                 * **不能再用 non-scaling-stroke** —— 那会把线宽当屏幕像素，
                                 * 与外接矩形（图像单位）的粗细比例就脱节了。
                                 */
                                strokeWidth={contourStrokeWidth(contour, selected, W)}
                                strokeLinejoin="round"
                                /**
                                 * 描边走 style 而不是属性：**SVG 的 stroke 属性不支持 var()**，
                                 * 而默认色是指令牌 CONTOUR_DEFAULT_STROKE（var(--accent)）。
                                 * 用户 2026-11-08：「初始状态，颜色对齐我们令牌」
                                 * `all` 让整个填充区域可命中（fill="none" 时否则只有 1px 描边能点中）
                                 */
                                style={{
                                    stroke: contourStroke(contour) || CONTOUR_DEFAULT_STROKE,
                                    pointerEvents: onSelect ? "all" : "none",
                                    cursor: onSelect ? "pointer" : "default",
                                }}
                                onPointerDown={
                                    onSelect
                                        ? (e) => {
                                              e.stopPropagation();
                                              onSelect(id);
                                          }
                                        : undefined
                                }
                            />
                        );
                    })}

                    {/* 外接矩形（虚线框 + 中心点 + 文字），尺寸单位与底图一致 → 随缩放同比 */}
                    {bbox ? (
                        <g style={{ pointerEvents: "none" }}>
                            <polygon
                                points={bbox.corners.map((p) => `${p.x},${p.y}`).join(" ")}
                                fill="none"
                                stroke={BOUNDING_BOX_STYLE.color}
                                /**
                                 * 线宽 = **轮廓线同一个函数**（用户：「一样粗细」）。
                                 * 传给它的 selected=true → 与"选中那条轮廓"完全同宽。
                                 * 配 vectorEffect：屏幕像素，缩放时不被放大成粗带。
                                 */
                                /* 源项目原样（用户：「外框矩形之前那个不变」）：图像单位线宽 + 虚线 */
                                strokeWidth={Math.max(1, baseW * BOUNDING_BOX_LINE.widthFactor)}
                                strokeLinejoin="round"
                                /**
                                 * 实线（用户裁定）。BOUNDING_BOX_LINE.dashed=false 作单一依据 ——
                                 * 以后要改回虚线只改常量，不散落在这里。
                                 */
                                strokeDasharray={BOUNDING_BOX_LINE.dashed ? `${baseW * 3} ${baseW * 3}` : undefined}
                            />
                            <circle cx={bbox.cx} cy={bbox.cy} r={Math.max(1.5, baseW)} fill={BOUNDING_BOX_STYLE.color} />
                            <text
                                x={bbox.cx}
                                y={bbox.textY}
                                textAnchor="middle"
                                fontSize={Math.max(12, baseW * 4)}
                                fontWeight="bold"
                                fill={BOUNDING_BOX_STYLE.textColor}
                            >
                                {BOUNDING_BOX_STYLE.text}
                            </text>
                        </g>
                    ) : null}
                </svg>
            )}
        </div>
    );
}