/**
 * 提示词富文本编辑器 —— 源码 `PromptRichEditor`（D0）整块：L9780–L10117。
 *
 * 【为什么是命令式】源码把 `@图[n]` 引用渲染成不可编辑的小药丸（pill），
 *   用的不是模板节点，而是 `document.createElement` 手工插进 contenteditable
 *   （`Z()` L9852–L9892）。React 侧必须照抄这条路：声明式渲染会与 contenteditable
 *   的 DOM 直接冲突（上一轮实测：声明式会让 kind-llm 多出 3 个类名、且打字即丢光标）。
 *
 * 【DOM ↔ 文本 的唯一序列化口径】`R()` L9809 / `U()` L9839：
 *   - 文本节点 → 原样
 *   - 带 data-reference-index 的元素 → `@图[n]`
 *   - BR → "\n"；DIV/P 末尾补 "\n"
 *   → onInput 时用同一函数把 DOM 变回字符串，所以「打字不会重建 DOM、光标不丢」。
 *
 * 【@ 触发】`onInput` 里先 `NO(文本, 光标, inputs.length)`（L9741）算出 `{start,end,query}`，
 *   通过 onMention 抛给卡片；卡片据此开 `asset-mention-popover`。
 */
import { useEffect, useRef } from "react";
import { mentionAtCaret, referenceHits, referenceToken, type MentionTrigger } from "./promptReferences";

/** 源码 inputs 项的形状（正文只用这几个字段） */
export type PromptInputItem = {
    nodeId: string;
    name?: string;
    kind?: string;
    url?: string;
    poster?: string;
};

