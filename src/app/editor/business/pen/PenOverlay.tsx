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
import { anchorsToCommands, commandsToPathD, hasHandle, isSmoothAnchor } from "./geometry";
import { handleVisibilityOf, nearFirstPoint, rubberBandPath, subpathRingsOf, type PenDraft } from "./draft";
import { ARROW_OPACITY, directionArrowPaths } from "./arrows";

/**
 * 锚点半边长（屏幕像素）—— 用户 2026-12-01 实测"锚点太大、曲线边上一串糊成一片"。
 * 从 5/6（直径 10~12）收到 3.5/4.5（边长 7~9），对齐 Illustrator 的观感；
 * 乘 `unitPerScreenPx` 后屏幕恒定，缩放不改变手感。
 */
const ANCHOR_HALF = 3.5;
const ANCHOR_HALF_ACTIVE = 4.5;
/* 命中区不在渲染层：半径是 hitTest.HIT_PX（屏幕像素），渲染只画，不判 */
const HANDLE_R = 3;
const LINE_W = 1;
/** 小缩放阈值（源码 eut/IL = 0.15）*/
const ZOOM_SMALL = 0.15;
/** 降级阈值（源码 L93978 `points.length > 200`）*/
const DEGRADE_AT = 200;
/* 箭头尺寸/位置的常量与计算都在 arrows.ts（单一 owner），这里不再保留副本 */

type Props = {
    draft: PenDraft;
    /**
     * 1 个屏幕像素 = 多少图像单位（由宿主 SVG 的 getScreenCTM().a 取倒数）。
     * 乘上它，所有视觉尺寸在屏幕上就恒定。
     */
    unitPerScreenPx: number;
};

/**
 * 绘制态 / 编辑态都由 draft 自己说了算（mode / selected / hoverHit / drag），
 * 这里不再收第二份"选中/悬停"参数 —— 否则命中测试与渲染会各看一份可见性。
 */
