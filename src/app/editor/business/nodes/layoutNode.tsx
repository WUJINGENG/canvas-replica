/**
 * 排版节点（卡片正文）—— 照 **Midjourney 卡（mj-\*）** 的排版方式重做。
 *
 * 为什么照它（用户 2026-11-09）：MJ 卡把设置做成「标签在上 + 控件在下 + 三列成组」，
 *   信息密度高、层次清楚，不是一格一格平铺。排版卡要同样的做法。
 *
 * 数值全部照抄 `canvas-app.css` 里 `.mj-*` 的真实值（不是估的）：
 *   .mj-row/.mj-settings  grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px
 *   label                 display:grid; gap:4px
 *   label>span            color:--ink-faint; font-size:8.5px
 *   select/input          height:28px; padding:0 8px; border:1px solid --canvas-input-line;
 *                         border-radius:8px; background:--canvas-param-fill; font-size:9.5px
 *   .mj-engine-row        grid-template-columns:1fr 1.35fr
 *   .mj-mode-tabs         grid; repeat(3,1fr); gap:4px; padding:3px; radius:10px; bg:--canvas-param-fill
 *   .mj-mode-tabs button  min-height:28px; radius:7px; font-size:9px
 *   button.on             bg:--canvas-param-active; color:--canvas-param-active-text; font-weight:700
 *   .midjourney-card-body flex column; gap:10px; padding:14px
 *
 * ══════════ 数据口径（不变）══════════
 *   rows ← 核对表（分类/名称/尺寸/数量/行身份）· parts ← DXF/轮廓（几何）
 *   分类/零件列表是派生（layoutModelOf 实时算），只有 params/results/containers 落库。
 */
