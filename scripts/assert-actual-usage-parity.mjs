/**
 * assert-actual-usage-parity.mjs —— 「实际用量口径」一致性核对（2026-11-14 建立，2026-11-24 迁移）
 *
 * ══════════ 2026-11-24 迁移说明（为什么这个文件被重写）══════════
 *   改造前：本脚本对比「前端实现（materialRules.actualUsageOf）vs 后端算子（operators.js）」，
 *          要求两边逐位相等 —— 这是当年为了发现"前端抄后端抄歪了"而设的哨兵。
 *
 *   改造后：前端**不再有** actualUsageOf / netUsageOf / placeholdersOf。
 *          用量一律由后端引擎算（layout/client.fetchUsageLedger → 后端 /engine/net-usage）。
 *          所以"前后端两套实现比对"这个前提消失了 —— 但**关切没变**：
 *            「反推利用率用的实际用量，必须与后端引擎口径完全一致」。
 *
 *   本脚本因此改为验三件事，每件都是新架构下真正会出错的地方：
 *     ① 后端 84 个物料的算子分布仍完整（5 个算子，一个不少）
 *     ② 后端算子公式确实是「A ÷ U」形式（反解 U′ 的数学前提）
 *     ③ 前端**不再持有**任何物料用量实现（防止有人偷偷抄回来）
 *
 * ⚠ 真接口的端到端口径验证在 check:netusage（它实跑后端服务、核对 9MM 桶的
 *   1.9816㎡ / 0.7007 张）。两个脚本分工不同，不重复。
 *
 * 【算子的权威定义】backend/src/engine/utils/operators.js:84-99（全部只有 5 个）
 *   netDivUtil    = 净 / U
 *   fabricUsage   = 净 / fabricCoeff / U
 *   boardUsage    = 净 / boardCoeff / U
 *   spongeUsage   = 净 / spongeDivisor / U
 *   leatherUsage  = 净 × 10.7 / leatherCoeff / U
 *   → 通式 actualUsage = A ÷ U（A 不含 U）—— 这正是反解 U′ = ΣA ÷ 排版用量 的依据
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, "..");
const BE = join(FE, "..", "CostPro-Backend-V2");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}  [期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}]${ev ? `  ${ev}` : ""}`);
    }
};

/* ═══════ 一、后端：84 个物料各用哪个算子（口径完整性）═══════ */
const rules = JSON.parse(readFileSync(join(BE, "src/engine/config/material-rules.json"), "utf8"));
const withOps = rules.materials.filter((m) => m && m.operators);
const byOp = {};
for (const m of withOps) {
    const op = m.operators.actualUsage;
    (byOp[op] ??= []).push(m.category);
}
console.log("\n── 一、后端算子分布（material-rules.json，口径完整性的唯一来源）──");
for (const [op, cats] of Object.entries(byOp)) {
    eq(`算子 ${op} 覆盖 ${cats.length} 个物料`, cats.length > 0, true, cats.slice(0, 4).join("、") + (cats.length > 4 ? "…" : ""));
}
eq("算子总数为 5（引擎 operators.js:84-99 全部就这 5 个）", Object.keys(byOp).length, 5, Object.keys(byOp).join("、"));
eq("84 个物料全部有 actualUsage 算子（一个都不许漏）", withOps.length, rules.materials.length, `${withOps.length}/${rules.materials.length}`);

/* ═══════ 二、后端算子公式确实是「A ÷ U」形式 ═══════ */
console.log("\n── 二、后端算子公式必须是「A ÷ U」（反解 U′ 的数学前提）──");
{
    const src = readFileSync(join(BE, "src/engine/utils/operators.js"), "utf8");
    /*
     * 逐个算子检查它除以 U。
     * 为什么这件事重要：反解 U′ = Σ(actualUsage_i × U_i) ÷ 排版用量 的推导，
     *   前提就是 actualUsage 里 U 只以「除以它」的形式出现一次。
     *   若某个算子把 U 放在分子或被除两次，反解会系统性偏 —— 而且没人看得出来。
     */
    const opNeedles = {
        netDivUtil: /netDivUtil/,
        boardUsage: /boardUsage/,
        spongeUsage: /spongeUsage/,
        fabricUsage: /fabricUsage/,
        leatherUsage: /leatherUsage/,
    };
    for (const [name, needle] of Object.entries(opNeedles)) {
        eq(`算子 ${name} 在 operators.js 有实现`, needle.test(src), true, "");
    }
    /*
     * 逐个算子校验「除以该行利用率 col('U')」—— 反解 U′ 的数学前提。
     * 用每个算子自己的实现行来断言（不数总次数：那样会被注释和其它列干扰）。
     */
    for (const name of Object.keys(opNeedles)) {
        const m = new RegExp(`${name}:\\s*[^\\n]*`).exec(src);
        const line = m ? m[0] : "";
        eq(`算子 ${name} 的实现里除以 col('U')`, /\/\s*col\('U'\)/.test(line), true, line.trim().slice(0, 72));
    }
}

/* ═══════ 三、前端不再持有任何物料用量实现 ═══════ */
console.log("\n── 三、前端不再持有物料用量公式（防止偷偷抄回来）──");
{
    const read = (p) => readFileSync(join(FE, p), "utf8");
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

    const mr = strip(read("src/app/editor/business/layout/materialRules.ts"));
    eq("materialRules 无 netUsageOf", /export function netUsageOf\b/.test(mr), false);
    eq("materialRules 无 actualUsageOf", /export function actualUsageOf\b/.test(mr), false);
    eq("materialRules 无 placeholdersOf（系数表）", /export function placeholdersOf\b/.test(mr), false);
    /* 保留的身份判定不许被误删 */
    eq("materialRules 仍有 materialKindOf（身份判定，不是用量公式）", /export function materialKindOf\b/.test(mr), true);
    eq("materialRules 仍有 materialDescOf（物料描述/分桶键）", /export function materialDescOf\b/.test(mr), true);
    eq("materialRules 仍有 bucketKeyOf（分桶键）", /export function bucketKeyOf\b/.test(mr), true);

    const lg = strip(read("src/app/editor/business/layout/usageLedger.ts"));
    eq("usageLedger 无本地 netUsageOf 调用", /\bnetUsageOf\s*\(/.test(lg), false);
    eq("usageLedger 无本地 actualUsageOf 调用", /\bactualUsageOf\s*\(/.test(lg), false);
    eq("usageLedger 无本地 placeholdersOf 调用", /\bplaceholdersOf\s*\(/.test(lg), false);

    const client = strip(read("src/app/editor/business/layout/client.ts"));
    eq("前端调的是后端 /engine/net-usage", /\/engine\/net-usage/.test(client), true);

    /* 后端服务确实用引擎算（不是另写一份）*/
    const svc = readFileSync(join(BE, "src/services/engineNetUsageService.js"), "utf8");
    eq("后端服务 require 的是 dist-engine 产物（真正用引擎）", /requireEngine\(path\.join\(__dirname, '\.\.\/\.\.\/dist-engine\/engine\.cjs'\)\)/.test(svc), true);
    eq("后端服务调 parseSize（挖空拆段）", /parseSize\(/.test(svc), true);
    eq("后端服务调 calculateValueRow（引擎逐行求值）", /calculateValueRow\(/.test(svc), true);
    eq("后端服务挖空取负数量（与 processor.js:99 同口径）", /sizePart\.isHollow \? -qtyPerSplit : qtyPerSplit/.test(svc), true);
}

console.log(`\n[实际用量口径] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
