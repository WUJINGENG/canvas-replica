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
import { COL, REVIEW_COLUMNS } from "../reviewRows";

/** 给候选的列 —— 用 key 声明，下标从列定义派生 */
const SUGGEST_COL_KEYS = ["category", "name", "subPart", "remark", "split", "process"] as const;
export const SUGGEST_COLS: readonly number[] = SUGGEST_COL_KEYS.map((key) => COL[key]);
export const isSuggestCol = (col: number) => SUGGEST_COLS.includes(col);

/** 候选最多几条（一屏内、不遮表格） */
export const SUGGEST_LIMIT = 6;

/**
 * 候选列的中文名 —— 从 REVIEW_COLUMNS 的表头派生，不另写一份。
 * 用途：词汇表面板按列分组显示。列顺序或中文名一改，这里自动跟着变
 * （以前源项目写死 {0:'类别',1:'名称'…}，列一动就对不上）。
 */
export const SUGGEST_COL_LABELS: Record<number, string> = Object.fromEntries(
    SUGGEST_COLS.map((col) => [col, REVIEW_COLUMNS[col]?.zh ?? `列${col}`]),
);

/**
 * 一个词 + 出现次数。
 * manual = true 表示"人工覆盖层里有它"（新增或确认过），词汇表面板据此标"手动"。
 */
export type VocabWord = { v: string; n: number; manual?: boolean };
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

/* ══════════════ 人工覆盖层（2026-11-13 补，逐字照抄源项目 reviewVocab.js L139-191）══════════════
 * 学习层是"从数据里数出来的"，覆盖层是"人明确说的"：add = 我要这个词，del = 屏蔽这个词。
 * 改名没有单独字段 —— 就是 del 旧词 + add 新词（源项目同样如此，少一个概念少一处漂移）。
 */

/** 一份人工覆盖：按列存的加词表与屏蔽表 */
export type VocabEdits = { add: Record<number, string[]>; del: Record<number, string[]> };

/**
 * 规范化外部传进来的覆盖（云端 JSON 什么形状都可能，这里统一成安全结构）：
 *   · 只认 add / del 两组、只认候选列
 *   · 数字键与字符串键都接受（JSON 里 Map 会变成字符串键，踩过）
 *   · 去空、去重（大小写敏感去重，与源项目一致）
 */
export function normalizeVocabEdits(raw: unknown): VocabEdits {
    const out: VocabEdits = { add: {}, del: {} };
    if (!raw || typeof raw !== "object") return out;
    const src = raw as Record<string, unknown>;
    for (const k of ["add", "del"] as const) {
        const group = src[k];
        if (!group || typeof group !== "object") continue;
        const bag = group as Record<string, unknown>;
        for (const col of SUGGEST_COLS) {
            const list = Array.isArray(bag[String(col)]) ? (bag[String(col)] as unknown[]) : [];
            const seen = new Set<string>();
            const vals: string[] = [];
            for (const x of list) {
                const v = String(x ?? "").trim();
                if (!v || seen.has(v)) continue;
                seen.add(v);
                vals.push(v);
            }
            if (vals.length) out[k][col] = vals;
        }
    }
    return out;
}

/**
 * 学习结果 + 人工覆盖 → 真正用于候选的词表。三条规则照抄源项目：
 *   ① 先按 del 剔除，再按 add 补齐
 *   ② **屏蔽优先**：一个词同时被 add 和 del 提到时，del 赢（明确压制不该被"顺手加词"复活）
 *   ③ 学到的词被人"确认"（add 里已有）→ 只打 manual 标记，**保留原计数**，
 *      这样它不会因为被确认就突然排到前面去
 * 范围取"学习结果出现过的列 ∪ 全部候选列"，避免某列一个词都没学时界面看不到它。
 * 不改动传进来的 vocab（复制一份再动）—— 缓存对象被就地改会让别的画布看到脏数据。
 */
export function applyVocabEdits(vocab: Vocab, edits: VocabEdits | unknown): Vocab {
    const e = normalizeVocabEdits(edits);
    const out: Vocab = new Map();
    const cols = new Set<number>([...Array.from(vocab.keys()), ...SUGGEST_COLS]);
    for (const col of cols) {
        const blocked = new Set((e.del[col] || []).map((v) => v.toLowerCase()));
        const rows: VocabWord[] = (vocab.get(col) ?? [])
            .filter((x) => !blocked.has(String(x?.v ?? "").toLowerCase()))
            .map((x) => ({ ...x }));
        const have = new Map(rows.map((x) => [x.v.toLowerCase(), x]));
        for (const v of e.add[col] || []) {
            const key = v.toLowerCase();
            if (blocked.has(key)) continue; // ② 屏蔽优先
            const hit = have.get(key);
            if (hit) {
                hit.manual = true; // ③ 保留原计数，只打标记
                continue;
            }
            const row: VocabWord = { v, n: 0, manual: true };
            rows.push(row);
            have.set(key, row);
        }
        rows.sort((a, b) => b.n - a.n || a.v.localeCompare(b.v));
        out.set(col, rows);
    }
    return out;
}