export const PenOverlay = memo(function PenOverlay({ draft, unitPerScreenPx: H }: Props) {
    const points = draft.points;
    if (points.length === 0) return null;

    const small = H > 1 / ZOOM_SMALL ? 0.6 : 1; /* zoom<0.15 等价于 H 很大 */
    const degraded = points.length > DEGRADE_AT;

    /* 主路径：与落库用的是同一个 anchorsToCommands（同一份规则，不各算一遍）。
       ★ 多子路径（带孔）必须**一个环一条 path** —— 整串一起画会从外环末点
         直连到孔首点，出现一条横穿零件的假线。拆环走 draft.subpathRingsOf（唯一出口）。*/
    const rings = subpathRingsOf(points, draft.subpaths, draft.closed);
    const ringDs = rings.map((r) => commandsToPathD(anchorsToCommands(r.points, r.closed), r.closed));

    const zoom = 1 / Math.max(H, 1e-9);
    /* 橡皮筋线（含"靠近首点吸附成闭合预览"）*/
    const band = rubberBandPath(draft, zoom);
    /* 闭合提示：鼠标靠近首点时高亮首点（源码 L94316 的 $）*/
    const nearFirst = nearFirstPoint(draft, draft.hover, zoom);
    /* 手柄可见性：与命中测试同一个函数（看得见才点得中）*/
    const visible = handleVisibilityOf(draft);
    const selectedSet = new Set(draft.selected);
    const hoverIndex = draft.hoverHit && draft.hoverHit.kind !== "segment" ? draft.hoverHit.index : null;
    const marquee = draft.drag?.kind === "marquee" && draft.drag.active ? draft.drag : null;

    return (
        <g className="pen-overlay" {...V}>
            {/* vectorEffect=non-scaling-stroke：线宽不随 viewBox 缩放（源码 L94342 同做法）
                ★ 一个环一条 path：多子路径整串一起画会出现跨环假线（见 ringDs 注释）*/}
            {ringDs.map((d, i) => (
                <path
                    key={`ring-${i}`}
                    d={d}
                    fill="none"
                    stroke="var(--ink-faint)"
                    strokeWidth={LINE_W}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                    {...V}
                />
            ))}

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
                      if (!visible(i)) return null;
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

            {/* ══ 锚点：**按类型分形状**（用户 2026-12-01 对照研森源项目截图定稿）══
                角点（直线段端点 / 转尖角的点）→ 小方块
                平滑点（带柄、曲线）            → 圆
                选中/悬停：accent 实心；端点：ink-faint；普通：solid
                ⚠ 无条件绘制（源码 L94409 的 points.map 里没有可见性门控，
                   源项目曾把门控错加到锚点上，导致"进编辑态一个锚点都不显示"）。 */}
            {points.map((p, i) => {
                const selected = selectedSet.has(i);
                const hovered = hoverIndex === i;
                const active = selected || hovered;
                /* 边长/半径：屏幕恒定。★ 从 5/6 收到 3.5/4.5 —— 用户实测"锚点太大、
                   曲线边上一串锚点糊成一片"，改为按行业惯例（Illustrator 锚点约 7~8px 见方）。*/
                const s = (active ? ANCHOR_HALF_ACTIVE : ANCHOR_HALF) * small * H;
                const isEndpoint = i === 0 || i === points.length - 1;
                const closingHint = nearFirst && i === 0;
                const fill = closingHint || selected ? "var(--accent)" : isEndpoint ? "var(--ink-faint)" : "var(--solid)";
                /* 平滑点画圆，角点画方块（`smooth` 显式标记优先，其次按两柄几何判 —— 与落库口径同源）*/
                const smooth = isSmoothAnchor(p);
                const r = closingHint ? s * 1.35 : s;
                return (
                    <g key={`anchor-${i}`} {...V}>
                        {smooth ? (
                            <circle
                                cx={p.x}
                                cy={p.y}
                                r={r}
                                fill={fill}
                                stroke="var(--ink-faint)"
                                strokeWidth={LINE_W}
                                vectorEffect="non-scaling-stroke"
                                pointerEvents="none"
                                {...V}
                            />
                        ) : (
                            <rect
                                x={p.x - r}
                                y={p.y - r}
                                width={r * 2}
                                height={r * 2}
                                fill={fill}
                                stroke="var(--ink-faint)"
                                strokeWidth={LINE_W}
                                vectorEffect="non-scaling-stroke"
                                pointerEvents="none"
                                {...V}
                            />
                        )}
                    </g>
                );
            })}

            {/* ══ 方向箭头（源码 L94346-94382）══
                ★位置规则在 arrows.ts（纯函数、有断言）。第一版我画在端点上，
                  导致箭头与锚点圆圈重合 —— 用户指出"研森的是在路径中间的"，
                  读源码确认是「离端点 120*H 处、最多到中点」，且按曲线取样+切向。
                ⚠ 与锚点大小无关：这里不乘 small，源码也没乘。 */}
            {!degraded ? (
                (() => {
                    const arrows = directionArrowPaths(points, draft.closed, H);
                    if (arrows.length === 0) return null;
                    return (
                        <g fill="var(--ink-faint)" opacity={ARROW_OPACITY} pointerEvents="none" {...V}>
                            {arrows.map((d, i) => (
                                <path key={`arrow-${i}`} d={d} {...V} />
                            ))}
                        </g>
                    );
                })()
            ) : null}

            {/* ══ 框选矩形（编辑态空白处拖）══ */}
            {marquee ? (
                <rect
                    x={Math.min(marquee.start.x, marquee.current.x)}
                    y={Math.min(marquee.start.y, marquee.current.y)}
                    width={Math.abs(marquee.current.x - marquee.start.x)}
                    height={Math.abs(marquee.current.y - marquee.start.y)}
                    fill="var(--accent)"
                    fillOpacity={0.08}
                    stroke="var(--accent)"
                    strokeWidth={LINE_W * H}
                    strokeDasharray={`${4 * H} ${3 * H}`}
                    pointerEvents="none"
                    {...V}
                />
            ) : null}

        </g>
    );
});
