/**
 * vocab-store.ts — 候选词的**取数层**（语料 + 人工覆盖），规则只在 vocab.ts 一处。
 *
 * 分工（别混）：
 *   · vocab.ts        = 规则（哪几列给候选、怎么排序、屏蔽优先、回车补全）—— 纯函数
 *   · 本文件          = 数据（跨画布语料缓存 + 云端人工覆盖的读写与广播）
 *   · TableEditorCore = 消费（建词表、出候选），不自己判规则
 *
 * 语料为什么要在进程内缓存一次：
 *   跨画布要扫该用户所有画布文档（实测 5 个画布 355 行；以后会更多）。
 *   每次进编辑态都拉一遍会卡打字；但也不能永久缓存 —— 用户新建/修改画布后
 *   要能学到新词，所以提供 loadCorpus({force:true})，由"保存画布"和词汇表面板触发刷新。
 *
 * 人工覆盖为什么是"整份 PUT"：
 *   后端 review_vocab_edits 就是每用户一行、整份替换（controllers/reviewVocabEditsController.js）。
 *   所以本地改一条也要提交完整覆盖；写失败必须**回滚到上次保存成功的版本**并广播，
 *   否则界面显示的是"没存上的改动"，用户以为生效了 —— 那是最坏的一类错觉。
 */
import { getBackend, type CanvasVocabPayload, type VocabEditsShape } from "../../../platform/backend";
import { applyVocabEdits, buildVocab, normalizeVocabEdits, type Vocab, type VocabEdits } from "./vocab";

/** 人工覆盖已保存并生效（同标签页 localStorage 事件不触发，所以自己广播） */
export const VOCAB_EDITS_CHANGED = "canvas-vocab-edits-changed";
/** 写云端失败（detail = { message }）：界面据此提示"未保存到云端，已回滚" */
export const VOCAB_EDITS_SAVE_FAILED = "canvas-vocab-edits-save-failed";

/* ══════════════ ① 跨画布语料 ══════════════ */

let corpus: CanvasVocabPayload | null = null;
let corpusPending: Promise<CanvasVocabPayload | null> | null = null;

/** 同步读语料（没取到 = null，调用方按"只有当前画布"降级） */
export function corpusSync(): CanvasVocabPayload | null {
    return corpus;
}

/** 取语料（在途去重；force 重新拉，用于画布保存后刷新） */
export async function loadCorpus(force = false): Promise<CanvasVocabPayload | null> {
    if (corpus && !force) return corpus;
    if (!corpusPending) {
        corpusPending = getBackend()
            .getCanvasVocabRows()
            .then((p) => {
                corpus = p;
                return p;
            })
            .catch(() => {
                /* 后端不可达/未登录：保持旧语料或空，候选退化为"只学当前画布"，不影响编辑 */
                return corpus;
            })
            .finally(() => {
                corpusPending = null;
            });
    }
    return corpusPending;
}

/** 丢弃语料缓存（词汇表面板要重新统计时用） */
export function resetCorpus(): void {
    corpus = null;
}

/* ══════════════ ② 人工覆盖（云端唯一权威）══════════════ */

/** 当前覆盖（同步读，消费方不用改异步） */
let edits: VocabEdits = normalizeVocabEdits(null);
/** 上一次**保存成功**（或云端拉到）的版本 —— 写失败回滚到它 */
let lastSaved: VocabEdits = normalizeVocabEdits(null);
let hydrated = false;
let hydrating: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const broadcast = () => {
    try {
        window.dispatchEvent(new Event(VOCAB_EDITS_CHANGED));
    } catch {
        /* 非浏览器环境忽略 */
    }
};

/** 从云端拉一次（进设置页/首次进编辑都会调；重复调用共用同一个在途请求） */
export function hydrateVocabEdits(): Promise<void> {
    if (hydrated) return Promise.resolve();
    if (!hydrating) {
        hydrating = getBackend()
            .getVocabEdits()
            .then((raw) => {
                edits = normalizeVocabEdits(raw);
                lastSaved = normalizeVocabEdits(raw);
                hydrated = true;
                broadcast();
            })
            .catch(() => {
                /* 拉不到（未登录/后端挂）：用空覆盖继续，候选只按学习结果 —— 不假装"已同步" */
                hydrated = false;
            })
            .finally(() => {
                hydrating = null;
            });
    }
    return hydrating;
}

export function vocabEditsSync(): VocabEdits {
    return edits;
}

