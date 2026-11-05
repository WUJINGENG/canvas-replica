/**
 * 图像对比正文 —— 源码取证（L36520 起渲染）：
 *   容器 .image-compare-node
 *     .image-compare-head
 *     .image-compare-stage
 *       空态A .image-compare-empty.image-compare-empty-a
 *       空态B .image-compare-empty.image-compare-empty-b
 *       叠加层 .image-compare-overlay
 *       分割线 .image-compare-divider（可拖：pointerdown/move/leave，对应 imageComparePercent）
 *     基底 .image-compare-base
 *   参数：protocolParams.imageComparePercent / imageCompareSlots
 */
import type { NodeBodyProps } from "./bodyRegistry";

export function ImageCompareNode({ node }: NodeBodyProps) {
    const pp = ((node.params as Record<string, unknown> | undefined)?.protocolParams ?? {}) as Record<string, unknown>;
    const percent = typeof pp.imageComparePercent === "number" ? pp.imageComparePercent : 50;
    const slots = (pp.imageCompareSlots ?? {}) as Record<string, { url?: string } | undefined>;
    const a = slots.a?.url;
    const b = slots.b?.url;
    return (
        <div className="image-compare-node" data-v-11564ed9="">
            <div className="image-compare-head" data-v-11564ed9="" />
            <div className="image-compare-stage" data-v-11564ed9="">
                {a ? <img className="image-compare-a" src={a} alt="" data-v-11564ed9="" /> : <div className="image-compare-empty image-compare-empty-a" data-v-11564ed9="" />}
                <div className="image-compare-overlay" data-v-11564ed9="" style={{ width: `${percent}%` }} />
                {b ? <img className="image-compare-b" src={b} alt="" data-v-11564ed9="" /> : <div className="image-compare-empty image-compare-empty-b" data-v-11564ed9="" />}
                <div className="image-compare-divider" aria-hidden="true" data-v-11564ed9="" style={{ left: `${percent}%` }} />
            </div>
            <div className="image-compare-base" data-v-11564ed9="" />
        </div>
    );
}
