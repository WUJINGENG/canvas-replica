/**
 * 候选词汇表 —— 资产库页里的「候选词」管理视图（2026-11-13，源项目 Review Vocabulary 的对应物）。
 *
 * 【这里能干什么】
 *   · 看语料从哪来、有多少：来源几个画布 · 累计多少行 · 有没有被截断
 *   · 看每个词的出现次数与来源（学到 / 手动）
 *   · 屏蔽不要的词 / 取消屏蔽 / 改名 / 手动补词
 *
 * 【为什么需要"屏蔽"】学习层只会"数出现过的字"，没法表达"这个别给我弹"。
 *   源项目踩过：打错一次的字以后天天当候选。所以人工覆盖是独立一层，
 *   而且**屏蔽优先**（规则见 vocab.applyVocabEdits）。
 *
 * 【分层】规则 = vocab.ts（纯函数）；取数与云端读写 = vocab-store.ts；
 *   本文件只做显示与调用，不自己判任何规则。
 *
 * 【结构教训（2026-11-13 返工）】
 *   第一版给 6 个列各套一层 .material-table-wrap，结果整页文字互相压字。
 *   原因：.material-table-wrap 的 CSS 是 `flex:1; min-height:0; margin:0 20px 20px`，
 *   它**假定自己是视图的唯一根**（材料配置表/类别配置表都是一个根），不是分组容器。
 *   现在恢复成"一个根 + 一张表 + 列筛选"：层级少，词多也不会叠。
 *   ⚠ 表格样式作用域是 `.material-table-wrap table.material-table` 与
 *     `.material-table-wrap .material-table td`，所以表格必须仍然待在一个 wrap 里面。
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

/** 一行 = 一个词（学到/手动/已屏蔽 三种状态共用一张表）*/
type Row = { col: number; word: string; n: number; kind: "学到" | "手动" | "已屏蔽" };

