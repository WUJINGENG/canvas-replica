/**
 * asset 卡正文 —— `div.asset-card-meta` + `div.node-visual`。
 *
 * 【证据】活体 `26-asset.html`（1,327 字符）：
 *   div.asset-card-meta
 *     span.asset-meta-icon > svg
 *     input[aria-label="文件名称"][title="点击修改文件名称"][value="IMG_20260928_104343"]
 *     small「3072×3072」
 *   button.node-port.port-out.ready（asset 卡**只有出端口**，无入端口）
 *   div.node-visual > div.canvas-image-stack
 *     img.canvas-image-thumbnail[src=…][alt=""][draggable=false][loading=eager]
 *        [fetchpriority=high][decoding=async][style="opacity: 1"]
 */
import type { ReactNode } from "react";
import type { NodeModel } from "./nodeModel";
import { V } from "@/shared/scopes";
import { ASSET_ICONS } from "./assetIcons";

/** 该卡实测的文件名与尺寸（后续应由模型提供） */
export function AssetNode({ node, ports }: { node: NodeModel; ports?: ReactNode }) {
    /** 文件名与尺寸来自快照提取（不是写死） */
    const name = node.data?.name ?? "";
    const size = node.data?.meta ?? "";
    return (
        <>
            <div className="asset-card-meta" {...V}>
                <span className="asset-meta-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.META }} {...V} />
                <input aria-label="文件名称" title="点击修改文件名称" defaultValue={name} {...V} />
                <small {...V}>{size}</small>
            </div>
            {ports}
            <div className="node-visual" {...V}>
                <div className="canvas-image-stack" {...V}>
                    <img
                        className="canvas-image-thumbnail"
                        src="/demo-thumb.png"
                        alt=""
                        draggable={false}
                        loading="eager"
                        fetchPriority="high"
                        decoding="async"
                        style={{ opacity: 1 }}
                        {...V}
                    />
                </div>
            </div>
        </>
    );
}
