/**
 * PenOverlay.tsx —— 钢笔绘制预览（层 L9，纯展示）
 *
 * ★职责边界：这个组件**只画，不判**。
 *   · 交互规则 → draft.ts 的 reducePen（可断言）
 *   · 手柄可见性 → draft.ts 的 handleVisible（可断言）
 *   · 橡皮筋线 → draft.ts 的 rubberBandPath（可断言）
 *   · 落库 → commitContour.ts
 *   渲染层一旦自己算规则，规则就有了第二个 owner —— 这是本项目明令禁止的。
 *
 * ★为什么它渲染 `<g>` 而不是 `<svg>`（2026-11-13，S10 接线时改的）：
 *   钢笔的绘制面是**轮廓预览那张 SVG 内部**（`ContourPreview.tsx:163`），
 *   那张 SVG 的 `viewBox="0 0 imageWidth imageHeight"` 就是图像像素坐标系本身。
 *   所以钢笔图层必须**嵌进那张 SVG**，共用它的坐标系与 `getScreenCTM()`，
 *   而不是自己再起一个 `<svg>` + 相机 viewBox —— 那样等于出现第二套坐标换算。
 *
 *   源项目是另一种情形：它要在全画布画，所以给路径编辑器铺了个超大透明矩形
 *   （board.js L99990）来抢事件。我们画在帧预览里，不需要那套补丁。
 *
 * ★尺寸口径（对应源码 L93957 `H = 1 / max(zoom, 0.01)`）：
 *   所有视觉尺寸乘 `unitPerScreenPx`（= 1 个屏幕像素相当于多少图像单位）。
 *   含义与源码一致：**屏幕上的大小恒定**，缩放时锚点不会跟着变大变小。
 *   只是这里不能直接用 doc.scale —— 预览框把整张图缩到 ~170px 高，
 *   图像单位与屏幕像素的比例由那张 SVG 的 CTM 决定，与画布缩放不是一回事。
 *
 * ★颜色：源码用 #bcff3a / #b3b3b3 / #808080 / #ff4444。
 *   我们改用本项目令牌（用户 2026-11-08 明确要求"颜色对齐令牌，不要搞花里胡哨"）：
 *     路径与手柄 → var(--ink-faint)
 *     选中/闭合提示 → var(--accent)
 *   不写死 hex：改令牌自动生效，组件里不复制令牌值。
 */
import { memo } from "react";
import { V } from "@/shared/scopes";
import { anchorsToCommands, commandsToPathD, hasHandle, type Anchor } from "./geometry";
import { HIT_BASE, handleVisible, rubberBandPath, type PenDraft } from "./draft";

/** 锚点半径（源码 L94413-94414：选中/悬停 6，否则 5）*/
const ANCHOR_R = 5;
const ANCHOR_R_ACTIVE = 6;
/** 命中区半径（源码 L94415 areaR：9 / 激活 12）*/
const ANCHOR_AREA_R = 9;
const ANCHOR_AREA_R_ACTIVE = 12;
const HANDLE_R = 3;
const LINE_W = 1;
/** 小缩放阈值（源码 eut/IL = 0.15）*/
const ZOOM_SMALL = 0.15;
/** 降级阈值（源码 L93978 `points.length > 200`）*/
const DEGRADE_AT = 200;
/** 端点方向箭头尺寸（源码 L94347 `6.5 * H`）*/
const ARROW_SIZE = 6.5;

type Props = {
    draft: PenDraft;
    /**
     * 1 个屏幕像素 = 多少图像单位（由宿主 SVG 的 getScreenCTM().a 取倒数）。
     * 乘上它，所有视觉尺寸在屏幕上就恒定。
     */
    unitPerScreenPx: number;
    /** 绘制态 / 移动态：draw 显示全部手柄（源码 vy 的第一条）*/
    editMode?: "draw" | "move";
    selectedIndices?: Set<number>;
    hoverIndex?: number | null;
};