export function VocabPanel() {
    const [vocab, setVocab] = useState<Vocab>(() => new Map());
    const [del, setDel] = useState<Record<number, string[]>>({});
    const [meta, setMeta] = useState(() => corpusSync()?.meta ?? null);
    const [loading, setLoading] = useState(true);
    const [saveError, setSaveError] = useState<string | null>(null);
    /** 列筛选：'all' 或列号（字符串存，select 的值就是字符串）*/
    const [colFilter, setColFilter] = useState<string>("all");
    /** 加词：选哪一列 + 词 */
    const [addCol, setAddCol] = useState<string>(String(SUGGEST_COLS[1] ?? SUGGEST_COLS[0]));
    const [addWord, setAddWord] = useState("");
    /** 改名中的那一行（列 + 原词）*/
    const [renaming, setRenaming] = useState<{ col: number; from: string } | null>(null);
    const [renameTo, setRenameTo] = useState("");

    /** 语料 + 覆盖 → 词表。面板不需要"当前画布实时行"，所以传空数组。*/
    const refresh = useCallback(async (force = false) => {
        setLoading(true);
        await hydrateVocabEdits();
        if (force) resetCorpus();
        const p = await loadCorpus(force);
        setVocab(effectiveVocab([]));
        setDel({ ...vocabEditsSync().del });
        setMeta(p?.meta ?? null);
        setLoading(false);
    }, []);

    useEffect(() => {
        void refresh();
        /* 覆盖写云端失败 → 明确说"没存上"，不能让用户以为已生效（源项目同款事件）*/
        const onFail = (e: Event) => {
            const detail = (e as CustomEvent<{ message?: string }>).detail;
            setSaveError(detail?.message || "未保存到云端，已回滚到上次成功的版本");
        };
        window.addEventListener(VOCAB_EDITS_SAVE_FAILED, onFail);
        return () => window.removeEventListener(VOCAB_EDITS_SAVE_FAILED, onFail);
    }, [refresh]);

    /** 覆盖类操作后本地立刻重算（store 已广播给表格；面板自己也刷新）*/
    const afterEdit = useCallback(() => {
        setVocab(effectiveVocab([]));
        setDel({ ...vocabEditsSync().del });
        setSaveError(null);
    }, []);

    const doAdd = useCallback(() => {
        const w = addWord.trim();
        if (!w) return;
        addVocabWord(Number(addCol), w);
        setAddWord("");
        afterEdit();
    }, [addWord, addCol, afterEdit]);

    const rows = useMemo<Row[]>(() => {
        const out: Row[] = [];
        for (const col of SUGGEST_COLS) {
            for (const w of vocab.get(col) ?? []) {
                out.push({ col, word: w.v, n: w.n, kind: w.manual ? "手动" : "学到" });
            }
            for (const v of del[col] ?? []) out.push({ col, word: v, n: 0, kind: "已屏蔽" });
        }
        const only = colFilter === "all" ? null : Number(colFilter);
        return (only === null ? out : out.filter((r) => r.col === only)).sort(
            (a, b) => a.col - b.col || b.n - a.n || a.word.localeCompare(b.word),
        );
    }, [vocab, del, colFilter]);

    const colOptions = useMemo(() => SUGGEST_COLS.map((c) => ({ v: String(c), label: SUGGEST_COL_LABELS[c] ?? `列${c}` })), []);

    const commitRename = useCallback(
        (r: Row) => {
            const t = renameTo.trim();
            if (t && t !== r.word) {
                renameVocabWord(r.col, r.word, t);
                afterEdit();
            }
            setRenaming(null);
        },
        [renameTo, afterEdit],
    );

    return (
        <div className="material-table-wrap table-node-grid scrollable" {...V}>
            <div className="material-table-head" {...V}>
                <b {...V}>候选词汇表</b>
                <small {...V}>
                    {loading
                        ? "正在统计语料…"
                        : meta
                          ? `来源 ${meta.canvasWithRows}/${meta.canvasTotal} 个画布 · 累计 ${meta.rowCount} 行 · 词 ${rows.length} 个` +
                            (meta.truncated ? " · ⚠ 语料过大已截断（候选可能不全）" : "") +
                            (meta.fallbackTables ? ` · ${meta.fallbackTables} 个老表格节点回退用 rows 取数` : "")
                          : "语料读不到（后端不可达或未登录）"}
                </small>
                {/* 按钮必须待在 .asset-rule-form 里才吃得到本页按钮令牌
                    （外表全在 `.asset-rule-form button` 这个后代选择器里）。
                    直接裸放在 .material-table-head 里 = 浏览器默认样式，与本页其它按钮不是一套。 */}
                <span className="asset-rule-form" {...V}>
                    <button type="button" disabled={loading} onClick={() => void refresh(true)} {...V}>
                        重新统计
                    </button>
                </span>
            </div>

            {/* 操作行：列筛选 + 手动加词。样式与两张配置表同一套 .asset-rule-* */}
            <div className="asset-rule-form" style={{ padding: "0 16px 10px" }} {...V}>
                <label {...V}>
                    <span {...V}>只看某一列</span>
                    <select {...V} name="colFilter" value={colFilter} onChange={(e) => setColFilter(e.target.value)}>
                        <option value="all">全部列</option>
                        {colOptions.map((o) => (
                            <option key={o.v} value={o.v} {...V}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>加到哪一列</span>
                    <select {...V} name="vocabCol" value={addCol} onChange={(e) => setAddCol(e.target.value)}>
                        {colOptions.map((o) => (
                            <option key={o.v} value={o.v} {...V}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>手动加词</span>
                    <input
                        {...V}
                        name="name"
                        placeholder="输入要当候选的词"
                        value={addWord}
                        onChange={(e) => setAddWord(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                doAdd();
                            }
                        }}
                    />
                </label>
                <button type="button" className="primary" onClick={doAdd} {...V}>
                    加词
                </button>
            </div>

            <div className="material-table-note" style={{ padding: "6px 16px", textAlign: "left" }} {...V}>
                次数 = 该词在多少个**已保存**行里出现过；「手动」= 你在覆盖层加过或确认过。
                屏蔽优先：被屏蔽的词即使语料里还有也不会再出现。改名 = 屏蔽旧词 + 新增新词。改动约 1.5 秒内自动存到云端。
                {saveError ? <span style={{ color: "var(--danger)" }}>　·　⚠ {saveError}</span> : null}
            </div>

            {rows.length === 0 ? (
                <div className="material-table-note" {...V}>
                    {loading ? "正在统计…" : "还没有词 —— 语料为空（画布没保存过数据，或后端不可达）。先在画布里录几行并保存，再点「重新统计」。"}
                </div>
            ) : (
                <table className="material-table" {...V}>
                    <colgroup {...V}>
                        <col style={{ width: 110 }} {...V} />
                        <col style={{ width: 320 }} {...V} />
                        <col style={{ width: 70 }} {...V} />
                        <col style={{ width: 80 }} {...V} />
                        <col style={{ width: 170 }} {...V} />
                    </colgroup>
                    <thead {...V}>
                        <tr {...V}>
                            {["列", "词", "次数", "来源", "操作"].map((h) => (
                                <th key={h} {...V}>
                                    <span className="table-head-label" {...V}>
                                        {h}
                                    </span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody {...V}>
                        {rows.map((r) => {
                            const isRenaming = renaming?.col === r.col && renaming.from === r.word;
                            return (
                                <tr key={`${r.col}:${r.kind}:${r.word}`} {...V}>
                                    <td {...V}>
                                        <span className="review-cell-value" {...V}>
                                            {SUGGEST_COL_LABELS[r.col] ?? `列${r.col}`}
                                        </span>
                                    </td>
                                    <td title={r.word} {...V}>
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
                                                        commitRename(r);
                                                    }
                                                    if (e.key === "Escape") setRenaming(null);
                                                }}
                                            />
                                        ) : (
                                            <span
                                                className="review-cell-value"
                                                {...V}
                                                style={r.kind === "已屏蔽" ? { color: "var(--ink-faint)", textDecoration: "line-through" } : undefined}
                                            >
                                                {r.word}
                                            </span>
                                        )}
                                    </td>
                                    <td {...V}>
                                        <span className="review-cell-value" {...V}>
                                            {r.kind === "已屏蔽" ? "-" : r.n}
                                        </span>
                                    </td>
                                    <td {...V}>
                                        <span className="review-cell-value" {...V}>
                                            {r.kind}
                                        </span>
                                    </td>
                                    <td {...V}>
                                        <span className="asset-rule-row-ops" {...V}>
                                            {isRenaming ? (
                                                <>
                                                    <button type="button" className="primary" {...V} onClick={() => commitRename(r)}>
                                                        确定
                                                    </button>
                                                    <button type="button" {...V} onClick={() => setRenaming(null)}>
                                                        取消
                                                    </button>
                                                </>
                                            ) : r.kind === "已屏蔽" ? (
                                                <button
                                                    type="button"
                                                    {...V}
                                                    onClick={() => {
                                                        unblockVocabWord(r.col, r.word);
                                                        afterEdit();
                                                    }}
                                                >
                                                    取消屏蔽
                                                </button>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        {...V}
                                                        onClick={() => {
                                                            setRenaming({ col: r.col, from: r.word });
                                                            setRenameTo(r.word);
                                                        }}
                                                    >
                                                        改名
                                                    </button>
                                                    <button
                                                        type="button"
                                                        {...V}
                                                        onClick={() => {
                                                            blockVocabWord(r.col, r.word);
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
                    </tbody>
                </table>
            )}
        </div>
    );
}
