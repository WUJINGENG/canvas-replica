/**
 * 卡片远景占位（LOD）—— 源码 article 子节点分支 `t_(l)`：
 *   div.canvas-node-overview-lod
 *     span.canvas-node-overview-placeholder[innerHTML=按媒体类型取的占位图标]
 * 触发条件（t_(l)）由容器计算后传入 shown；占位图标按媒体类型选择。
 */
import { V } from "@/shared/scopes";
import type { NodeModel } from "./nodeModel";
import { STICKY_COLORS } from "./CardQuickMenu";

/**
 * ★ 2026-12-14 远景缩略图分级（前端）：有图的卡在远景只画一张图。取图口径与各卡正文一致：
 *   result（thumbnail → thumbnailUrl → url，仅图片结果）→ 生成卡输出 → inputs（thumbnail → url，ImageNode 的图栈）。
 *   后端目前没有按尺寸出缩略图的接口 → 不臆造参数；有了之后只改这里。
 */
export function lodImageOf(node: Pick<NodeModel, "kind" | "result" | "inputs" | "data">): string | undefined {
    const r = node.result as { kind?: string; url?: string; thumbnail?: string; thumbnailUrl?: string } | null | undefined;
    if (r && (!r.kind || r.kind === "image")) {
        const u = r.thumbnail || r.thumbnailUrl || r.url;
        if (u) return u;
    }
    const outs = (node.data as { generationOutputs?: { url?: string; kind?: string }[] } | undefined)?.generationOutputs;
    const o = outs?.find((x) => x.url && (!x.kind || x.kind === "image"));
    if (o?.url) return o.url;
    for (const input of (node.inputs ?? []) as { url?: string; thumbnail?: string }[]) {
        const u = input.thumbnail || input.url;
        if (u) return u;
    }
    return undefined;
}

/** 没图的卡：便签用它自己的底色，其余显示标题（至少让人认得出是什么卡，而不是一块白）*/
export function lodTintOf(node: Pick<NodeModel, "kind" | "params">): string | undefined {
    if (node.kind !== "sticky") return undefined;
    const id = String((node.params as { stickyColor?: unknown } | undefined)?.stickyColor ?? "yellow");
    return (STICKY_COLORS.find((c) => c.id === id) ?? STICKY_COLORS[0]).background;
}
export function lodLabelOf(node: Pick<NodeModel, "kind" | "title" | "params">): string {
    if (node.kind === "sticky") return String((node.params as { prompt?: unknown } | undefined)?.prompt ?? "").slice(0, 40);
    return (node.title ?? "").slice(0, 40);
}

export function NodeLod({
    shown,
    placeholderHtml,
    imageUrl,
    label = "",
    tint,
}: {
    shown: boolean;
    placeholderHtml: string;
    imageUrl?: string;
    label?: string;
    tint?: string;
}) {
    if (!shown) return null;
    return (
        <div className="canvas-node-overview-lod" style={tint ? { background: tint } : undefined} {...V}>
            {imageUrl ? (
                /* 源码样式 .canvas-node-overview-lod>img（contain 铺满占位框）*/
                <img src={imageUrl} alt="" draggable={false} decoding="async" {...V} />
            ) : placeholderHtml ? (
                <span
                    className="canvas-node-overview-placeholder"
                    // 源码用 innerHTML 注入占位图标（受控字符串，非用户输入）
                    dangerouslySetInnerHTML={{ __html: placeholderHtml }}
                    {...V}
                />
            ) : label ? (
                <span className="canvas-node-overview-label" {...V}>
                    {label}
                </span>
            ) : null}
        </div>
    );
}