export const PenOverlay = memo(function PenOverlay({
    draft,
    unitPerScreenPx: H,
    editMode = "draw",
    selectedIndices,
    hoverIndex,
}: Props) {
    const points = draft.points;
    if (points.length === 0) return null;

    const small = H > 1 / ZOOM_SMALL ? 0.6 : 1; /* zoom<0.15 等价于 H 很大 */
    const degraded = points.length > DEGRADE_AT;

    /* 主路径：与落库用的是同一个 anchorsToCommands（同一份规则，不各算一遍）*/
    const pathD = commandsToPathD(anchorsToCommands(points, draft.closed), draft.closed);

    /* 橡皮筋线（含"靠近首点吸附成闭合预览"）*/
    const band = rubberBandPath(points, draft.hover, { zoom: 1 / Math.max(H, 1e-9) });

    /* 闭合提示：鼠标靠近首点时高亮首点（源码 L94316 的 $）*/
    const first = points[0];
    const last = points[points.length - 1];
    const nearFirst =
        points.length >= 2 &&
        !!draft.hover &&
        Math.hypot(draft.hover.x - first.x, draft.hover.y - first.y) <= HIT_BASE * H &&
        first !== last;

    return (
        <g className="pen-overlay" {...V}>
            {/* vectorEffect=non-scaling-stroke：线宽不随 viewBox 缩放（源码 L94342 同做法）*/}
            <path
                d={pathD}
                fill="none"
                stroke="var(--ink-faint)"
                strokeWidth={LINE_W}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
                {...V}
            />

            {/* 橡皮筋线（源码 L94344 opacity 0.5）*/}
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
                   源项目曾把门控错加到锚点上，导致"进编辑态一个锚点都不显示"。 */}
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
                      const handle = (key: "cpIn" | "cpOut") => {
                          const v = p[key];
                          if (!v || !hasHandle(v)) return null;
                          return (
                              <>
                                  <line
                                      x1={p.x}
                                      y1={p.y}
                                      x2={p.x + v.x}
                                      y2={p.y + v.y}
                                      stroke="var(--ink-faint)"
                                      strokeWidth={LINE_W}
                                      vectorEffect="non-scaling-stroke"
                                      {...V}
                                  />
                                  <circle
                                      cx={p.x + v.x}
                                      cy={p.y + v.y}
                                      r={r}
                                      fill="var(--solid)"
                                      stroke="var(--ink-faint)"
                                      strokeWidth={LINE_W}
                                      vectorEffect="non-scaling-stroke"
                                      {...V}
                                  />
                              </>
                          );
                      };
                      return (
                          <g key={`handle-${i}`} pointerEvents="none" {...V}>
                              {handle("cpIn")}
                              {handle("cpOut")}
                          </g>
                      );
                  })
                : null}

            {/* ══ 锚点圆圈：无条件绘制 ══ */}
            {points.map((p, i) => {
                const selected = selectedIndices?.has(i) ?? false;
                const hovered = hoverIndex === i;
                const active = selected || hovered;
                const r = (active ? ANCHOR_R_ACTIVE : ANCHOR_R) * small * H;
                const areaR = (active ? ANCHOR_AREA_R_ACTIVE : ANCHOR_AREA_R) * H;
                const isEndpoint = i === 0 || i === points.length - 1;
                const closingHint = nearFirst && i === 0;
                return (
                    <g key={`anchor-${i}`} {...V}>
                        <circle cx={p.x} cy={p.y} r={areaR} fill="transparent" stroke="none" {...V} />
                        <circle
                            cx={p.x}
                            cy={p.y}
                            r={closingHint ? r * 1.35 : r}
                            fill={
                                closingHint || selected ? "var(--accent)" : isEndpoint ? "var(--ink-faint)" : "var(--solid)"
                            }
                            stroke="var(--ink-faint)"
                            strokeWidth={LINE_W}
                            vectorEffect="non-scaling-stroke"
                            pointerEvents="none"
                            {...V}
                        />
                    </g>
                );
            })}

            {/* ══ 端点方向箭头（源码 L94346-94382：≥2 点、不降级、未闭合才画）══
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
                          return (
                              `M ${tipX.toFixed(2)} ${tipY.toFixed(2)} ` +
                              `L ${(from.x - px * size * 0.85).toFixed(2)} ${(from.y - py * size * 0.85).toFixed(2)} ` +
                              `L ${(from.x + px * size * 0.85).toFixed(2)} ${(from.y + py * size * 0.85).toFixed(2)} Z`
                          );
                      };
                      const d1 = arrow(last, points[points.length - 2]);
                      return (
                          <g fill="var(--ink-faint)" pointerEvents="none" {...V}>
                              {d1 ? <path d={d1} {...V} /> : null}
                          </g>
                      );
                  })()
                : null}
        </g>
    );
});
