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
    /**
     * 零部件展开状态（下拉）。
     * 默认：≤3 种展开（一眼看全），>3 种收起（零部件多时别占地方）。
     * null = 还没点过，按数量自动判定；点过之后完全听用户的。
     */
    const [openParts, setOpenParts] = useState<boolean | null>(null);
    const group = model.groups.find((g) => g.category === activeCat) ?? model.groups[0] ?? null;

    const patch = (p: Partial<BusinessLayoutParams>) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) =>
            withBusiness(n, {
                layout: { ...(businessOf(n)?.layout ?? {}), params: { ...params, ...p } },
            }),
        );
    };

    /** 实际展开与否：点过用用户的，没点过按数量（≤3 展开） */
    const partsExpanded = openParts ?? (group ? group.parts.length <= 3 : false);

    const missing = group?.missingGeo ?? 0;
    const statusText = !model.hasRows ? "等待接料" : !model.hasGeometry || missing > 0 ? "缺几何" : "就绪";
    const stateClass = !model.hasRows ? "idle" : !model.hasGeometry || missing > 0 ? "warn" : "ok";

    /** 板材规格回显 */
    const presetKey =
        BOARD_PRESETS.find(([key]) => {
            if (key === "custom") return false;
            const [w, l] = key.split("x").map(Number);
            return w === params.binWidth && l === params.binLength;
        })?.[0] ?? "custom";

    const canRun = editable && !!group && missing === 0;

    return (
        <div className="layout-card-body" {...V}>
            {/* ① 标题栏（照 mj-head）*/}
            <header className="mj-head" title="拖动排版卡片" {...V}>
                <span dangerouslySetInnerHTML={{ __html: LAYOUT_ICON }} {...V} />
                <div {...V}>
                    <b {...V}>排版</b>
                    <small {...V}>
                        {group ? `${group.category} · ${group.parts.length} 种 · ${group.totalQty} 件` : "排样工作台"}
                    </small>
                </div>
                <i className={`state-${stateClass} layout-state`} {...V}>
                    {statusText}
                </i>
            </header>

            {/* ② 画布（容器框 + 零件）*/}
            <div className="layout-canvas-box" {...V}>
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

            {/* ③ 零部件列表 —— 放在排版设置**上面**（用户第 1 条）*/}
            {/* ③ 零部件列表 —— 放在排版设置上面；用**下拉**，零件多时不占地方、不遮控件 */}
            {group ? (
                <div className="layout-parts-wrap" {...V}>
                    {/* 折叠头（点一下展开/收起）*/}
                    <button
                        type="button"
                        className={`layout-parts-toggle${partsExpanded ? " on" : ""}`}
                        aria-expanded={partsExpanded}
                        onClick={() => setOpenParts(!partsExpanded)}
                        {...V}
                    >
                        <span {...V}>零部件</span>
                        <small {...V}>
                            {group.parts.length} 种 · {group.totalQty} 件
                        </small>
                        <em {...V} />
                    </button>
                    {/* 展开：列表有最大高度，内部滚动 —— 绝不遮盖下面的控件 */}
                    {partsExpanded ? (
                        <div className="layout-parts" {...V}>
                            {group.parts.map((part) => (
                                <div key={part.rid} className="layout-part-card" title={part.rid} {...V}>
                                    {/* 轮廓缩略图：用零件真实点集画 */}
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
                    ) : null}
                </div>
            ) : null}

            {/* ④ 分类页签（多组才显示；照 mj-mode-tabs）*/}
            {model.groups.length > 1 ? (
                <div className="mj-mode-tabs layout-cat-tabs" {...V}>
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

            {/* ⑤ 引擎：下拉，占一整行（用户第 2 条）*/}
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

            {/* ⑥ 容器 / 旋转 / 规格（三列，照 mj-settings）*/}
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

            {/* ⑦ 宽 / 长 / 间隙（三列）*/}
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

            {/* ⑧ 标准（时间分段，蓝底选中）+ 数量写在它下面（用户第 3 条）*/}
            <div className="layout-field-full" {...V}>
                <span className="layout-field-label" {...V}>
                    标准
                </span>
                <div className="layout-time-tabs" {...V}>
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
                {/* 数量（套数）紧跟标准之下 */}
                <label className="layout-qty-row" {...V}>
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

            {/* ⑨ 开始排版（蓝底胶囊，照截图 5；用户第 4 条）*/}
            {/*
              开始排版 —— 直接用项目**现成按钮样式**：
                generation-card-run（基础：胶囊/高30/padding0 12/600 10px/深底）
                + generation-card-graph-run（蓝色变体：--accent 底 + --on-accent 字）
              数值全部来自 canvas-app.css，不自造。
            */}
            <button
                type="button"
                className="generation-card-run generation-card-graph-run layout-run-full"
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
                    /* 阶段 3 接后端 /api/nesting；先占住入口 */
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
    /* 居中偏移 */
    const offX = pad + (box - spanX * scale) / 2;
    const offY = pad + (box - spanY * scale) / 2;
    let d = "";
    points.forEach(([x, y], i) => {
        const px = offX + (x - minX) * scale;
        /* y 翻转：mm 向上 / SVG 向下 */
        const py = offY + (box - (y - minY) * scale) + (pad - pad);
        d += `${i === 0 ? "M" : "L"}${px.toFixed(2)} ${py.toFixed(2)} `;
    });
    return d ? `${d}Z` : "";
}

/** 标题图标 */
const LAYOUT_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16 0,0 0,24,56V200a16,16 0,0 0,16,16H216a16,16 0,0 0,16-16V56A16,16 0,0 0,216,40ZM40,56H88V96H40Zm0,56H88v48H40Zm0,104V160H88v56Zm176,0H104V160h112Zm0-72H104V96h112Z"/></svg>`;

/** 运行图标 */
const RUN_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M232.49,80.49l-128,128a12,12 0,0,1-17,0l-56-56a12,12 0,1,1,17-17L96,183l119.51-119.52a12,12 0,0 1,17,17Z"/></svg>`;
