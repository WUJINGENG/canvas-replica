/**
 * ContourPreview.tsx —— 轮廓预览（多帧：上游几张图就画几张），卡片与全屏共用同一份。
 *
 * 【为什么要多帧】（契约层铁律二：数据自带归属身份）
 *   轮廓点是"某一张图的像素坐标"，不同图尺寸不同。所以预览也必须是"一帧一块"，
 *   每块用自己的 viewBox 画自己的底图和自己的轮廓 —— 混在一个 viewBox 里必然错位。
 *
 * 【只读 / 可交互的分界线】
 *   本组件只做"看"和"点选一条轮廓"。几何编辑（拖锚点等）是后续全屏编辑器的事。
 *
 * 【为什么卡片和全屏共用一个组件】
 *   两处各写一个"画底图 + 画轮廓"必然逐渐漂移。尺寸差异由父级容器决定，
 *   组件只负责按 viewBox 缩放。
 */
import { useEffect, useRef, useState } from "react";

import { attachmentPreviewUrl } from "../upload";
import type { ContourData } from "./algo/contourPipeline";
import { contourFill, contourPathD, contourStroke, contourStrokeWidth, contourVisible } from "./render";

/** 无轮廓时的兜底描边色（取调色板首色，与 algo 的 CONTOUR_COLORS[0] 同值） */
const FALLBACK_STROKE = "#3b82f6";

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
    /** 这一帧的状态文案（加载失败/没提到轮廓时显示） */
    note?: string;
};

export function ContourPreview({
    frames,
    activeId,
    onSelect,
    onPickPoint,
    emptyText,
    className,
    frameHeight = 170,
}: {
    frames: readonly ContourPreviewFrame[];
    activeId?: string | null;
    /** 点一条轮廓 → 上报 id（不传则纯只读，点击穿透给父级） */
    onSelect?: (id: string) => void;
    /**
     * 点画布任意位置 → 上报**哪一帧 + 该帧底图像素坐标**（手动拉直用）。
     * 为什么带 frameId：多图时"这条边属于哪张图"必须明确，否则会拿错帧的轮廓。
     */
    onPickPoint?: (frameId: string, point: { x: number; y: number }) => void;
    /** 一帧都没有时的说明（"为什么没有底图"只有卡片知道） */
    emptyText?: string;
    className?: string;
    /** 单帧高度（屏幕像素） */
    frameHeight?: number;
}) {
    const list = [...frames];
    if (!list.length) {
        return (
            <div className={`contour-preview${className ? ` ${className}` : ""}`}>
                <div className="contour-preview-empty">{emptyText ?? "还没有底图 · 从模板图片或核对表连线过来"}</div>
            </div>
        );
    }
    return (
        <div className={`contour-preview-frames${className ? ` ${className}` : ""}`}>
            {list.map((frame) => (
                <ContourFrameView
                    key={frame.id}
                    frame={frame}
                    activeId={activeId}
                    onSelect={onSelect}
                    onPickPoint={onPickPoint}
                    emptyText={emptyText}
                    height={frameHeight}
                    single={list.length === 1}
                />
            ))}
        </div>
    );
}

/** 单帧：自己的底图（带 Bearer 取字节 + revoke）+ 自己的轮廓 */
function ContourFrameView({
    frame,
    activeId,
    onSelect,
    onPickPoint,
    emptyText,
    height,
    single,
}: {
    frame: ContourPreviewFrame;
    activeId?: string | null;
    onSelect?: (id: string) => void;
    onPickPoint?: (frameId: string, point: { x: number; y: number }) => void;
    emptyText?: string;
    height: number;
    single: boolean;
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

    return (
        <div
            className={`contour-preview-frame${single ? " single" : ""}`}
            style={{ height }}
        >
            {!hasGeometry ? (
                // 没有底图尺寸 = 还没提取过（或没连底图）→ 不画半张图，给一句说明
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
                                stroke={contourStroke(contour, FALLBACK_STROKE)}
                                strokeWidth={contourStrokeWidth(contour, selected)}
                                strokeLinejoin="round"
                                vectorEffect="non-scaling-stroke"
                                /**
                                 * ★ 用 `all` 而不是默认值：未选中的轮廓 fill="none"，
                                 *   默认命中测试只认"画出来的部分"，于是只有那 1px 描边能点中，
                                 *   用户点形状内部毫无反应（实测踩到）。`all` 让整个填充区域可命中。
                                 */
                                style={{ pointerEvents: onSelect ? "all" : "none", cursor: onSelect ? "pointer" : "default" }}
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
                </svg>
            )}
        </div>
    );
}