import { useMemo, useState } from "react";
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

    const [activeCat, setActiveCat] = useState<string | null>(null);
    /** 零部件折叠（照 .generation-public-panel.on 的开关语义）*/
    const [openParts, setOpenParts] = useState<boolean | null>(null);
    /** 下方排版画布面板显隐 */
    const [openCanvas, setOpenCanvas] = useState(true);

    const group = model.groups.find((g) => g.category === activeCat) ?? model.groups[0] ?? null;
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

    return (
        <>
            {/* 卡片正文：容器/间距/内边距全部照 .generation-input-summary（grid + gap10 + padding14）*/}
            <div className="generation-input-summary" {...V}>
                {/* 标题行：照 .generation-input-card-head（flex 两端 + b 11px/650）*/}
                <header className="generation-input-card-head" {...V}>
                    <b {...V}>排版</b>
                    <div className="generation-input-mode is-inline" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: LAYOUT_ICON }} {...V} />
                        <b {...V}>{statusText}</b>
                    </div>
                </header>

                {/* 徽标行：照 .generation-input-badges（h19 pill / 8.5px / weight650）*/}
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
                    <span {...V}>
                        {params.timeLimitSec}s
                    </span>
                </div>

                {/* 分类页签：多组时显示（复用 mj-mode-tabs 的三列分段数值）*/}
                {model.groups.length > 1 ? (
                    <div className="mj-mode-tabs" {...V}>
                        {model.groups.map((g) => (
                            <button
                                key={g.category}
                                type="button"
                                className={g.category === group?.category ? "on" : ""}
                                title={`${g.category} · ${g.parts.length} 种 / ${g.totalQty} 件`}
                                onClick={() => setActiveCat(g.category)}
                                {...V}
                            >
                                {g.category}
                            </button>
                        ))}
                    </div>
                ) : null}

                {/* ① 素材传输面板形态：引擎 / 容器 / 尺寸 —— 用 .generation-public-panel */}
                <section className="generation-public-panel on" {...V}>
                    <div className="generation-public-head" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: PARAMS_ICON }} {...V} />
                        <div {...V}>
                            <b {...V}>排版参数</b>
                            <small {...V}>{params.containerKind === "sheet" ? "板材" : params.containerKind === "strip" ? "条带" : "不规则"}</small>
                        </div>
                        <button type="button" role="switch" aria-checked disabled title="常开" {...V}>
                            <em {...V} />
                        </button>
                    </div>
                    <div className="generation-public-body" {...V}>
                        {/* 引擎：整行 */}
                        <label className="layout-field-full" {...V}>
                            <span {...V}>引擎</span>
                            <select
                                value={params.engine}
                                disabled={!editable}
                                onChange={(e) => patch({ engine: e.target.value as BusinessLayoutParams["engine"] })}
                                {...V}
                            >
                                <option value="sparrow">sparrow</option>
                                <option value="nestfab">NestFab</option>
                            </select>
                        </label>
                        {/* 容器 / 旋转 / 规格 */}
                        <div className="mj-settings layout-row-3" {...V}>
                            <label {...V}>
                                <span {...V}>容器</span>
                                <select
                                    value={params.containerKind}
                                    disabled={!editable}
                                    onChange={(e) =>
                                        patch({ containerKind: e.target.value as BusinessLayoutParams["containerKind"] })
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
                                    onChange={(e) => patch({ rotations: e.target.value as BusinessLayoutParams["rotations"] })}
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
                        {/* 宽 / 长 / 间隙 */}
                        <div className="mj-settings layout-row-3" {...V}>
                            <label {...V}>
                                <span {...V}>宽 mm</span>
                                <input
                                    type="number"
                                    min={1}
                                    value={params.binWidth}
                                    disabled={!editable}
                                    onChange={(e) => patch({ binWidth: Math.max(1, Number(e.target.value) || 1) })}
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
                                    onChange={(e) => patch({ binLength: Math.max(1, Number(e.target.value) || 1) })}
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
                                    onChange={(e) => patch({ spacing: Math.max(0, Number(e.target.value) || 0) })}
                                    {...V}
                                />
                            </label>
                        </div>
                    </div>
                </section>

                {/* ② 标准：时间分段 + 数量（照 .generation-public-panel 形态）*/}
                <section className="generation-public-panel on" {...V}>
                    <div className="generation-public-head" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: RUN_ICON }} {...V} />
                        <div {...V}>
                            <b {...V}>标准</b>
                            <small {...V}>
                                {TIME_PRESETS.find(([, , sec]) => sec === params.timeLimitSec)?.[1] ?? "标准"} · {params.timeLimitSec} 秒
                            </small>
                        </div>
                        <button type="button" role="switch" aria-checked disabled title="常开" {...V}>
                            <em {...V} />
                        </button>
                    </div>
                    <div className="generation-public-body" {...V}>
                        {/* 时间档：三格分段（mj-mode-tabs 真实数值）*/}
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
                        {/* 数量：紧接其下 */}
                        <label className="layout-field-full" {...V}>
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
                </section>

                {/* ③ 零部件（照 .generation-public-panel + 轮廓节点列表行）*/}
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
                                onClick={() => setOpenParts(!partsExpanded)}
                                {...V}
                            >
                                <em {...V} />
                            </button>
                        </div>
                        {partsExpanded ? (
                            <div className="generation-public-body" {...V}>
                                <div className="contour-layers" {...V}>
                                    {group.parts.map((part) => (
                                        <div key={part.rid} className="contour-layer-row" title={part.rid} {...V}>
                                            <span className="layout-part-thumb" {...V}>
                                                {part.points ? (
                                                    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" {...V}>
                                                        <path d={thumbPathOf(part.points)} {...V} />
                                                    </svg>
                                                ) : (
                                                    <em {...V}>缺</em>
                                                )}
                                            </span>
                                            <span className="layout-part-text" {...V}>
                                                <b {...V}>{part.name || "(未命名)"}</b>
                                                <small {...V}>{part.size || "—"}</small>
                                            </span>
                                            <span className="layout-part-qty" {...V}>
                                                ×{part.qty}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                    </section>
                ) : null}

                {/* ④ 底部提示（照 .generation-input-card-prompt：上边框 + 10.5px）*/}
                <p className="generation-input-card-prompt" {...V}>
                    {!model.hasRows
                        ? "连核对表（分类/数量）与 DXF/轮廓（几何）后开始排版"
                        : !model.hasGeometry
                          ? "有数据、缺几何 · 把 DXF 或轮廓连进来"
                          : missing > 0
                            ? `${missing} 种零件缺几何，补齐后才能排`
                            : "准备就绪，点下方开始排版"}
                </p>
            </div>

            {/*
              下方排版画布面板 —— 照标的 .node-params 的真实形态：
                width:660px; min-height:284px; padding:12px 13px 11px; radius:16px;
                bg:--canvas-composer-surface; shadow:0 14px 34px -24px #00000080
              右上角 26×26 展开按钮（照 .np-expand）。
            */}
            <section className="layout-dock" {...V}>
                <div className="layout-dock-head" {...V}>
                    <b {...V}>排版画布</b>
                    <small {...V}>{group ? `${group.parts.length} 种 · ${group.totalQty} 件` : "未接料"}</small>
                </div>
                <button
                    type="button"
                    className="layout-dock-expand"
                    aria-expanded={openCanvas}
                    title={openCanvas ? "收起画布" : "展开画布"}
                    onClick={() => setOpenCanvas((v) => !v)}
                    {...V}
                >
                    <span dangerouslySetInnerHTML={{ __html: EXPAND_ICON }} {...V} />
                </button>
                {openCanvas ? (
                    <div className="layout-dock-canvas" {...V}>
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
                ) : null}
                {/* 底部工具条（照 .np-bar min-height 34）*/}
                <div className="layout-dock-bar" {...V}>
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
            </section>


        </>
    );
}

/**
 * 零件轮廓 → 缩略图 SVG 路径（40×40 视图，自动缩放居中）。
 * 纯显示用途：只做包围盒归零 + 等比缩放，不改任何业务数据。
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
        /* y 翻转：mm 向上 / SVG 向下 */
        const py = offY + (box - (y - minY) * scale);
        d += `${i === 0 ? "M" : "L"}${px.toFixed(2)} ${py.toFixed(2)} `;
    });
    return d ? `${d}Z` : "";
}

