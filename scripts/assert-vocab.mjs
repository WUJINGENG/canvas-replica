/**
 * assert-vocab.mjs —— 表格候选词断言
 *
 * 覆盖 2026-11-14 用户实测问题的修复：
 *   中文输入法一次上屏就是**整个词**（用户实测四字一起上）→ "打字即编"时前缀=整词
 *   → 原规则只剩"包含该词的更长词"、且跳过自己 → 候选恒空。
 *   修法：**整词命中回退**（给出同列其它词）。
 *
 * 同时钉死两条刻意边界（用户口径）：
 *   · 前缀为空仍返回空（"要打字才出"，不许一进格子刷一屏）
 *   · 半截/打错不回退（否则刷无关词更干扰）
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

async function bundle(rel, out) {
    execFileSync("npx", ["esbuild", join(ROOT, rel), "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
    const mod = await import(pathToFileURL(out).href);
    if (existsSync(out)) unlinkSync(out);
    return mod;
}

const V = await bundle("src/app/editor/business/table/vocab.ts", join(HERE, "_vocab.mjs"));

const results = [];
let group = "";
const setGroup = (g) => {
    group = g;
};
const eq = (a, b, label, src = "") =>
    results.push({ group, label, pass: JSON.stringify(a) === JSON.stringify(b), actual: a, expected: b, src });
const ok = (cond, label, src = "") => results.push({ group, label, pass: !!cond, src });

/* 词表：模拟一列的真实数据（类别列） */
const list = [
    { v: "环保板材", n: 12 },
    { v: "海绵", n: 9 },
    { v: "环保板材-15MM", n: 4 },
    { v: "环保板材-12MM", n: 3 },
    { v: "头层牛皮", n: 2 },
    { v: "人造革", n: 1 },
];
const names = (arr) => arr.map((x) => x.v);

/* ══════════════ 一、原有规则不能破（前缀优先 / 含自己跳过）══════════════ */
setGroup("一、原规则保持不变");
{
    eq(names(V.rankCandidates(list, "环保")), ["环保板材", "环保板材-15MM", "环保板材-12MM"], "打「环保」→ 前缀命中优先（3 条更长词）", "vocab.ts tier 1");
    eq(names(V.rankCandidates(list, "不存在的词")), [], "打不存在的词 → 不回退（不刷无关词）", "用户口径：不许干扰");
    eq(names(V.rankCandidates(list, "环保板")), ["环保板材", "环保板材-15MM", "环保板材-12MM"], "半截词只走前缀匹配（同一分支）", "边界：半截不退");
}

/* ══════════════ 二、★整词命中回退（本次修复）══════════════ */
setGroup("二、整词命中回退（中文上屏）");
{
    const whole = V.rankCandidates(list, "海绵");
    eq(names(whole), ["环保板材", "环保板材-15MM", "环保板材-12MM", "头层牛皮", "人造革"],
        "★上屏整个词「海绵」→ 给出同列其它词（可替换）", "用户 2026-11-14 实测问题");
    ok(!names(whole).includes("海绵"), "★回退结果里不含自己", "vocab.ts:86 自己规则");
    ok(whole.length > 0 && whole[0].v === "环保板材", "回退按词频降序（最高频的在第一条）", "n=12 最大");
    ok(V.rankCandidates(list, "海绵").length <= V.SUGGEST_LIMIT, "回退结果不超过 SUGGEST_LIMIT", "SUGGEST_LIMIT");
    /* 四字一起上屏的真实场景 */
    const four = V.rankCandidates(list, "头层牛皮");
    ok(four.length > 0 && !names(four).includes("头层牛皮"), "★四字一起上屏（头层牛皮）→ 也有候选", "用户实测：四个字一起上");
    /*
     * ★ 关键副作用防线：回退候选必须标记 fallback，
     *   否则打完「环保板材」按回车会被顶成「环保板材-15MM」
     *   （后者以它开头，enterCompletes 会误判成"前缀扩展"）。
     */
    ok(whole.every((x) => x.fallback === true), "★回退候选全部带 fallback 标记（回车不自动采用）", "防回车误替换");
    ok(V.rankCandidates(list, "环保").every((x) => x.fallback !== true),
        "★前缀匹配的候选**不带** fallback（回车仍可补全）", "补全建议 ≠ 替换建议");
}

/* ══════════════ 三、两条刻意边界（用户口径）══════════════ */
setGroup("三、边界（用户明确要求）");
{
    eq(names(V.rankCandidates(list, "")), [], "★空前缀 → 空（要打字才出，不许一进格子刷一屏）", "用户 2026-11-14 原话");
    eq(names(V.rankCandidates(list, "   ")), [], "纯空格 → 也算空", "");
    eq(names(V.rankCandidates([], "海绵")), [], "空词表 → 空（不抛）", "");
    /* 半截词不回退：断言里用「环保板」（是「环保板材」的前缀，但不是任何完整词）*/
    const half = V.rankCandidates([{ v: "环保板材", n: 5 }, { v: "海绵", n: 3 }], "环保板");
    eq(names(half), ["环保板材"], "半截词「环保板」→ 只走前缀匹配（不触发整词回退）", "边界：半截不退");
}

/* ══════════════ 四、回车补全规则不受影响 ══════════════ */
setGroup("四、回车补全按原规则");
{
    ok(V.enterCompletes({ v: "环保板材-15MM" }, "环保"), "打半截 + 首选是前缀扩展 → 回车补全", "enterCompletes");
    ok(!V.enterCompletes({ v: "海绵" }, "海绵"), "★打字即编上屏整词 → 回车不会把它替换成别的词", "关键：回退候选不能污染回车");
    ok(!V.enterCompletes(undefined, "海绵"), "没有候选时回车正常提交", "");
}

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) {
        console.log(`\n── ${r.group} ──`);
        last = r.group;
    }
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${r.pass ? "✅" : "❌"} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(`\n[候选词] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
