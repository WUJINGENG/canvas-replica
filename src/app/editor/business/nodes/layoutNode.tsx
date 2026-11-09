/**
 * 排版节点（卡片正文）—— 排样工作台的卡片态。
 *
 * ══════════ 它接什么（用户 2026-11-09 口径）══════════
 *   · rows  ← 核对表：分类（类别列）/ 名称 / 尺寸 / 数量 / 行身份
 *   · parts ← DXF 节点或轮廓节点：几何（点集）
 *   两者都是"线只传数据"的直接体现；**分类 = 一料一组，不同材料不能混排**。
 *
 * ══════════ 什么存节点、什么不存 ══════════
 *   · 存：`business.layout.params`（用户设的参数）、`results`（算过的最优解）、`containers`（手导容器）
 *   · **不存**：分类与零件列表 —— 它们是上游数据的派生结果（`layoutModelOf` 纯函数实时算），
 *     存下来就等于造第二份真相（断线还留着），违反数据唯一性。
 *
 * ══════════ 视觉 ══════════
 *   外壳 BizPanelShell + 折叠区块 BizBlock + contour-* 样式类，
 *   与轮廓节点**同一套**（用户口径：按轮廓节点那个 UI 风格做，两者很像）。
 */
import { useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { GENERATOR_ICONS } from "../../nodes/generatorIcons";
import { businessOf, withBusiness, type BusinessLayoutParams } from "../types";
import { layoutModelOf } from "../flow/queries";
import { BizPanelShell } from "../panel/BizPanelShell";
import { CONTOUR_ICONS } from "./contourIcons";
import { BizBlock as Block } from "./BizBlock";
import { LayoutCanvas } from "./LayoutCanvas";

/**
 * 排版默认参数。
 *
 * 字段口径来自源项目 `studio/src/model.ts` 的 Settings：
 *   materialWidthMm（材料宽）→ binWidth · clearanceMm（间隙）→ spacing
 *   timeLimitSeconds → timeLimitSec · containerOutline → containers
 * 板材长 / 边距 / 套数是我们后端接口额外的，给保守默认。
 */
export const DEFAULT_LAYOUT_PARAMS: BusinessLayoutParams = {
    engine: "sparrow", // 源项目默认引擎
    containerKind: "sheet",
    binWidth: 1000, // 材料宽（mm）
    binLength: 2000, // 板材长（mm）
    rotations: "free",
    spacing: 0,
    margin: 10,
    timeLimitSec: 30,
    sets: 1,
};

/**
 * 分段选择器：固定少选项用它（不是下拉）。
 * 样式复用项目已有的 `.llm-mode-switch`（灰底 + 亮底选中 + 圆角），与目标站截图同款。
 * 只做"值 + 选项 + 回调"，不持有状态（值由节点参数管）。
 */
function Seg<T extends string>({
    value,
    options,
    disabled,
    onChange,
}: {
    value: T;
    options: ReadonlyArray<readonly [T, string]>;
    disabled?: boolean;
    onChange: (next: T) => void;
}) {
    return (
        <div className="llm-mode-switch" {...V}>
            {options.map(([key, label]) => (
                <button
                    key={key}
                    type="button"
                    className={key === value ? "on" : ""}
                    disabled={disabled}
                    onClick={() => onChange(key)}
                    {...V}
                >
                    <em {...V}>{label}</em>
                </button>
            ))}
        </div>
    );
}

/**
 * 常用板材规格（下拉用）。value = "宽x长"；custom 表示当前尺寸不在列表里。
 * 板材行业常见规格；用户选了就直填 binWidth/binLength，不改变其它参数。
 */
const BOARD_PRESETS: ReadonlyArray<readonly [string, string]> = [
    ["1220x2440", "1220 × 2440"],
    ["2440x1220", "2440 × 1220"],
    ["1000x2000", "1000 × 2000"],
    ["1500x3000", "1500 × 3000"],
    ["custom", "自定义"],
];

export function LayoutNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);

    /**
     * BodyDoc.connections() 给的是精简形状（from/to/toPort），
     * 而 layoutModelOf / sourcesOfNode 要完整 ConnectionModel —— 显式补齐。
     * （与轮廓节点 asConnections 同口径：缺的端口填空串，不猜。）
     */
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

    /* 派生：分类 + 零件（不写节点，纯函数实时算） */
    const model = useMemo(() => layoutModelOf(doc.allNodes(), conns, node.id), [doc, conns, node.id]);

    const data = businessOf(node)?.layout;
    const params: BusinessLayoutParams = { ...DEFAULT_LAYOUT_PARAMS, ...(data?.params ?? {}) };

    /** 当前选中的分类（用户点页签）；不设则第一组 */
    const [activeCat, setActiveCat] = useState<string | null>(null);
    const group = model.groups.find((g) => g.category === activeCat) ?? model.groups[0] ?? null;

    const [openParams, setOpenParams] = useState(true);
    const [openParts, setOpenParts] = useState(true);

    /** 参数改动：唯一写入口（只动 business.layout.params） */
    const patchParams = (patch: Partial<BusinessLayoutParams>) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) =>
            withBusiness(n, {
                layout: { ...(businessOf(n)?.layout ?? {}), params: { ...params, ...patch } },
            }),
        );
    };

    /* 顶部状态：没接料 / 有料没几何 / 有件缺几何 / 可排 */
    const missing = group?.missingGeo ?? 0;
    const status = !model.hasRows
        ? "等待接料"
        : !model.hasGeometry
          ? "缺几何"
          : missing > 0
            ? `${missing} 件缺几何`
            : "可排版";
    const statusTone: "ok" | "warn" | "error" | "muted" = !model.hasRows
        ? "muted"
        : !model.hasGeometry || missing > 0
          ? "warn"
          : "ok";

    /** 一个参数格（标签 + 控件） */
    /** 一行参数：左标签 + 右控件（.contour-meta 是 grid: auto 1fr）*/
    const cell = (label: string, control: React.ReactNode) => (
        <label className="contour-meta" key={label}>
            <b>{label}</b>
            {control}
        </label>
    );

    return (
        <BizPanelShell
            icon={CONTOUR_ICONS.PARAMS}
            title="排版"
            status={status}
            statusTone={statusTone}
            settings={
                /* 分类页签：一组一料；只有多组时才显示 */
                model.groups.length > 1 ? (
                    <div className="contour-frame-switch biz-panel-seg" {...V}>
                        {model.groups.map((g) => (
                            <button
                                key={g.category}
                                type="button"
                                className={g.category === group?.category ? "on" : ""}
                                title={`${g.category} · ${g.parts.length} 种 / ${g.totalQty} 件`}
                                onClick={() => setActiveCat(g.category)}
                                {...V}
                            >
                                <em {...V}>{g.category}</em>
                            </button>
                        ))}
                    </div>
                ) : null
            }
            media={
                <>
                    {/* ① 排版画布（固定高度，不参与滚动）：容器框 + 待排零件的轮廓 */}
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
                    {/* ② 滚动区：零件（上）→ 参数（下）*/}
                    <div className="contour-scroll" {...V}>
                    {/* 零件列表（当前分类；派生只读） */}
                    <Block
                        icon={CONTOUR_ICONS.LAYERS}
                        title="零件"
                        extra={group ? `${group.parts.length} 种 · ${group.totalQty} 件` : "无"}
                        open={openParts}
                        onToggle={() => setOpenParts((v) => !v)}
                    >
                        {!group ? (
                            <div className="contour-block-empty" {...V}>
                                {model.hasRows ? "还没有可排的零件" : "还没有数据 · 连核对表和 DXF/轮廓"}
                            </div>
                        ) : (
                            <div className="contour-layers" {...V}>
                                {group.parts.map((part) => (
                                    <div key={part.rid} className="contour-layer-row" {...V}>
                                        <span className="contour-thumb" {...V} />
                                        <span title={part.rid} {...V}>
                                            <b {...V}>{part.name || "(未命名)"}</b>
                                            <small {...V}>
                                                {part.size || "—"} · ×{part.qty}
                                                {part.points ? "" : " · 缺几何"}
                                            </small>
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Block>
                    {/* 参数 */}
                    <Block
                        icon={CONTOUR_ICONS.PARAMS}
                        title="排版参数"
                        extra={params.engine === "nestfab" ? "NestFab" : "sparrow"}
                        open={openParams}
                        onToggle={() => setOpenParams((v) => !v)}
                    >
                        {/* 参数：左标签 + 右控件（照目标站：固定少选项用分段，数字用输入框）*/}
                        <div className="layout-params" {...V}>
                            {cell(
                                "引擎",
                                <Seg
                                    value={params.engine}
                                    disabled={!editable}
                                    options={[
                                        ["sparrow", "sparrow"],
                                        ["nestfab", "NestFab"],
                                    ] as const}
                                    onChange={(engine) => patchParams({ engine })}
                                />,
                            )}
                            {cell(
                                "容器",
                                <Seg
                                    value={params.containerKind}
                                    disabled={!editable}
                                    options={[
                                        ["sheet", "板材"],
                                        ["strip", "条带"],
                                        ["outline", "不规则"],
                                    ] as const}
                                    onChange={(containerKind) => patchParams({ containerKind })}
                                />,
                            )}
                            {cell(
                                "旋转",
                                <Seg
                                    value={params.rotations}
                                    disabled={!editable}
                                    options={[
                                        ["free", "自由"],
                                        ["quarter", "90°"],
                                        ["half", "半圈"],
                                        ["none", "固定"],
                                    ] as const}
                                    onChange={(rotations) => patchParams({ rotations })}
                                />,
                            )}
                            {/* 时间档：胶囊（少选项，一点就换时间上限）*/}
                            {cell(
                                "档位",
                                <Seg
                                    value={
                                        params.timeLimitSec <= 10 ? "fast" : params.timeLimitSec <= 30 ? "standard" : "deep"
                                    }
                                    disabled={!editable}
                                    options={[
                                        ["fast", "快速"],
                                        ["standard", "标准"],
                                        ["deep", "深度"],
                                    ] as const}
                                    onChange={(preset) =>
                                        patchParams({
                                            timeLimitSec: preset === "fast" ? 10 : preset === "standard" ? 30 : 60,
                                        })
                                    }
                                />,
                            )}
                            {/* 板材规格：下拉（选一个值；选中即填宽/长）*/}
                            {cell(
                                "规格",
                                <select
                                    className="biz-select"
                                    disabled={!editable}
                                    value={
                                        BOARD_PRESETS.find(([key]) => {
                                            const [w, l] = key.split("x").map(Number);
                                            return w === params.binWidth && l === params.binLength;
                                        })?.[0] ?? "custom"
                                    }
                                    onChange={(e) => {
                                        const key = e.target.value;
                                        if (key === "custom") return; // 自定义交给下面两个输入框
                                        const [w, l] = key.split("x").map(Number);
                                        patchParams({ binWidth: w, binLength: l });
                                    }}
                                >
                                    {BOARD_PRESETS.map(([key, label]) => (
                                        <option key={key} value={key}>
                                            {label}
                                        </option>
                                    ))}
                                </select>,
                            )}
                            {cell(
                                "时间",
                                <input
                                    className="step-mini"
                                    type="number"
                                    min={1}
                                    value={params.timeLimitSec}
                                    disabled={!editable}
                                    onChange={(e) =>
                                        patchParams({ timeLimitSec: Math.max(1, Number(e.target.value) || 30) })
                                    }
                                />,
                            )}
                            {cell(
                                "宽 mm",
                                <input
                                    className="step-mini"
                                    type="number"
                                    min={1}
                                    value={params.binWidth}
                                    disabled={!editable}
                                    onChange={(e) => patchParams({ binWidth: Math.max(1, Number(e.target.value) || 1) })}
                                />,
                            )}
                            {cell(
                                "长 mm",
                                <input
                                    className="step-mini"
                                    type="number"
                                    min={1}
                                    value={params.binLength}
                                    disabled={!editable}
                                    onChange={(e) => patchParams({ binLength: Math.max(1, Number(e.target.value) || 1) })}
                                />,
                            )}
                            {cell(
                                "间隙",
                                <input
                                    className="step-mini"
                                    type="number"
                                    min={0}
                                    step={0.1}
                                    value={params.spacing}
                                    disabled={!editable}
                                    onChange={(e) => patchParams({ spacing: Math.max(0, Number(e.target.value) || 0) })}
                                />,
                            )}
                            {cell(
                                "套数",
                                <input
                                    className="step-mini"
                                    type="number"
                                    min={1}
                                    value={params.sets}
                                    disabled={!editable}
                                    onChange={(e) => patchParams({ sets: Math.max(1, Number(e.target.value) || 1) })}
                                />,
                            )}
                        </div>
                    </Block>

                    </div>
                </>
            }
            footerActions={
                <span className="contour-footer-actions" {...V}>
                    <button
                        type="button"
                        className="generation-card-run generation-card-graph-run"
                        disabled={!editable || !group || missing > 0}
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
                            /* 阶段 3 接后端排样；先把入口占住 */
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
            note={
                !model.hasRows
                    ? "从核对表连线过来（带分类/数量），从 DXF/轮廓连线过来（带几何）"
                    : model.geometryFrom === "contour"
                      ? "几何来自轮廓（像素坐标，排样前需换算 mm；阶段 3 接）"
                      : undefined
            }
        />
    );
}
