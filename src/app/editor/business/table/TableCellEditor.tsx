/**
 * 单元格编辑框（核对表 / 用料表共用内核 TableEditorCore 的「正在编辑的那一格」）。
 *
 * ★ 2026-12-17 性能拆分（用户实测「表格输入迟钝」）：
 *   原来输入框的值、光标、候选高亮都放在内核的 state 里 —— 每敲一个字整张表（全部行 × 13 列）
 *   重渲染一遍，300 行时单次按键 400~500ms。现在这三样只活在本组件里：
 *   敲字只重渲染这一格；内核只在**提交 / 取消**时才知道结果。
 *
 * 行为与原内联实现逐条一致（都是用户实测定下的口径，不许改）：
 *   · 聚焦不滚动（focus({ preventScroll: true })）—— 画布里 autoFocus 会让整块画布跳动
 *   · 双击落点 caret 只在挂载时应用一次（之后不再拽回用户的光标）
 *   · 候选词按「光标前的输入前缀」匹配；caret 随 onChange 更新
 *   · ↑/↓ 选候选；Enter/Tab 只有主动选中或「前缀扩展」才采用候选（回退候选不自动采用）
 *   · Enter = 提交并下移；Tab = 提交并左右移；Esc = 放弃本次编辑；失焦 = 提交
 *   · 编辑态粘贴交给浏览器原生（插入到光标处）—— 由内核容器的 onPaste 判 editing 放行，这里不拦
 *
 * ★ 一次编辑只结束一次（doneRef）：Enter/Tab 提交后内核把焦点交回表格，输入框随即失焦 ——
 *   原来失焦又提交一遍（同一格写两次画布，100 行时多卡约 300ms）；Esc 之后的失焦也不许再提交。
 *   提交 / 取消 / 点候选 / 失焦，谁先到算谁，其余全部忽略。
 */
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { V } from "@/shared/scopes";
import { candidatesFor, enterCompletes, type Vocab } from "./vocab";

export type TableCellEditorProps = {
    /** 进编辑时的初值（双击 = 原文；打字即编 = 首字 / 输入法上屏的整词）*/
    initialValue: string;
    /** 双击落点；undefined = 放到末尾 */
    caret?: number;
    vocab: Vocab;
    col: number;
    /** 提交并结束编辑（失焦 / 点候选 / 回车采用候选）*/
    onCommit: (value: string) => void;
    /** 提交并移动选区（Enter 下移、Tab 左右）*/
    onCommitMove: (value: string, rowDelta: number, colDelta: number) => void;
    /** 放弃本次编辑（Esc）*/
    onCancel: () => void;
};

function TableCellEditorImpl({ initialValue, caret: initialCaret, vocab, col, onCommit, onCommitMove, onCancel }: TableCellEditorProps) {
    const [value, setValue] = useState(initialValue);
    const [caret, setCaret] = useState<number | undefined>(initialCaret);
    const [suggestIndex, setSuggestIndex] = useState(-1);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const doneRef = useRef(false);
    /** 结束本次编辑（只认第一次）*/
    const finish = (end: () => void) => {
        if (doneRef.current) return;
        doneRef.current = true;
        end();
    };

    /* 挂载时：聚焦（不滚动）+ 把双击落点应用一次 */
    useEffect(() => {
        const el = inputRef.current;
        if (!el) return;
        try {
            el.focus({ preventScroll: true });
        } catch {
            /* 忽略：某些浏览器对未挂载元素会抛 */
        }
        const at = initialCaret === undefined || initialCaret < 0 ? el.value.length : Math.min(initialCaret, el.value.length);
        try {
            el.setSelectionRange(at, at);
        } catch {
            /* 忽略：某些浏览器对隐藏/未聚焦元素会抛 */
        }
        // 只在挂载时做一次（之后再设会把用户正在移动的光标拽回去）
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* 候选词：光标前的前缀（还没移动光标时就是原文）*/
    const typed = useMemo(() => {
        const text = String(value ?? "");
        const at = typeof caret === "number" ? caret : text.length;
        return text.slice(0, Math.max(0, Math.min(at, text.length)));
    }, [value, caret]);
    const suggestions = useMemo(() => candidatesFor(vocab, col, typed), [vocab, col, typed]);

    return (
        <div className="review-edit-wrap" {...V}>
            <input
                ref={inputRef}
                className="review-edit-input"
                style={{ userSelect: "text", WebkitUserSelect: "text" }}
                value={value}
                onMouseDown={(event) => event.stopPropagation()}
                onChange={(event) => {
                    setValue(event.target.value);
                    setCaret(event.target.selectionStart ?? event.target.value.length);
                    setSuggestIndex(-1);
                }}
                onBlur={() => finish(() => onCommit(value))}
                onKeyDown={(event) => {
                    if (suggestions.length) {
                        if (event.key === "ArrowDown") {
                            event.preventDefault();
                            setSuggestIndex((c) => (c + 1) % suggestions.length);
                            return;
                        }
                        if (event.key === "ArrowUp") {
                            event.preventDefault();
                            setSuggestIndex((c) => (c <= 0 ? suggestions.length - 1 : c - 1));
                            return;
                        }
                        if (event.key === "Enter" || event.key === "Tab") {
                            const picked = suggestions[suggestIndex] ?? suggestions[0];
                            /* 回退候选（fallback）只有按 ↓/↑ 主动选中才替换（2026-11-14 口径）*/
                            if (picked && (suggestIndex >= 0 || (!picked.fallback && enterCompletes(picked, value)))) {
                                event.preventDefault();
                                finish(() => onCommit(picked.v));
                                return;
                            }
                        }
                    }
                    if (event.key === "Enter") {
                        event.preventDefault();
                        finish(() => onCommitMove(value, 1, 0));
                        return;
                    }
                    if (event.key === "Tab") {
                        event.preventDefault();
                        finish(() => onCommitMove(value, 0, event.shiftKey ? -1 : 1));
                        return;
                    }
                    if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        finish(onCancel);
                    }
                }}
                {...V}
            />
            {suggestions.length ? (
                <div className="review-suggest-pop" onMouseDown={(event) => event.stopPropagation()} {...V}>
                    {suggestions.map((item, index) => (
                        <button
                            type="button"
                            key={item.v}
                            className={index === suggestIndex ? "on" : ""}
                            onMouseDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                finish(() => onCommit(item.v));
                            }}
                            {...V}
                        >
                            {item.v}
                        </button>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

export const TableCellEditor = memo(TableCellEditorImpl);
