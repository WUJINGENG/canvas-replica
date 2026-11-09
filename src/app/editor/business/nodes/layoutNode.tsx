/**
 * 排版节点 —— **与轮廓节点同一套卡片语言**（用户口径 2026-11-09）
 *
 * ══════════ 与轮廓节点逐项对齐（都在本项目源码里，不是猜）══════════
 *   尺寸       contourNodes.tsx: defaultSize { width: 360, height: 520 }  → 排版卡同尺寸
 *   壳子       BizPanelShell（contourNode.tsx 同款）：header 图标+标题+状态胶囊
 *              标题图标 = QUICK_MENU_ICONS.TABLE（与本节点 menu.icon 同源）
 *   折叠块     BizBlock（./BizBlock，注释写明「轮廓节点与排版节点要用同一套折叠区块」）
 *              块图标全部取自项目图标库：CONTOUR_ICONS.PARAMS / GENERATOR_ICONS.RUN / CONTOUR_ICONS.PART
 *   参数表单   .contour-grid（2 列 / gap 7 9 / label 9px / select-input 高 29 / radius 8 / 500 11px）
 *   滚动区     .contour-scroll（flex:1 / min-height:0 / overflow-y:auto / padding 2px 11px 4px）
 *   底部按钮   footerActions → .contour-footer-actions + .generation-card-run.generation-card-graph-run
 *              **图标 + 文字**（图标 GENERATOR_ICONS.GRAPH_RUN，与轮廓卡「重新提取」同款）
 *   零件行     .layout-part-row（数值照抄 .contour-layer-row）+ 长列表 max-height:180 内部滚动
 *
 * ══════════ 下方面板（照标的 entry.js 实证）══════════
 *   char 872862/1881366  Lo = .stage（Teleport 目标）
 *   char 1656049 bA(t)   anchor: 展开态 {left:0,top:0}；默认 {width:卡片宽, height:卡片高}
 *   char 1656430 km()    anchor.left/top = 卡片位置
 *   char 1655159 yA(t,e) 面板：width=min(720, stageW-32) + translate(-50%,10px) scale(v*max(1,y/u))
 *                        ★ u = e.scale，而本项目 zoomAtPoint 是 scale*factor（放大时变大），
 *                          标的 viewport.scale 语义相反 → 这里传 1/zoom，否则「卡片放大面板缩小」
 *   char 852020  Ee      只读画布不显示面板
 *   char 1658972 J8/qr   点 np-expand 展开/还原
 *
 * ══════════ 数据口径（不变）══════════
 *   rows ← 核对表（分类/名称/尺寸/数量/行身份）· parts ← DXF/轮廓（几何）
 *   分类/零件列表是派生（layoutModelOf 实时算），只有 params/results/containers 落库。
 */
import { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { GENERATOR_ICONS } from "../../nodes/generatorIcons";
import { BizPanelShell } from "../panel/BizPanelShell";
import { BizBlock as Block } from "./BizBlock";
import { CONTOUR_ICONS } from "./contourIcons";
import { businessOf, withBusiness, type BusinessLayoutParams } from "../types";
import { layoutModelOf } from "../flow/queries";
import { LayoutCanvas } from "./LayoutCanvas";

/**
 * 排版默认参数。
 * 字段口径来自源项目 `studio/src/model.ts` 的 Settings：
 *   materialWidthMm → binWidth · clearanceMm → spacing · timeLimitSeconds → timeLimitSec
 */
export const DEFAULT_LAYOUT_PARAMS: BusinessLayoutParams = {
    engine: "sparrow",
    containerKind: "sheet",
    binWidth: 1000,
    binLength: 2000,
    rotations: "free",
    spacing: 0,
    margin: 10,
    timeLimitSec: 30,
    sets: 1,
};

/** 常用板材规格（下拉；value 用于回显匹配） */
const BOARD_PRESETS: ReadonlyArray<readonly [string, string]> = [
    ["1220x2440", "1220 × 2440"],
    ["2440x1220", "2440 × 1220"],
    ["1000x2000", "1000 × 2000"],
    ["1500x3000", "1500 × 3000"],
    ["custom", "自定义"],
];

/** 时间档 → 秒（照源项目 solverPreset 的三档语义） */
const TIME_PRESETS: ReadonlyArray<readonly [string, string, number]> = [
    ["fast", "快速", 10],
    ["standard", "标准", 30],
    ["deep", "深度", 60],
];

/**
 * 标的 `yA(t, e)` 的等价实现（entry.js char 1655159，逐行照抄算式）。
 *
 * @param stageW / stageH  `.stage` 的 clientWidth/Height（标的 wn，char 1106461）
 * @param zoom             本项目画布缩放（放大时变大）
 */
function panelStyleOf(
    stageW: number,
    stageH: number,
    zoom: number,
): { width: string; transform: string; transformOrigin: string; marginLeft: number; marginTop: number } {
    const n = Math.max(260, stageW - 32);
    const i = Math.max(320, stageH - 48);
    const s = Math.min(720, n);
    const r = 258;
    /**
     * ★ 标的 `const u = Math.max(MIN_VALUE, e.scale)`，e = viewport。
     * 本项目 `zoomAtPoint` 里 `next = scale * factor`（放大时 scale 变大），
     * 标的 viewport.scale 方向相反 → 传 1/zoom，等价于标的的 y/u。
     * 若直接传 zoom，会出现「上面卡片放大、下面面板缩小」（比例 2.64 → 1.20）。
     */
    const u = Math.max(Number.MIN_VALUE, 1 / Math.max(Number.MIN_VALUE, zoom));
    const v = Math.min(1, n / s, i / r);
    const y = Math.min(1.1, n / s, i / r); /* 1.1 = 标的 Zce 常量 */
    const w = v * Math.max(1, y / u);
    return {
        width: `${s}px`,
        transform: `translate(-50%, 10px) scale(${w})`,
        transformOrigin: "top center",
        marginLeft: 0,
        marginTop: 0,
    };
}

export function LayoutNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);

    /** BodyDoc 给的是精简连接 → 补成 ConnectionModel（缺端口填空串，不猜） */
    const conns = useMemo(
        () =>
            doc.connections().map((c, i) => ({
                id: `c-${i}`,
                from: c.from,
                to: c.to,
                fromPort: "",
                toPort: c.toPort ?? "",
                kind: (c.kind === "ref" ? "ref" : "flow") as "ref" | "flow",
            })),
        [doc],
    );

    const model = useMemo(() => layoutModelOf(doc.allNodes(), conns, node.id), [doc, conns, node.id]);

    const data = businessOf(node)?.layout;
    const params: BusinessLayoutParams = { ...DEFAULT_LAYOUT_PARAMS, ...(data?.params ?? {}) };

    /** 三个折叠块（照轮廓卡：默认收起参数、展开列表） */
    const [openParams, setOpenParams] = useState(true);
    const [openStandard, setOpenStandard] = useState(false);
    const [openParts, setOpenParts] = useState(true);

    /** 面板展开态（标的 Yo）*/
    const [expanded, setExpanded] = useState(false);

    /** anchor 挂载点 = `.stage`（标的 Lo）+ 视口尺寸（标的 wn）*/
    const [stageEl, setStageEl] = useState<HTMLElement | null>(null);
    const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

    /** anchor 在 stage 内的位置（等价标的 km()；本项目跨变换层，故实测）*/
    const [anchorRect, setAnchorRect] = useState<{ left: number; top: number; w: number; h: number } | null>(null);

    useEffect(() => {
        let raf = 0;
        let frames = 0;
        let stopped = false;
        const mo = new MutationObserver(() => measure());

        const measure = () => {
            const stage = document.querySelector(".stage") as HTMLElement | null;
            const card = document.querySelector(`[data-card-id="${node.id}"]`) as HTMLElement | null;
            if (!stage || !card) return false;
            const sRect = stage.getBoundingClientRect();
            const cRect = card.getBoundingClientRect();
            setStageEl(stage);
            setStageSize({ w: stage.clientWidth, h: stage.clientHeight });
            setAnchorRect({
                left: cRect.left - sRect.left,
                top: cRect.top - sRect.top,
                w: cRect.width,
                h: cRect.height,
            });
            return true;
        };

        /**
         * 等 .stage 与卡片 DOM 同时就绪再挂监听。
         *
         * 为什么要等：正文可能在 LOD/延迟渲染阶段被挂载，首次 effect 时
         * document 里还查不到卡片元素；只测一次就会把面板放到 0,0。
         * 限 300 帧（≈5s）后放弃，避免无谓的长期轮询。
         */
        const boot = () => {
            if (stopped) return;
            if (measure()) {
                const stage = document.querySelector(".stage");
                if (stage) {
                    stageElListeners(stage);
                }
                return;
            }
            frames += 1;
            if (frames < 300) raf = requestAnimationFrame(boot);
        };

        /** 挂监听：窗口尺寸 + 画布平移/缩放（盯 transform 变化，等价标的 w1() 重跑 km()）*/
        const stageElListeners = (stage: Element) => {
            const viewportLayer = stage.querySelector(".viewport-layer");
            const world = stage.querySelector(".world");
            if (viewportLayer) mo.observe(viewportLayer, { attributes: true, attributeFilter: ["style"] });
            if (world) mo.observe(world, { attributes: true, attributeFilter: ["style"] });
        };

        const onResize = () => measure();

        boot();
        window.addEventListener("resize", onResize);

        return () => {
            stopped = true;
            cancelAnimationFrame(raf);
            mo.disconnect();
            window.removeEventListener("resize", onResize);
        };
    }, [node.id, node.x, node.y, node.w, node.h]);

    const group = model.groups[0] ?? null;

    const patch = (p: Partial<BusinessLayoutParams>) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) =>
            withBusiness(n, {
                layout: { ...(businessOf(n)?.layout ?? {}), params: { ...params, ...p } },
            }),
        );
    };

    const missing = group?.missingGeo ?? 0;
    const statusText = !model.hasRows ? "等待接料" : missing > 0 ? "缺几何" : "就绪";
    const statusTone: "ok" | "warn" | "muted" = !model.hasRows ? "muted" : missing > 0 ? "warn" : "ok";

    const presetKey =
        BOARD_PRESETS.find(([key]) => {
            if (key === "custom") return false;
            const [w, l] = key.split("x").map(Number);
            return w === params.binWidth && l === params.binLength;
        })?.[0] ?? "custom";

    const canRun = editable && !!group && missing === 0;

    /** anchor 定位（照 bA/km）*/
    const anchorStyle: React.CSSProperties = expanded
        ? { left: "0px", top: "0px" }
        : {
              left: `${anchorRect?.left ?? 0}px`,
              top: `${anchorRect?.top ?? 0}px`,
              width: `${anchorRect?.w ?? node.w}px`,
              height: `${anchorRect?.h ?? node.h}px`,
          };

    /* 参数单元格（照轮廓卡 paramCell：label > span + 控件）*/
    const cell = (label: string, control: React.ReactNode) => (
        <label {...V}>
            <span {...V}>{label}</span>
            {control}
        </label>
    );

    return (
        <>
            {/* ══════ 卡片正文：与轮廓卡同一套壳（BizPanelShell + BizBlock）══════ */}
            <BizPanelShell
                className="layout-card"
                icon={QUICK_MENU_ICONS.TABLE}
                title={node.title || "排版"}
                status={statusText}
                statusTone={statusTone}
                media={
                    <>
                        {/* 滚动区（照轮廓卡 .contour-scroll）：三个折叠块 */}
                        <div className="contour-scroll" {...V}>
                            <Block
                                icon={CONTOUR_ICONS.PARAMS}
                                title="排版参数"
                                extra={group ? `${group.parts.length} 种零件` : "未接料"}
                                open={openParams}
                                onToggle={() => setOpenParams((v) => !v)}
                            >
                                <div className="contour-grid" {...V}>
                                    {cell(
                                        "引擎",
                                        <select
                                            value={params.engine}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ engine: e.target.value as BusinessLayoutParams["engine"] })
                                            }
                                            {...V}
                                        >
                                            <option value="sparrow">sparrow</option>
                                            <option value="nestfab">NestFab</option>
                                        </select>,
                                    )}
                                    {cell(
                                        "容器",
                                        <select
                                            value={params.containerKind}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({
                                                    containerKind: e.target
                                                        .value as BusinessLayoutParams["containerKind"],
                                                })
                                            }
                                            {...V}
                                        >
                                            <option value="sheet">板材</option>
                                            <option value="strip">条带</option>
                                            <option value="outline">不规则</option>
                                        </select>,
                                    )}
                                    {cell(
                                        "旋转",
                                        <select
                                            value={params.rotations}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({
                                                    rotations: e.target.value as BusinessLayoutParams["rotations"],
                                                })
                                            }
                                            {...V}
                                        >
                                            <option value="free">自由</option>
                                            <option value="quarter">90°</option>
                                            <option value="half">半圈</option>
                                            <option value="none">固定</option>
                                        </select>,
                                    )}
                                    {cell(
                                        "规格",
                                        <select
                                            value={presetKey}
                                            disabled={!editable}
                                            onChange={(e) => {
                                                const key = e.target.value;
                                                if (key === "custom") return;
                                                const [w, l] = key.split("x").map(Number);
                                                patch({ binWidth: w, binLength: l });
                                            }}
                                            {...V}
                                        >
                                            {BOARD_PRESETS.map(([key, label]) => (
                                                <option key={key} value={key}>
                                                    {label}
                                                </option>
                                            ))}
                                        </select>,
                                    )}
                                    {cell(
                                        "宽（mm）",
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.binWidth}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ binWidth: Math.max(1, Number(e.target.value) || 1) })
                                            }
                                            {...V}
                                        />,
                                    )}
                                    {cell(
                                        "长（mm）",
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.binLength}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ binLength: Math.max(1, Number(e.target.value) || 1) })
                                            }
                                            {...V}
                                        />,
                                    )}
                                    {cell(
                                        "间隙（mm）",
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.1}
                                            value={params.spacing}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ spacing: Math.max(0, Number(e.target.value) || 0) })
                                            }
                                            {...V}
                                        />,
                                    )}
                                </div>
                            </Block>

                            <Block
                                icon={GENERATOR_ICONS.RUN}
                                title="标准"
                                extra={`${TIME_PRESETS.find(([, , sec]) => sec === params.timeLimitSec)?.[1] ?? "标准"} · ${params.sets} 次`}
                                open={openStandard}
                                onToggle={() => setOpenStandard((v) => !v)}
                            >
                                {/* 时间档：分段控件（用户口径：标准=时间预设，蓝色选中）*/}
                                <div className="mj-mode-tabs" {...V}>
                                    {TIME_PRESETS.map(([key, label, sec]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            className={params.timeLimitSec === sec ? "on" : ""}
                                            disabled={!editable}
                                            onClick={() => patch({ timeLimitSec: sec })}
                                            title={`求解时间上限 ${sec} 秒`}
                                            {...V}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <div className="contour-grid" {...V}>
                                    {cell(
                                        "数量",
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.sets}
                                            disabled={!editable}
                                            onChange={(e) => patch({ sets: Math.max(1, Number(e.target.value) || 1) })}
                                            {...V}
                                        />,
                                    )}
                                </div>
                            </Block>

                            <Block
                                icon={CONTOUR_ICONS.PART}
                                title="零部件"
                                extra={group ? `${group.parts.length} 种 · ${group.totalQty} 件` : "未接料"}
                                open={openParts}
                                onToggle={() => setOpenParts((v) => !v)}
                            >
                                {group && group.parts.length > 0 ? (
                                    /* 长列表（方案 B）：列表限高 + 内部滚动 */
                                    <div className="contour-layers layout-parts-list" {...V}>
                                        {group.parts.map((part) => (
                                            <div
                                                key={part.rid}
                                                className="layout-part-row"
                                                title={`${part.name || "(未命名)"} · ${part.size || "无尺寸"} · ${part.rid}`}
                                                {...V}
                                            >
                                                <span className="layout-part-thumb" {...V}>
                                                    {part.points ? (
                                                        <svg
                                                            viewBox="0 0 40 40"
                                                            preserveAspectRatio="xMidYMid meet"
                                                            aria-hidden="true"
                                                            {...V}
                                                        >
                                                            <path
                                                                d={thumbPathOf(part.points)}
                                                                fill="none"
                                                                strokeWidth={1}
                                                                strokeLinejoin="round"
                                                                vectorEffect="non-scaling-stroke"
                                                                {...V}
                                                            />
                                                        </svg>
                                                    ) : (
                                                        <i {...V} />
                                                    )}
                                                </span>
                                                <b {...V}>{part.name || "(未命名)"}</b>
                                                <em {...V}>{part.size || "—"}</em>
                                                <span {...V}>×{part.qty}</span>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="contour-block-empty" {...V}>
                                        还没有零件 · 连核对表（数据）与 DXF/轮廓（几何）
                                    </div>
                                )}
                            </Block>
                        </div>
                    </>
                }
                note={
                    !model.hasRows
                        ? "连核对表与 DXF/轮廓后开始排版"
                        : missing > 0
                          ? `${missing} 种零件缺几何`
                          : "准备就绪 · 下方是排版预览"
                }
                footerActions={
                    /* 照轮廓卡：图标 + 文字，主键用 .generation-card-graph-run（蓝底）*/
                    <span className="contour-footer-actions" {...V}>
                        <button
                            type="button"
                            className="generation-card-run generation-card-graph-run"
                            disabled={!canRun}
                            title={
                                !editable
                                    ? "只读画布不能排版"
                                    : !group
                                      ? "还没有可排的零件"
                                      : missing > 0
                                        ? "这组有零件缺几何（上游 DXF/轮廓没连或还没解析）"
                                        : "开始排版当前分类"
                            }
                            onClick={() => {
                                // eslint-disable-next-line no-console
                                console.info("[排版] 待接入后端排样：", {
                                    category: group?.category,
                                    parts: group?.parts.length,
                                    params,
                                });
                            }}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.GRAPH_RUN }} {...V} />
                            <b {...V}>开始排版</b>
                        </button>
                    </span>
                }
            />

            {/*
              ══════ 下方面板：照标的 Teleport + anchor + node-params ══════
              挂载点 .stage（标的 Lo）、anchor=bA+km、面板=yA、展开=expanded、只读不显示=Ee
              内容：只有排版画布（用户口径）
            */}
            {/* anchorRect 为空 = 还没测到卡片位置：先不渲染，避免面板跑到画布左上角 */}
            {stageEl && anchorRect && editable
                ? createPortal(
                      <div
                          className={`generation-params-anchor${expanded ? " expanded" : ""}`}
                          style={anchorStyle}
                          {...V}
                      >
                          {expanded ? (
                              <div
                                  className="fullscreen-composer-backdrop"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                      e.stopPropagation();
                                      setExpanded(false);
                                  }}
                                  {...V}
                              />
                          ) : null}
                          <section
                              className={`node-params params-nesting${expanded ? " expanded" : ""}`}
                              style={expanded ? undefined : panelStyleOf(stageSize.w, stageSize.h, doc.scale || 1)}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => e.stopPropagation()}
                              onWheel={(e) => e.stopPropagation()}
                              {...V}
                          >
                              <button
                                  type="button"
                                  className="np-expand"
                                  title={expanded ? "还原参数面板" : "放大参数面板"}
                                  aria-label={expanded ? "还原参数面板" : "放大参数面板"}
                                  onClick={() => setExpanded((v) => !v)}
                                  {...V}
                              >
                                  <span dangerouslySetInnerHTML={{ __html: EXPAND_ICON }} {...V} />
                              </button>
                              <div className="layout-panel-canvas" {...V}>
                                  <LayoutCanvas
                                      group={group}
                                      params={params}
                                      emptyText={
                                          !model.hasRows
                                              ? "等待接料 · 连核对表（数据）与 DXF/轮廓（几何）"
                                              : !model.hasGeometry
                                                ? "有数据、缺几何 · 把 DXF 或轮廓连进来"
                                                : "这组零件还没有可用几何"
                                      }
                                  />
                              </div>
                          </section>
                      </div>,
                      stageEl,
                  )
                : null}
        </>
    );
}

