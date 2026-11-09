/**
 * 排版节点（卡片正文）—— **完全照标的「生成输入卡」的结构与类名**。
 *
 * ══════════ 结构依据（标的源码逐行对应）══════════
 *   本项目 `src/app/editor/nodes/GeneratorNode.tsx` 就是标的发生成卡的复刻，
 *   它的 DOM（标的 `div.node-visual` 链）：
 *
 *     div.node-visual
 *       div.generation-input-summary[data-generation-input-id]
 *         header.generation-input-card-head        ← b「生成输入」+ .generation-input-mode
 *         div.generation-input-badges              ← 小胶囊行
 *         div.generation-input-card-empty          ← 空态框
 *         section.generation-public-panel          ← 「素材传输」块（标题行 + 开关）
 *         section.generation-public-panel          ← 「图片压缩」块
 *         p.generation-input-card-prompt           ← 底部提示
 *       div.generation-card-actions                ← 右下角按钮组（运行 / 一键运行）
 *
 *   排版卡照此逐项填：
 *     标题「排版」· 徽标（分类/种/件/引擎/时间）· 参数块 · 标准块 · 零部件块 · 提示 · 「开始排版」
 *
 * ══════════ 面板依据（标的 entry.js 实证位置）══════════
 *   char 2226660  anchor 渲染块：
 *       Teleport({ to: Lo.value || "body", disabled: Yo.value !== a.id })
 *         div.generation-params-anchor   class={expanded}  style=bA(card)
 *           div.fullscreen-composer-backdrop            （仅展开时）
 *           div.node-params[params-<kind>]              style=hA(card)
 *             button.np-expand
 *             …内容
 *
 *   char 1655159  yA(t, e)（e = viewport {x,y,scale}；wn = Lo.clientWidth/Height）：
 *       n = max(260, wn.w - 32);  i = max(320, wn.h - 48)
 *       s = min(720, n);          r = 258
 *       u = max(MIN_VALUE, e.scale)
 *       v = min(1, n/s, i/r);     y = min(1.1, n/s, i/r)      ← Zce = 1.1
 *       w = v * max(1, y / u)
 *       → { width: `${s}px`, transform: `translate(-50%, 10px) scale(${w})`,
 *           transformOrigin: "top center", marginLeft: 0, marginTop: 0 }
 *
 *   char 1656049  bA(t)：
 *       Yo === t.id ? { left: "0px", top: "0px" } : { width: `${t.w}px`, height: `${Yt(t)}px` }
 *
 *   char 1656430  km()：anchor.style.left = card.x; anchor.style.top = card.y
 *   char 872862   Lo = r(null)，char 1881366 里 ref: Lo 挂在 div.stage → **Teleport 目标是 .stage**
 *   char 852020   Ee = I.value?.access !== "read"  → 只读画布不显示面板
 *   char 1046796  rw：只有"当前唯一选中的那张生成卡"才渲染面板
 *   char 1658972  J8 / qr：点 np-expand 切换展开，再点还原
 *
 * ══════════ 本项目的等价实现 ══════════
 *   · .stage 元素：本项目的 `<div className="stage">`（EditorStage 里），
 *     clientWidth/Height 就是可用视口 → 对应标的的 wn
 *   · anchor 位置：标的用卡片**世界坐标**（因为它的 anchor 与卡片同处画布层）；
 *     本项目 .stage 内层还有 .viewport-layer(translate) + .world(scale)，
 *     anchor 挂在 .stage 下、与卡片不在同一变换层，所以这里换算成
 *     **stage 内坐标**：x*scale + viewport.x（Executed by localToStage）
 *   · 面板样式：完全用既有 `.node-params` / `.np-expand` / `.generation-params-anchor`（不新造）
 *   · 面板内容：只有排版画布（用户口径 2026-11-09）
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
 * 标的 `yA(t, e)` 的等价实现（char 1655159，逐行照抄算式）。
 *
 * @param stageW / stageH  `.stage` 的 clientWidth/Height（标的 wn）
 * @param scale            画布缩放（标的 e.scale）
 * @returns 面板的内联样式（width + transform 缩放补偿）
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
     * ★ 关键：标的 `const u = Math.max(MIN_VALUE, e.scale)` 里 e = viewport，
     * 而标的 viewport.scale 的语义与我们的 zoom 相反（本项目 useViewportInteraction 的
     * zoomAtPoint 是 `next = scale * factor`，放大时 scale 变大）。
     * 标的是「放大 → u 变小 → y/u 变大 → 面板也放大」，所以这里必须传 1/zoom，
     * 否则就会出现「上面卡片放大、下面面板缩小」（实测比例 2.64 → 1.20）。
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

    /** 零部件块展开（照 .generation-public-panel.on 的开关语义） */
    const [openParts, setOpenParts] = useState<boolean | null>(null);
    /** 参数块展开（默认收起，同标的「素材传输」默认关） */
    const [openParams, setOpenParams] = useState(false);
    /** 标准块展开 */
    const [openStandard, setOpenStandard] = useState(false);

    /**
     * 面板的展开态（标的 Yo：哪张卡处于放大态）。
     * 本项目一个画布只有一张排版卡，所以布尔即可。
     */
    const [expanded, setExpanded] = useState(false);

    /**
     * anchor 的挂载点 = `.stage`（标的 Lo，char 872862 / 1881366）。
     * 同时读它的 clientWidth/Height 当作标的的 wn（char 1106461）。
     */
    const [stageEl, setStageEl] = useState<HTMLElement | null>(null);
    const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

    /**
     * anchor 在 `.stage` 里的位置（等价于标的 km() 写 left/top）。
     *
     * 为什么不用 node.x/node.y 直接算：标的 anchor 与卡片同处画布变换层，
     *   所以世界坐标可直接用；本项目的 anchor 挂在 `.stage` 下（在
     *   .viewport-layer(translate) → .world(scale) 之外），坐标系不同，
     *   因此改成**实测**：卡片 DOM 矩形 − stage 矩形，得到的正是 stage 内坐标。
     *   画布平移/缩放会改变这两个矩形 → 用 MutationObserver 盯 transform 变化后重测
     *   （等价于标的每次变换后重跑 km() 的 w1()）。
     */
    const [anchorRect, setAnchorRect] = useState<{ left: number; top: number; w: number; h: number } | null>(null);

    useEffect(() => {
        const stage = document.querySelector(".stage") as HTMLElement | null;
        setStageEl(stage);
        if (!stage) return;

        const measure = () => {
            const card = document.querySelector(`[data-card-id="${node.id}"]`) as HTMLElement | null;
            if (!card) return;
            const sRect = stage.getBoundingClientRect();
            const cRect = card.getBoundingClientRect();
            setStageSize({ w: stage.clientWidth, h: stage.clientHeight });
            setAnchorRect({
                left: cRect.left - sRect.left,
                top: cRect.top - sRect.top,
                w: cRect.width,
                h: cRect.height,
            });
        };

        measure();
        window.addEventListener("resize", measure);

        /* 画布平移改 .viewport-layer 的 transform、缩放改 .world 的 transform，
           盯这两个元素的 style 变化即可（不轮询）。 */
        const viewportLayer = stage.querySelector(".viewport-layer");
        const world = stage.querySelector(".world");
        const mo = new MutationObserver(measure);
        if (viewportLayer) mo.observe(viewportLayer, { attributes: true, attributeFilter: ["style"] });
        if (world) mo.observe(world, { attributes: true, attributeFilter: ["style"] });

        return () => {
            window.removeEventListener("resize", measure);
            mo.disconnect();
        };
    }, [node.id, node.x, node.y, node.w, node.h]);

    const group = model.groups[0] ?? null;
    const partsExpanded = openParts ?? (group ? group.parts.length <= 3 : false);

    const patch = (p: Partial<BusinessLayoutParams>) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) =>
            withBusiness(n, {
                layout: { ...(businessOf(n)?.layout ?? {}), params: { ...params, ...p } },
            }),
        );
    };

    const missing = group?.missingGeo ?? 0;
    const statusText = !model.hasRows ? "等待接料" : !model.hasGeometry ? "缺几何" : missing > 0 ? "缺几何" : "就绪";

    const presetKey =
        BOARD_PRESETS.find(([key]) => {
            if (key === "custom") return false;
            const [w, l] = key.split("x").map(Number);
            return w === params.binWidth && l === params.binLength;
        })?.[0] ?? "custom";

    const canRun = editable && !!group && missing === 0;

    /**
     * anchor 的定位（照标的 bA/km，char 1656049 / 1656430）：
     *   展开态 → left:0 top:0（标的 bA 的 `Yo === t.id` 分支）
     *   默认态 → left/top = 卡片在 stage 内的位置，宽高 = 卡片宽高
     */
    const anchorStyle: React.CSSProperties = expanded
        ? { left: "0px", top: "0px" }
        : {
              left: `${anchorRect?.left ?? 0}px`,
              top: `${anchorRect?.top ?? 0}px`,
              width: `${anchorRect?.w ?? node.w}px`,
              height: `${anchorRect?.h ?? node.h}px`,
          };

    return (
        <>
            {/* ══════ 卡片正文：结构与类名照 GeneratorNode ══════ */}
            <div className="node-visual" {...V}>
                {/* paddingBottom:52 —— 标的用 .node.kind-generator .generation-input-summary{padding-bottom:52px}
                    给 absolute 定位的 .generation-card-actions 留底部空间；我们 kind 是 panel，用内联等价实现 */}
                <div
                    className="generation-input-summary"
                    data-generation-input-id={node.id}
                    style={{ paddingBottom: 52 }}
                    {...V}
                >
                    {/* 标题行：b 11px/650 + .generation-input-mode（9px）*/}
                    <header className="generation-input-card-head" {...V}>
                        <b {...V}>排版</b>
                        <div className="generation-input-mode is-inline" {...V}>
                            <span dangerouslySetInnerHTML={{ __html: LAYOUT_ICON }} {...V} />
                            <b {...V}>{statusText}</b>
                        </div>
                    </header>

                    {/* 徽标行：h19 小胶囊 / 8.5px / weight650 */}
                    <div className="generation-input-badges" {...V}>
                        {group ? (
                            <>
                                <span {...V}>{group.category}</span>
                                <span {...V}>{group.parts.length} 种</span>
                                <span {...V}>{group.totalQty} 件</span>
                            </>
                        ) : (
                            <span {...V}>未接料</span>
                        )}
                        <span {...V}>{params.engine === "nestfab" ? "NestFab" : "sparrow"}</span>
                        <span {...V}>{params.timeLimitSec}s</span>
                    </div>

                    {/* 空态框：照 .generation-input-card-empty（虚线框 min-height 72）*/}
                    {!group ? (
                        <div className="generation-input-card-empty" {...V}>
                            暂无排版数据
                        </div>
                    ) : null}

                    {/* 参数块：照 .generation-public-panel（标题行 h30 + 27×16 开关）*/}
                    <section className={`generation-public-panel${openParams ? " on" : ""}`} {...V}>
                        <div className="generation-public-head" {...V}>
                            <span dangerouslySetInnerHTML={{ __html: PARAMS_ICON }} {...V} />
                            <div {...V}>
                                <b {...V}>排版参数</b>
                                <small {...V}>
                                    {params.containerKind === "sheet"
                                        ? "板材"
                                        : params.containerKind === "strip"
                                          ? "条带"
                                          : "不规则"}
                                </small>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={openParams}
                                title="打开排版参数设置"
                                onClick={() => setOpenParams((v) => !v)}
                                {...V}
                            >
                                <em {...V} />
                            </button>
                        </div>
                        {openParams ? (
                            <div className="generation-public-body" {...V}>
                                {/* 引擎：整行。用 .mj-settings 单列（复用它的 label/select 真实样式）*/}
                                <div className="mj-settings" style={{ gridTemplateColumns: "1fr" }} {...V}>
                                    <label {...V}>
                                        <span {...V}>引擎</span>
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
                                        </select>
                                    </label>
                                </div>
                                {/* 容器 / 旋转 / 规格：三列（.mj-settings 既有样式）*/}
                                <div className="mj-settings" {...V}>
                                    <label {...V}>
                                        <span {...V}>容器</span>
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
                                        </select>
                                    </label>
                                    <label {...V}>
                                        <span {...V}>旋转</span>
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
                                        </select>
                                    </label>
                                    <label {...V}>
                                        <span {...V}>规格</span>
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
                                        </select>
                                    </label>
                                </div>
                                {/* 宽 / 长 / 间隙：三列 */}
                                <div className="mj-settings" {...V}>
                                    <label {...V}>
                                        <span {...V}>宽 mm</span>
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.binWidth}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ binWidth: Math.max(1, Number(e.target.value) || 1) })
                                            }
                                            {...V}
                                        />
                                    </label>
                                    <label {...V}>
                                        <span {...V}>长 mm</span>
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.binLength}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ binLength: Math.max(1, Number(e.target.value) || 1) })
                                            }
                                            {...V}
                                        />
                                    </label>
                                    <label {...V}>
                                        <span {...V}>间隙 mm</span>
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
                                        />
                                    </label>
                                </div>
                            </div>
                        ) : null}
                    </section>

                    {/* 标准块：时间分段 + 数量 */}
                    <section className={`generation-public-panel${openStandard ? " on" : ""}`} {...V}>
                        <div className="generation-public-head" {...V}>
                            <span dangerouslySetInnerHTML={{ __html: STANDARD_ICON }} {...V} />
                            <div {...V}>
                                <b {...V}>标准</b>
                                <small {...V}>
                                    {TIME_PRESETS.find(([, , sec]) => sec === params.timeLimitSec)?.[1] ?? "标准"} ·{" "}
                                    {params.timeLimitSec} 秒 · {params.sets} 次
                                </small>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={openStandard}
                                title="打开标准设置"
                                onClick={() => setOpenStandard((v) => !v)}
                                {...V}
                            >
                                <em {...V} />
                            </button>
                        </div>
                        {openStandard ? (
                            <div className="generation-public-body" {...V}>
                                {/* 时间分段：.mj-mode-tabs（三格 / 28 高 / 蓝底选中）*/}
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
                                {/* 数量：写在分段下面 */}
                                <div className="mj-settings" {...V}>
                                    <label {...V}>
                                        <span {...V}>数量</span>
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.sets}
                                            disabled={!editable}
                                            onChange={(e) => patch({ sets: Math.max(1, Number(e.target.value) || 1) })}
                                            {...V}
                                        />
                                    </label>
                                </div>
                            </div>
                        ) : null}
                    </section>

                    {/* 零部件块：标题行 + 开关 + 列表（复用轮廓卡的行样式 .contour-layer-row）*/}
                    {group ? (
                        <section className={`generation-public-panel${partsExpanded ? " on" : ""}`} {...V}>
                            <div className="generation-public-head" {...V}>
                                <span dangerouslySetInnerHTML={{ __html: PARTS_ICON }} {...V} />
                                <div {...V}>
                                    <b {...V}>零部件</b>
                                    <small {...V}>
                                        {group.parts.length} 种 · {group.totalQty} 件
                                    </small>
                                </div>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={partsExpanded}
                                    title="打开零部件列表"
                                    onClick={() => setOpenParts(!partsExpanded)}
                                    {...V}
                                >
                                    <em {...V} />
                                </button>
                            </div>
                            {partsExpanded ? (
                                <div className="generation-public-body" {...V}>
                                    {/* 长列表优化（方案 B）：列表自身设高度上限 + 内部滚动（数值 180 取自标的列表惯例）*/}
                                    <div className="contour-layers layout-parts-list" {...V}>
                                        {group.parts.map((part) => (
                                            <div
                                                key={part.rid}
                                                className="layout-part-row"
                                                title={`${part.name || "(未命名)"} · ${part.size || "无尺寸"} · ${part.rid}`}
                                                {...V}
                                            >
                                                {/* 缩略图：18×18（照 .contour-thumb）*/}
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
                                                {/* 名称：10px/500（照 .contour-layer-row > b）*/}
                                                <b {...V}>{part.name || "(未命名)"}</b>
                                                {/* 尺寸：9px/600 灰（照 .contour-layer-row > em）*/}
                                                <em {...V}>{part.size || "—"}</em>
                                                {/* 数量：9px/500 靠右（照 .contour-layer-row > span）*/}
                                                <span {...V}>×{part.qty}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                        </section>
                    ) : null}

                    {/* 底部提示：照 .generation-input-card-prompt（上边框 + 10.5px）*/}
                    <p className="generation-input-card-prompt" {...V}>
                        {!model.hasRows
                            ? "连核对表与 DXF/轮廓后开始排版"
                            : !model.hasGeometry
                              ? "有数据、缺几何 · 把 DXF 或轮廓连进来"
                              : missing > 0
                                ? `${missing} 种零件缺几何`
                                : "准备就绪"}
                    </p>
                </div>

                {/* 按钮组：照 .generation-card-actions（右下角并排）*/}
                <div className="generation-card-actions" {...V}>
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
                        <span dangerouslySetInnerHTML={{ __html: RUN_ICON }} {...V} />
                        <b {...V}>开始排版</b>
                    </button>
                </div>
            </div>

            {/*
              ══════ 下方面板：照标的 Teleport + anchor + node-params ══════
              挂载点 .stage（标的 Lo）、anchor 定位/尺寸照 bA+km、
              面板尺寸与缩放补偿照 yA、展开态照 .node-params.expanded、
              显示条件照标的 Ee（只读不显示）。
              面板内容：只有排版画布（用户口径）。
            */}
            {stageEl && editable
                ? createPortal(
                      <div
                          className={`generation-params-anchor${expanded ? " expanded" : ""}`}
                          style={anchorStyle}
                          {...V}
                      >
                          {expanded ? (
                              /* 照标的：展开时的遮罩，点它还原 */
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
                              {/* 放大/还原按钮：照 .np-expand（26×26 / 右上 8/8）*/}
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
                              {/* 唯一内容：排版画布 */}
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

/** 标题图标（排版/层叠语义） */
const LAYOUT_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M200,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V40A16,16,0,0,0,200,24Zm0,192H56V40H200Z"/><path d="M168,72H88a8,8,0,0,0-8,8v96a8,8,0,0,0,8,8h80a8,8,0,0,0,8-8V80A8,8,0,0,0,168,72Zm-8,96H96V88h64Z"/></svg>`;

/** 参数图标（滑杆语义） */
const PARAMS_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M72,104H24a8,8,0,0,1,0-16H72a8,8,0,0,1,0,16Zm0,32a8,8,0,0,0,0,16h48a8,8,0,0,0,0-16Zm0-64a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16ZM96,216H24a8,8,0,0,1,0-16H96a8,8,0,0,1,0,16Zm136-8H168a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16ZM232,96a8,8,0,0,1-8,8H152a8,8,0,0,1,0-16h72A8,8,0,0,1,232,96Z"/></svg>`;

/** 标准/计时图标 */
const STANDARD_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M128,40a96,96,0,1,0,96,96A96.11,96.11,0,0,0,128,40Zm0,176a80,80,0,1,1,80-80A80.09,80.09,0,0,1,128,216Zm64-88a8,8,0,0,1-8,8H128a8,8,0,0,1-8-8V72a8,8,0,0,1,16,0v48h48A8,8,0,0,1,192,128Z"/></svg>`;

/** 零部件图标（列表语义） */
const PARTS_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM40,72H88v40H40Zm0,56H88v40H40Zm0,56V184H88v-16Zm176,0H104V184h112Zm0-56H104V128h112Zm0-56H104V72h112Z"/></svg>`;

/** 运行图标 */
const RUN_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M240,128a15.79,15.79,0,0,1-7.94,13.64l-144,88A16,16,0,0,1,64,216V40a16,16,0,0,1,24.06-13.64l144,88A15.79,15.79,0,0,1,240,128Z"/></svg>`;

/** 放大/还原图标（四角箭头） */
const EXPAND_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,48V96a8,8,0,0,1-16,0V67.31L138.83,128,200,189.17A8,8,0,0,1,188.69,200.48L128,139.31,67.31,200a8,8,0,0,1-11.31-11.31L116.69,128,55.51,67.31A8,8,0,0,1,66.83,56L128,117.17,188.69,56.48A8,8,0,0,1,200,67.31L138.83,128Z"/></svg>`;
