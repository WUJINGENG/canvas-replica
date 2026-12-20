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
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { attachmentPreviewUrl } from "../upload";
import type { ContourData } from "./algo/contourPipeline";
import { PenOverlay } from "../pen/PenOverlay";
import type { PenController, PointerMods } from "../pen/usePenTool";
import type { StageRect } from "../stageChrome/stageSelection";
import { contourBounds } from "../pen/hitTest";
import { penCssCursor } from "../pen/penCursor";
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
    GRID_STYLE,
    gridLinesOf,
} from "./render";

/**
 * 屏幕坐标 → 该帧**图像像素坐标**（★全项目唯一实现）。
 *
 * 为什么必须只有一处：这一帧的坐标系就是那张 SVG 的 viewBox
 * （`viewBox="0 0 imageWidth imageHeight"`，见下面 FrameView）。
 * 卡片位置、卡片大小、`preserveAspectRatio` 的黑边、画布缩放 ——
 * 全部由浏览器在 `getScreenCTM()` 里一次算完。
 * 自己写减法+除法（`world - node.x` 再乘 `imageW / node.w`）**会漏掉黑边**，
 * 因为 meet 模式会留边，实际绘制区比元素盒子小。
 *
 * 原先这段内联在 onPointerDown 里（只有"手动拉直"用）。
 * 2026-11-13 接钢笔时提成函数，让钢笔与拉直共用同一条换算 —— 出现两套必然分叉。
 */
export function clientToImagePoint(
    svg: SVGSVGElement,
    clientX: number,
    clientY: number,
): { x: number; y: number } | null {
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
}

/**
 * 1 个屏幕像素 = 多少图像单位。
 *
 * 用途：让锚点圆/线宽在**屏幕上恒定**（源码 L93957 `H = 1/max(zoom,0.01)` 的同义做法）。
 * 不能直接用 doc.scale —— 预览框把整张图缩到 ~170px 高，
 * 图像单位与屏幕像素的比例由这张 SVG 的 CTM 决定，跟画布缩放不是一回事。
 */
/** 指针事件 → 钢笔修饰键（Ctrl 与 ⌘ 同义；空格由面板键盘层合并）*/
function pointerMods(e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }) {
    return { shift: e.shiftKey, alt: e.altKey, mod: e.ctrlKey || e.metaKey };
}

export function unitPerScreenPxOf(svg: SVGSVGElement): number {
    const ctm = svg.getScreenCTM();
    return ctm && ctm.a ? 1 / Math.abs(ctm.a) : 1;
}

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

/**
 * 选择档的交互与反馈。传了它且 pointerMode 为 select 时，指针不再交给钢笔状态机，
 * 绘制档仍走 pen.onDown（点空白照常下笔）。
 */
export type ContourSelectInteraction = {
    selectedIds: ReadonlySet<string>;
    hoverId: string | null;
    marquee: StageRect | null;
    /** 正在拖着选中轮廓平移：预览用 SVG translate，抬手再写回 */
    dragOffset?: { dx: number; dy: number } | null;
    /** 本帧被标成异常的轮廓（黄标，不自动删） */
    anomalyIds?: ReadonlySet<string>;
    /** 跟着选区走的操作条（HTML，叠在 SVG 上面） */
    chrome?: ReactNode;
    onDown: (p: { x: number; y: number }, mods: PointerMods, unitPerScreenPx: number) => void;
    onMove: (p: { x: number; y: number }, mods: PointerMods, unitPerScreenPx: number) => void;
    onUp: (p: { x: number; y: number }, mods: PointerMods, unitPerScreenPx: number) => void;
    onDblClick: (p: { x: number; y: number }, unitPerScreenPx: number) => void;
};

