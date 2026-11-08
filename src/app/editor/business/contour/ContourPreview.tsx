/**
 * ContourPreview.tsx —— 轮廓预览（底图 + 轮廓），卡片与全屏共用同一份。
 *
 * 【只读 / 可交互的分界线】
 *   本组件只做"看"和"点选一条轮廓"（卡片态要能点选，用户才能判断某条提得对不对）。
 *   几何编辑（拉直拾边、拖锚点）是第 7 步全屏编辑器的事，不在这里。
 *
 * 【为什么卡片和全屏共用一个组件】
 *   两处各写一个"画底图 + 画轮廓"必然逐渐漂移（一处改了填充规则另一处忘改）。
 *   尺寸差异由父级容器决定，组件本身只负责按 viewBox 缩放。
 */
import { useEffect, useRef, useState } from "react";

import { attachmentPreviewUrl } from "../upload";
import type { ContourData } from "./algo/contourPipeline";
import { contourFill, contourPathD, contourStroke, contourStrokeWidth, contourVisible } from "./render";

/** 无轮廓时的兜底描边色（取调色板首色，与 algo 的 CONTOUR_COLORS[0] 同值） */
const FALLBACK_STROKE = "#3b82f6";

export function ContourPreview({
    imagePath,
    imageMimeType,
    imageWidth,
    imageHeight,
    contours,
    activeId,
    onSelect,
    onPickPoint,
    emptyText,
    className,
}: {
    /** 底图附件路径（beanstalk 口径：后端附件相对路径）；空 = 没有底图 */
    imagePath?: string;
    imageMimeType?: string;
    /** 底图原始像素尺寸（轮廓点就是这套坐标） */
    imageWidth: number;
    imageHeight: number;
    contours: readonly Partial<ContourData>[];
    /** 当前选中轮廓 id */
    activeId?: string | null;
    /** 点一条轮廓 → 上报 id（不传则纯只读，点击穿透给父级） */
    onSelect?: (id: string) => void;
    /**
     * 点画布任意位置 → 上报**底图像素坐标**（手动拉直用：点在边附近就转正那条边）。
     *
     * 为什么由预览负责换算：屏幕→图像 的变换只有 SVG 自己知道（viewBox + 缩放），
     * 让父级自己算等于把同一套换算抄第二遍（还会随 preserveAspectRatio 变形算错）。
     * 用 `getScreenCTM().inverse()` 做，浏览器给的矩阵就是绘制用的那个。
     */
    onPickPoint?: (point: { x: number; y: number }) => void;
    /**
     * 没有底图时显示什么。
     * 由卡片给：因为"为什么没有底图"只有卡片知道（没连线 / 连了线但上游没图），
     * 预览组件自己分不清这两种，硬编一句话就会像现在这样误导用户。
     */
    emptyText?: string;
    className?: string;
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
        if (!imagePath) {
            if (prev) URL.revokeObjectURL(prev);
            return () => { alive = false; };
        }
        attachmentPreviewUrl(imagePath, imageMimeType || "image/png")
            .then((url) => {
                if (!alive) { URL.revokeObjectURL(url); return; }
                urlRef.current = url;
                setSrc(url);
            })
            .catch(() => { if (alive) setFailed(true); });
        return () => {
            alive = false;
            if (urlRef.current) {
                URL.revokeObjectURL(urlRef.current);
                urlRef.current = "";
            }
        };
    }, [imagePath, imageMimeType]);

    const W = Number(imageWidth) || 0;
    const H = Number(imageHeight) || 0;
    const hasGeometry = W > 0 && H > 0;
    const ids = (contours || []).map((c) => String((c as { id?: unknown }).id ?? ""));

    return (
        <div className={`contour-preview${className ? ` ${className}` : ""}`}>
            {!hasGeometry ? (
                // 没有底图尺寸 = 还没提取过（或没连底图）→ 不画半张图，给一句说明
                <div className="contour-preview-empty">
                    {emptyText ?? (imagePath ? "等待提取…" : "还没有底图 · 从模板图片或核对表连线过来")}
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
                                  onPickPoint({ x: p.x, y: p.y });
                              }
                            : undefined
                    }
                >
                    {src ? (
                        <image href={src} x={0} y={0} width={W} height={H} style={{ pointerEvents: "none" }} />
                    ) : null}
                    {failed ? (
                        <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={Math.max(10, W / 40)} fill="#999">
                            底图加载失败
                        </text>
                    ) : null}
                    {(contours || []).map((contour, i) => {
                        const id = ids[i];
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
                                 * ★ 用 `all` 而不是默认值：未选中的轮廓 `fill="none"`（不填充），
                                 *   默认命中测试只认"画出来的部分"，于是只有那条 1px 描边能点中，
                                 *   用户点在形状内部毫无反应（实测踩到：点第二条形状中心，选中没切过去）。
                                 *   `pointer-events: all` 让**整个填充区域**都可命中，与源项目
                                 *   contour-canvas 里"点在轮廓内部就算选中"的手感一致。
                                 */
                                style={{ pointerEvents: onSelect ? "all" : "none", cursor: onSelect ? "pointer" : "default" }}
                                onPointerDown={onSelect ? (e) => { e.stopPropagation(); onSelect(id); } : undefined}
                            />
                        );
                    })}
                </svg>
            )}
        </div>
    );
}