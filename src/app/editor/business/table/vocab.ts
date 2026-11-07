/**
 * vocab.ts — 核对表「候选词」的唯一实现（纯函数，无 React / 无请求）。
 *
 * 规则逐字抄自源项目 `lib/review/vocab.ts`（其源头是老项目 CostPro-AI
 * `reviewVocab.js`，已实测有效）。三条规则（老项目踩过坑，照抄）：
 *   ① 只对 6 个列给候选（类别/名称/子部件名称/备注/拆分/工艺）
 *   ② 排序：前缀命中 > 命中位置靠前 > 出现次数多 > 字典序；与自己完全相同的词不显示
 *   ③ 回车只补"前缀扩展"（打全了就只是提交自己打的字，绝不替换成候选）
 *
 * 学习源（重要，源项目口径）：**只认核对表自己的行数据**。
 *   同一条数据两种存放，混进来就重复计数 —— 我们同样只认一个源：
 *   画布里各个核对表节点的 rows。
 *
 * 列下标一律从 COL（reviewRows.ts 的列定义）派生，不写数字
 *   （源项目 2026-11-02 口径：之前写死 [0,1,2,7,10,11]，列顺序一调就指错列）。
 */
import { COL } from "../reviewRows";

/** 给候选的列 —— 用 key 声明，下标从列定义派生 */
const SUGGEST_COL_KEYS = ["category", "name", "subPart", "remark", "split", "process"] as const;
export const SUGGEST_COLS: readonly number[] = SUGGEST_COL_KEYS.map((key) => COL[key]);
export const isSuggestCol = (col: number) => SUGGEST_COLS.includes(col);

/** 候选最多几条（一屏内、不遮表格） */
export const SUGGEST_LIMIT = 6;

/** 一个词 + 出现次数 */
export type VocabWord = { v: string; n: number };
/** 按列存的词表：col → 词数组 */
export type Vocab = Map<number, VocabWord[]>;

/**
 * 从一组核对表的行里统计词频。
 * 入参是"多个核对表的 rows"，每张表一组；空值不计。
 */
export function buildVocab(rowGroups: ReadonlyArray<readonly string[][]>): Vocab {
    const counters = new Map<number, Map<string, number>>();
    const note = (col: number, word: string) => {
        const text = word.trim();
        if (!text || text.length > 40) return;
        const bucket = counters.get(col) ?? new Map<string, number>();
        bucket.set(text, (bucket.get(text) ?? 0) + 1);
        counters.set(col, bucket);
    };
    for (const rows of rowGroups) {
        for (const cells of rows ?? []) {
            for (const col of SUGGEST_COLS) note(col, String(cells[col] ?? ""));
        }
    }
    const vocab: Vocab = new Map();
    for (const [col, bucket] of counters) {
        vocab.set(
            col,
            [...bucket.entries()].map(([v, n]) => ({ v, n })),
        );
    }
    return vocab;
}

/**
 * 排序候选（老项目 rankCandidates 同口径）：
 *   tier 1 = 你打的字在词开头；tier 2 = 出现在中间
 *   再按出现位置、次数、字典序。
 * 与自己完全相同的词不返回（没什么可补）。
 */
export function rankCandidates(list: readonly VocabWord[], typed: string, limit: number = SUGGEST_LIMIT): VocabWord[] {
    const raw = String(typed ?? "");
    const needle = raw.trim().toLowerCase();
    if (!needle) return [];
    const scored: Array<{ v: string; n: number; tier: number; at: number }> = [];
    for (const item of list ?? []) {
        const value = String(item?.v ?? "");
        if (!value) continue;
        if (value.trim() === raw.trim()) continue; // 自己
        const at = value.toLowerCase().indexOf(needle);
        if (at < 0) continue;
        scored.push({ v: value, n: Number(item?.n) || 0, tier: at === 0 ? 1 : 2, at });
    }
    scored.sort((a, b) => a.tier - b.tier || a.at - b.at || b.n - a.n || a.v.localeCompare(b.v));
    return scored.slice(0, limit).map(({ v, n }) => ({ v, n }));
}

/** 按列取候选（上方两个函数的便捷包装，UI 只调这个） */
export function candidatesFor(vocab: Vocab, col: number, typed: string, limit: number = SUGGEST_LIMIT): VocabWord[] {
    if (!isSuggestCol(col)) return [];
    const list = vocab.get(col) ?? [];
    return rankCandidates(list, typed, limit);
}

/**
 * 回车是否应该"用首选候选补全"：
 *   只有当首选候选 = 你打的这段 + 后面还有字（前缀扩展）时才补。
 * 这样"打全了就回车"永远是提交自己打的字，不会被候选顶掉 —— 宁可不改，也不能改错。
 */
export function enterCompletes(top: { v: string } | undefined | null, typed: string): boolean {
    const needle = String(typed ?? "").trim();
    const value = String(top?.v ?? "");
    if (!needle || !value) return false;
    if (value === needle) return false;
    return value.toLowerCase().startsWith(needle.toLowerCase());
}