export function ContourPreview({
    frames,
    activeFrameId,
    activeId,
    linkedIds,
    onSelect,
    onPickPoint,
    pen,
    select,
    view,
    emptyText,
    className,
    frameHeight = 170,
}: {
    frames: readonly ContourPreviewFrame[];
    /** 当前显示哪一帧（多图时由分段控件决定；为空则第一帧） */
    activeFrameId?: string | null;
    activeId?: string | null;
    /** ★ GB-16 P6 联动高亮：绑的行此刻被画布高亮的轮廓 id（卡片按 flow/commit.linkedRidsOf 算）*/
    linkedIds?: ReadonlySet<string>;
    /** 点一条轮廓 → 上报 id */
    onSelect?: (id: string) => void;
    /** 点画布任意位置 → 上报**哪一帧 + 该帧底图像素坐标**（手动拉直用） */
    onPickPoint?: (frameId: string, point: { x: number; y: number }, unitPerScreenPx: number) => void;
    /** 选择档：指针与高亮（全屏面板传入；卡片预览不传，行为不变） */
    select?: ContourSelectInteraction | null;
    /**
     * 钢笔控制器（S10-1b）。传了它 = 本预览进入绘制态：
     *   · 预览 SVG 独占指针（事件边界表已登记 .contour-preview-svg）
     *   · 隐藏外接矩形（源项目口径：钢笔态不画外接框，见文件头 L9 与 FrameView）
     *   · 轮廓自身的"点击选中"让位给绘制（否则点线条会被当成选轮廓）
     * 不传 = 现有行为完全不变。
     */
    pen?: PenController | null;
    /**
     * 可选视口（缩放/平移）。传了就用它当 viewBox，不传仍是整张图。
     *
     * ★为什么缩放平移可以安全加在这里：
     *   屏幕→图像像素的换算走 `getScreenCTM()`（见 clientToImagePoint），
     *   而 CTM 会**自动把 viewBox 的变化算进去** —— 所以只要 viewBox 改，
     *   鼠标点哪就还是对应哪个图像像素，不需要第二套换算。
     */
    view?: { x: number; y: number; w: number; h: number } | null;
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
                linkedIds={linkedIds}
                onSelect={onSelect}
                onPickPoint={onPickPoint}
                pen={pen}
                select={select}
                view={view}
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
    linkedIds,
    onSelect,
    onPickPoint,
    pen,
    select,
    view,
    emptyText,
    height,
}: {
    frame: ContourPreviewFrame;
    activeId?: string | null;
    linkedIds?: ReadonlySet<string>;
    onSelect?: (id: string) => void;
    onPickPoint?: (frameId: string, point: { x: number; y: number }, unitPerScreenPx: number) => void;
    pen?: PenController | null;
    select?: ContourSelectInteraction | null;
    view?: { x: number; y: number; w: number; h: number } | null;
    emptyText?: string;
    height: number;
}) {
    const [src, setSrc] = useState("");
    const [failed, setFailed] = useState(false);
    const urlRef = useRef("");
    /**
     * 1 屏幕像素 = 多少图像单位（钢笔视觉尺寸用）。
     * 只由 SVG 的 CTM 决定，所以必须挂载后测量；窗口/布局变化时重测。
     */
    const svgRef = useRef<SVGSVGElement | null>(null);
    const [unitPerScreenPx, setUnitPerScreenPx] = useState(1);
    /** 绘制态时，指针捕获用的 id（保证移出预览也能继续收到 move/up）*/
    const penPointerRef = useRef<number | null>(null);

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

    /**
     * 测量"1 屏幕像素 = 多少图像单位"（钢笔的锚点/线宽靠它做屏幕恒定）。
     *
     * 为什么必须测量而不能算：viewBox 是图像像素，元素盒子由 CSS 决定，
     * 且 `preserveAspectRatio="xMidYMid meet"` 会留黑边 —— 实际比例只有 CTM 知道。
     *
     * ★ 依赖里必须带 view（2026-12-01 实测 bug）：全屏面板滚轮缩放走的是 **viewBox**
     *   （PenDrawOverlay 自带相机把 view 传进来），**元素盒子尺寸一个字都没变** →
     *   ResizeObserver 不触发 → unitPerScreenPx 停在"适配视图"那次的旧值。
     *   结果：放大 3 倍时锚点按旧比例画出 3 倍大（用户截图：曲线边上一串糊成一片）。
     *   带上 view 后在 viewBox 每次变化时重测，锚点才真正屏幕恒定。
     */
    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return;
        const measure = () => setUnitPerScreenPx(unitPerScreenPxOf(svg));
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(measure);
        ro.observe(svg);
        return () => ro.disconnect();
    }, [frame.imageWidth, frame.imageHeight, height, view?.x, view?.y, view?.w, view?.h]);

    const W = Number(frame.imageWidth) || 0;
    const H = Number(frame.imageHeight) || 0;
    const hasGeometry = W > 0 && H > 0;

    /** 选中那条的外接矩形（源项目：有 rect 才画） */
    const activeContour = (frame.contours || []).find((c) => String((c as { id?: unknown }).id ?? "") === activeId) ?? null;
    const bbox = activeContour ? contourBoundingBox(activeContour, H) : null;
    const baseW = contourBaseWidth(W);
    const [chromeStyle, setChromeStyle] = useState<CSSProperties | undefined>(undefined);
    const chromeRef = useRef<HTMLDivElement | null>(null);
    /** 操作栏自身宽度（屏幕像素）。定位时要用它把 left 收敛在容器内 */
    const [chromeW, setChromeW] = useState(0);
    const drag = select?.dragOffset ?? null;

    /* 操作栏宽度可能随内容变（例如出现「中段」字段）。用 ResizeObserver 跟踪，
       这是声明式的一路：先量宽度 → 再算位置，不在 ref 里偷偷改样式。
       ⚠ 依赖里**不能放 chromeStyle**：本 effect 的 setChromeW 会触发 chromeStyle 重算，
         把 chromeStyle 放进来就成了「算位置 → 重挂观察器 → 再算位置」的自激环。
         宽度只跟"内容"有关，所以依赖内容（select?.chrome）即可。 */
    useEffect(() => {
        const el = chromeRef.current;
        if (!el) {
            setChromeW(0);
            return;
        }
        if (typeof ResizeObserver === "undefined") {
            setChromeW(el.offsetWidth);
            return;
        }
        const measure = () => setChromeW(el.offsetWidth);
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [select?.chrome]);

    useLayoutEffect(() => {
        const svg = svgRef.current;
        if (!svg || !select?.chrome || !select.selectedIds.size) {
            setChromeStyle(undefined);
            return;
        }
        const ctm = svg.getScreenCTM();
        const wrap = svg.parentElement;
        if (!ctm || !wrap) {
            setChromeStyle(undefined);
            return;
        }
        const origin = wrap.getBoundingClientRect();
        const mapPt = (x: number, y: number) => {
            const pt = svg.createSVGPoint();
            pt.x = x;
            pt.y = y;
            const out = pt.matrixTransform(ctm);
            return { x: out.x - origin.left, y: out.y - origin.top };
        };
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const ox = drag?.dx ?? 0;
        const oy = drag?.dy ?? 0;
        for (const contour of frame.contours || []) {
            const id = String((contour as { id?: unknown }).id ?? "");
            if (!id || !select.selectedIds.has(id)) continue;
            const points = ((contour as { points?: { x: number; y: number }[] }).points ?? []);
            const box = contourBounds(points, true);
            if (!box) continue;
            for (const [x, y] of [
                [box.x + ox, box.y + oy],
                [box.x + box.w + ox, box.y + oy],
                [box.x + box.w + ox, box.y + box.h + oy],
                [box.x + ox, box.y + box.h + oy],
            ] as const) {
                const mapped = mapPt(x, y);
                minX = Math.min(minX, mapped.x);
                minY = Math.min(minY, mapped.y);
                maxX = Math.max(maxX, mapped.x);
                maxY = Math.max(maxY, mapped.y);
            }
        }
        if (!Number.isFinite(minX)) {
            setChromeStyle(undefined);
            return;
        }
        const mid = (minX + maxX) / 2;
        const above = minY >= 36;
        /* ★ 2026-12-03：整条操作栏不换行（用户要求"条可以长点"）。
           原来只用 translate(-50%) 绕轮廓中点居中 → 整条变宽后左右对称溢出画面。
           这里先用已知宽度把中点**收敛**到 [0, 容器宽] 内：
           贴着轮廓但绝不越界，宁可略偏心也不被裁掉。 */
        const hostW = wrap.clientWidth || 0;
        let left = mid;
        if (hostW > 0 && chromeW > 0) {
            if (left - chromeW / 2 < 0) left = chromeW / 2;
            else if (left + chromeW / 2 > hostW) left = hostW - chromeW / 2;
        }
        setChromeStyle({
            left,
            top: above ? minY : maxY,
            transform: above ? "translate(-50%, calc(-100% - 8px))" : "translate(-50%, 8px)",
        });
    }, [select, frame.contours, view, drag, height, W, chromeW]);

    return (
        <div className="contour-preview-frame single" style={{ height }}>
            {!hasGeometry ? (
                <div className="contour-preview-empty">
                    {frame.note ?? emptyText ?? (frame.imagePath ? "等待提取…" : "这一帧还没有底图")}
                </div>
            ) : (
                <div className="contour-preview-stage">
                <svg
                    ref={svgRef}
                    className="contour-preview-svg"
                    viewBox={view ? `${view.x} ${view.y} ${view.w} ${view.h}` : `0 0 ${W} ${H}`}
                    preserveAspectRatio="xMidYMid meet"
                    role="img"
                    /**
                     * 光标：钢笔态按"鼠标下面是什么"切换（加点 / 闭合 / 插点 / 转换 / 移动 / 拖柄），
                     * 语义由 draft.penCursorKind 决定，penCursor.ts 只做映射；手动拉直用十字。
                     */
                    style={
                        select
                            ? { cursor: select.dragOffset ? "grabbing" : select.marquee ? "crosshair" : select.hoverId ? "pointer" : "default" }
                            : pen
                              ? { cursor: penCssCursor(pen.cursor) }
                              : onPickPoint
                                ? { cursor: "crosshair" }
                                : undefined
                    }
                    /**
                     * 指针处理：钢笔优先，其次手动拉直。
                     * ★两条路都用同一个 clientToImagePoint（唯一换算实现），
                     *   所以"在图上点哪"在两种模式下含义完全一致。
                     */
                    onPointerDown={
                        select || pen || onPickPoint
                            ? (event) => {
                                  /* ★只认左键：中键要留给"平移画布"（全屏绘制面板里中键拖拽平移），
                                     否则中键平移的同时还会落一个锚点。 */
                                  if (event.button !== 0) return;
                                  const p = clientToImagePoint(event.currentTarget, event.clientX, event.clientY);
                                  if (!p) return;
                                  if (select || pen) {
                                      event.preventDefault();
                                      /* 捕获指针：拖出预览框也继续收到 move/up，否则笔画会"断" */
                                      try {
                                          event.currentTarget.setPointerCapture(event.pointerId);
                                          penPointerRef.current = event.pointerId;
                                      } catch {
                                          /* 捕获失败不影响主流程（只是移出后收不到 move）*/
                                      }
                                      if (select) select.onDown(p, pointerMods(event), unitPerScreenPx);
                                      else pen?.onDown(p, pointerMods(event), unitPerScreenPx);
                                      return;
                                  }
                                  onPickPoint?.(frame.id, p, unitPerScreenPx);
                              }
                            : undefined
                    }
                    onPointerMove={
                        select || pen
                            ? (event) => {
                                  /* 没按下也要收（橡皮筋线、悬停光标）；按下时只认捕获的那根指针 */
                                  if (penPointerRef.current !== null && penPointerRef.current !== event.pointerId) return;
                                  const p = clientToImagePoint(event.currentTarget, event.clientX, event.clientY);
                                  if (!p) return;
                                  if (select) select.onMove(p, pointerMods(event), unitPerScreenPx);
                                  else pen?.onMove(p, pointerMods(event), unitPerScreenPx);
                              }
                            : undefined
                    }
                    onPointerUp={
                        select || pen
                            ? (event) => {
                                  if (penPointerRef.current !== event.pointerId) return;
                                  try {
                                      event.currentTarget.releasePointerCapture(event.pointerId);
                                  } catch {
                                      /* 已释放/未捕获，忽略 */
                                  }
                                  penPointerRef.current = null;
                                  const p = clientToImagePoint(event.currentTarget, event.clientX, event.clientY);
                                  if (select) {
                                      if (p) select.onUp(p, pointerMods(event), unitPerScreenPx);
                                  } else {
                                      pen?.onUp();
                                  }
                              }
                            : undefined
                    }
                    onPointerCancel={
                        select || pen
                            ? (event) => {
                                  if (penPointerRef.current !== event.pointerId) return;
                                  penPointerRef.current = null;
                                  if (select) {
                                      const p = clientToImagePoint(event.currentTarget, event.clientX, event.clientY);
                                      if (p) select.onUp(p, pointerMods(event), unitPerScreenPx);
                                  } else {
                                      pen?.onUp();
                                  }
                              }
                            : undefined
                    }
                    onDoubleClick={
                        select || pen
                            ? (event) => {
                                  const p = clientToImagePoint(event.currentTarget, event.clientX, event.clientY);
                                  if (!p) return;
                                  if (select) select.onDblClick(p, unitPerScreenPx);
                                  else pen?.onDblClick(p, unitPerScreenPx);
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

                    {/* 网格参考线（用户 2026-12-19：钢笔画图要有网格方便对齐）。
                        画在底图之上、轮廓之下——不挡线，只当底纹。
                        间距用 pen.gridStep：与锚点吸附走的是**同一个数**（draft.ts gridStepOf），
                        眼睛看到的格子和手感吸到的格子保证一致，不会各自为政。 */}
                    {pen && hasGeometry ? (() => {
                        const visible = view ?? { x: 0, y: 0, w: W, h: H };
                        const { vertical, horizontal } = gridLinesOf(visible, pen.gridStep);
                        if (!vertical.length && !horizontal.length) return null;
                        return (
                            <g style={{ pointerEvents: "none" }}>
                                {vertical.map((v) => (
                                    <line
                                        key={`gv-${v.x}`}
                                        x1={v.x}
                                        y1={visible.y}
                                        x2={v.x}
                                        y2={visible.y + visible.h}
                                        stroke={v.major ? GRID_STYLE.major : GRID_STYLE.minor}
                                        strokeWidth={1}
                                        vectorEffect="non-scaling-stroke"
                                    />
                                ))}
                                {horizontal.map((h) => (
                                    <line
                                        key={`gh-${h.y}`}
                                        x1={visible.x}
                                        y1={h.y}
                                        x2={visible.x + visible.w}
                                        y2={h.y}
                                        stroke={h.major ? GRID_STYLE.major : GRID_STYLE.minor}
                                        strokeWidth={1}
                                        vectorEffect="non-scaling-stroke"
                                    />
                                ))}
                            </g>
                        );
                    })() : null}

                    {/* 轮廓（先画，矩形压在它上面 —— 源项目里矩形是最后画的） */}
                    {(frame.contours || []).map((contour) => {
                        const id = String((contour as { id?: unknown }).id ?? "");
                        if (!id) return null;
                        if (!contourVisible(contour)) return null;
                        /* 正在编辑的那条由钢笔图层画实时形状，这里不再画旧形状（否则拖动时出现重影）*/
                        if (pen && pen.draft.mode === "edit" && pen.draft.targetId === id) return null;
                        const selected = select ? select.selectedIds.has(id) : !!activeId && activeId === id;
                        const hovered = !!select?.hoverId && select.hoverId === id && !selected;
                        /* 联动高亮：按「选中」的填充 + 描边加粗画（不另造一套颜色）*/
                        const linked = !!linkedIds?.has(id);
                        const anomalous = !!select?.anomalyIds?.has(id);
                        return (
                            <path
                                key={id}
                                data-linked={linked ? "" : undefined}
                                data-anomaly={anomalous ? "" : undefined}
                                d={contourPathD(contour)}
                                className={[selected ? "is-selected" : "", hovered ? "is-hover" : "", linked ? "is-linked" : "", anomalous ? "is-anomaly" : ""].filter(Boolean).join(" ") || undefined}
                                fill={anomalous ? (selected || linked ? "color-mix(in srgb, var(--warn) 28%, transparent)" : "color-mix(in srgb, var(--warn) 16%, transparent)") : contourFill(contour, selected || linked)}
                                transform={selected && drag && (drag.dx || drag.dy) ? `translate(${drag.dx} ${drag.dy})` : undefined}
                                fillRule="evenodd"
                                /**
                                 * 线宽 = 图像单位（与矩形同一基准：baseW×0.75，比矩形略细）。
                                 * **不能再用 non-scaling-stroke** —— 那会把线宽当屏幕像素，
                                 * 与外接矩形（图像单位）的粗细比例就脱节了。
                                 */
                                strokeWidth={contourStrokeWidth(contour, selected || linked, W) * (linked ? 1.6 : hovered ? 1.35 : 1)}
                                strokeLinejoin="round"
                                /**
                                 * 描边走 style 而不是属性：**SVG 的 stroke 属性不支持 var()**，
                                 * 而默认色是指令牌 CONTOUR_DEFAULT_STROKE（var(--accent)）。
                                 * 用户 2026-11-08：「初始状态，颜色对齐我们令牌」
                                 * `all` 让整个填充区域可命中（fill="none" 时否则只有 1px 描边能点中）
                                 */
                                style={{
                                    stroke: anomalous ? "var(--warn)" : (contourStroke(contour) || CONTOUR_DEFAULT_STROKE),
                                    /* ★钢笔态下轮廓不能让位给自己：否则点击线条会被当成"选轮廓"，
                                       画笔就落不下去（源项目同口径：钢笔优先级最高）*/
                                    pointerEvents: onSelect && !pen ? "all" : "none",
                                    cursor: onSelect && !pen ? "pointer" : "default",
                                }}
                                onPointerDown={
                                    onSelect && !pen
                                        ? (e) => {
                                              e.stopPropagation();
                                              onSelect(id);
                                          }
                                        : undefined
                                }
                            />
                        );
                    })}

                    {/* 外接矩形（虚线框 + 中心点 + 文字），尺寸单位与底图一致 → 随缩放同比
                        ★钢笔**画线**态不画（源项目口径）：画着外接框会盖住正在描的线，且那框对绘制没有帮助。
                        ★钢笔**编辑**态例外（用户 2026-12-19）：编辑锚点时外接矩形留着当参照，
                          不会跟画线那样挡住正在描的线——编辑态改的是已有形状，不是从空白开始落笔。 */}
                    {bbox && (!pen || pen.mode === "edit") ? (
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

                    {/**
                     * 钢笔图层（S10-1b）—— 画在最上层，与轮廓/底图**共用同一个坐标系**。
                     *
                     * pointerEvents="none"：整个图层不抢指针。
                     * 事件统一由 <svg> 自己收（上面那组 onPointer*），
                     * 这样"点哪→图像像素坐标"只有一条路径，不会出现
                     * "点到锚点圈就不算了"之类的分叉。
                     */}
                    {pen ? (
                        <g style={{ pointerEvents: "none" }}>
                            <PenOverlay draft={pen.draft} unitPerScreenPx={unitPerScreenPx} />
                        </g>
                    ) : null}
                    {select?.marquee ? (
                        <rect
                            className="stage-marquee"
                            pointerEvents="none"
                            x={Math.min(select.marquee.x0, select.marquee.x1)}
                            y={Math.min(select.marquee.y0, select.marquee.y1)}
                            width={Math.abs(select.marquee.x1 - select.marquee.x0)}
                            height={Math.abs(select.marquee.y1 - select.marquee.y0)}
                        />
                    ) : null}
                </svg>
                {select?.chrome && chromeStyle ? (
                    <div className="contour-preview-chrome" ref={chromeRef} style={chromeStyle}>
                        {select.chrome}
                    </div>
                ) : null}
                </div>
            )}
        </div>
    );
}
