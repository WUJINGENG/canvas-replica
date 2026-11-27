/**
 * assert-reverse-util.mjs —— 反写利用率的纯算术恒等式（check:revutil）
 *
 * 【用户的定义（唯一判据）】
 *   实际用量是估算；排版用量是真实的。反写利用率要解决：利用率改成多少，代回后正好等于排版用量。
 *   引擎实际用量通式：actualUsage_i = base_i ÷ U_i（base 不含 U）
 *   ⇒ Σ(base_i ÷ U′) = 排版用量  ⇒  U′ = Σbase ÷ 排版用量
 *
 * 本文件只验**恒等式本身**（不依赖后端，任意 base 都成立）：
 *   ① 异利用率时代回精确闭合（"×平均利用率"的旧写法在此必不闭合）
 *   ② 结果与各行原利用率无关（base 不含 U）
 * 真实引擎的 base、HTTP、行勾选、行改动等在 check:netusage（走真实路径）。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const near = (name, a, b, tol = 1e-9) => {
    if (Math.abs(a - b) <= tol) { pass += 1; console.log(`  ✅ ${name}`); }
    else { fails.push(name); console.log(`  ❌ ${name}  [期望 ${b}，实际 ${a}]`); }
};
const truthy = (name, c, ev = "") => {
    if (c) { pass += 1; console.log(`  ✅ ${name}`); } else { fails.push(name); console.log(`  ❌ ${name} ${ev}`); }
};

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", join(ROOT, entry), "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`, "--alias:@=./src"], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}
const LG = await bundle("src/app/editor/business/layout/usageLedger.ts", join(HERE, "_lg.mjs"));
const RR = await bundle("src/app/editor/business/reviewRows.ts", join(HERE, "_rr.mjs"));
const COL = RR.COL;

const mkRow = (size, u) => { const c = new Array(12).fill(""); c[COL.category] = "环保板材"; c[COL.name] = "9MM"; c[COL.size] = size; c[COL.qty] = "1"; c[COL.utilization] = u; return c; };
/* 账本：给定 base，按 buildLedger 的形状造（rowHash 由模块算，保证与 solve 用同一函数）*/
const ledgerOf = (rows, bases) => ({
    v: 3, sheetSpec: null, /* 当前账本版本（v3：行 hash 只含后端算用量读的列）—— 与 ledgerRowHash 默认口径一致 */
    rows: Object.fromEntries(rows.map((r, i) => [r.rid, { rid: r.rid, ok: true, skipped: false, code: "ok", base: bases[i], netUsage: 0, actualUsage: bases[i] / Number(r.c[COL.utilization]), unit: "张", hollow: false, specMissing: false, rowHash: LG.ledgerRowHash(r.c) }])),
});

console.log("\n── 一、异利用率：代回精确闭合 ──");
{
    const rows = [{ rid: "a", c: mkRow("100*50", "0.5") }, { rid: "b", c: mkRow("80*40", "0.8") }, { rid: "c", c: mkRow("60*30", "1.0") }];
    const bases = [3, 5, 7];
    const target = 15 * 0.87;
    const s = LG.solveFromLedger(ledgerOf(rows, bases), rows, target);
    truthy("算出了", s.ok, JSON.stringify(s));
    near("U′ = Σbase ÷ 排版用量", s.util, 15 / target);
    near("代回 Σ(base ÷ U′) = 排版用量", bases.reduce((t, b) => t + b / s.util, 0), target);
    const avgU = (0.5 + 0.8 + 1.0) / 3;
    const sumActual = bases.reduce((t, b, i) => t + b / [0.5, 0.8, 1.0][i], 0);
    const old = (sumActual * avgU) / target;
    truthy("（对照）旧「×平均利用率」写法不闭合", Math.abs(bases.reduce((t, b) => t + b / old, 0) - target) > 1e-6);
}

console.log("\n── 二、结果与原利用率无关 ──");
{
    const rowsA = [{ rid: "a", c: mkRow("100*50", "0.5") }, { rid: "b", c: mkRow("80*40", "0.8") }];
    const ledger = ledgerOf(rowsA, [2, 4]);
    const rowsB = rowsA.map((r) => ({ rid: r.rid, c: r.c.map((v, i) => (i === COL.utilization ? "0.95" : v)) }));
    const s1 = LG.solveFromLedger(ledger, rowsA, 10);
    const s2 = LG.solveFromLedger(ledger, rowsB, 10);
    near("改表里利用率前后 U′ 相同", s2.util, s1.util);
    truthy("利用率不参与行 hash", LG.ledgerRowHash(rowsA[0].c) === LG.ledgerRowHash(rowsB[0].c));
}

console.log(`\n[反写利用率] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
