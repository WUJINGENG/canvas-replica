/**
 * 生成未读角标 —— 源码 article 子节点分支 `TE(l)`：
 *   TE(l) = params.protocolParams.generationUnread === true && Po(l)?.kind === "image"
 *   → span.NEW
 */
import { V } from "@/shared/scopes";

export function generationUnread(node: { params?: Record<string, unknown>; result?: { kind?: string } }): boolean {
    const pp = (node.params as { protocolParams?: Record<string, unknown> } | undefined)?.protocolParams;
    return pp?.generationUnread === true && node.result?.kind === "image";
}

export function NewBadge({ shown }: { shown: boolean }) {
    if (!shown) return null;
    return (
        <span className="NEW" {...V}>
            NEW
        </span>
    );
}
