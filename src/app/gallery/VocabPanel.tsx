/**
 * 候选词汇表 —— 资产库页里的「候选词」管理视图（2026-11-13 补，源项目同名功能）。
 *
 * 【这里能干什么】
 *   · 看语料从哪来、有多少：来源几个画布 · 累计多少行 · 有没有被截断
 *   · 按列看词与出现次数（次数 = 这个词在多少个已保存行里出现过）
 *   · 屏蔽不要的词 / 取消屏蔽 / 改名 / 手动补词
 *
 * 【为什么需要"屏蔽"】学习层只会"数出现过的字"，没法表达"这个别给我弹"。
 *   源项目踩过：打错一次的字以后天天当候选。所以人工覆盖是独立一层，
 *   而且**屏蔽优先**（规则见 vocab.applyVocabEdits）。
 *
 * 【数据与规则的分层】
 *   规则 = vocab.ts（纯函数）；取数与云端读写 = vocab-store.ts；
 *   本文件只负责显示与调用，不自己判任何规则。
 *
 * 【样式】沿用两张配置表同一套 .asset-rule-* 与 .material-table-*（标的语言，无圆角外框）。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { SUGGEST_COLS, SUGGEST_COL_LABELS, type Vocab } from "../editor/business/table/vocab";
import {
    VOCAB_EDITS_SAVE_FAILED,
    addVocabWord,
    blockVocabWord,
    corpusSync,
    effectiveVocab,
    hydrateVocabEdits,
    loadCorpus,
    renameVocabWord,
    resetCorpus,
    unblockVocabWord,
    vocabEditsSync,
} from "../editor/business/table/vocab-store";

export function VocabPanel() {
    const [vocab, setVocab] = useState<Vocab>(() => new Map());
    const [blocked, setBlocked] = useState<Record<number, string[]>>({});
    const [meta, setMeta] = useState(() => corpusSync()?.meta ?? null);
    const [loading, setLoading] = useState(true);
    const [saveError, setSaveError] = useState<string | null>(null);
    /** 每个列的"加词"输入框内容（按列分开存，避免写完名称列的词跑到备注列）*/
    const [addText, setAddText] = useState<Record<number, string>>({});
    /** 正在改名的格子：{列, 原词} */
    const [renaming, setRenaming] = useState<{ col: number; from: string } | null>(null);
    const [renameTo, setRenameTo] = useState("");

    /** 重算视图（语料 + 覆盖 → 词表；面板不需要"当前画布实时行"，所以传空数组）*/
    const refresh = useCallback(async (force = false) => {
        setLoading(true);
        await hydrateVocabEdits();
        if (force) resetCorpus();
        const p = await loadCorpus(force);
        setVocab(effectiveVocab([]));
        setBlocked({ ...vocabEditsSync().del });
        setMeta(p?.meta ?? null);
        setLoading(false);
    }, []);

    useEffect(() => {
        void refresh();
        /* 覆盖写云端失败 → 明确说"没存上"，不能让用户以为已经生效（源项目同款事件）*/
        const onFail = (e: Event) => {
            const detail = (e as CustomEvent<{ message?: string }>).detail;
            setSaveError(detail?.message || "未保存到云端，已回滚到上次成功的版本");
        };
        window.addEventListener(VOCAB_EDITS_SAVE_FAILED, onFail);
        return () => window.removeEventListener(VOCAB_EDITS_SAVE_FAILED, onFail);
    }, [refresh]);

    /** 任何覆盖操作后：本地立刻重算（store 已广播），这里同步刷新面板自己的显示 */
    const afterEdit = useCallback(() => {
        setVocab(effectiveVocab([]));
        setBlocked({ ...vocabEditsSync().del });
        setSaveError(null);
    }, []);

    const doAdd = useCallback(
        (col: number) => {
            const w = (addText[col] || "").trim();
            if (!w) return;
            addVocabWord(col, w);
            setAddText((prev) => ({ ...prev, [col]: "" }));
            afterEdit();
        },
        [addText, afterEdit],
    );

    const words = useMemo(
        () => SUGGEST_COLS.map((col) => ({ col, label: SUGGEST_COL_LABELS[col] ?? `列${col}`, list: vocab.get(col) ?? [] })),
        [vocab],
    );

    return (
        <div className="material-table-wrap table-node-grid scrollable" {...V}>
            <div className="material-table-head" {...V}>
                <b {...V}>候选词汇表</b>
                <small {...V}>
                    {loading
                        ? "正在统计语料…"
                        : meta
                          ? `来源 ${meta.canvasWithRows}/${meta.canvasTotal} 个画布 · 累计 ${meta.rowCount} 行` +
                            (meta.truncated ? " · ⚠ 语料过大已截断（候选可能不全）" : "") +
                            (meta.fallbackTables ? ` · ${meta.fallbackTables} 个老表格节点回退用 rows 取数` : "")
                          : "语料读不到（后端不可达或未登录）"}
                </small>
                <button type="button" disabled={loading} onClick={() => void refresh(true)} {...V}>
                    重新统计
                </button>
            </div>

            <div className="material-table-note" {...V}>
                核对表打字时的候选来自这里。次数 = 该词在多少个**已保存**行里出现过；
                「手动」= 你在覆盖层加过或确认过。屏蔽优先：被屏蔽的词即使语料里还有也不会再出现。
                改动会自动存到云端（约 1.5 秒内合并提交）。
                {saveError ? <span style={{ color: "var(--danger)" }}>　·　⚠ {saveError}</span> : null}
            </div>

            {words.map(({ col, label, list }) => {
                const del = blocked[col] ?? [];
                return (
                    <div key={col} className="material-table-wrap" style={{ marginTop: 14 }} {...V}>
                        <div className="material-table-head" {...V}>
                            <b {...V}>{label}</b>
                            <small {...V}>
                                候选 {list.length} 个{del.length ? ` · 已屏蔽 ${del.length} 个` : ""}
                            </small>
                        </div>

                        <div className="asset-rule-form" {...V}>
                            <label {...V}>
                                <span {...V}>手动加词</span>
                                <input
                                    {...V}
                                    name="subPart"
                                    placeholder={`给「${label}」加一个候选词`}
                                    value={addText[col] ?? ""}
                                    onChange={(e) => setAddText((p) => ({ ...p, [col]: e.target.value }))}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            doAdd(col);
                                        }
                                    }}
                                />
                            </label>
                            <button type="button" className="primary" onClick={() => doAdd(col)} {...V}>
                                加词
                            </button>
                        </div>

                        {list.length === 0 && del.length === 0 ? (
                            <div className="material-table-note" {...V}>这一列还没有词 —— 语料为空或都被屏蔽了。</div>
                        ) : (
                            <table className="material-table" {...V}>
                                <colgroup {...V}>
                                    <col style={{ width: 300 }} {...V} />
                                    <col style={{ width: 90 }} {...V} />
                                    <col style={{ width: 90 }} {...V} />
                                    <col style={{ width: 200 }} {...V} />
                                </colgroup>
                                <thead {...V}>
                                    <tr {...V}>
                                        <th {...V}>
                                            <span className="table-head-label" {...V}>
                                                词
                                            </span>
                                        </th>
                                        <th {...V}>
                                            <span className="table-head-label" {...V}>
                                                次数
                                            </span>
                                        </th>
                                        <th {...V}>
                                            <span className="table-head-label" {...V}>
                                                来源
                                            </span>
                                        </th>
                                        <th {...V}>
                                            <span className="table-head-label" {...V}>
                                                操作
                                            </span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody {...V}>
                                    {list.map((w) => {
                                        const isRenaming = renaming?.col === col && renaming.from === w.v;
                                        return (
                                            <tr key={`${col}:${w.v}`} {...V}>
                                                <td {...V}>
                                                    {isRenaming ? (
                                                        <input
                                                            {...V}
                                                            autoFocus
                                                            name="name"
                                                            value={renameTo}
                                                            onChange={(e) => setRenameTo(e.target.value)}
                                                            onKeyDown={(e) => {
                                                                if (e.key === "Enter") {
                                                                    e.preventDefault();
                                                                    const t = renameTo.trim();
                                                                    if (t && t !== w.v) {
                                                                        renameVocabWord(col, w.v, t);
                                                                        afterEdit();
                                                                    }
                                                                    setRenaming(null);
                                                                }
                                                                if (e.key === "Escape") setRenaming(null);
                                                            }}
                                                        />
                                                    ) : (
                                                        <span className="review-cell-value" {...V}>
                                                            {w.v}
                                                        </span>
                                                    )}
                                                </td>
                                                <td {...V}>
                                                    <span className="review-cell-value" {...V}>{w.n}</span>
                                                </td>
                                                <td {...V}>
                                                    <span className="review-cell-value" {...V}>
                                                        {w.manual ? "手动" : "学到"}
                                                    </span>
                                                </td>
                                                <td {...V}>
                                                    <span className="asset-rule-row-ops" {...V}>
                                                        {isRenaming ? (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    className="primary"
                                                                    {...V}
                                                                    onClick={() => {
                                                                        const t = renameTo.trim();
                                                                        if (t && t !== w.v) {
                                                                            renameVocabWord(col, w.v, t);
                                                                            afterEdit();
                                                                        }
                                                                        setRenaming(null);
                                                                    }}
                                                                >
                                                                    确定
                                                                </button>
                                                                <button type="button" {...V} onClick={() => setRenaming(null)}>
                                                                    取消
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    {...V}
                                                                    onClick={() => {
                                                                        setRenaming({ col, from: w.v });
                                                                        setRenameTo(w.v);
                                                                    }}
                                                                >
                                                                    改名
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    {...V}
                                                                    onClick={() => {
                                                                        blockVocabWord(col, w.v);
                                                                        afterEdit();
                                                                    }}
                                                                >
                                                                    屏蔽
                                                                </button>
                                                            </>
                                                        )}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {del.map((v) => (
                                        <tr key={`${col}:del:${v}`} {...V}>
                                            <td {...V}>
                                                <span className="review-cell-value" {...V} style={{ color: "var(--ink-faint)", textDecoration: "line-through" }}>
                                                    {v}
                                                </span>
                                            </td>
                                            <td {...V}>
                                                <span className="review-cell-dash" {...V}>-</span>
                                            </td>
                                            <td {...V}>
                                                <span className="review-cell-value" {...V}>已屏蔽</span>
                                            </td>
                                            <td {...V}>
                                                <span className="asset-rule-row-ops" {...V}>
                                                    <button
                                                        type="button"
                                                        {...V}
                                                        onClick={() => {
                                                            unblockVocabWord(col, v);
                                                            afterEdit();
                                                        }}
                                                    >
                                                        取消屏蔽
                                                    </button>
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