export function PromptRichEditor({
    scope,
    className,
    placeholder,
    text = "",
    inputs = [],
    lockedNodeIds = [],
    readonly = false,
    onChange,
    onMention,
    onRemoveReference,
    onKeyDown,
}: {
    /** 源码 data-prompt-editor="scope:cardId"（L69286 / L70343 / L72188） */
    scope: string;
    /** 外层附加类（llm 卡传 llm-prompt-editor） */
    className?: string;
    placeholder: string;
    text?: string;
    /** 源码 D0 props.inputs：决定 @图[n] 里哪些序号有效、以及药丸显示什么 */
    inputs?: PromptInputItem[];
    /** 源码 props.lockedNodeIds：锁定的素材不显示「×」删除按钮（L9882） */
    lockedNodeIds?: string[];
    /** 源码 props.readonly：加 readonly 类 + contenteditable=false（L10086/L10092） */
    readonly?: boolean;
    /** 源码 onUpdate:modelValue（L9958） */
    onChange?: (text: string) => void;
    /** 源码 emit("mention", NO(...))（L9960） */
    onMention?: (trigger: MentionTrigger | null) => void;
    /** 源码 emit("remove-reference", nodeId)（L9967） */
    onRemoveReference?: (nodeId: string) => void;
    onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
}) {
    const rootRef = useRef<HTMLDivElement | null>(null);
    /** 源码 L9807 `let w = false`：重建 DOM 期间抑制 onInput */
    const buildingRef = useRef(false);
    /** 源码 L807 `let x = 0`：悬停预览定时器（本轮不实现预览，登记在文档里） */

    /** 源码 R(Y) L9809：DOM → 纯文本（药丸还原成 @图[n]） */
    const serializeNode = (el: Node): string => {
        if (el.nodeType === Node.TEXT_NODE) return el.textContent || "";
        if (!(el instanceof HTMLElement)) {
            return Array.from(el.childNodes).map(serializeNode).join("");
        }
        const referenceIndex = el.dataset.referenceIndex;
        if (referenceIndex) return referenceToken(Number(referenceIndex));
        if (el.tagName === "BR") return "\n";
        const inner = Array.from(el.childNodes).map(serializeNode).join("");
        if (el.tagName === "DIV" || el.tagName === "P") {
            if (inner.endsWith("\n")) return inner;
            return `${inner}\n`;
        }
        return inner;
    };
    /** 源码 U(Y = h.value) L9839 */
    const serializeRoot = (root: HTMLElement | null = rootRef.current): string =>
        root ? Array.from(root.childNodes).map(serializeNode).join("") : "";

    /** 源码 Z(Y, B) L9852：造一个药丸（命令式，逐字段照抄类名与 dataset） */
    const createPill = (index: number, item: PromptInputItem): HTMLElement => {
        const pill = document.createElement("span");
        pill.className = "prompt-inline-pill";
        pill.contentEditable = "false";
        pill.dataset.referenceIndex = String(index + 1);
        pill.dataset.nodeId = item.nodeId;
        const name = item.name?.trim() || "未命名素材";
        pill.title = name;
        if (item.kind === "image" && item.url) {
            pill.dataset.previewUrl = item.url;
            pill.dataset.previewName = name;
        } else if (item.poster) {
            pill.dataset.previewUrl = item.poster;
            pill.dataset.previewName = name;
        }
        const media = document.createElement("span");
        media.className = "prompt-inline-pill-media";
        if (item.kind === "image" || item.poster) {
            const img = document.createElement("img");
            img.src = item.kind === "image" ? item.url || "" : item.poster || "";
            img.alt = "";
            media.append(img);
        } else {
            media.textContent = item.kind === "audio" ? "♪" : item.kind === "video" ? "▶" : "◆";
        }
        const label = document.createElement("span");
        label.className = "prompt-inline-pill-label";
        label.textContent = `@${name}`;
        pill.append(media, label);
        if (!lockedNodeIds.includes(item.nodeId)) {
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "prompt-inline-pill-remove";
            remove.dataset.removeReference = item.nodeId;
            remove.title = "移除素材引用";
            remove.textContent = "×";
            pill.append(remove);
        }
        return pill;
    };

    /** 源码 z() L9893：按 modelValue 重建药丸 */
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        // 源码 L10075：序列化结果与 modelValue 相同就不重建（保住光标）
        if (serializeRoot(root) === text) return;
        buildingRef.current = true;
        const fragment = document.createDocumentFragment();
        let cursor = 0;
        for (const hit of referenceHits(text, inputs.length)) {
            if (hit.start > cursor) fragment.append(document.createTextNode(text.slice(cursor, hit.start)));
            const item = inputs[hit.index - 1];
            if (item) fragment.append(createPill(hit.index - 1, item));
            else fragment.append(document.createTextNode(text.slice(hit.start, hit.end)));
            cursor = hit.end;
        }
        if (cursor < text.length) fragment.append(document.createTextNode(text.slice(cursor)));
        root.replaceChildren(fragment);
        buildingRef.current = false;
        // inputs / locked 变化也要重建（源码 jt 依赖里就有 inputs、lockedNodeIds）
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [text, inputs, lockedNodeIds]);

    /** 源码 ve() L9942：光标前的字符数（序列化口径） */
    const caretOffset = (root: HTMLElement): number => {
        const selection = window.getSelection();
        if (!selection || !selection.rangeCount || !selection.focusNode || !root.contains(selection.focusNode)) {
            return serializeRoot(root).length;
        }
        const range = document.createRange();
        range.selectNodeContents(root);
        range.setEnd(selection.focusNode, selection.focusOffset);
        return serializeNode(range.cloneContents()).length;
    };

    /** 源码 onInput L9953 */
    const handleInput = () => {
        if (buildingRef.current) return;
        const root = rootRef.current;
        if (!root) return;
        const next = serializeRoot(root);
        onChange?.(next);
        onMention?.(mentionAtCaret(next, caretOffset(root), inputs.length));
    };

    /** 源码 oe(Y) L9962：点「×」删引用；其它点击透传 */
    const handleClick = (ev: React.MouseEvent<HTMLDivElement>) => {
        const target = ev.target as HTMLElement | null;
        const remove = target?.closest?.("[data-remove-reference]") as HTMLElement | null;
        if (remove?.dataset.removeReference) {
            ev.preventDefault();
            ev.stopPropagation();
            onRemoveReference?.(remove.dataset.removeReference);
        }
    };

    /** 源码 onPaste L10039：粘贴只收纯文本，并把 \r\n 归一成 \n */
    const handlePaste = (ev: React.ClipboardEvent<HTMLDivElement>) => {
        if (readonly) return;
        ev.preventDefault();
        const pasted = (ev.clipboardData?.getData("text/plain") || "").replace(/\r\n?/g, "\n");
        const root = rootRef.current;
        const selection = window.getSelection();
        if (!root || !selection || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        if (!root.contains(range.startContainer)) return;
        range.deleteContents();
        const node = document.createTextNode(pasted);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        handleInput();
    };

    return (
        <div
            ref={rootRef}
            className={[className, "prompt-rich-editor", readonly ? "readonly" : ""].filter(Boolean).join(" ")}
            data-prompt-editor={scope}
            contentEditable={!readonly}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={placeholder}
            data-placeholder={placeholder}
            data-v-11564ed9=""
            onInput={handleInput}
            onClick={handleClick}
            onKeyDown={onKeyDown}
            onPaste={handlePaste}
        />
    );
}
