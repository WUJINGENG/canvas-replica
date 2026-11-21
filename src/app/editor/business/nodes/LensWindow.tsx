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
    /**
     * ★ 2026-11-20 拖动窗：拖完把**新的左上角视口坐标**回调出去。
     *   调用方换算成「方位 + 偏移」持久化（存方位不存坐标，换图/缩放都不跑偏）。
     *   没有这个回调 = 不可拖（只读场景）。
     */
    onMove?: (pos: { x: number; y: number }) => void;
    /**
     * ★ 2026-11-21 缩放：滚轮与 − / ＋ 按钮**共用一个回调**。
     *   参数沿用滚轮口径（deltaY）：正数=缩小、负数=放大。
     *   这样窗自己不需要知道 MIN/MAX/步长 —— 边界只由 lensGeometry.stepZoom 一处定义。
     */
    onZoomStep?: (deltaY: number) => void;
    onClose: () => void;
};

export function LensWindow(props: LensWindowProps) {
    const { src, box, naturalWidth, naturalHeight, size, screenX, screenY, zoom, onMove, onZoomStep, onClose } = props;
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);

    /**
     * ★ 2026-11-20 拖动窗（用户要求"用户可以拖动"）。
     *
     * 拖的是**整个窗**（窗上没有别的手柄，整个表面可拖会让"点内容"变成"拖走"，
     * 所以只认窗的**左上角标签区**——但窗太小放不下标签，实际做法：
     *   按下后移动超过 3px 才算拖动；没超过 = 点击（不影响关闭按钮）。
     * 拖动中用本地 offset 即时跟手，松手才回调 onMove 落库（避免拖一次写几十次）。
     */
    const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
    const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
    const pos = dragPos ?? { x: screenX, y: screenY };

    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!onMove) return;
        /* 关掉按钮上的拖动（点 × 应该是关闭，不是拖走）*/
        if ((e.target as HTMLElement | null)?.closest("button")) return;
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false };
    };
    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        if (!d) return;
        e.stopPropagation();
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return; // 3px 死区：防误拖
        d.moved = true;
        setDragPos({ x: d.ox + dx, y: d.oy + dy });
    };
    const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        const d = dragRef.current;
        dragRef.current = null;
        if (!d?.moved) {
            setDragPos(null);
            return;
        }
        e.stopPropagation();
        const finalPos = dragPos ?? { x: d.ox + (e.clientX - d.sx), y: d.oy + (e.clientY - d.sy) };
        setDragPos(null); // 交回上层算（上层会按方位重新定位）
        onMove?.(finalPos);
    };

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
            style={{ left: pos.x, top: pos.y, width: size, height: size }}
            role="dialog"
            aria-label="文字放大窗"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
                dragRef.current = null;
                setDragPos(null);
            }}
            /**
             * ★ 2026-11-21 滚轮缩放在**窗上**（用户反馈「到现在都不知道怎么交互」）。
             *
             * 原来绑在「框」上：框只有约 130×100px，鼠标很难瞄进去，
             * 而且界面上没有任何提示 —— 等于藏了一个功能。
             * 窗有 260px+，好瞄准；配合下面的 − / + 按钮和文字提示，
             * 三个入口都可见，用户不用猜。
             *
             * stopPropagation 必须有：画布滚轮 = 缩放画布，
             * 不拦住会把整个画布缩掉（而不是放大窗里的文字）。
             */
            onWheel={(e) => {
                e.stopPropagation();
                onZoomStep?.(e.deltaY);
            }}
            {...V}
        >
            <canvas {...V} ref={canvasRef} className="lens-window-canvas" style={{ width: size, height: size }} />
            {/* 状态必须可见：不能又变成"静默空白" */}
            {!loaded && !failed ? <span {...V} className="lens-window-hint">加载中…</span> : null}
            {failed ? <span {...V} className="lens-window-hint">图片加载失败</span> : null}
            {/*
              * ★ 2026-11-21 缩放控件**合成一个胶囊**（用户：「这个 UI 设计是你自己造的轮子吧，很不协调」）。
              *
              * 之前这里有两个东西各说各话：
              *   · 右下角一个 `4.0×` 胶囊（rgba(0,0,0,.5) / 圆角 4 / 字 10px）
              *   · 左下角我又造了一根带白底按钮的深色工具条（.55 / 圆角 6 / 白 16% 方块）
              * 两套语言并存 → 视觉散、像外挂件。
              *
              * 现在只留**一个**胶囊，完全沿用本项目既有的浮层语言
              * （与 .lens-window-close / 原 .lens-window-zoom 同一套：深色 50%、圆角 4、字 10px）。
              * 「滚轮缩放」从可见文字降级成 title —— 提示还在，但不占视觉。
              */}
            <div {...V} className="lens-window-zoom" title="滚轮缩放，或点 − / ＋">
                <button
                    type="button"
                    className="lens-zoom-btn"
                    {...V}
                    aria-label="缩小"
                    onClick={(e) => {
                        e.stopPropagation();
                        onZoomStep?.(1); // deltaY > 0 = 缩小（与滚轮同口径）
                    }}
                    /*
                     * ★ 2026-11-21 改用 **SVG 图标**而不是文字字符（用户：「连基本图标与图标居中对齐都没有」）。
                     *
                     * 原来用文字 `−`（U+2212 数学减号）和 `＋`（U+FF0B **全角**加号）：
                     *   · 全角加号宽度 ≠ 半角减号 → 两个按钮字形一大一小
                     *   · 文字靠 baseline 排，18px 方框里必然偏上或偏下
                     * 本项目所有小图标按钮都用 16px SVG（见 .contour-icon-btn svg），
                     * 这里跟随同一惯例：横线 = 一条 rect，加号 = 两条 rect，天然几何居中。
                     */
                    dangerouslySetInnerHTML={{
                        __html:
                            '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7.25" width="10" height="1.5" rx="0.75" fill="currentColor"/></svg>',
                    }}
                />
                <span {...V} className="lens-zoom-value">{zoom.toFixed(1)}×</span>
                <button
                    type="button"
                    className="lens-zoom-btn"
                    {...V}
                    aria-label="放大"
                    onClick={(e) => {
                        e.stopPropagation();
                        onZoomStep?.(-1); // deltaY < 0 = 放大（与滚轮同口径）
                    }}
                    dangerouslySetInnerHTML={{
                        __html:
                            '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7.25" width="10" height="1.5" rx="0.75" fill="currentColor"/><rect x="7.25" y="3" width="1.5" height="10" rx="0.75" fill="currentColor"/></svg>',
                    }}
                />
            </div>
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
