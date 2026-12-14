/**
 * 卡片远景占位（LOD）—— 源码 article 子节点分支 `t_(l)`：
 *   div.canvas-node-overview-lod
 *     span.canvas-node-overview-placeholder[innerHTML=按媒体类型取的占位图标]
 * 触发条件（t_(l)）由容器计算后传入 shown；占位图标按媒体类型选择。
 */
import { V } from "@/shared/scopes";
import type { NodeModel } from "./nodeModel";

/**
 * ★ 2026-12-14 远景缩略图分级（前端）：图片卡在远景只画一张图，优先用文档里已有的缩略图字段
 *   （result.thumbnail / thumbnailUrl，与 ImageNode 读 inputs[].thumbnail 同一口径），没有再退原图 url。
 *   后端目前没有按尺寸出缩略图的接口 → 不臆造参数；有了之后只改这里。
 */
export function lodImageOf(node: Pick<NodeModel, "kind" | "result">): string | undefined {
    if (node.kind !== "image") return undefined;
    const r = node.result as { url?: string; thumbnail?: string; thumbnailUrl?: string } | undefined;
    return r?.thumbnail || r?.thumbnailUrl || r?.url || undefined;
}

export function NodeLod({ shown, placeholderHtml, imageUrl }: { shown: boolean; placeholderHtml: string; imageUrl?: string }) {
    if (!shown) return null;
    return (
        <div className="canvas-node-overview-lod" {...V}>
            {imageUrl ? (
                /* 源码样式 .canvas-node-overview-lod>img（contain 铺满占位框）*/
                <img src={imageUrl} alt="" draggable={false} decoding="async" {...V} />
            ) : (
            <span
                className="canvas-node-overview-placeholder"
                // 源码用 innerHTML 注入占位图标（受控字符串，非用户输入）
                dangerouslySetInnerHTML={{ __html: placeholderHtml }}
                {...V}
            />
            )}
        </div>
    );
}