/**
 * 零件轮廓 → 缩略图 SVG 路径（40×40 视图，自动缩放居中）。
 * 纯显示：只做包围盒归零 + 等比缩放，不改任何业务数据。
 */
function thumbPathOf(points: ReadonlyArray<readonly [number, number]>): string {
    const pad = 3;
    const box = 40 - pad * 2;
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
    if (!Number.isFinite(minX)) return "";
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const scale = Math.min(box / spanX, box / spanY);
    const offX = pad + (box - spanX * scale) / 2;
    const offY = pad + (box - spanY * scale) / 2;
    let d = "";
    points.forEach(([x, y], i) => {
        const px = offX + (x - minX) * scale;
        const py = offY + (box - (y - minY) * scale);
        d += `${i === 0 ? "M" : "L"}${px.toFixed(2)} ${py.toFixed(2)} `;
    });
    return d ? `${d}Z` : "";
}

/** 放大/还原图标（项目图标库没有 expand 键，此处沿用四角箭头）*/
const EXPAND_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,48V96a8,8,0,0,1-16,0V67.31L138.83,128,200,189.17A8,8,0,0,1,188.69,200.48L128,139.31,67.31,200a8,8,0,0,1-11.31-11.31L116.69,128,55.51,67.31A8,8,0,0,1,66.83,56L128,117.17,188.69,56.48A8,8,0,0,1,200,67.31L138.83,128Z"/></svg>`;
