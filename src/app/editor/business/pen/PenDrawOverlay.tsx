/**
 * PenDrawOverlay.tsx —— 钢笔全屏绘制面板（层 L9 的容器）
 *
 * 【为什么需要它】第一版把绘制面放在卡片预览里（170px 高），用户实测"体验很差"；
 *   改成全屏面板（用户选的方案 B）。
 *
 * 【★2026-11-13 第二版修正：两个结构问题】
 *   ① **叠在一起**：上一版 portal 到 `.stage` 且完全靠 CSS 类定位。
 *      一旦那份 CSS 没生效/没重载，浮层就退化成普通块 → 头部（形状按钮/提示/完成）
 *      全部流式堆在顶部，压住应用顶栏（用户截图就是这样）。
 *      修法：**关键布局改成内联样式**（position/inset/zIndex/背景），并 portal 到 `document.body`，
 *      不依赖任何外部 CSS 也能正确铺满；装饰样式仍留在 pen-draw.css。
 *   ② **不能缩放/平移**：用户要求"全屏可以放大缩小移动，像排版卡那样"。
 *      修法：面板自带相机（wheel 缩放 / 中键或空格拖拽平移），
 *      把 viewBox 通过 `view` 传进 ContourPreview。
 *      ★坐标换算不用改：屏幕→图像像素走 getScreenCTM()，CTM 会自动吸收 viewBox 变化。
 */
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { V } from "@/shared/scopes";
import { ContourPreview, type ContourPreviewFrame } from "../contour/ContourPreview";
import type { PenController } from "./usePenTool";
import { SHAPE_OPTIONS } from "./shapeAnchors";
import { PEN_NIB_PATH } from "@/shared/penIcon";
import { penShapeIconSvg } from "@/shared/penShapeIcons";

type Props = {
    open: boolean;
    frames: readonly ContourPreviewFrame[];
    activeFrameId: string | null;
    pen: PenController;
    note?: string;
    onClose: () => void;
};

/** 缩放范围（相对"整图铺满"的倍数）*/
const ZOOM_MIN = 1 / 8;
const ZOOM_MAX = 20;
/** 滚轮灵敏度 */
const WHEEL_RATE = 0.0015;

/**
 * 相机：`scale` = 1 个屏幕像素对应多少**图像单位**；`cx/cy` = 视口中心（图像坐标）。
 *
 * ★为什么用"中心 + 比例"而不是直接存 viewBox：
 *   缩放要"围绕鼠标位置"，中心表示法算起来最直接（见 zoomAt）。
 */
type Camera = { cx: number; cy: number; scale: number };

