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
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { V } from "@/shared/scopes";
import { ContourPreview, type ContourPreviewFrame, type ContourSelectInteraction } from "../contour/ContourPreview";
import { contourVisible } from "../contour/render";
import { contourIsClosed } from "../contour/writeback";
import type { ContourData } from "../contour/algo/contourPipeline";
import type { PenController } from "./usePenTool";
import { StageConfirmBar, StageContextBar } from "../stageChrome/StageContextBar";
import { anomaliesOf } from "../contour/anomaly";
import { CONTOUR_ICONS } from "../nodes/contourIcons";
import { StageToolbar } from "../stageChrome/StageToolbar";
import { useStageSelection } from "../stageChrome/useStageSelection";
import { applyItemClick, applyMarquee, primaryIdOf } from "../stageChrome/stageSelection";
import { contourBounds, contoursInRect, hitRadius, pickContourObjectAt, type ContourPick } from "./hitTest";
import { penAnchorsOf } from "./commitContour";
import { SHAPE_OPTIONS } from "./shapeAnchors";
import { subpathIndexOf } from "./draft";
import { ShapeSizeFields, parseSizeMm } from "./ShapeSizeFields";
import { PEN_NIB_PATH } from "@/shared/penIcon";
import { penShapeIconSvg } from "@/shared/penShapeIcons";

export type ContourBindOption = { value: string; label: string };

export type ContourStageActions = {
    bindOptions: readonly ContourBindOption[];
    bindValueOf: (id: string) => string;
    onBind: (ids: readonly string[], rid: string) => void;
    onHide: (ids: readonly string[], visible: boolean) => void;
    onLock: (ids: readonly string[], locked: boolean) => void;
    onCopy: (ids: readonly string[]) => void;
    onDelete: (ids: readonly string[]) => void;
    onTranslate: (ids: readonly string[], dx: number, dy: number) => void;
    onCleanup: (ids: readonly string[]) => void;
    onResize?: (id: string, wMm: number, hMm: number) => void;
    /**
     * 中段加长 / 缩短（cut and spread）—— `deltaMm` 正数加长、负数缩短。
     * 行业依据见 spread.ts 顶部注释（Wikipedia cut-and-spread + Valentina 源码）。
     *
     * ★ 返回一句话给面板显示（成功/失败原因）。
     *   为什么必须有返回值：本面板是 portal 到 body 的整屏浮层，把卡片整个盖住；
     *   卡片侧的 setNotice 渲染在卡片底部 —— 用户根本看不见，表现就是"点了完全没反应"。
     */
    onSpread?: (id: string, deltaMm: number) => string | null;
    /**
     * ★ 2026-12-19「设为孔」（钢笔挖孔）：传全部选中 id，其中面积最大的一条当外环（不让调用方猜），
     *   其余并进它的孔、自己从独立轮廓列表消失。行业标准做法（画独立轮廓 + 事后合并），不需要任何特殊手势。
     */
    onMergeAsHole?: (ids: readonly string[]) => void;
};

