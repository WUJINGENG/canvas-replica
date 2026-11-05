/**
 * 卡片远景占位（LOD）—— 源码 article 子节点分支 `t_(l)`：
 *   div.canvas-node-overview-lod
 *     span.canvas-node-overview-placeholder[innerHTML=按媒体类型取的占位图标]
 * 触发条件（t_(l)）由容器计算后传入 shown；占位图标按媒体类型选择。
 */
import { V } from "@/shared/scopes";

export function NodeLod({ shown, placeholderHtml }: { shown: boolean; placeholderHtml: string }) {
    if (!shown) return null;
    return (
        <div className="canvas-node-overview-lod" {...V}>
            <span
                className="canvas-node-overview-placeholder"
                // 源码用 innerHTML 注入占位图标（受控字符串，非用户输入）
                dangerouslySetInnerHTML={{ __html: placeholderHtml }}
                {...V}
            />
        </div>
    );
}
