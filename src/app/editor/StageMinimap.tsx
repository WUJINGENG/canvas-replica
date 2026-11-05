/**
 * 右下小地图 —— `.stage > .minimap-cluster`。
 *
 * 【源码结构 L75120–75170】
 *   div.minimap-cluster
 *     div.minimap-tools > button.minimap-tool（一键整理）+ button.minimap-tool.minimap-toggle[.on]
 *     （未收起时）div.minimap[onPointerdown h_ / onPointermove y_ / onPointerup c6 / onWheel stop]
 *        div.mm-node[.sel][left/top/width/height]  ← 循环 cp.nodes
 *        div.mm-view[style left/top/width/height]  ← 视口矩形
 *
 * 【交互（源码 h_/y_/c6 + d6，L47174–47212）】
 *   在 .minimap 上按下并拖动 → 把小地图坐标换算成世界坐标 → 视口中心对准该世界点（拖小地图 = 平移画布）
 *   换算：world = minX + (localX - ox) / k；viewport.x = stageW/2 - worldX*scale
 *
 * 【数学】computeMinimap（minimap.ts，移植 L47121-47172）：minX/minY/ox/oy/k + viewRect + nodes
 */
import { useRef } from "react";
import { V } from "@/shared/scopes";
import { APP_ICONS } from "@/shared/icons";
import { computeMinimap } from "./minimap";

type Props = {
    collapsed: boolean;
    onToggle: () => void;
    onOrganize: () => void;
    stageW: number;
    stageH: number;
    viewport: { x: number; y: number; scale: number };
    /** 卡片（世界坐标 + id） */
    nodes: Array<{ id: string; x: number; y: number; w: number; h: number }>;
    /** 选中卡片 id（对应 .mm-node.sel） */
    selectedIds?: string[];
    /** 拖小地图 → 把视口中心移到这个世界坐标（源码 d6） */
    onPanTo?: (worldX: number, worldY: number) => void;
    /** 是否有编辑权限（源码 je，整理按钮 disabled 用它） */
    canEdit?: boolean;
    /** 选中数量（源码 Ve.length，决定整理按钮 .on 与文案） */
    selectionCount?: number;
};

export function StageMinimap({
    collapsed,
    onToggle,
    onOrganize,
    stageW,
    stageH,
    viewport,
    nodes,
    selectedIds = [],
    onPanTo,
    canEdit = true,
    selectionCount = 0,
}: Props) {
    const mm = computeMinimap({
        stageW,
        stageH,
        viewportX: viewport.x,
        viewportY: viewport.y,
        scale: viewport.scale,
        cards: nodes,
        cardIds: nodes.map((n) => n.id),
    });
    const dragging = useRef(false);

    /** 源码 d6：小地图局部坐标 → 世界坐标 → 视口中心 */
    const panTo = (clientX: number, clientY: number, el: HTMLElement) => {
        if (!onPanTo) return;
        const rect = el.getBoundingClientRect();
        const ratioX = rect.width ? el.offsetWidth / rect.width : 1;
        const ratioY = rect.height ? el.offsetHeight / rect.height : 1;
        const localX = (clientX - rect.left) * ratioX;
        const localY = (clientY - rect.top) * ratioY;
        const worldX = mm.minX + (localX - mm.ox) / mm.scale;
        const worldY = mm.minY + (localY - mm.oy) / mm.scale;
        onPanTo(worldX, worldY);
    };

    return (
        <div className={["minimap-cluster", collapsed ? "collapsed" : ""].filter(Boolean).join(" ")} {...V}>
            <div className="minimap-tools" onPointerDown={(e) => e.stopPropagation()} {...V}>
                <button
                    type="button"
                    className={["minimap-tool", selectionCount > 0 ? "on" : ""].filter(Boolean).join(" ")}
                    disabled={!canEdit}
                    title={selectionCount > 0 ? "整理当前选择或连接流程" : "一键整理画布"}
                    aria-label={selectionCount > 0 ? "整理当前选择或连接流程" : "一键整理画布"}
                    onClick={onOrganize}
                    {...V}
                >
                    <span dangerouslySetInnerHTML={{ __html: APP_ICONS.MINIMAP_ORGANIZE }} {...V} />
                </button>
                <button
                    type="button"
                    className={["minimap-tool minimap-toggle", collapsed ? "" : "on"].filter(Boolean).join(" ")}
                    title={collapsed ? "展开小地图" : "收起小地图"}
                    aria-label={collapsed ? "展开小地图" : "收起小地图"}
                    aria-expanded={!collapsed}
                    onClick={onToggle}
                    {...V}
                >
                    <span dangerouslySetInnerHTML={{ __html: APP_ICONS.MINIMAP_TOGGLE }} {...V} />
                </button>
            </div>
            {collapsed ? null : (
                <div
                    className="minimap"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        dragging.current = true;
                        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                        panTo(e.clientX, e.clientY, e.currentTarget as HTMLElement);
                    }}
                    onPointerMove={(e) => {
                        if (!dragging.current) return;
                        panTo(e.clientX, e.clientY, e.currentTarget as HTMLElement);
                    }}
                    onPointerUp={() => {
                        dragging.current = false;
                    }}
                    onPointerCancel={() => {
                        dragging.current = false;
                    }}
                    onWheel={(e) => e.stopPropagation()}
                    {...V}
                >
                    {/* 卡片方块（源码 cp.nodes → div.mm-node[.sel]） */}
                    {mm.nodes.map((n) => (
                        <div
                            key={n.id}
                            className={["mm-node", selectedIds.includes(n.id) ? "sel" : ""].filter(Boolean).join(" ")}
                            style={{ left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px` }}
                            {...V}
                        />
                    ))}
                    <div
                        className="mm-view"
                        style={{
                            left: `${mm.viewRect.x}px`,
                            top: `${mm.viewRect.y}px`,
                            width: `${mm.viewRect.w}px`,
                            height: `${mm.viewRect.h}px`,
                        }}
                        {...V}
                    />
                </div>
            )}
        </div>
    );
}
