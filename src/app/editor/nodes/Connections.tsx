/**
 * 连线层 —— `.world > svg.conn-layer > g.connection-group`。
 *
 * 【结构（源码 L67906–67990）】
 *   g.connection-group[data-connection-id]
 *     path.conn.ref           d = TC(...)
 *     path.conn-hit           d = TC(...)（同一路径，加宽命中区）
 *     g.conn-delete[transform="translate(cx cy)"]   ← 仅编辑态（源码 je.value）
 *       g.conn-delete-control > circle[r=9] + path[d="M-3 -3 3 3M3 -3-3 3"]
 *
 * 【几何】d 与删除按钮位置**实时计算**，来自 connectionGeometry.js（源码公式原样移植）：
 *   TC L66701 / cx L61159 / r0 L66641 / u0 L66647
 * 卡片移动后连线自动跟随（此前存静态 d 不会跟）。
 */
import { memo, useMemo } from "react";
import { V } from "@/shared/scopes";
import { DEMO_CONNECTIONS, type ConnectionModel } from "./demoConnections";
import { connectionPath, connectionMidpoint, draftForward, draftReverse, type GeoCard } from "../connectionGeometry";
import { rectsIntersect, type WorldRect } from "../culling/spatialIndex";

export type ConnCard = GeoCard;

const NO_CARDS: ConnCard[] = [];
const DEFAULT_VISUAL_H = (c: ConnCard) => c.h;
const NO_CHANNELS = () => [];

/** 路径 d 的外接框（贝塞尔曲线必在控制点凸包内 → 取所有坐标点的外接框即可；含非 M/L/C/Q/Z 命令则返回 null = 不裁剪）*/
function pathBounds(d: string): WorldRect | null {
    if (/[^MLCQZmlcqz0-9eE.,\s+-]/.test(d) || /[mlcqz]/.test(d)) return null;
    const nums = d.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g);
    if (!nums || nums.length < 2 || nums.length % 2) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < nums.length; i += 2) {
        const x = Number(nums[i]);
        const y = Number(nums[i + 1]);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
    }
    return Number.isFinite(x0 + y0 + x1 + y1) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

type EdgeGeo = { c: ConnectionModel; d: string; mid: { x: number; y: number }; bounds: WorldRect | null };

/**
 * ★ 2026-12-14 增量更新：
 *   · 几何（路径 d / 中点）只在 连线集合 / 卡片几何 / 高度函数 变化时重算（框选、选中变化不再重算全部路径）；
 *   · 每条线是独立的 memo 组件：选中变化只重渲染相关的几条；
 *   · cullRect（世界坐标，可选）：≥80 条线时只给视口 + 余量内的线挂命中路径。
 *     真实连线画在 canvas 上（useConnectionPainter），这一层是透明命中层 —— 视口外的线本来就点不到。
 */