/** 展开/收起图标（四角箭头，照 .np-expand 语义） */
const EXPAND_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,48V96a8,8,0,0,1-16,0V67.31L138.83,128,200,189.17A8,8,0,0,1,188.69,200.48L128,139.31,67.31,200a8,8,0,0,1-11.31-11.31L116.69,128,55.51,67.31A8,8,0,0,1,66.83,56L128,117.17,188.69,56.48A8,8,0,0,1,200,67.31L138.83,128Z"/></svg>`;

/** 参数图标（滑杆语义，与轮廓节点「参数」块同义） */
const PARAMS_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M72,104H24a8,8,0,0,1,0-16H72a8,8,0,0,1,0,16Zm0,32a8,8,0,0,0,0,16h48a8,8,0,0,0,0-16Zm0-64a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16ZM96,216H24a8,8,0,0,1,0-16H96a8,8,0,0,1,0,16Zm136-8H168a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16ZM232,96a8,8,0,0,1-8,8H152a8,8,0,0,1,0-16h72A8,8,0,0,1,232,96Z"/></svg>`;

/** 零部件图标（列表语义） */
const PARTS_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16 0,0 0,24,56V200a16,16 0,0 0,16,16H216a16,16 0,0 0,16-16V56A16,16 0,0 0,216,40ZM40,72H88v40H40Zm0,56H88v40H40Zm0,56V184H88v-16Zm176,0H104V184h112Zm0-56H104V128h112Zm0-56H104V72h112Z"/></svg>`;

/** 标题图标 */
const LAYOUT_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16 0,0 0,24,56V200a16,16 0,0 0,16,16H216a16,16 0,0 0,16-16V56A16,16 0,0 0,216,40ZM40,56H88V96H40Zm0,56H88v48H40Zm0,104V160H88v56Zm176,0H104V160h112Zm0-72H104V96h112Z"/></svg>`;

/** 运行图标 */
const RUN_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M232.49,80.49l-128,128a12,12 0,0,1-17,0l-56-56a12,12 0,1,1,17-17L96,183l119.51-119.52a12,12 0,0 1,17,17Z"/></svg>`;
