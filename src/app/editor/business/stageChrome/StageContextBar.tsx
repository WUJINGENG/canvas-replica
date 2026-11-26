/**
 * StageContextBar —— 跟着选区走的短操作条（轮廓全屏与排版画布共用）。
 *
 * 视觉复用已有的 `.layout-stage-tools` + `.contour-icon-btn`，不新造皮肤。
 * 顶栏只放全局工具；对象级操作只出现在这条里。
 */
import type { CSSProperties, ReactNode } from "react";
import { V } from "@/shared/scopes";

export type StageContextAction = {
    id: string;
    label: string;
    title?: string;
    icon?: string;
    danger?: boolean;
    on?: boolean;
    disabled?: boolean;
    onClick: () => void;
};

export function StageContextBar({
    actions,
    extras,
    style,
}: {
    actions: readonly StageContextAction[];
    extras?: ReactNode;
    style?: CSSProperties;
}) {
    if (!actions.length && !extras) return null;
    return (
        <div className="layout-stage-tools stage-context-bar" style={style} role="toolbar" {...V}>
            {extras}
            {actions.map((action) => (
                <button
                    key={action.id}
                    type="button"
                    className={`contour-icon-btn${action.danger ? " danger" : ""}${action.on ? " on" : ""}`}
                    title={action.title ?? action.label}
                    aria-label={action.title ?? action.label}
                    disabled={action.disabled}
                    onClick={action.onClick}
                    {...(action.icon ? { dangerouslySetInnerHTML: { __html: action.icon } } : {})}
                    {...V}
                >
                    {action.icon ? null : action.label}
                </button>
            ))}
        </div>
    );
}

/** 清理异常前的确认条：先说明，再点删除；可撤销，不自动删。 */
export function StageConfirmBar({
    text,
    confirmLabel,
    onCancel,
    onConfirm,
    style,
}: {
    text: string;
    confirmLabel: string;
    onCancel: () => void;
    onConfirm: () => void;
    style?: CSSProperties;
}) {
    return (
        <div className="stage-confirm-bar" style={style} role="alertdialog" {...V}>
            <span className="stage-confirm-text" {...V}>
                {text}
            </span>
            <button type="button" className="node-label-btn" onClick={onCancel} {...V}>
                取消
            </button>
            <button type="button" className="node-label-btn primary" onClick={onConfirm} {...V}>
                {confirmLabel}
            </button>
        </div>
    );
}
