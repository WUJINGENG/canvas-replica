/**
 * 被裁剪的卡片层：只渲染挂载集里的卡，顺序严格沿用传入的 nodes（= positionedNodes 的层叠顺序）。
 *
 * 独立成组件的原因：渐进挂载 / 越界重算只让**这一层**重渲染，
 * 不会把整个 EditorStage（连线、面板、工具条…）拖进每一帧的 React 提交。
 * renderCard 每次父组件渲染都会换新闭包 —— 这里只在挂载集变化时用"上一次父渲染"给的闭包，
 * 父状态没变，闭包里的数据也就没变，所以结果与父组件直接 map 一致。
 */
import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from "react";
import type { CardCullingStore } from "./cardCulling";

export function CulledCards<T extends { id: string }>({
    store,
    nodes,
    renderCard,
}: {
    store: CardCullingStore;
    nodes: readonly T[];
    renderCard: (node: T) => ReactNode;
}) {
    const mounted = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    useEffect(() => {
        store.stampMounted();
    });
    const out: ReactNode[] = [];
    for (const n of nodes) if (mounted.has(n.id)) out.push(<Fragment key={n.id}>{renderCard(n)}</Fragment>);
    return <>{out}</>;
}
