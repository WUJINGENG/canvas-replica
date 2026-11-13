/**
 * PenOverlay.tsx —— 钢笔绘制预览（层 L9，纯展示）
 *
 * ★职责边界：这个组件**只画**，不做任何判定。
 *   · 交互规则 → draft.ts 的 reducePen（可断言）
 *   · 手柄可见性 → draft.ts 的 handleVisible（可断言）
 *   · 橡皮筋线 → draft.ts 的 rubberBandPath（可断言）
 *   · 落库 → commitContour.ts
 *   渲染层一旦自己算规则，规则就有了第二个 owner —— 这是本项目明令禁止的。
 *
 * 来源：board.js 的 `Wy1`（L93949，React.memo + SVG）
 *
 * ★尺寸口径（源码 L93957 `const H = 1 / Math.max(zoom, 0.01)`）：
 *   所有视觉尺寸都乘 H —— 意思是**屏幕上的大小恒定**，缩放画布时锚点不会变大变小。
 *
 * ★颜色：源码用 #bcff3a（选中）/ #b3b3b3（路径）/ #808080（手柄）/ #ff4444（删除）。
 *   我们**改用本项目令牌**（用户 2026-11-08 明确要求"颜色对齐令牌，不要搞花里胡哨"）：
 *     路径/手柄 → var(--ink-faint)
 *     选中/闭合提示 → var(--accent)
 *     删除态 → var(--danger)
 *   不写死 hex：改令牌自动生效，数据/组件里不复制令牌值。
 */
import { memo } from "react";
import { V } from "@/shared/scopes";
import { anchorsToCommands, commandsToPathD, hasHandle, type Anchor } from "./geometry";
import { HIT_BASE, handleVisible, rubberBandPath, type PenDraft } from "./draft";

/** 视口（与画布相机一致，用于 viewBox）*/
export type PenCamera = { x: number; y: number; w: number; h: number };

type Props = {
    draft: PenDraft;
    camera: PenCamera;
    zoom: number;
    /** 编辑态模式：draw 显示全部手柄，move 只显示选中/悬停相关的（源码 vy）*/
    editMode?: "draw" | "move";
    /** 选中的锚点下标（move 模式用）*/
    selectedIndices?: Set<number>;
    /** 悬停的锚点下标（move 模式用）*/
    hoverIndex?: number | null;
};

/** 锚点半径（源码 L94413-94414：选中/悬停 6，否则 5；小缩放 ×0.6）*/
const ANCHOR_R = 5;
const ANCHOR_R_HOVER = 6;
const ANCHOR_R_AREA = 9;
const ANCHOR_R_AREA_ACTIVE = 12;
const HANDLE_R = 3;
const LINE_W = 1;
/** 小缩放阈值（源码 L93800-93801 eut/IL = 0.15）*/
const ZOOM_SMALL = 0.15;
/** 降级阈值（源码 L93978 `points.length > 200`）*/
const DEGRADE_AT = 200;
/** 方向箭头尺寸（源码 L94347 `6.5 * H`）*/
const ARROW_SIZE = 6.5;

