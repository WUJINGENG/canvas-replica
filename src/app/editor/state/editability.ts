/**
 * 可编辑判定（源码 x1(l)，L58285）：
 *   x1(l) = ir(l) ? (全屏编辑该卡 || viewport.scale >= n$) : false
 *   n$ = 标的原值 0.72（L39606 裸常量，无注释出处）
 *
 * ★ 2026-11-20 阈值 0.72 → 0.52（用户业务决策）：
 *   标的默认 72% 是它的经验值；我们的核对场景多卡平铺，常用缩放低于 72%，
 *   72% 门会让"想编辑必须先放大很多"，体验差。降到 52% 折中。
 *   这是业务取值，不是标的值 —— 改这里即可，全项目跟随（文案/zoomToCard 都引用常量）。
 *
 * ★ 判据分工（对齐标的三判据，别再混用）：
 *   · 本函数 isEditable（缩放门）—— **只管表格格内编辑**（正文小控件密集区，
 *     点不准就误改），标的 x1 也只用于表格正文（L69834/69911/70157/70209）。
 *   · 按钮 / 上传 / 参数 / 核算等操作 —— 用 doc.canEdit（权限），**不看缩放**。
 *     标的这些按钮的 disabled 是 !je.value（权限）+ busy/running，从不含缩放门。
 *
 * 为什么独立成模块：
 *   编辑态是**全局判据**（依赖视口缩放 + 全屏态），所有正文/容器都应消费同一份结论，
 *   不允许每个组件各自写阈值或各自猜"现在可编辑吗"。
 */
export const EDITABLE_SCALE_THRESHOLD = 0.52;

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