/** 防抖 1.5s 合并写云端（连续点几次屏蔽只发一次请求） */
function scheduleSave(): void {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        saveTimer = null;
        const payload = edits;
        getBackend()
            .saveVocabEdits(toWire(payload))
            .then(() => {
                lastSaved = normalizeVocabEdits(payload);
            })
            .catch((e: unknown) => {
                /* 回滚到上次成功的版本，并广播 —— 界面立刻回到"真实已保存"的状态 */
                edits = normalizeVocabEdits(lastSaved);
                broadcast();
                try {
                    window.dispatchEvent(
                        new CustomEvent(VOCAB_EDITS_SAVE_FAILED, {
                            detail: { message: e instanceof Error ? e.message : String(e) },
                        }),
                    );
                } catch {
                    /* 忽略 */
                }
            });
    }, 1500);
}

/**
 * 覆盖层内部一律用**数字键**（normalizeVocabEdits 已把云端的字符串键转成数字）。
 * 提交时 JSON.stringify 会自然变成字符串键 —— 后端 normalize 两种都认。
 */
const toWire = (e: VocabEdits): VocabEditsShape => ({ add: { ...e.add }, del: { ...e.del } }) as unknown as VocabEditsShape;

/** 加一个候选词（列 + 词） */
export function addVocabWord(col: number, word: string): void {
    const v = String(word ?? "").trim();
    if (!v) return;
    const list = edits.add[col] ?? (edits.add[col] = []);
    if (list.includes(v)) return;
    list.push(v);
    broadcast();
    scheduleSave();
}

/** 屏蔽一个词（**屏蔽优先**：同时被加过也不会复活，见 vocab.applyVocabEdits） */
export function blockVocabWord(col: number, word: string): void {
    const v = String(word ?? "").trim();
    if (!v) return;
    const list = edits.del[col] ?? (edits.del[col] = []);
    if (!list.includes(v)) list.push(v);
    /* 同时从 add 里摘掉：留着也没用（屏蔽优先），还会让面板显示自相矛盾 */
    if (edits.add[col]) edits.add[col] = edits.add[col].filter((x) => x !== v);
    broadcast();
    scheduleSave();
}

/** 取消屏蔽 */
export function unblockVocabWord(col: number, word: string): void {
    const v = String(word ?? "").trim();
    if (!edits.del[col]) return;
    edits.del[col] = edits.del[col].filter((x) => x !== v);
    if (!edits.del[col].length) delete edits.del[col];
    broadcast();
    scheduleSave();
}

/**
 * 改名 = 屏蔽旧词 + 新增新词（源项目同样没有单独的 rename 概念，少一个状态少一处漂移）。
 */
export function renameVocabWord(col: number, from: string, to: string): void {
    const t = String(to ?? "").trim();
    if (!t) return;
    blockVocabWord(col, from);
    addVocabWord(col, t);
}

/** 清空全部覆盖（回到"纯学习"） */
export async function clearVocabEdits(): Promise<void> {
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }
    try {
        await getBackend().clearVocabEdits();
    } catch {
        /* 云端清不掉也要让本地回到真实状态：重新拉一次 */
    }
    edits = normalizeVocabEdits(null);
    lastSaved = normalizeVocabEdits(null);
    broadcast();
}

/** 订阅"覆盖已变"（编辑中的表格据此立刻重算候选，不必重开页面） */
export function subscribeVocabEdits(onChange: () => void): () => void {
    try {
        window.addEventListener(VOCAB_EDITS_CHANGED, onChange);
        return () => window.removeEventListener(VOCAB_EDITS_CHANGED, onChange);
    } catch {
        return () => {};
    }
}

/* ══════════════ ③ 合成真正用于候选的词表 ══════════════ */

/**
 * 合成真正用于候选的词表。
 *
 * ★为什么不是"本地 + 语料相加"：语料里**已经包含当前画布已保存的行**，
 *   再把编辑器内存里的同一批行加进去，同一份数据就被数两遍 → 次数 n 虚高、排序失真。
 *   按画布 id 排除当前画布需要把 id 一路传到内核（BodyDoc 现在没有这个字段），
 *   为它加一层传递不值；按标题排除则是脆弱匹配。
 *
 * 所以规则定为（与源项目"只认已保存的数据，宁可少学"同一哲学）：
 *   · 语料已就绪 → **只用语料**（跨画布，含当前画布上次保存的内容）
 *   · 语料没到 / 后端不可达 → 退回本地实时行（当前画布内仍然有候选）
 *   代价：本次刚改还没保存的字，不会立刻成为候选 —— 保存后刷新语料即可（面板有"重新统计"）。
 */
export function effectiveVocab(localGroups: readonly string[][][]): Vocab {
    const groups: string[][][] = corpus?.rows?.length ? [corpus.rows] : [...localGroups];
    return applyVocabEdits(buildVocab(groups), edits);
}
