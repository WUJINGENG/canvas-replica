/**
 * LensWindow.tsx —— 电商放大镜的**放大窗**（用户 2026-11-19 口径：对齐淘宝）
 *
 * ══════════ 与 LensMarquee 的分工 ══════════
 *   · LensMarquee（框）：贴在图片上，可拖动，决定"看哪块"
 *   · LensWindow（窗）：显示框内块的放大 —— **本文件**
 *
 * ══════════ 关键：为什么窗不能用 absolute 挂在卡片里 ══════════
 *   卡片 .asset-card-body 有 overflow:hidden，窗超出边界会被裁一半。
 *   淘宝的窗是浮在图片旁边的，所以这里用 position:fixed 直接挂到视口坐标，
 *   由 JS 根据框在屏幕上的位置算出来 —— 不受任何祖先 overflow 影响。
 *
 * ══════════ 电商画法（canvas drawImage）══════════
 *   源区域 = 框对应的原图区域（normBox × 原图像素）
 *   目标区域 = 整个窗口（LENS 像素）
 *   于是"框里那块"被铺满窗口 = 放大。
 *   倍数体现为窗口尺寸：窗 260 / 框约 65 → 4 倍。
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { V } from "@/shared/scopes";
import { sourceRectOfBox, type NormBox } from "./lensGeometry";

export type LensWindowProps = {
    src: string;
    /** 当前框（归一化，相对整张图）*/
    box: NormBox;
    naturalWidth: number;
    naturalHeight: number;
    /** 窗口边长（像素）*/
    size: number;
    /** 窗口左上角（视口坐标）*/
    screenX: number;
    screenY: number;
    /** 倍数（仅用于显示标注）*/
    zoom: number;
    onClose: () => void;
};

export function LensWindow(props: LensWindowProps) {
    const { src, box, naturalWidth, naturalHeight, size, screenX, screenY, zoom, onClose } = props;
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);

    /* 加载原图（一次）*/
    useEffect(() => {
        if (!src) return;
        setFailed(false);
        setLoaded(false);
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
            imgRef.current = img;
            setLoaded(true);
        };
        img.onerror = () => setFailed(true);
        img.src = src;
        return () => {
            img.onload = null;
            img.onerror = null;
        };
    }, [src]);

    /* 绘制：框内那块 → 铺满窗口 */
    useEffect(() => {
        const canvas = canvasRef.current;
        const img = imgRef.current;
        if (!canvas || !img || !loaded) return;

        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        const px = Math.round(size * dpr);
        if (canvas.width !== px || canvas.height !== px) {
            canvas.width = px;
            canvas.height = px;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const s = sourceRectOfBox({
            box,
            naturalW: naturalWidth || img.naturalWidth,
            naturalH: naturalHeight || img.naturalHeight,
        });

        /* 高清平滑：这是"把文字调清楚"的正规手段 */
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.clearRect(0, 0, px, px);
        try {
            ctx.drawImage(img, s.sx, s.sy, s.sw, s.sh, 0, 0, px, px);
        } catch {
            /* 图未解码完 / 跨域污染：保持空白，不抛错 */
        }
    }, [loaded, box, naturalWidth, naturalHeight, size]);

    /*
     * ★ 2026-11-19 必须用 createPortal 挂到 document.body。
     *
     * 为什么：画布的 .viewport-layer 有 transform: translate + scale。
     *   CSS 规范规定：祖先有 transform 时，后代的 position:fixed **不再相对视口**，
     *   而是相对那个祖先 —— 于是按视口算好的坐标会整块错位（跑出画面）。
     *   这正是「悬停时 win=yes 却看不见、点一下反而出来」的真实原因
     *   （点击改变了卡片层级/位置，窗恰好落进可见区域，是巧合）。
     */
    return createPortal(
        <div
            className="lens-window"
            style={{ left: screenX, top: screenY, width: size, height: size }}
            role="dialog"
            aria-label="文字放大窗"
            onPointerDown={(e) => e.stopPropagation()}
            {...V}
        >
            <canvas {...V} ref={canvasRef} className="lens-window-canvas" style={{ width: size, height: size }} />
            {/* 状态必须可见：不能又变成"静默空白" */}
            {!loaded && !failed ? <span {...V} className="lens-window-hint">加载中…</span> : null}
            {failed ? <span {...V} className="lens-window-hint">图片加载失败</span> : null}
            <span {...V} className="lens-window-zoom">{zoom.toFixed(1)}×</span>
            <button
                type="button"
                className="lens-window-close"
                {...V}
                aria-label="关闭放大窗"
                onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                }}
            >
                ×
            </button>
        </div>,
        document.body,
    );
}
