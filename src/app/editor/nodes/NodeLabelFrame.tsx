/**
 * 标签外框（对标小云雀 CanvasNodeLabelFrame，函数 w @13046498）：
 *   inset = -w、borderRadius = 卡片圆角 + w、pointer-events:none、z-index:2；
 *   w = 2/zoom（--canvas-label-frame-w，fixedUi.worldUiVars 算），屏幕上恒 2px。
 * 颜色 = 主标签（labels[0]）颜色；没有主标签不渲染。远景（LOD）也显示。
 */
import type { CSSProperties } from "react";
import { primaryLabelOf, type CanvasNodeLabel } from "../business/nodeLabels";

export function NodeLabelFrame({ labels }: { labels: readonly CanvasNodeLabel[] | undefined }) {
    const primary = labels && labels.length ? primaryLabelOf([...labels]) : null;
    if (!primary) return null;
    return (
        <span
            className="node-label-frame"
            aria-hidden="true"
            style={{ borderColor: primary.color } as CSSProperties}
        />
    );
}