type Props = {
    open: boolean;
    frames: readonly ContourPreviewFrame[];
    activeFrameId: string | null;
    pen: PenController;
    note?: string;
    onClose: () => void;
    /** 当前选中的轮廓（列表与画布共用，走 contourNode.selectContour） */
    activeId?: string | null;
    /** ★ GB-16 P6 联动高亮：绑了同一行的轮廓 */
    linkedIds?: ReadonlySet<string>;
    /** 画布点选 → 列表同步 + 联动高亮。面板内切到选择档时不要改 doc.tool，否则面板会关。 */
    onSelect?: (id: string) => void;
    /** 画布上直接操作选中轮廓（写回走卡片里的单一路径，可撤销） */
    actions?: ContourStageActions;
    /** 不可编辑时操作条按钮禁用 */
    editable?: boolean;
    /** 本图 mm/px（校准优先，否则由卡片按已有轮廓推断）*/
    mmPerPx?: number | null;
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

export function PenDrawOverlay({ open, frames, activeFrameId, pen, note, onClose, activeId = null, linkedIds, onSelect, actions, editable = true, mmPerPx = null }: Props) {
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
    const selection = useStageSelection({ resetKey: open ? (activeFrameId ?? "none") : "closed" });
    const selectDragRef = useRef<"marquee" | "move" | null>(null);
    const moveStartRef = useRef<{ x: number; y: number; ids: string[]; threshold: number } | null>(null);
    const [dragOffset, setDragOffset] = useState<{ dx: number; dy: number } | null>(null);
    const [confirmCleanup, setConfirmCleanup] = useState(false);
    const [sizeDraft, setSizeDraft] = useState({ widthMm: "", heightMm: "" });
    /** 中段加减草稿（mm）。空串 = 未改动；失焦/Enter 提交后清空 */
    const [spreadDraft, setSpreadDraft] = useState("");
    const scale = Number(mmPerPx) || 0;
    const sizeHint = scale > 0
        ? "宽高单位 mm；点一下画布按这个尺寸放置，拖拽仍按拖出的大小"
        : "先校准本图，或给已有轮廓参考尺寸，才能按毫米输入";
    useEffect(() => {
        const parsed = parseSizeMm(sizeDraft.widthMm, sizeDraft.heightMm);
        if (scale > 0 && parsed) pen.setShapeSizePx({ width: parsed.width / scale, height: parsed.height / scale });
        else pen.setShapeSizePx(null);
    }, [pen, scale, sizeDraft]);
    const [actionNotice, setActionNotice] = useState<string | null>(null);
    const actionsRef = useRef(actions);
    actionsRef.current = actions;
    const confirmCleanupRef = useRef(false);
    confirmCleanupRef.current = confirmCleanup;
    const selectAdditiveRef = useRef(false);
    const onSelectRef = useRef(onSelect);
    onSelectRef.current = onSelect;
    const activeIdRef = useRef(activeId);
    activeIdRef.current = activeId;
    const candidates: readonly ContourPick[] = useMemo(() => {
        const list = (frame?.contours ?? []) as ContourData[];
        return list
            .filter((c) => contourVisible(c) && c.id)
            .map((c) => ({ id: c.id, points: penAnchorsOf(c), closed: contourIsClosed(c) }));
    }, [frame]);
    const candidatesRef = useRef(candidates);
    candidatesRef.current = candidates;

    const emitPrimary = (ids: ReadonlySet<string>) => {
        const primary = primaryIdOf(ids, activeIdRef.current);
        if (primary) onSelectRef.current?.(primary);
    };

    const W = Number(frame?.imageWidth) || 0;
    const H = Number(frame?.imageHeight) || 0;


    const anomalies = useMemo(
        () => anomaliesOf((frame?.contours ?? []) as ContourData[], { width: W, height: H }),
        [frame, W, H],
    );
    const anomalyIds = useMemo(() => new Set(anomalies.map((item) => item.id)), [anomalies]);

    useEffect(() => {
        const live = new Set(candidates.map((item) => item.id));
        const next = new Set([...selection.selected].filter((id) => live.has(id)));
        if (next.size !== selection.selected.size) selection.setSelected(next);
    }, [candidates, selection.selected, selection.setSelected]);

    useEffect(() => {
        setConfirmCleanup(false);
        setDragOffset(null);
        moveStartRef.current = null;
    }, [activeFrameId]);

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
     * 中键 / 空格按住 → 平移（左键留给当前工具：绘制或选择）。
     * ★挂在 capture 阶段并 stopPropagation：否则子层（ContourPreview 的 SVG）先收到按下，
     *   空格+左键会在平移的同时落一个锚点。
     */
    /* panning 用 state：光靠 ref 不会触发重渲染，抓手指针就不会变 */
    const [panning, setPanning] = useState(false);
    const onPointerDown = (e: ReactPointerEvent) => {
        /* 只有中键，或"按住空格 + 左键"才平移；单纯左键交给当前工具 */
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

    /* 每次打开面板：默认仍是绘制（决定 1）；选中跟列表当前条对齐。 */
    useEffect(() => {
        if (!open) return;
        penRef.current.setTool("draw");
        selection.setSelected(activeIdRef.current ? new Set([activeIdRef.current]) : new Set());
        selection.setHoverId(null);
        selectDragRef.current = null;
    }, [open, selection.setSelected, selection.setHoverId]);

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
            const p = penRef.current;
            const mod = e.ctrlKey || e.metaKey;
            const undoKey = e.key === "z" || e.key === "Z" || e.key === "y" || e.key === "Y";
            /* 选择档下的几何/属性写入走 doc.updateNode，要把 Ctrl+Z/Y 放给画布撤销栈。 */
            if (p.tool === "select" && mod && !e.altKey && undoKey) return;
            e.stopPropagation();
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
            /* V = 选择、P = 绘制、M = 编辑锚点。切工具不改 doc.tool，免得面板因 penActive 关掉。 */
            if (!mod && !e.altKey && (e.key === "v" || e.key === "V")) {
                e.preventDefault();
                p.setTool("select");
                return;
            }
            if (!mod && !e.altKey && (e.key === "m" || e.key === "M")) {
                e.preventDefault();
                p.setTool("edit");
                return;
            }
            if (!mod && !e.altKey && (e.key === "p" || e.key === "P")) {
                e.preventDefault();
                p.setTool("draw");
                return;
            }
            /* 选择档：第一次 Esc 取消选中，再按一次关面板；Delete 删选中（锁定的留下）。 */
            if (p.tool === "select") {
                if (e.key === "Escape") {
                    e.preventDefault();
                    if (confirmCleanupRef.current) setConfirmCleanup(false);
                    else if (selection.selectedRef.current.size) selection.clear();
                    else onCloseRef.current();
                } else if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    const ids = [...selection.selectedRef.current];
                    if (ids.length) actionsRef.current?.onDelete(ids);
                }
                return;
            }
            const r = p.onKey({ key: e.key, shift: e.shiftKey, mod });
            if (r.handled) e.preventDefault();
            if (r.idleEsc) onCloseRef.current();
            else if (e.key === "Escape" && r.handled && !p.isBusy()) p.setTool("select");
        };
        const onKeyUp = (e: KeyboardEvent) => {
            if (isTyping(e.target)) return;
            const undoKey = e.key === "z" || e.key === "Z" || e.key === "y" || e.key === "Y";
            if (penRef.current.tool === "select" && (e.ctrlKey || e.metaKey) && !e.altKey && undoKey) return;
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


    const fitView = () => {
        if (!size.w || !size.h || !W || !H) return;
        setCamera({ cx: W / 2, cy: H / 2, scale: Math.max(W / size.w, H / size.h) });
    };
    const zoomBy = (factor: number) => {
        const fit = size.w && size.h && W && H ? Math.max(W / size.w, H / size.h) : 1;
        setCamera((c) => {
            const next = Math.min(fit * ZOOM_MAX, Math.max(fit * ZOOM_MIN, c.scale * factor));
            return { ...c, scale: next };
        });
    };

    const selectedContours = ((frame?.contours ?? []) as ContourData[]).filter((contour) => selection.selected.has(contour.id));

        const resizeSelected = (next: { widthMm: string; heightMm: string }) => {
            setSizeDraft(next);
            const parsed = parseSizeMm(next.widthMm, next.heightMm);
            const id = selectedContours.length === 1 ? selectedContours[0]?.id : "";
            if (!id || !parsed || !(scale > 0) || !editable) return;
            actions?.onResize?.(id, parsed.width, parsed.height);
        };
        const selectedSize = (() => {
            if (selectedContours.length !== 1 || !(scale > 0)) return null;
            const box = contourBounds(penAnchorsOf(selectedContours[0]!), true);
            if (!box) return null;
            return { widthMm: (box.w * scale).toFixed(1), heightMm: (box.h * scale).toFixed(1) };
        })();
        /* 中段加减的草稿值交给 ShapeSizeFields 自己管（它是唯一 owner），
           这里只保留提交后的清空动作。 */
    const contextChrome = (() => {
        if (pen.tool !== "select" || !selectedContours.length) return null;
        const ids = selectedContours.map((contour) => contour.id);
        const allLocked = selectedContours.every((contour) => !!contour.locked);
        const allHidden = selectedContours.every((contour) => contour.visible === false);
        const bindValues = new Set(ids.map((id) => actions?.bindValueOf(id) ?? ""));
        const bindValue = bindValues.size === 1 ? ([...bindValues][0] ?? "") : "";
        const canEditAnchors = ids.length === 1;
        return (
            <StageContextBar
                extras={
                    <>
                    <select
                        value={bindValue}
                        title={ids.length > 1 && bindValues.size > 1 ? "选中的轮廓绑了不同的行" : (actions?.bindOptions.find((opt) => opt.value === bindValue)?.label ?? "绑定行")}
                        disabled={!editable || !actions}
                        onPointerDown={(event) => event.stopPropagation()}
                        onChange={(event) => actions?.onBind(ids, event.target.value)}
                        {...V}
                    >
                        <option value="">{actions?.bindOptions.length ? (ids.length > 1 && bindValues.size > 1 ? "绑定不同（选一行统一）" : "未绑定（选一行绑上）") : "没有可绑的行"}</option>
                        {(actions?.bindOptions ?? []).map((opt) => (
                            <option key={opt.value} value={opt.value} title={opt.label}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                        {selectedSize ? (
                            <ShapeSizeFields
                                widthMm={selectedSize.widthMm}
                                heightMm={selectedSize.heightMm}
                                /* 中段加减（cut and spread，2026-12-03）：作为同一组里的第三个字段，
                                   不另起容器 —— 否则吃不到 .stage-chrome-size > label 的内层样式，
                                   会以默认字号渲染并把整行挤出去。 */
                                spreadMm={spreadDraft}
                                spreadTitle="从轮廓中段切开，加长或缩短（正数加长、负数缩短）；剪口和凸角只平移不变形"
                                onSpreadCommit={
                                    actions?.onSpread
                                        ? (mm) => {
                                              const id = selectedContours.length === 1 ? selectedContours[0]?.id : "";
                                              if (!id) return;
                                              /* 结果必须反馈到这里（面板自己的提示位）——
                                                 卡片侧的 setNotice 被本浮层盖住，用户看不见。 */
                                              const msg = actions.onSpread!(id, mm);
                                              if (msg) setActionNotice(msg);
                                              setSpreadDraft("");
                                          }
                                        : undefined
                                }
                                disabled={!editable || !(scale > 0) || !actions?.onResize}
                                title={sizeHint}
                                onChange={() => {}}
                                onCommit={resizeSelected}
                            />
                        ) : null}
                    </>
                }
                actions={[
                    {
                        id: "hide",
                        label: allHidden ? "显示" : "隐藏",
                        title: allHidden ? "显示选中轮廓" : "隐藏选中轮廓",
                        icon: allHidden ? CONTOUR_ICONS.EYE_OFF : CONTOUR_ICONS.EYE,
                        disabled: !editable,
                        onClick: () => actions?.onHide(ids, allHidden),
                    },
                    {
                        id: "lock",
                        label: allLocked ? "解锁" : "锁定",
                        title: allLocked ? "解锁选中轮廓" : "锁定选中轮廓",
                        icon: CONTOUR_ICONS.LOCK,
                        on: allLocked,
                        disabled: !editable,
                        onClick: () => actions?.onLock(ids, !allLocked),
                    },
                    {
                        id: "copy",
                        label: "复制",
                        title: "复制选中轮廓",
                        icon: CONTOUR_ICONS.COPY,
                        disabled: !editable,
                        onClick: () => actions?.onCopy(ids),
                    },
                    {
                        id: "delete",
                        label: "删除",
                        title: allLocked ? "已锁定，不能删除" : "删除选中轮廓",
                        icon: CONTOUR_ICONS.TRASH,
                        danger: true,
                        disabled: !editable || allLocked,
                        onClick: () => actions?.onDelete(ids),
                    },
                    {
                        id: "hole",
                        label: "设为孔",
                        title: ids.length < 2 ? "先选中两条以上轮廓（第一条是外环，其余都设为它的孔）" : "把除第一条外的其余轮廓设为第一条的孔（会检查是否都在范围内）",
                        icon: CONTOUR_ICONS.LAYERS,
                        disabled: !editable || !actions?.onMergeAsHole || ids.length < 2,
                        onClick: () => actions?.onMergeAsHole?.(ids),
                    },
                    {
                        id: "edit",
                        label: "锚点",
                        title: canEditAnchors ? "编辑锚点" : "一次只能编辑一条轮廓的锚点",
                        disabled: !canEditAnchors,
                        onClick: () => {
                            const id = ids[0];
                            if (!id) return;
                            selection.clickItem(id, false);
                            emitPrimary(new Set([id]));
                            pen.setTool("edit", { targetId: id, stayOnBlock: true });
                        },
                    },
                ]}
            />
        );
    })();

    const selectInteract: ContourSelectInteraction = {
        selectedIds: selection.selected,
        hoverId: selection.hoverId,
        marquee: selection.marquee,
        dragOffset,
        anomalyIds,
        chrome: contextChrome,
        onDown: (pt, mods, unitPerScreenPx) => {
            const id = pickContourObjectAt(candidatesRef.current, pt, hitRadius(1 / Math.max(unitPerScreenPx, 1e-6)));
            if (id) {
                const additive = mods.shift;
                const keep = !additive && selection.selectedRef.current.has(id);
                const next = applyItemClick(selection.selectedRef.current, id, additive, keep);
                selection.clickItem(id, additive, keep);
                emitPrimary(next);
                if (next.has(id)) {
                    selectDragRef.current = "move";
                    moveStartRef.current = { x: pt.x, y: pt.y, ids: [...next], threshold: 3 * Math.max(unitPerScreenPx, 1e-6) };
                    setDragOffset(null);
                } else {
                    selectDragRef.current = null;
                    moveStartRef.current = null;
                    setDragOffset(null);
                }
                return;
            }
            selectAdditiveRef.current = mods.shift;
            selectDragRef.current = "marquee";
            moveStartRef.current = null;
            setDragOffset(null);
            selection.beginMarquee(pt.x, pt.y);
        },
        onMove: (pt, _mods, unitPerScreenPx) => {
            if (selectDragRef.current === "move") {
                const start = moveStartRef.current;
                if (!start) return;
                const dx = pt.x - start.x;
                const dy = pt.y - start.y;
                if (Math.hypot(dx, dy) >= start.threshold) setDragOffset({ dx, dy });
                else setDragOffset(null);
                return;
            }
            if (selectDragRef.current === "marquee") {
                selection.moveMarquee(pt.x, pt.y);
                return;
            }
            const id = pickContourObjectAt(candidatesRef.current, pt, hitRadius(1 / Math.max(unitPerScreenPx, 1e-6)));
            selection.setHoverId(id);
        },
        onUp: (pt, _mods, unitPerScreenPx) => {
            if (selectDragRef.current === "move") {
                const start = moveStartRef.current;
                selectDragRef.current = null;
                moveStartRef.current = null;
                const dx = start ? pt.x - start.x : 0;
                const dy = start ? pt.y - start.y : 0;
                const moved = start && Math.hypot(dx, dy) >= start.threshold;
                setDragOffset(null);
                if (moved && start) actionsRef.current?.onTranslate(start.ids, dx, dy);
                return;
            }
            if (selectDragRef.current !== "marquee") return;
            selectDragRef.current = null;
            const start = selection.marqueeStart();
            const hits = start ? contoursInRect(candidatesRef.current, { x: start.x, y: start.y }, pt) : [];
            const threshold = 3 * Math.max(unitPerScreenPx, 1e-6);
            const next = applyMarquee(selection.selectedRef.current, hits, selectAdditiveRef.current, selection.marqueeMoved(), threshold);
            selection.commitMarquee(hits, selectAdditiveRef.current, threshold);
            emitPrimary(next);
        },
        onDblClick: (pt, unitPerScreenPx) => {
            const id = pickContourObjectAt(candidatesRef.current, pt, hitRadius(1 / Math.max(unitPerScreenPx, 1e-6)));
            if (!id) return;
            selection.clickItem(id, false);
            emitPrimary(new Set([id]));
            setDragOffset(null);
            moveStartRef.current = null;
            selectDragRef.current = null;
            penRef.current.setTool("edit", { targetId: id, stayOnBlock: true });
        },
    };

    const shortcutText = (
        (pen.tool === "select"
            ? "单击选中 · Shift 加选 · 拖空白框选 · 拖动移动 · Delete 删除 · 双击进入编辑锚点 · V 选择 / P 绘制 / M 编辑锚点 · Esc = 取消选中，再按关面板 · Ctrl+Z 撤销"
            : pen.mode === "edit"
              ? pen.draft.targetId
                  ? "点锚点 = 选中（Shift 多选）· 拖空白 = 框选 · 点线段 = 加点 · 双击锚点 = 尖角/平滑 · Alt 拖柄 = 断开 · Delete = 删点 · Ctrl+Delete = 整条孔一起删 · 方向键 = 微调 · Ctrl+Z 撤销 / Ctrl+Shift+Z 重做 · Esc = 结束并保留"
                  : "点一条轮廓开始编辑（锁定 / 带孔 / 布尔组的不能编辑）· P = 回到绘制 · Esc = 退出"
              : pen.shapeType === null
                ? "点 = 尖角点 · 拖 = 曲线（Alt 断开手柄 · 空格移点）· 点回起点 = 闭合 · 双击/回车/Esc = 完成并保留 · Backspace = 撤一个点 · Ctrl 拖 = 移已放的点 · V = 选择 · M = 编辑锚点"
                : "拖动 = 画形状（松手完成）· 原地单击 = 默认尺寸 · Esc = 放弃")
        + " · 滚轮 = 缩放 · 中键/空格拖 = 平移 · 适应窗口 / ± 在底栏"
    );
    /**
     * ★ 2026-12-19 当前能不能整条删孔：选中或悬停的点要落在同一个孔的环上（不能跨环、不能是外环）。
     *   与 draft.ts 的 deleteSelectedRing 是同一份判定，这里只是提前算一遍给按钮判可不可点（真正拒绝仍由那一份函数做）。
     */
    const ringToDelete = (() => {
        if (pen.mode !== "edit" || pen.draft.subpaths.length <= 1) return null;
        if (pen.draft.selected.length) {
            const rings = new Set(pen.draft.selected.map((i) => subpathIndexOf(pen.draft.subpaths, i)));
            if (rings.size !== 1) return null;
            const only = [...rings][0]!;
            return only > 0 ? only : null;
        }
        if (pen.draft.hoverHit) {
            const ri = subpathIndexOf(pen.draft.subpaths, pen.draft.hoverHit.index);
            return ri > 0 ? ri : null;
        }
        return null;
    })();

    const shortHint = actionNotice
        ? actionNotice
        : pen.draft.notice
        ? pen.draft.notice
        : pen.tool === "select"
          ? (selection.selected.size
                ? `已选 ${selection.selected.size} 条 · 拖动可移动 · Delete 删除`
                : "单击选中 · 拖空白框选 · 拖动可移动")
          : pen.mode === "edit"
            ? pen.draft.targetId
                ? "点锚点编辑 · Esc 结束并保留"
                : "点一条轮廓开始编辑 · P 回到绘制"
            : pen.shapeType === null
              ? "点击加锚点 · 拖出曲线 · Esc 结束并保留"
              : "拖动画形状 · Esc 放弃";
    const shortHintWithAnomaly = anomalies.length && !actionNotice && !pen.draft.notice
        ? `${shortHint} · ${anomalies.length} 条异常`
        : shortHint;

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
            <StageToolbar
                title="钢笔"
                status={note}
                tools={{
                    value: pen.tool,
                    options: [
                        { id: "select", label: "选择", title: "选择工具（V）" },
                        { id: "draw", label: "绘制", title: "钢笔绘制（P）" },
                        { id: "edit", label: "编辑锚点", title: "编辑已有轮廓的锚点（M）" },
                    ],
                    onChange: (id) => pen.setTool(id as "select" | "draw" | "edit"),
                }}
                extras={
                    <>
                        {/* 网格“显示”开关（用户 2026-12-20：从吸附快捷键里拆出来，按钮控制，跟用哪个工具无关） */}
                        <label className="stage-chrome-check" title="勾上：画布上常显网格参考线；吸附仍只在按住 Ctrl/⌘ 时才生效，互不影响" {...V}>
                            <input
                                type="checkbox"
                                checked={pen.gridVisible}
                                onChange={(e) => pen.setGridVisible(e.target.checked)}
                                {...V}
                            />
                            显示网格
                        </label>
                        {pen.tool === "draw" ? (
                    <>
                        <div className="pen-draw-shape" {...V}>
                            <button
                                type="button"
                                className={pen.shapeType ? "on" : ""}
                                onClick={() => setShapeMenuOpen((v) => !v)}
                                title={currentShapeLabel}
                                {...V}
                            >
                                <span
                                    className="pen-shape-glyph"
                                    dangerouslySetInnerHTML={{ __html: currentShapeIcon }}
                                    {...V}
                                />
                            </button>
                            <button type="button" className="pen-draw-caret" onClick={() => setShapeMenuOpen((v) => !v)} title="形状" {...V}>
                                <svg viewBox="0 0 256 256" width="8" height="8" fill="currentColor" aria-hidden="true">
                                    <path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,160H40V56H216V200Z" />
                                </svg>
                            </button>
                            {shapeMenuOpen ? (
                                <div className="pen-shape-menu" {...V}>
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
                                        <small>钢笔</small>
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
                                            <small>{opt.label}</small>
                                        </button>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                        {pen.mode === "draw" ? (
                            <label className="stage-chrome-check" title="勾上：用双击/回车结束路径时，自动把末点连回首点" {...V}>
                                <input
                                    type="checkbox"
                                    checked={pen.autoClose}
                                    onChange={(e) => pen.setAutoClose(e.target.checked)}
                                    {...V}
                                />
                                自动闭合路径
                            </label>
                        ) : null}
                        {pen.shapeType ? (
                            <ShapeSizeFields
                                widthMm={sizeDraft.widthMm}
                                heightMm={sizeDraft.heightMm}
                                disabled={!editable || !(scale > 0)}
                                title={sizeHint}
                                onChange={setSizeDraft}
                            />
                        ) : null}
                    </>
                    ) : pen.mode === "edit" && ringToDelete !== null ? (
                        <button
                            type="button"
                            className="pen-draw-delete-ring"
                            disabled={!editable}
                            title="把这个孔整条删掉（不是删点，是整条子路径——对外环无效），Ctrl+Delete 同效"
                            onClick={() => pen.onDeleteRing()}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: CONTOUR_ICONS.TRASH }} {...V} />
                            删除这个孔
                        </button>
                    ) : null}
                    </>
                }
                shortcuts={shortcutText}
                hint={confirmCleanup ? undefined : shortHintWithAnomaly}
                banner={
                    confirmCleanup ? (
                        <StageConfirmBar
                            text={`将删除本图 ${anomalies.length} 条异常轮廓（过小/尖角或空大框），可撤销`}
                            confirmLabel={`删除 ${anomalies.length} 条`}
                            onCancel={() => setConfirmCleanup(false)}
                            onConfirm={() => {
                                actions?.onCleanup(anomalies.map((item) => item.id));
                                setConfirmCleanup(false);
                                setActionNotice(`已清理 ${anomalies.length} 条异常`);
                            }}
                        />
                    ) : anomalies.length ? (
                        <>
                            <span className="stage-chrome-hint" {...V}>
                                {shortHintWithAnomaly}
                            </span>
                            <button type="button" className="node-label-btn" onClick={() => setConfirmCleanup(true)} {...V}>
                                清理 {anomalies.length} 条异常
                            </button>
                        </>
                    ) : undefined
                }
                zoom={{
                    onFit: fitView,
                    onZoomIn: () => zoomBy(0.8),
                    onZoomOut: () => zoomBy(1.25),
                }}
                primary={{
                    label: "完成",
                    onClick: () => {
                        if (pen.isBusy()) pen.onKey({ key: "Enter", shift: false, mod: false });
                        onClose();
                    },
                }}
            >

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
                    activeId={activeId}
                    linkedIds={linkedIds}
                    pen={pen}
                    select={pen.tool === "select" ? selectInteract : null}
                    view={view}
                    frameHeight={size.h > 0 ? size.h - 18 : 480}
                />
            </div>
            </StageToolbar>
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