function ConnectionsImpl({
    cards = NO_CARDS,
    items = DEMO_CONNECTIONS,
    visualH = DEFAULT_VISUAL_H,
    channelsOf,
    editable = true,
    selectedId = null,
    onSelect,
    onDelete,
    draft = null,
    reverseDraft = null,
    runningIds,
    selectedIds,
    cullRect = null,
}: {
    cards?: ConnCard[];
    items?: ConnectionModel[];
    visualH?: (card: ConnCard) => number;
    channelsOf?: (card: ConnCard) => { id: string }[];
    editable?: boolean;
    selectedId?: string | null;
    onSelect?: (id: string) => void;
    onDelete?: (id: string) => void;
    draft?: { from: string; fromPort?: string; x: number; y: number } | null;
    reverseDraft?: { to: string; toPort?: string; x: number; y: number } | null;
    runningIds?: ReadonlySet<string> | null;
    selectedIds?: ReadonlySet<string> | null;
    /** 命中层裁剪矩形（世界坐标）；null = 不裁剪 */
    cullRect?: WorldRect | null;
}) {
    const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
    const ctx = useMemo(() => ({ visualH, channelsOf: channelsOf ?? NO_CHANNELS, cellRectOf: () => null }), [visualH, channelsOf]);

    const edges = useMemo(() => {
        const out: EdgeGeo[] = [];
        for (const c of items) {
            const from = byId.get(c.from);
            const to = byId.get(c.to);
            if (!from || !to) continue;
            const d = connectionPath(from, to, c.toPort, c.fromPort, ctx);
            if (!d) continue;
            const mid = connectionMidpoint(c, (id: string) => byId.get(id) ?? null, ctx);
            out.push({ c, d, mid, bounds: null });
        }
        return out;
    }, [items, byId, ctx]);

    return (
        <svg className="conn-layer" {...V}>
            {/* 源码 L67970/L67975：pi.value → d0()，tr.value → eN()，两条 class="conn draft" */}
            {draft
                ? (() => {
                      const from = byId.get(draft.from) ?? null;
                      const d = draftForward(from, draft.fromPort, draft.x, draft.y, visualH);
                      return d ? <path className="conn draft" d={d} {...V} /> : null;
                  })()
                : null}
            {reverseDraft
                ? (() => {
                      const to = byId.get(reverseDraft.to) ?? null;
                      const d = draftReverse(to, reverseDraft.toPort, reverseDraft.x, reverseDraft.y, ctx);
                      return d ? <path className="conn draft" d={d} {...V} /> : null;
                  })()
                : null}
            {edges.map((e) => {
                const c = e.c;
                if (cullRect && selectedId !== c.id) {
                    if (e.bounds === null) e.bounds = pathBounds(e.d) ?? { x: -Infinity, y: -Infinity, w: Infinity, h: Infinity };
                    if (Number.isFinite(e.bounds.x) && !rectsIntersect(cullRect, e.bounds)) return null;
                }
                const related = selectedId === c.id || Boolean(selectedIds?.has(c.from)) || Boolean(selectedIds?.has(c.to));
                return (
                    <ConnEdge
                        key={c.id}
                        id={c.id}
                        kind={c.kind ?? "ref"}
                        d={e.d}
                        midX={e.mid.x}
                        midY={e.mid.y}
                        selected={selectedId === c.id}
                        related={related}
                        running={Boolean(runningIds?.has(c.id))}
                        editable={editable}
                        onSelect={onSelect}
                        onDelete={onDelete}
                    />
                );
            })}
        </svg>
    );
}

const ConnEdge = memo(function ConnEdge({
    id,
    kind,
    d,
    midX,
    midY,
    selected,
    related,
    running,
    editable,
    onSelect,
    onDelete,
}: {
    id: string;
    kind: string;
    d: string;
    midX: number;
    midY: number;
    selected: boolean;
    related: boolean;
    running: boolean;
    editable: boolean;
    onSelect?: (id: string) => void;
    onDelete?: (id: string) => void;
}) {
    /**
     * 可见性判定 —— **逐条照抄标的**（app-deobfuscated.js L45672-45687）：
     *   related = 这条线被选中 || 它两端有节点被选中
     *   running = 它任一端节点在跑（L45676：上游或下游在 running 集合里）
     *   **只有 related || running 才画**（L45677）——标的就是这样：平时连线隐形。
     * 所以 CSS 里 `.connection-group > .conn{opacity:0 !important}` 不是缺陷，
     * 是标的"默认隐藏"的实现；要显示只能像标的 canvas 那样**自己决定画不画**。
     */
    /**
     * 线的类（三个语义分开，互不干扰）：
     *   conn          —— 基础（标的那条 !important 默认把它藏起来）
     *   conn-visible  —— related（选中/hover）时显示，对应标的 related 分支
     *   conn-flowing  —— **运行中**：流动虚线，对应标的 connectionRunning 分支
     * 为什么 running 不沿用 .connection-group.running 父类规则：
     *   标的那条 `.connection-group>.conn{animation:none!important}` 会把它整条挡掉
     *   （实测 animationName=none）。所以用独立类 + !important 对冲（见 canvas-app.css）。
     */
    const groupCls = ["connection-group", selected ? "selected" : "", running ? "running" : ""].filter(Boolean).join(" ");
    const connCls = ["conn", kind, related ? "conn-visible" : "", running ? "conn-flowing" : ""].filter(Boolean).join(" ");
    return (
        <g className={groupCls} data-connection-id={id} {...V}>
            <path className={connCls} d={d} {...V} />
            <path
                className="conn-hit"
                d={d}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                    e.stopPropagation();
                    onSelect?.(id);
                }}
                onDoubleClick={(e) => {
                    e.stopPropagation();
                    onDelete?.(id);
                }}
                {...V}
            />
            {editable ? (
                <g
                    className="conn-delete"
                    transform={`translate(${midX} ${midY})`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete?.(id);
                    }}
                    {...V}
                >
                    <g className="conn-delete-control" {...V}>
                        <circle r={9} {...V} />
                        <path d="M-3 -3 3 3M3 -3-3 3" {...V} />
                    </g>
                </g>
            ) : null}
        </g>
    );
});

export const Connections = memo(ConnectionsImpl);
