/**
 * 可编辑判定（源码 x1(l)，L58285）：
 *   x1(l) = ir(l) ? (全屏编辑该卡 || viewport.scale >= n$) : false
 *   n$ = 0.72（L58299 附近常量）
 *
 * 为什么独立成模块：
 *   编辑态是**全局判据**（依赖视口缩放 + 全屏态），所有正文/容器都应消费同一份结论，
 *   不允许每个组件各自写 0.72 或各自猜"现在可编辑吗"。
 */
export const EDITABLE_SCALE_THRESHOLD = 0.72;

export type EditabilityInput = {
    /** 当前视图缩放（viewport.scale） */
    scale: number;
    /** 全屏/编辑中的卡片 id（源码 So/md）；null = 无 */
    editingCardId: string | null;
    /** 该卡是否被动（源码 ir(l)）；未建模时传 true（保守：不可编辑） */
    passive: boolean;
};

export function isEditable(input: EditabilityInput): boolean {
    if (!input.passive) return false;
    if (input.editingCardId) return true;
    return input.scale >= EDITABLE_SCALE_THRESHOLD;
}