export function PenDrawOverlay({ open, frames, activeFrameId, pen, note, onClose }: Props) {
    /* 形状弹出菜单（源码 shapeMenuOpen）。hook 必须在下面的 early return 之前 */
    const [shapeMenuOpen, setShapeMenuOpen] = useState(false);

    /** 画布容器实测尺寸（相机要按它换算）*/
    const bodyRef = useRef<HTMLDivElement | null>(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [camera, setCamera] = useState<Camera>({ cx: 0, cy: 0, scale: 1 });
    /** 是否已经按"整图铺满"初始化过（切帧/首次打开时重算）*/
    const fittedRef = useRef(false);
    /** 平移拖拽状态 */
    const panRef = useRef<{ x: number; y: number } | null>(null);
    /** 空格键状态（平移修饰键）—— 必须在 onPointerDown 之前声明 */
    const spaceHeldRef = useRef(false);

    const frame = frames.find((f) => f.id === activeFrameId) ?? frames[0] ?? null;
    const W = Number(frame?.imageWidth) || 0;
    const H = Number(frame?.imageHeight) || 0;

    /** 量容器尺寸（布局变化要重测，否则相机算错）*/
    useEffect(() => {
        if (!open) return;
        const el = bodyRef.current;
        if (!el) return;
        const measure = () => {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
        };
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [open]);

    /** 首次拿到尺寸/图尺寸 → 整图铺满（fit） */
    useEffect(() => {
        if (!open || fittedRef.current) return;
        if (!size.w || !size.h || !W || !H) return;
        const scale = Math.max(W / size.w, H / size.h);
        setCamera({ cx: W / 2, cy: H / 2, scale });
        fittedRef.current = true;
    }, [open, size.w, size.h, W, H]);

    /** 关闭时复位，下次打开重新 fit */
    useEffect(() => {
        if (!open) {
            fittedRef.current = false;
            setShapeMenuOpen(false);
        }
    }, [open]);

    /** 滚轮缩放：以鼠标位置为中心 */
    const onWheel = useCallback(
        (e: ReactWheelEvent) => {
            if (!open || !size.w || !size.h) return;
            e.preventDefault();
            const el = bodyRef.current;
            if (!el) return;
            const r = el.getBoundingClientRect();
            const px = e.clientX - r.left - r.width / 2;
            const py = e.clientY - r.top - r.height / 2;
            setCamera((c) => {
                const fit = W && H ? Math.max(W / Math.max(r.width, 1), H / Math.max(r.height, 1)) : c.scale;
                const next = Math.min(fit * ZOOM_MAX, Math.max(fit * ZOOM_MIN, c.scale * Math.exp(e.deltaY * WHEEL_RATE)));
                /* 让鼠标下的那个图像点保持不动 */
                const ix = c.cx + px * c.scale;
                const iy = c.cy + py * c.scale;
                return { cx: ix - px * next, cy: iy - py * next, scale: next };
            });
        },
        [open, size.w, size.h, W, H],
    );

    /**
     * 中键 / 空格按住 → 平移（左键留给绘制）。
     * ★挂在 capture 阶段并 stopPropagation：否则子层（ContourPreview 的 SVG）先收到按下，
     *   空格+左键会在平移的同时落一个锚点。
     */
    /* panning 用 state：光靠 ref 不会触发重渲染，抓手指针就不会变 */
    const [panning, setPanning] = useState(false);
    const onPointerDown = (e: ReactPointerEvent) => {
        /* 只有中键，或"按住空格 + 左键"才平移；单纯左键一律交给钢笔/形状 */
        const isPan = e.button === 1 || (e.button === 0 && spaceHeldRef.current);
        if (!isPan) return;
        e.preventDefault();
        e.stopPropagation();
        panRef.current = { x: e.clientX, y: e.clientY };
        setPanning(true);
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: ReactPointerEvent) => {
        const start = panRef.current;
        if (!start) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        panRef.current = { x: e.clientX, y: e.clientY };
        setCamera((c) => ({ ...c, cx: c.cx - dx * c.scale, cy: c.cy - dy * c.scale }));
    };
    const onPointerUp = () => {
        panRef.current = null;
        setPanning(false);
    };

    /**
     * ★键盘归面板所有（GB-15，2026-11-26）。
     *
     * 面板打开期间，画布层的全局快捷键（useViewportInteraction：Delete 删卡、Ctrl+Z 画布撤销、
     * 空格切抓手、F 全览…）**一律不生效**：在 window 的 capture 阶段 stopPropagation，
     * 画布那层（window 冒泡阶段）就收不到。原先只拦了 Esc/Enter，结果：
     *   · Backspace/Delete 把整张轮廓卡删了（钢笔要求这张卡处于选中）
     *   · Ctrl+Z 撤的是画布历史而不是刚放的点
     *   · 空格让画布切成抓手 → penActive 变 false → 面板直接消失
     * 现在：空格只给本面板平移用；其余键交给 pen.onKey（映射规则在 draft.keyToPenEvent）。
     * 输入框里打字不拦（面板里目前只有对勾，没有文本框；留着这条是为了以后加输入时不误伤）。
     */
    const penRef = useRef(pen);
    penRef.current = pen;
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    useEffect(() => {
        if (!open) return;
        const isTyping = (t: EventTarget | null) =>
            !!(t as Element | null)?.closest?.('textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="button"])');
        const modsOf = (e: KeyboardEvent) => ({
            shift: e.shiftKey,
            alt: e.altKey,
            mod: e.ctrlKey || e.metaKey,
            space: spaceHeldRef.current,
        });
        const MODIFIER_KEYS = new Set(["Shift", "Alt", "Control", "Meta"]);
        const onKeyDown = (e: KeyboardEvent) => {
            if (isTyping(e.target)) return;
            e.stopPropagation();
            const p = penRef.current;
            if (e.code === "Space") {
                e.preventDefault();
                if (!spaceHeldRef.current) {
                    spaceHeldRef.current = true;
                    p.onModsChange(modsOf(e));
                }
                return;
            }
            if (MODIFIER_KEYS.has(e.key)) {
                if (e.key === "Alt") e.preventDefault(); /* Windows 上 Alt 会把焦点抢到菜单栏 */
                p.onModsChange(modsOf(e));
                return;
            }
            const mod = e.ctrlKey || e.metaKey;
            /* M = 编辑锚点、P = 绘制（用户 2026-11-26 定 M）*/
            if (!mod && !e.altKey && (e.key === "m" || e.key === "M")) {
                e.preventDefault();
                p.setMode("edit");
                return;
            }
            if (!mod && !e.altKey && (e.key === "p" || e.key === "P")) {
                e.preventDefault();
                p.setMode("draw");
                return;
            }
            const r = p.onKey({ key: e.key, shift: e.shiftKey, mod });
            if (r.handled) e.preventDefault();
            if (r.idleEsc) onCloseRef.current();
        };
        const onKeyUp = (e: KeyboardEvent) => {
            if (isTyping(e.target)) return;
            e.stopPropagation();
            if (e.code === "Space") spaceHeldRef.current = false;
            if (e.code === "Space" || MODIFIER_KEYS.has(e.key)) penRef.current.onModsChange(modsOf(e));
        };
        /* 切走窗口时按键状态会丢（收不到 keyup）→ 全部复位，避免"空格卡住" */
        const onBlur = () => {
            spaceHeldRef.current = false;
            penRef.current.onModsChange({ shift: false, alt: false, mod: false, space: false });
        };
        window.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("keyup", onKeyUp, true);
        window.addEventListener("blur", onBlur);
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            window.removeEventListener("keyup", onKeyUp, true);
            window.removeEventListener("blur", onBlur);
        };
    }, [open]);

    if (!open) return null;

    /* 当前形状的图标/名称（按钮上显示的就是它 —— 源码 FtComponent L141258-141269）*/
    const shapeOption = SHAPE_OPTIONS.find((o) => o.type === pen.shapeType) ?? null;
    const currentShapeLabel = shapeOption ? `${shapeOption.label}：拖动绘制` : "钢笔：点击加锚点";
    const currentShapeIcon = shapeOption
        ? penShapeIconSvg(shapeOption.type)
        : `<svg viewBox="0 0 256 256" fill="currentColor"><path d="${PEN_NIB_PATH}"/></svg>`;

    /* 相机 → viewBox（按容器宽高比算，避免 meet 留黑边导致平移/缩放比例失真）*/
    const view =
        size.w > 0 && size.h > 0
            ? {
                  w: size.w * camera.scale,
                  h: size.h * camera.scale,
                  x: camera.cx - (size.w * camera.scale) / 2,
                  y: camera.cy - (size.h * camera.scale) / 2,
              }
            : null;

    /**
     * ★关键布局用内联样式：不依赖 pen-draw.css 也能正确铺满。
     *   上一版全靠 CSS 类 → 样式没生效时浮层退化成普通块、压住顶栏（用户截图）。
     *   portal 到 document.body：画布在 .camera-layer 的 transform 里，
     *   就地渲染会被画布缩放带歪（position:fixed 也救不了，祖先有 transform 时其包含块会变）。
     */
    return createPortal(
        <div
            className="pen-draw-overlay"
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 4000,
                display: "flex",
                flexDirection: "column",
                gap: 10,
                padding: 16,
                boxSizing: "border-box",
                background: "rgba(12, 14, 18, 0.62)",
                backdropFilter: "blur(4px)",
                color: "inherit",
            }}
            {...V}
        >
            {/* ── 顶部条 ── */}
            <div
                className="pen-draw-head"
                style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 12px",
                    borderRadius: 10,
                    background: "var(--canvas-composer-surface, #fff)",
                    border: "1px solid var(--line, rgba(0,0,0,.12))",
                    boxShadow: "var(--shadow-sm, 0 2px 8px rgba(0,0,0,.12))",
                    color: "var(--ink, #222)",
                    flex: "none",
                }}
                {...V}
            >
                <strong style={{ fontSize: 13 }} {...V}>
                    {pen.mode === "edit" ? "编辑锚点" : "钢笔绘制"}
                </strong>
                {note ? <small style={{ fontSize: 12, opacity: 0.65 }} {...V}>{note}</small> : null}

                {/* 绘制 / 编辑锚点（P / M）：钢笔画的与自动提取的轮廓都能编辑（用户 2026-11-26）*/}
                <div style={{ display: "flex", border: "1px solid var(--line, rgba(0,0,0,.15))", borderRadius: 8, overflow: "hidden", flex: "none" }} {...V}>
                    {(
                        [
                            ["draw", "绘制", "钢笔绘制（P）"],
                            ["edit", "编辑锚点", "编辑已有轮廓的锚点（M）"],
                        ] as const
                    ).map(([mode, label, title]) => (
                        <button
                            key={mode}
                            type="button"
                            title={title}
                            onClick={() => pen.setMode(mode)}
                            style={{
                                padding: "5px 10px",
                                border: "none",
                                background: pen.mode === mode ? "var(--accent, #3b82f6)" : "transparent",
                                color: pen.mode === mode ? "var(--on-accent, #fff)" : "inherit",
                                fontSize: 12,
                                cursor: "pointer",
                            }}
                            {...V}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {/* 形状选择器：一个按钮显示当前形状图标 + 右下角角标 → 弹出菜单（照研森） */}
                <div className="pen-draw-shape" style={{ position: "relative", display: "flex" }} {...V}>
                    <button
                        type="button"
                        className={pen.shapeType ? "on" : ""}
                        onClick={() => setShapeMenuOpen((v) => !v)}
                        title={currentShapeLabel}
                        style={{
                            width: 32,
                            height: 32,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 8,
                            border: `1px solid ${pen.shapeType ? "var(--accent, #3b82f6)" : "var(--line, rgba(0,0,0,.15))"}`,
                            background: "transparent",
                            color: pen.shapeType ? "var(--accent, #3b82f6)" : "currentColor",
                            cursor: "pointer",
                            padding: 0,
                        }}
                        {...V}
                    >
                        <span
                            style={{ width: 18, height: 18, display: "block" }}
                            dangerouslySetInnerHTML={{ __html: currentShapeIcon }}
                            {...V}
                        />
                    </button>
                    <button
                        type="button"
                        className="pen-draw-caret"
                        onClick={() => setShapeMenuOpen((v) => !v)}
                        title="形状"
                        style={{
                            position: "absolute",
                            right: -3,
                            bottom: -3,
                            width: 13,
                            height: 13,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 4,
                            border: "1px solid var(--line, rgba(0,0,0,.15))",
                            background: "var(--canvas-composer-surface, #fff)",
                            cursor: "pointer",
                            padding: 0,
                        }}
                        {...V}
                    >
                        <svg viewBox="0 0 256 256" width="8" height="8" fill="currentColor" aria-hidden="true">
                            <path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,160H40V56H216V200Z" />
                        </svg>
                    </button>
                    {shapeMenuOpen ? (
                        <div
                            className="pen-shape-menu"
                            style={{
                                position: "absolute",
                                top: "100%",
                                left: 0,
                                marginTop: 6,
                                zIndex: 30,
                                minWidth: 132,
                                padding: 4,
                                display: "flex",
                                flexDirection: "column",
                                gap: 2,
                                borderRadius: 10,
                                border: "1px solid var(--line, rgba(0,0,0,.12))",
                                background: "var(--canvas-composer-surface, #fff)",
                                boxShadow: "var(--shadow-lg, 0 8px 24px rgba(0,0,0,.18))",
                            }}
                            {...V}
                        >
                            <button
                                type="button"
                                className={pen.shapeType === null ? "on" : ""}
                                onClick={() => {
                                    pen.setShapeType(null);
                                    setShapeMenuOpen(false);
                                }}
                                {...MENU_ITEM_STYLE}
                            >
                                <span style={GLYPH_STYLE} {...V}>
                                    <svg viewBox="0 0 256 256" width="16" height="16" fill="currentColor" aria-hidden="true">
                                        <path d={PEN_NIB_PATH} />
                                    </svg>
                                </span>
                                <small style={{ fontSize: 12 }}>钢笔</small>
                            </button>
                            {SHAPE_OPTIONS.map((opt) => (
                                <button
                                    key={opt.type}
                                    type="button"
                                    className={pen.shapeType === opt.type ? "on" : ""}
                                    onClick={() => {
                                        pen.setShapeType(opt.type);
                                        setShapeMenuOpen(false);
                                    }}
                                    {...MENU_ITEM_STYLE}
                                >
                                    <span
                                        style={GLYPH_STYLE}
                                        dangerouslySetInnerHTML={{ __html: penShapeIconSvg(opt.type) }}
                                        {...V}
                                    />
                                    <small style={{ fontSize: 12 }}>{opt.label}</small>
                                </button>
                            ))}
                        </div>
                    ) : null}
                </div>

                {/*
                  「自动闭合路径」对勾（用户 2026-11-13 要求）。
                  ★源码没有这个开关（三个反编译文件搜 自动闭合/闭合/autoClose 零命中），
                    只有"点回首点 ±10px 自动闭合"的几何规则（已实现）。
                    所以这是一个**新增的用户偏好**：开着时用双击/回车结束会自动闭合。
                  判定在 land.ts 的 shouldCloseOnFinish（纯函数，有断言）。
                */}
                <label
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12,
                        cursor: "pointer",
                        userSelect: "none",
                        whiteSpace: "nowrap",
                        flex: "none",
                    }}
                    title="勾上：用双击/回车结束路径时，自动把末点连回首点（形成闭合轮廓）"
                    {...V}
                >
                    <input
                        type="checkbox"
                        checked={pen.autoClose}
                        onChange={(e) => pen.setAutoClose(e.target.checked)}
                        style={{ accentColor: "var(--accent, #3b82f6)", cursor: "pointer" }}
                        {...V}
                    />
                    自动闭合路径
                </label>

                <span
                    style={{
                        marginLeft: "auto",
                        fontSize: 12,
                        opacity: 0.7,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                    }}
                    {...V}
                >
                    {pen.draft.notice ? (
                        <b style={{ color: "var(--danger, #d4380d)", marginRight: 8 }} {...V}>
                            {pen.draft.notice}
                        </b>
                    ) : null}
                    {pen.mode === "edit"
                        ? pen.draft.targetId
                            ? "点锚点 = 选中（Shift 多选）· 拖空白 = 框选 · 点线段 = 加点 · 双击锚点 = 尖角/平滑 · Alt 拖柄 = 断开 · Delete = 删点 · 方向键 = 微调 · Ctrl+Z 撤销 / Ctrl+Shift+Z 重做 · Esc = 退出"
                            : "点一条轮廓开始编辑（锁定 / 带孔 / 布尔组 / 旋转翻转过的不能编辑）· P = 回到绘制 · Esc = 退出"
                        : pen.shapeType === null
                          ? "点 = 尖角点 · 拖 = 曲线（Alt 断开手柄 · 空格移点）· 点回起点 = 闭合 · 双击/回车/Esc = 完成 · Backspace = 撤一个点 · Ctrl 拖 = 移已放的点 · M = 编辑锚点"
                          : "拖动 = 画形状（松手完成）· 原地单击 = 默认尺寸 · Esc = 放弃"}
                    {" · 滚轮 = 缩放 · 中键/空格拖 = 平移"}
                </span>
                <button
                    type="button"
                    onClick={() => {
                        /* 完成 = 先把手上的收尾（草稿按"结束"落库 / 退出编辑），再关面板 */
                        if (pen.isBusy()) pen.onKey({ key: "Enter", shift: false, mod: false });
                        onClose();
                    }}
                    style={{
                        flex: "none",
                        padding: "5px 14px",
                        borderRadius: 8,
                        border: "1px solid var(--accent, #3b82f6)",
                        background: "var(--accent, #3b82f6)",
                        color: "var(--on-accent, #fff)",
                        fontSize: 12,
                        cursor: "pointer",
                    }}
                    {...V}
                >
                    完成
                </button>
            </div>

            {/* ── 画布区：吃掉剩余高度（minHeight:0 必须写，否则 flex 子项撑破容器）── */}
            <div
                ref={bodyRef}
                className="pen-draw-body"
                onWheel={onWheel}
                onPointerDownCapture={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                style={{
                    flex: 1,
                    minHeight: 0,
                    position: "relative",
                    overflow: "hidden",
                    borderRadius: 14,
                    background: "var(--canvas-composer-surface, #fff)",
                    border: "1px solid var(--line, rgba(0,0,0,.12))",
                    boxShadow: "var(--shadow-lg, 0 8px 24px rgba(0,0,0,.18))",
                    padding: 8,
                    boxSizing: "border-box",
                    cursor: panning ? "grabbing" : undefined,
                    touchAction: "none",
                }}
                {...V}
            >
                <ContourPreview
                    frames={frames}
                    activeFrameId={activeFrameId}
                    activeId={null}
                    pen={pen}
                    view={view}
                    frameHeight={size.h > 0 ? size.h - 18 : 480}
                />
            </div>
        </div>,
        document.body,
    );
}

/** 菜单项内联样式（照 .pen-shape-menu button）*/
const MENU_ITEM_STYLE = {
    style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 8px",
        borderRadius: 8,
        border: "1px solid transparent",
        background: "transparent",
        color: "inherit",
        cursor: "pointer",
        textAlign: "left" as const,
    },
};

/** 菜单图标容器 */
const GLYPH_STYLE = { width: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" as const };