export const PenOverlay = memo(function PenOverlay({
    draft,
    camera,
    zoom,
    editMode = "draw",
    selectedIndices,
    hoverIndex,
}: Props) {
    const points = draft.points;
    if (points.length === 0) return null;

    /** 屏幕恒定尺寸系数（源码 L93957）*/
    const H = 1 / Math.max(zoom, 0.01);
    const small = zoom < ZOOM_SMALL ? 0.6 : 1;
    /** 降级：点数过多时不画箭头与手柄（源码 L93978 的 vt）*/
    const degraded = points.length > DEGRADE_AT;

    /* ── 主路径：命令流 → path d ──
       与落库用的是同一个 anchorsToCommands（同一份规则，不各算一遍）*/
    const pathD = commandsToPathD(anchorsToCommands(points, draft.closed), draft.closed);

    /* ── 橡皮筋线（含"靠近首点吸附成闭合预览"）── */
    const band = rubberBandPath(points, draft.hover, { zoom });

    /* ── 闭合提示：鼠标靠近首点时高亮首点（源码 L94316 的 $）── */
    const first = points[0];
    const last = points[points.length - 1];
    const nearFirst =
        points.length >= 2 &&
        !!draft.hover &&
        Math.hypot(draft.hover.x - first.x, draft.hover.y - first.y) <= HIT_BASE / Math.max(zoom, 0.01) &&
        first !== last;

    return (
        <svg
            className="pen-overlay"
            viewBox={`${camera.x} ${camera.y} ${camera.w} ${camera.h}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ touchAction: "none" }}
            {...V}
        >
            {/* ══ 路径本体 ══
                vectorEffect=non-scaling-stroke：线宽不随 viewBox 缩放（源码 L94342 同做法）*/}
            <path
                d={pathD}
                fill="none"
                stroke="var(--ink-faint)"
                strokeWidth={LINE_W}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
                {...V}
            />

            {/* ══ 橡皮筋线（半透明，源码 L94344 opacity 0.5）══ */}
            {band ? (
                <path
                    d={band}
                    fill="none"
                    stroke="var(--ink-faint)"
                    strokeWidth={LINE_W}
                    opacity={0.5}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                    {...V}
                />
            ) : null}

            {/* ══ 手柄：可见性走 handleVisible（源码 vy 的规则，不在这里判）══
                ⚠ 锚点圆圈**无条件**绘制（下面那段）—— 源码 L94409 的 points.map 里没有可见性门控。
                   源项目曾把门控错加到锚点上，导致进编辑态一个锚点都不显示。 */}
            {!degraded
                ? points.map((p, i) => {
                      if (
                          !handleVisible(i, {
                              editMode,
                              selectedIndices,
                              hoverIndex,
                              draggingIndex: draft.dragging?.index ?? null,
                              pointsLength: points.length,
                              isClosed: draft.closed,
                          })
                      ) {
                          return null;
                      }
                      const r = HANDLE_R * small * H;
                      return (
                          <g key={`handle-${i}`} pointerEvents="none" {...V}>
                              {p.cpIn && hasHandle(p.cpIn) ? (
                                  <>
                                      <line
                                          x1={p.x}
                                          y1={p.y}
                                          x2={p.x + p.cpIn.x}
                                          y2={p.y + p.cpIn.y}
                                          stroke="var(--ink-faint)"
                                          strokeWidth={LINE_W}
                                          vectorEffect="non-scaling-stroke"
                                          {...V}
                                      />
                                      <circle
                                          cx={p.x + p.cpIn.x}
                                          cy={p.y + p.cpIn.y}
                                          r={r}
                                          fill="var(--solid)"
                                          stroke="var(--ink-faint)"
                                          strokeWidth={LINE_W}
                                          vectorEffect="non-scaling-stroke"
                                          {...V}
                                      />
                                  </>
                              ) : null}
                              {p.cpOut && hasHandle(p.cpOut) ? (
                                  <>
                                      <line
                                          x1={p.x}
                                          y1={p.y}
                                          x2={p.x + p.cpOut.x}
                                          y2={p.y + p.cpOut.y}
                                          stroke="var(--ink-faint)"
                                          strokeWidth={LINE_W}
                                          vectorEffect="non-scaling-stroke"
                                          {...V}
                                      />
                                      <circle
                                          cx={p.x + p.cpOut.x}
                                          cy={p.y + p.cpOut.y}
                                          r={r}
                                          fill="var(--solid)"
                                          stroke="var(--ink-faint)"
                                          strokeWidth={LINE_W}
                                          vectorEffect="non-scaling-stroke"
                                          {...V}
                                      />
                                  </>
                              ) : null}
                          </g>
                      );
                  })
                : null}

            {/* ══ 锚点圆圈：无条件绘制（每个点都画）══ */}
            {points.map((p, i) => {
                const selected = selectedIndices?.has(i) ?? false;
                const hovered = hoverIndex === i;
                const active = selected || hovered;
                const r = (active ? ANCHOR_R_HOVER : ANCHOR_R) * small * H;
                /* 命中区（比圆大，方便点中；源码 L94415 areaR）*/
                const areaR = (active ? ANCHOR_R_AREA_ACTIVE : ANCHOR_R_AREA) * H;
                const isEndpoint = i === 0 || i === points.length - 1;
                /* 闭合提示：鼠标靠近首点时，首点变主色并放大一圈 */
                const closingHint = nearFirst && i === 0;
                return (
                    <g key={`anchor-${i}`} {...V}>
                        <circle cx={p.x} cy={p.y} r={areaR} fill="transparent" stroke="none" {...V} />
                        <circle
                            cx={p.x}
                            cy={p.y}
                            r={closingHint ? r * 1.35 : r}
                            fill={closingHint || selected ? "var(--accent)" : isEndpoint ? "var(--ink-faint)" : "var(--solid)"}
                            stroke="var(--ink-faint)"
                            strokeWidth={LINE_W}
                            vectorEffect="non-scaling-stroke"
                            pointerEvents="none"
                            {...V}
                        />
                    </g>
                );
            })}

            {/* ══ 端点方向箭头（源码 L94346-94382：≥2 点且不降级才画）══
                作用：开放路径时告诉用户"从哪头接着画" */}
            {!degraded && points.length >= 2 && !draft.closed
                ? (() => {
                      const arrow = (from: Anchor, to: Anchor) => {
                          const dx = to.x - from.x;
                          const dy = to.y - from.y;
                          const len = Math.hypot(dx, dy);
                          if (len < 1e-9) return null;
                          const ux = dx / len;
                          const uy = dy / len;
                          const size = ARROW_SIZE * H;
                          /* 源码 L93868-93873：长 1.35×size，宽 0.85×size */
                          const tipX = from.x + ux * size * 1.35;
                          const tipY = from.y + uy * size * 1.35;
                          const px = -uy;
                          const py = ux;
                          return `M ${tipX.toFixed(2)} ${tipY.toFixed(2)} L ${(from.x - px * size * 0.85).toFixed(2)} ${(
                              from.y -
                              py * size * 0.85
                          ).toFixed(2)} L ${(from.x + px * size * 0.85).toFixed(2)} ${(from.y + py * size * 0.85).toFixed(2)} Z`;
                      };
                      const d1 = arrow(last, points[points.length - 2]);
                      return (
                          <g fill="var(--ink-faint)" pointerEvents="none" {...V}>
                          {d1 ? <path d={d1} {...V} /> : null}
                          </g>
                      );
                  })()
                : null}
        </svg>
    );
});
