/**
 * assert-frame-equivalence.mjs —— 中间帧（candidate）与最终帧必须逐字段等价
 * （2026-11-15 架构定稿的核心判据）
 *
 * 【为什么必须有这条】
 *   用户口径：「停止就是拿截至当前时间最佳效果的解」。
 *   这要求 bests（中间帧）落库后与最终帧**算出同一个反写利用率**。
 *   而实测发现中间帧数据是坏的：
 *     usedMm  best=10      final=420.06   ← 只剩边距（placed_items 没有 points）
 *     sets    best=1       final=2        ← 事件帧没广播 sets
 *   于是"点停止 → 变换卡那条数据消失/荒谬"。
 *
 * 【修法（已落地）】
 *   ① usedMm 优先取后端 nestStats 的 nestLengthMm（引擎事实），前端量算降为退路
 *   ② 后端在**事件帧与 result 里都回显 sets**（件数已乘过套数，后端无法反推）
 *   ③ resultLikeOfEvent 透传 sets
 *
 * 【本脚本怎么测】
 *   跑真实 sparrow 引擎（约 15 秒），5 秒时停止；
 *   把"最后一个 candidate"与"后端最终返回"分别过前端归一化，逐字段比对。
 *   注意：必须取**最后一个** candidate —— 它与最终 winner 是同一个解；
 *   取第一个会拿到过程中的较差解，数值不同是正常的，不是 bug。
 *
 * ⚠ 需要后端原生模块（sparrow native），跑一次约 20 秒，比其它纯函数断言慢。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync, readFileSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const BE = join(ROOT, "..", "CostPro-Backend-V2");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= 0.5 : JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", entry, "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

const mk = (w, h) => [[0, 0], [w, 0], [w, h], [0, h], [0, 0]];
const parts = [
    { name: "r1#0", qty: 1, points: mk(600, 400) },
    { name: "r2#0", qty: 1, points: mk(400, 300) },
];
const SETS = 2;
const ctx = { mode: "sheets", plateL: 2440, plateW: 1220, edge: 10, partPoints: [mk(600, 400), mk(400, 300)] };
const ridByIndex = ["r1", "r2"];

console.log("\n  跑真实 sparrow（时限 15 秒，5 秒时停止）…");
/* Windows 下绝对路径必须转成 file:// URL 才能 import */
const nativePath = join(BE, "src", "services", "sparrowNativeService.js");
const native = await import(pathToFileURL(nativePath).href);
let lastCand = null;
let runId = null;
const p = native.solveNestingNative(
    {
        parts,
        binWidth: 1220,
        binLength: 2440,
        spacing: 10,
        edgeSpacingMm: 10,
        rotations: { kind: "discrete", degrees: [0, 90] },
        timeLimitSec: 15,
        sheetStock: 4,
        mode: "sheets",
        sets: SETS,
    },
    (e) => {
        if (e.runId && !runId) runId = e.runId;
        if (e.type === "candidate") lastCand = e; /* 取最后一个：与最终 winner 同一个解 */
    },
);
const t0 = Date.now();
setTimeout(() => native.stopNesting(runId), 5000);
let finalResult = null;
try {
    finalResult = await p;
} catch (e) {
    console.error("  ❌ 引擎 reject：", String(e?.message ?? e));
    process.exit(1);
}
const spent = ((Date.now() - t0) / 1000).toFixed(1);

const PL = await bundle(join(ROOT, "src/app/editor/business/layout/place.ts"), join(HERE, "_fe1.mjs"));

console.log("\n── 一、停止必须提前返回（不能跑满时限）──");
eq(`5 秒点停止 → 实际 ${spent} 秒返回（远小于 15 秒时限）`, Number(spent) < 11, true, "后端要标 state.stopped，否则下一波照开");

console.log("\n── 二、中间帧与最终帧逐字段等价 ──");
if (!lastCand) {
    console.log("  ❌ 没收到 candidate，无法比对");
    process.exit(1);
}
const best = PL.normalizeOutcome(PL.resultLikeOfEvent(lastCand), ctx, ridByIndex);
const fin = PL.normalizeOutcome(finalResult, ctx, ridByIndex);
const b = best.costproPlates?.[0] ?? {};
const f = fin.costproPlates?.[0] ?? {};
for (const k of ["usedMm", "utilization", "fillDensity", "nestLengthMm"]) {
    eq(`${k} 两帧一致`, b[k], f[k], `best=${b[k]} final=${f[k]}`);
}
eq("sets 两帧一致（后端事件帧也广播了）", best.sets, fin.sets, `best=${best.sets} final=${fin.sets}`);
eq("usedMm 不是只剩边距（>100 才算真排了零件）", (b.usedMm ?? 0) > 100, true, `实测 ${b.usedMm}`);
eq("中间帧可落库", PL.isPersistableOutcome?.(best) ?? true, true, "isPersistableOutcome 判据");

console.log("\n── 三、源码级：已排长度以引擎为准 ──");
{
    const place = readFileSync(join(ROOT, "src/app/editor/business/layout/place.ts"), "utf8");
    eq("usedMm 优先取官方 nestLengthMm", /const official = num\(bin\.nestLengthMm\)/.test(place), true, "");
    eq("前端量算只是退路", /rawByBin\.get\(i\)/.test(place), true, "官方值优先，量算兜底");
    eq("resultLikeOfEvent 透传 sets", /sets: record\.sets,/.test(place), true, "");
}

console.log(`\n[帧等价性] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
