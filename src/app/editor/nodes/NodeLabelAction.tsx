/**
 * 卡片右上角外侧的标签图标（对标小云雀 CanvasNodeLabelAction @13045000）。
 *
 * 只有图标按钮 + 透明热区；**面板不放在这里**（面板是 article 下的兄弟节点，
 * 否则面板会撑大图标盒子，translate 百分比跟着跑位 —— 2026-11-23 实测）。
 * 所有指针/键盘事件就地 stopPropagation（小云雀：nodrag nopan + stopPropagation），
 * 外加 eventBoundary 登记 `.node-label-action`，画布不会拖卡/框选/缩放。
 */
import type { SyntheticEvent } from "react";
import { TAG_ICON_SVG } from "./nodeLabelIcons";

const stop = (e: SyntheticEvent) => e.stopPropagation();

export function NodeLabelAction({ open, onToggle }: { open: boolean; onToggle: () => void }) {
    return (
        <div
            className="node-label-action"
            data-open={open ? "true" : "false"}
            data-canvas-interaction-ignore="true"
            data-no-card-drag=""
            onPointerDown={stop}
            onPointerUp={stop}
            onClick={stop}
            onDoubleClick={stop}
            onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
            onKeyDown={stop}
            onWheel={stop}
        >
            {/* 卡片角 → 图标之间的透明热区：鼠标斜着移过去时不丢 hover */}
            <span className="node-label-action-bridge" aria-hidden="true" />
            <button
                type="button"
                className="node-label-action-btn"
                aria-label="标签"
                aria-haspopup="menu"
                aria-expanded={open}
                title="标签"
                onClick={(e) => {
                    e.stopPropagation();
                    onToggle();
                }}
                dangerouslySetInnerHTML={{ __html: TAG_ICON_SVG }}
            />
        </div>
    );
}
