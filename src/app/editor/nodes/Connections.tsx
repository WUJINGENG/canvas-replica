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
import { V } from "@/shared/scopes";
import { DEMO_CONNECTIONS, type ConnectionModel } from "./demoConnections";
import { connectionPath, connectionMidpoint, draftForward, draftReverse, type GeoCard } from "../connectionGeometry";

/** 连线需要的卡片几何（源码 Et.value 里的 card）；类型与几何模块共用，避免两处不一致 */
export type ConnCard = GeoCard;

export function Connections({
    cards = [],
    items = DEMO_CONNECTIONS,
    visualH = (c) => c.h,
    channelsOf,
    editable = true,
    selectedId = null,
    onSelect,
    onDelete,
    draft = null,
    reverseDraft = null,
    runningIds,
    selectedIds,
}: {
    cards?: ConnCard[];
    items?: ConnectionModel[];
    /** 源码 rn(t)：视觉高度 */
    visualH?: (card: ConnCard) => number;
    /** 源码 Kn(t)：表格输入通道（通道口锚点用） */
    channelsOf?: (card: ConnCard) => { id: string }[];
    /** 源码 je.value：只读时不渲染删除按钮 */
    editable?: boolean;
    /** 源码 na.value：当前选中的连线 id */
    selectedId?: string | null;
    /** 源码 na.value = l.id（单击 conn-hit 选中） */
    onSelect?: (id: string) => void;
    /** 源码 Vb(id)（双击 conn-hit / 点 conn-delete 删除） */
    onDelete?: (id: string) => void;
    /** 正向拖线（源码 pi.value → path.conn.draft，d0()） */
    draft?: { from: string; fromPort?: string; x: number; y: number } | null;
    /** 反向拖线（源码 tr.value → path.conn.draft，eN()） */
    reverseDraft?: { to: string; toPort?: string; x: number; y: number } | null;
    /**
     * 正在运行的连线 id（**由上层算好传入**，本组件不判定业务状态 —— 规则唯一实现是
     * business/connectionRun.ts）。命中 → 加 running 类，CSS 画流动虚线（标的同款）。
     */
    runningIds?: Set<string> | null;
    /**
     * 当前选中的节点 id（判断"这条线是否 related"用）。
     * 标的 L45675：related = 线被选中 || 它两端有节点被选中。
     */
    selectedIds?: Set<string> | null;
}) {
    const byId = new Map(cards.map((c) => [c.id, c]));
    const ctx = { visualH, channelsOf: channelsOf ?? (() => []), cellRectOf: () => null };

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
            {items.map((c) => {
                const from = byId.get(c.from);
                const to = byId.get(c.to);
                if (!from || !to) return null;
                const d = connectionPath(from, to, c.toPort, c.fromPort, ctx);
                if (!d) return null;
                const mid = connectionMidpoint(c, (id: string) => byId.get(id) ?? null, ctx);
                /**
                 * 可见性判定 —— **逐条照抄标的**（app-deobfuscated.js L45672-45687）：
                 *   related = 这条线被选中 || 它两端有节点被选中
                 *   running = 它任一端节点在跑（L45676：上游或下游在 running 集合里）
                 *   **只有 related || running 才画**（L45677）——标的就是这样：平时连线隐形。
                 * 所以 CSS 里 `.connection-group > .conn{opacity:0 !important}` 不是缺陷，
                 * 是标的"默认隐藏"的实现；要显示只能像标的 canvas 那样**自己决定画不画**。
                 */
                const related = selectedId === c.id || Boolean(selectedIds?.has(c.from)) || Boolean(selectedIds?.has(c.to));
                const isRunning = Boolean(runningIds?.has(c.id));

                /**
                 * 线的类（三个语义分开，互不干扰）：
                 *   conn          —— 基础（标的那条 !important 默认把它藏起来）
                 *   conn-visible  —— related（选中/hover）时显示，对应标的 related 分支
                 *   conn-flowing  —— **运行中**：流动虚线，对应标的 connectionRunning 分支
                 * 为什么 running 不沿用 .connection-group.running 父类规则：
                 *   标的那条 `.connection-group>.conn{animation:none!important}` 会把它整条挡掉
                 *   （实测 animationName=none）。所以用独立类 + !important 对冲（见 canvas-app.css）。
                 */
                const groupCls = ["connection-group", selectedId === c.id ? "selected" : "", isRunning ? "running" : ""]
                    .filter(Boolean)
                    .join(" ");
                const connCls = ["conn", c.kind ?? "ref", related ? "conn-visible" : "", isRunning ? "conn-flowing" : ""]
                    .filter(Boolean)
                    .join(" ");
                return (
                    <g key={c.id} className={groupCls} data-connection-id={c.id} {...V}>
                        <path className={connCls} d={d} {...V} />
                        <path
                            className="conn-hit"
                            d={d}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onSelect?.(c.id);
                            }}
                            onDoubleClick={(e) => {
                                e.stopPropagation();
                                onDelete?.(c.id);
                            }}
                            {...V}
                        />
                        {editable ? (
                            <g
                                className="conn-delete"
                                transform={`translate(${mid.x} ${mid.y})`}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onDelete?.(c.id);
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
            })}
        </svg>
    );
}
