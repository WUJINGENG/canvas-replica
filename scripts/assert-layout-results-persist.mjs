/**
 * assert-layout-results-persist.mjs —— 排版结果按桶保留（2026-11-14）
 *
 * 【要证明的事（用户提问）】
 *   "排版卡每次排版结果都会留下来吗，包括分桶的？"
 *   结论应当是：**每次只排一个桶**（用户点哪个排哪个），但**各桶结果互不覆盖**。
 *
 * 【为什么必须证明而不能只读代码】
 *   我前几轮多次"读了一段代码就下结论"最后被打脸。
 *   这里直接把写入逻辑抽出来跑：模拟连续排两个桶，检查第二个桶写入后**第一个桶还在**。
 *
 * 【被测逻辑的原位】EditorStage.tsx:511-553 `persistOutcome`
 *   results = { ...(prevData.results ?? {}) }   ← 保留旧桶（这是关键一行）
 *   results[resKey] = { ...本次结果 }            ← 只更新当前桶
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};

/* ═══════ 一、源码级：写入是否保留旧桶 ═══════ */
console.log("\n── 一、源码确认：写结果时保留其他桶 ──");
const stage = readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8");
eq(
    "persistOutcome 用了 { ...prevData.results } 保留旧桶",
    /const results = \{ \.\.\.\(prevData\.results \?\? \{\}\) \};/.test(stage),
    true,
    "EditorStage.tsx:516",
);
eq(
    "只按 resKey 更新当前桶（results[resKey] = …）",
    /results\[resKey\] = \{/.test(stage),
    true,
    "EditorStage.tsx:517",
);
eq(
    "resKey = 桶 key（不是固定 'all' 或 category）",
    /const resKey = meta\.key \|\| meta\.category;/.test(stage),
    true,
    "EditorStage.tsx:508",
);

/* ═══════ 二、行为级：模拟连续排两个桶 ═══════ */
console.log("\n── 二、行为验证：模拟「排桶A → 排桶B」──");
/** 复刻 persistOutcome 的写入形状（与源码同构，只保留与"是否覆盖"相关的部分） */
const persist = (prevResults, resKey, outcome) => {
    const results = { ...(prevResults ?? {}) };
    results[resKey] = { category: outcome.category, sheets: outcome.sheets, placements: outcome.placements };
    return results;
};
const KEY_A = "松木指接板-12MM|松木指接板|2400*1220*12";
const KEY_B = "松木指接板-15MM|松木指接板|2440*1220*15";

let results = {};
results = persist(results, KEY_A, { category: "松木指接板-12MM", sheets: 2, placements: ["a1", "a2"] });
eq("排完桶A：只有 1 个桶", Object.keys(results), [KEY_A], "首排");

results = persist(results, KEY_B, { category: "松木指接板-15MM", sheets: 3, placements: ["b1", "b2", "b3"] });
eq("排完桶B：**两个桶都在**（A 没被覆盖）", Object.keys(results).sort(), [KEY_A, KEY_B].sort(), "★用户问的核心");
eq("桶A 的数据原样保留", results[KEY_A], { category: "松木指接板-12MM", sheets: 2, placements: ["a1", "a2"] }, "未受影响");
eq("桶B 的数据正确写入", results[KEY_B].sheets, 3, "");

/* 重排桶A（改参数再排）：只更新 A，B 不受影响 */
results = persist(results, KEY_A, { category: "松木指接板-12MM", sheets: 5, placements: ["a1", "a2", "a3", "a4", "a5"] });
eq("重排桶A：A 更新为 5 张", results[KEY_A].sheets, 5, "覆盖同桶是预期的");
eq("重排桶A：桶B 仍为 3 张（未被牵连）", results[KEY_B].sheets, 3, "★互不干扰");

/* ═══════ 三、每次只排一个桶（设计如此，不是 bug）═══════ */
console.log("\n── 三、每次只排一个桶：这是设计，不是缺陷 ──");
eq(
    "startNesting 按选中桶排（bucketKey 缺省取第一个）",
    /const group = \(bucketKey \? allGroups\.find\(\(g\) => g\.key === bucketKey\) : undefined\) \?\? allGroups\[0\] \?\? null;/.test(stage),
    true,
    "EditorStage.tsx:574",
);
eq(
    "注释记录了「点哪个就排哪个」的口径",
    /点哪个就排哪个/.test(stage),
    true,
    "EditorStage.tsx:569",
);

console.log(`\n[排版结果保留] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
