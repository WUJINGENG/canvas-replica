/**
 * assert-vocab-edits.ts —— 候选词「人工覆盖层」的纯函数断言
 *
 * 运行：npx esbuild scripts/assert-vocab-edits.ts --bundle --platform=node --format=esm \
 *          --alias:@=./src --outfile=scripts/_assert_vocab_edits.mjs && node scripts/_assert_vocab_edits.mjs
 *
 * 断言的是从源项目 reviewVocab.js L139-191 逐字抄来的三条行为：
 *   ① 先剔除屏蔽，再补新增
 *   ② 屏蔽优先（同一个词又被 add 又被 del → del 赢）
 *   ③ 学到的词被"确认"只打 manual 标记，计数不变
 * 外加规范化（脏 JSON 不炸）与"不改动传入 vocab"两条防护。
 */
import {
    SUGGEST_COLS,
    applyVocabEdits,
    buildVocab,
    candidatesFor,
    normalizeVocabEdits,
    type Vocab,
} from "../src/app/editor/business/table/vocab";
import { COL } from "../src/app/editor/business/reviewRows";

let pass = 0;
const fails: string[] = [];
const ok = (name: string, cond: boolean, extra = "") => {
    if (cond) pass += 1;
    else fails.push(`${name}${extra ? ` —— ${extra}` : ""}`);
};

const NAME = COL.name;
const SUB = COL.subPart;

/** 造一份学习结果：名称列 真皮×5 / 西皮×2，子部件列 侧板×3 */
const learned: Vocab = buildVocab([
    [
        ["", "真皮", "侧板", "", "", ""],
        ["", "真皮", "侧板", "", "", ""],
        ["", "真皮", "侧板", "", "", ""],
        ["", "真皮", "", "", "", ""],
        ["", "真皮", "", "", "", ""],
        ["", "西皮", "", "", "", ""],
    ],
]);

/* ── ① 规范化 ── */
/* 行为照抄源项目：每个元素都 String(x ?? '')，所以数字 12 会变成字符串 "12" 被保留，
   只有空串/纯空白才被丢掉；非候选列（99）整组丢掉。 */
const dirty = normalizeVocabEdits({ add: { [String(NAME)]: [" 扶手前 ", "扶手前", "", 12 as unknown as string] }, del: "坏值", 99: ["x"] });
ok("规范化：去空白去重、只认候选列（数字转字符串保留）", JSON.stringify(dirty) === JSON.stringify({ add: { [NAME]: ["扶手前", "12"] }, del: {} }), JSON.stringify(dirty));
ok("规范化：null/undefined 不炸", JSON.stringify(normalizeVocabEdits(null)) === JSON.stringify({ add: {}, del: {} }));

/* ── ② 剔除屏蔽 ── */
const blocked = applyVocabEdits(learned, { add: {}, del: { [NAME]: ["西皮"] } });
const names = (blocked.get(NAME) ?? []).map((x) => x.v);
ok("屏蔽：被 del 的词从候选里消失", !names.includes("西皮") && names.includes("真皮"), names.join("/"));

/* ── ③ 新增补齐 ── */
const added = applyVocabEdits(learned, { add: { [NAME]: ["头层牛皮"] }, del: {} });
const addedNames = (added.get(NAME) ?? []).map((x) => x.v);
ok("新增：词进了候选", addedNames.includes("头层牛皮"), addedNames.join("/"));
const addedWord = (added.get(NAME) ?? []).find((x) => x.v === "头层牛皮");
ok("新增：手动词计数为 0 且带 manual 标记", addedWord?.n === 0 && addedWord?.manual === true, JSON.stringify(addedWord));

/* ── ④ 屏蔽优先 ── */
const both = applyVocabEdits(learned, { add: { [NAME]: ["西皮"] }, del: { [NAME]: ["西皮"] } });
ok("屏蔽优先：同时 add+del 同一个词 → 不复活", !(both.get(NAME) ?? []).some((x) => x.v === "西皮"));

/* ── ⑤ 确认不改计数 ── */
const confirmed = applyVocabEdits(learned, { add: { [NAME]: ["真皮"] }, del: {} });
const zhen = (confirmed.get(NAME) ?? []).find((x) => x.v === "真皮");
ok("确认：学到的词被 add 只打标记，计数仍是 5", zhen?.n === 5 && zhen?.manual === true, JSON.stringify(zhen));

/* ── ⑥ 不改动传入对象（防脏缓存）── */
const beforeJson = JSON.stringify([...learned.entries()]);
applyVocabEdits(learned, { add: { [NAME]: ["新词"] }, del: { [NAME]: ["真皮"] } });
ok("不改动传入 vocab（复制后再动）", JSON.stringify([...learned.entries()]) === beforeJson);

/* ── ⑦ 空列也要出现在结果里（词汇表面板要能列出所有候选列）── */
const cols = [...applyVocabEdits(new Map(), { add: {}, del: {} }).keys()].sort((a, b) => a - b);
ok("范围 = 学习列 ∪ 全部候选列", JSON.stringify(cols) === JSON.stringify([...SUGGEST_COLS].sort((a, b) => a - b)), cols.join("/"));

/* ── ⑧ 端到端：屏蔽后 candidatesFor 不再给出该词 ── */
const v2 = applyVocabEdits(learned, { add: {}, del: { [NAME]: ["真皮"] } });
ok("候选：被屏蔽的词不会出现在 candidatesFor 结果里", !candidatesFor(v2, NAME, "真").some((x) => x.v === "真皮"));
ok("候选：非候选列（尺寸列）永远空", candidatesFor(v2, COL.size, "真皮").length === 0);

console.log(`\n[候选词人工覆盖] 通过 ${pass} 条${fails.length ? `，失败 ${fails.length} 条：\n  - ${fails.join("\n  - ")}` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
