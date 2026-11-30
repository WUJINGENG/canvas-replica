/**
 * 候选词汇表 —— 资产库「配置」区的候选词管理（源项目 Review Vocabulary 的对应物）。
 *
 * ★ 2026-11-30 第三阶段重设计（方案 config-tables-redesign-v3.html，用户认可方向后「细化下去」）：
 *   出现次数不再是「数字 + 独立进度条」两件套，换成**一条本身就有含义的密度条**：
 *   长度 = 次数（相对本列最多的词归一化），颜色深浅 = 来源（手动加的实色、学到的浅色）。
 *   扫一眼整列就能分出"常见词"和"自己补的词"，不用逐行读"学到/手动"文字标签。
 *
 * 【分层不变】规则 = vocab.ts（纯函数）；取数与云端读写 = vocab-store.ts（改动约 1.5 秒内自动存云端，
 *   失败广播 VOCAB_EDITS_SAVE_FAILED 并回滚）；本文件只显示与调用，不判任何规则。屏蔽优先、改名 = 屏蔽旧词 + 新增新词。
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
import { ConfigShell, FilterChip, OP_ICON, OpButton, type SaveState } from "./configUi";

type Row = { col: number; word: string; n: number; kind: "学到" | "手动" | "已屏蔽" };
type Tab = "all" | "blocked" | number;

const colLabel = (c: number) => SUGGEST_COL_LABELS[c] ?? `列${c}`;

export function VocabPanel() {
    const [vocab, setVocab] = useState<Vocab>(() => new Map());
    const [del, setDel] = useState<Record<number, string[]>>({});
    const [meta, setMeta] = useState(() => corpusSync()?.meta ?? null);
    const [loading, setLoading] = useState(true);
    const [save, setSave] = useState<SaveState>({ kind: "idle" });
    const [tab, setTab] = useState<Tab>(SUGGEST_COLS[1] ?? SUGGEST_COLS[0] ?? "all");
    const [query, setQuery] = useState("");
    const [addWord, setAddWord] = useState("");
    const [renaming, setRenaming] = useState<{ col: number; from: string; to: string } | null>(null);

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
        const onFail = (e: Event) => {
            const detail = (e as CustomEvent<{ message?: string }>).detail;
            setSave({ kind: "error", message: detail?.message || "未保存到云端，已回滚到上次成功的版本" });
            setVocab(effectiveVocab([]));
            setDel({ ...vocabEditsSync().del });
        };
        window.addEventListener(VOCAB_EDITS_SAVE_FAILED, onFail);
        return () => window.removeEventListener(VOCAB_EDITS_SAVE_FAILED, onFail);
    }, [refresh]);

    useEffect(() => {
        if (save.kind !== "saving") return;
        const t = setTimeout(() => setSave((s) => (s.kind === "saving" ? { kind: "saved" } : s)), 2000);
        return () => clearTimeout(t);
    }, [save]);
    useEffect(() => {
        if (save.kind !== "saved") return;
        const t = setTimeout(() => setSave((s) => (s.kind === "saved" ? { kind: "idle" } : s)), 2000);
        return () => clearTimeout(t);
    }, [save]);

    const afterEdit = useCallback(() => {
        setVocab(effectiveVocab([]));
        setDel({ ...vocabEditsSync().del });
        setSave({ kind: "saving" });
    }, []);

    const all = useMemo<Row[]>(() => {
        const out: Row[] = [];
        for (const col of SUGGEST_COLS) {
            for (const w of vocab.get(col) ?? []) out.push({ col, word: w.v, n: w.n, kind: w.manual ? "手动" : "学到" });
            for (const v of del[col] ?? []) out.push({ col, word: v, n: 0, kind: "已屏蔽" });
        }
        return out;
    }, [vocab, del]);

    const counts = useMemo(() => {
        const byCol = new Map<number, number>();
        let live = 0;
        let blocked = 0;
        for (const r of all) {
            if (r.kind === "已屏蔽") blocked += 1;
            else {
                live += 1;
                byCol.set(r.col, (byCol.get(r.col) ?? 0) + 1);
            }
        }
        return { byCol, live, blocked };
    }, [all]);

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return all
            .filter((r) => (tab === "blocked" ? r.kind === "已屏蔽" : r.kind !== "已屏蔽" && (tab === "all" || r.col === tab)))
            .filter((r) => !q || r.word.toLowerCase().includes(q))
            .sort((a, b) => a.col - b.col || b.n - a.n || a.word.localeCompare(b.word, "zh-CN"));
    }, [all, tab, query]);

    const maxByCol = useMemo(() => {
        const m = new Map<number, number>();
        for (const r of all) if (r.kind !== "已屏蔽") m.set(r.col, Math.max(m.get(r.col) ?? 0, r.n));
        return m;
    }, [all]);

    const doAdd = useCallback(() => {
        const w = addWord.trim();
        if (!w || typeof tab !== "number") return;
        addVocabWord(tab, w);
        setAddWord("");
        afterEdit();
    }, [addWord, tab, afterEdit]);

    const commitRename = useCallback(() => {
        if (!renaming) return;
        const t = renaming.to.trim();
        if (t && t !== renaming.from) {
            renameVocabWord(renaming.col, renaming.from, t);
            afterEdit();
        }
        setRenaming(null);
    }, [renaming, afterEdit]);

    const help = (
        <>
            核对表 / 用料表输入时弹出的候选词，从已保存的画布行里统计出来。条的长度 = 出现次数（相对本列最多的词归一化）；
            深色实条 = 手动加的，浅色描边 = 学到的。屏蔽优先：被屏蔽的词即使语料里还有也不再弹出。改名 = 屏蔽旧词 + 新增新词。改动约 1.5 秒内自动存到云端。
        </>
    );
    const source = loading
        ? "正在统计语料…"
        : meta
          ? `来源 ${meta.canvasWithRows}/${meta.canvasTotal} 个画布 · ${counts.live} 词` + (meta.truncated ? " · ⚠ 语料过大已截断" : "")
          : "语料读不到（后端不可达或未登录）";

    return (
        <ConfigShell
            title="候选词汇表"
            count={source}
            help={help}
            search={{ value: query, onChange: setQuery, placeholder: "搜索词" }}
            status={save}
            actions={
                <button type="button" className="btn" disabled={loading} onClick={() => void refresh(true)} {...V}>
                    重新统计
                </button>
            }
            filters={
                <>
                    <FilterChip on={tab === "all"} label="全部" count={counts.live} onClick={() => setTab("all")} />
                    {SUGGEST_COLS.map((c) => (
                        <FilterChip key={c} on={tab === c} label={colLabel(c)} count={counts.byCol.get(c) ?? 0} onClick={() => setTab(c)} />
                    ))}
                    <span className="cfg-chip-gap" {...V} />
                    <FilterChip on={tab === "blocked"} label="已屏蔽" count={counts.blocked} muted onClick={() => setTab("blocked")} />
                </>
            }
        >
            {typeof tab === "number" ? (
                <div className="vocaddrow" {...V}>
                    <span aria-hidden="true" {...V}>＋</span>
                    <input
                        value={addWord}
                        placeholder={`加一个「${colLabel(tab)}」候选词，回车确认`}
                        onChange={(e) => setAddWord(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                doAdd();
                            }
                        }}
                        aria-label="加词"
                        {...V}
                    />
                    {addWord.trim() ? (
                        <button type="button" className="btn primary" onClick={doAdd} {...V}>
                            加词
                        </button>
                    ) : null}
                </div>
            ) : null}
            <div className="voclist" {...V}>
                {rows.map((r) => {
                    const editing = renaming?.col === r.col && renaming.from === r.word;
                    const blocked = r.kind === "已屏蔽";
                    const max = maxByCol.get(r.col) ?? 0;
                    const pct = blocked ? 4 : max > 0 ? Math.max(6, Math.round((r.n / max) * 100)) : 0;
                    return (
                        <div className={blocked ? "vocline blocked" : "vocline"} key={`${r.col}:${r.kind}:${r.word}`} {...V}>
                            {editing ? (
                                <input
                                    className="w vocrename"
                                    autoFocus
                                    value={renaming!.to}
                                    onChange={(e) => setRenaming({ ...renaming!, to: e.target.value })}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            commitRename();
                                        }
                                        if (e.key === "Escape") setRenaming(null);
                                    }}
                                    onBlur={commitRename}
                                    aria-label="新名字"
                                    {...V}
                                />
                            ) : (
                                <span className="w" title={tab === "all" || tab === "blocked" ? `${r.word} · ${colLabel(r.col)}` : r.word} {...V}>
                                    {r.word}
                                    {(tab === "all" || tab === "blocked") ? <small {...V}>{colLabel(r.col)}</small> : null}
                                </span>
                            )}
                            <span className="bar" {...V}>
                                <i className={r.kind === "手动" ? "manual" : undefined} style={{ width: `${pct}%`, opacity: blocked ? 0.3 : 1 }} {...V} />
                                <b {...V}>{blocked ? "已屏蔽" : r.n}</b>
                            </span>
                            <span className="cfg-rowops" {...V}>
                                {editing ? null : blocked ? (
                                    <OpButton title="取消屏蔽" onClick={() => {
                                        unblockVocabWord(r.col, r.word);
                                        afterEdit();
                                    }}>
                                        {OP_ICON.undo}
                                    </OpButton>
                                ) : (
                                    <>
                                        <OpButton title="改名" onClick={() => setRenaming({ col: r.col, from: r.word, to: r.word })}>
                                            {OP_ICON.edit}
                                        </OpButton>
                                        <OpButton
                                            title="屏蔽（以后不再弹出这个词）"
                                            danger
                                            onClick={() => {
                                                blockVocabWord(r.col, r.word);
                                                afterEdit();
                                            }}
                                        >
                                            {OP_ICON.block}
                                        </OpButton>
                                    </>
                                )}
                            </span>
                        </div>
                    );
                })}
                {!rows.length ? (
                    <div className="cfg-empty" {...V}>
                        {loading ? "正在统计…" : tab === "blocked" ? "没有屏蔽的词" : query ? "没有匹配的词" : "还没有词 —— 先在画布里录几行并保存，再点「重新统计」。"}
                    </div>
                ) : null}
            </div>
        </ConfigShell>
    );
}
