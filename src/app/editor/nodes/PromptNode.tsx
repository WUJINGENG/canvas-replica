/**
 * 文本节点正文 —— 源码模板逐项取证（L70294 起 / L70335 / L68159 / L64277 / L60244）：
 *
 * 结构：
 *   div.simple-node.prompt-simple-node
 *     div.asset-card-meta.prompt-card-meta            ← L68159（标题/模式那一行）
 *     div.prompt-card-rich-editor (editing?)          ← L70335，富文本编辑器组件 `D0`
 *        属性 data-prompt-editor="prompt-card:<cardId>" ← L60244 / L60335（聚焦与光标定位用）
 *        空内容时占位文案：「输入文本，输入 @ 添加资产…」
 *     div.asset-mention-popover                        ← L7115 / L64277（@ 资产浮层，触发才出现）
 *
 * 已定位结论：
 *   · 编辑区**不是** textarea，是富文本编辑器组件（`prompt-card-rich-editor` + `data-prompt-editor` 作用域）
 *   · editing 态 = `So.value === id || hi.value === id`（全屏态或编辑态）
 *   · @ 提及浮层类名 `.asset-mention-popover`，点击编辑器外且不在浮层内时关闭（L64277）
 * 未定位：富文本编辑器内部结构（D0 组件）；@ 浮层条目结构。
 */
import type { NodeBodyProps } from "./bodyRegistry";
import { PromptRichEditor } from "./prompt/PromptRichEditor";

export function PromptNode({ node }: NodeBodyProps) {
    const prompt = String((node.params as Record<string, unknown> | undefined)?.prompt ?? "");
    const empty = prompt.trim().length === 0;
    return (
        <div className="simple-node prompt-simple-node" data-v-11564ed9="">
            {/* 元信息行（源码 asset-card-meta prompt-card-meta） */}
            <div className="asset-card-meta prompt-card-meta" data-v-11564ed9="">
                <span data-v-11564ed9="">文本</span>
            </div>
            {/* 富文本编辑区：源码 L70342 readonly = So!==id && hi!==id（全屏/编辑态未实现 → 恒只读） */}
            <PromptRichEditor
                scope={`prompt-card:${node.id}`}
                placeholder="输入文本，输入 @ 添加资产…"
                text={prompt}
                readonly
            />
            {empty ? (
                <small className="prompt-placeholder" data-v-11564ed9="">
                    输入文本，输入 @ 添加资产…
                </small>
            ) : null}
        </div>
    );
}
