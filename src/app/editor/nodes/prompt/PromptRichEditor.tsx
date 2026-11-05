/**
 * 提示词富文本编辑器 —— 源码 PromptRichEditor（D0，L9780-9982）：
 *   · 根元素 contentEditable（L9856）
 *   · 引用以 data-reference-index 标记（L9818），渲染为 .prompt-inline-pill
 *       内含 .prompt-inline-pill-media / -label / -remove
 * 本复刻先做**只读结构**（editing=false），编辑与 @ 输入待交互阶段。
 */
import type { ReactNode } from "react";

export type PromptReference = {
    /** 引用序号（源码 data-reference-index） */
    index: number;
    /** 媒体缩略（有图时渲染 -media） */
    thumbnail?: string;
    /** 显示名（-label） */
    label: string;
};

export function PromptRichEditor({
    scope,
    placeholder,
    text = "",
    references = [],
    editing = false,
}: {
    scope: string;
    placeholder: string;
    text?: string;
    references?: PromptReference[];
    editing?: boolean;
}): ReactNode {
    return (
        <div
            className={["prompt-rich-editor", editing ? "editing" : ""].filter(Boolean).join(" ")}
            data-prompt-editor={scope}
            contentEditable={false}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={placeholder}
            data-placeholder={placeholder}
            data-v-11564ed9=""
        >
            {references.map((ref) => (
                <span key={ref.index} className="prompt-inline-pill" data-reference-index={ref.index} data-v-11564ed9="">
                    {ref.thumbnail ? (
                        <img className="prompt-inline-pill-media" src={ref.thumbnail} alt="" data-v-11564ed9="" />
                    ) : null}
                    <span className="prompt-inline-pill-label" data-v-11564ed9="">{ref.label}</span>
                    <button type="button" className="prompt-inline-pill-remove" aria-label="移除引用" data-v-11564ed9="" />
                </span>
            ))}
            {text}
        </div>
    );
}
