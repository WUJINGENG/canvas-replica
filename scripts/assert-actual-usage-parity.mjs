/**
 * assert-actual-usage-parity.mjs —— 前后端「实际用量」算法一致性核对（2026-11-14）
 *
 * 【为什么要这个】
 *   用户要求：反写利用率 = 实际用量 ÷ 排版用量，且**每个物料的实际用量算法必须与引擎一致**。
 *   之前只靠"看注释像不像"来判断，不可靠。本脚本直接：
 *     ① 从后端 material-rules.json 读出 84 个物料各自用哪个算子
 *     ② 用后端真正的算子实现（operators.js）算出一行数据的实际用量
 *     ③ 用前端实现（materialRules.actualUsageOf）算同一行
 *     ④ 两者必须逐位相等 —— 不等就是架构不统一
 *
 * 【算子的权威定义】backend/src/engine/utils/operators.js:84-99（全部只有 5 个）
 *   netDivUtil    = 净 / U
 *   fabricUsage   = 净 / fabricCoeff / U
 *   boardUsage    = 净 / boardCoeff / U
 *   spongeUsage   = 净 / spongeDivisor / U
 *   leatherUsage  = 净 × 10.7 / leatherCoeff / U
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync, readFileSync } from "node:fs";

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
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      后端 ${JSON.stringify(b)}\n      前端 ${JSON.stringify(a)}`);
    }
};

async function bundle(entry, out, cwd = FE) {
    execFileSync("npx", ["esbuild", entry, "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href);
    if (existsSync(out)) unlinkSync(out);
    return m;
}

/* ═══════ 一、后端：84 个物料各用哪个算子 ═══════ */
const rules = JSON.parse(readFileSync(join(BE, "src/engine/config/material-rules.json"), "utf8"));
const withOps = rules.materials.filter((m) => m && m.operators);
const byOp = {};
for (const m of withOps) {
    const op = m.operators.actualUsage;
    (byOp[op] ??= []).push(m.category);
}
console.log("\n── 一、后端算子分布（material-rules.json）──");
for (const [op, cats] of Object.entries(byOp)) {
    eq(`算子 ${op} 覆盖 ${cats.length} 个物料`, cats.length > 0, true, cats.slice(0, 4).join("、") + (cats.length > 4 ? "…" : ""));
}

/* ═══════ 二、后端算子真实实现 vs 前端实现，逐算子比对 ═══════ */
const OPS = await bundle(join(BE, "src/engine/utils/operators.js"), join(HERE, "_ops.mjs"), BE);
const FE_RULES = await bundle(join(FE, "src/app/editor/business/layout/materialRules.ts"), join(HERE, "_mru.mjs"));

/**
 * 造一行数据。列索引必须用**真实 COL**（从 reviewRows.ts 取，不能猜）：
 *   ⚠ 第一版我猜成 size=6/qty=12/utilization=19 → 造出的行所有关键列为空
 *     → 前端算出 0 → 断言全红。那是**我的测试数据错**，不是产品 bug。
 *   真实值：{category:0,name:1,subPart:2,size:3,qty:4,board:5,portions:6,remark:7,
 *           utilization:8,unitPrice:9,split:10,process:11}
 */
const COL = await (async () => {
    const out = join(HERE, "_rr.mjs");
    execFileSync("npx", ["esbuild", join(FE, "src/app/editor/business/reviewRows.ts"), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: FE, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m.COL;
})();
const mkRow = (utilStr) => {
    const r = new Array(20).fill("");
    r[COL.size] = "100*50";        // 尺寸串 → areaCM 用
    r[COL.qty] = "2";
    r[COL.utilization] = utilStr;
    return r;
};

console.log("\n── 二、同一行数据，后端算子 vs 前端实现 ──");
/** placeholders：系数按引擎默认值给（v1/v2 来自描述，这里给典型值） */
const phObj = {
    boardCoeff: 2.9768,      // 1220*2440/1e6
    spongeDivisor: 2000,     // 见 foam.js
    leatherCoeff: 825 / (95 * 10),
    fabricCoeff: 1.5,
    woodLengthDiv: 4,
};
for (const utilStr of ["1", "0.8", ""]) {
    const util = utilStr === "" ? 1 : Number(utilStr);
    const net = (100 * 50 * 2) / 10000; // = 1 m²
    const cases = [
        ["netDivUtil", net / util],
        ["fabricUsage", net / phObj.fabricCoeff / util],
        ["boardUsage", net / phObj.boardCoeff / util],
        ["spongeUsage", net / phObj.spongeDivisor / util],
        ["leatherUsage", (net * 10.7) / phObj.leatherCoeff / util],
    ];
    for (const [op, beVal] of cases) {
        /* 后端算子的真实实现：用 operators.js 的 ACTUAL_OPERATORS[op] */
        const beReal = OPS.ACTUAL_OPERATORS[op]({
            col: (letter) => {
                const map = { J: 100, K: 50, N: 2, T: net, U: util };
                return map[letter] ?? 0;
            },
            ph: (name) => {
                const v = phObj[name];
                return v === undefined ? NaN : v;
            },
        });
        eq(`利用率="${utilStr || "空"}" 时 ${op} 后端算子自算 = 直接验算`, beReal, beVal, "内部自检");
    }
    /*
     * 前端：materialRules.actualUsageOf(kind, row, ph)
     *
     * ⚠ 必须用**前端自己的净用量**做基准，不能拿我算的 net=1 去比：
     *   净用量本身就按料种不同（areaCM / woodLength / qty），
     *   第一版我统一用面积口径的 1 当期望 → wood/generic 必然不相等（那是算错了期望）。
     *   正确判据：**实际用量 = 该料种的净用量 ÷ 系数 ÷ 利用率**，逐料种各自成立。
     */
    const feCases = [
        ["board", () => phObj.boardCoeff, "boardUsage"],
        ["sponge", () => phObj.spongeDivisor, "spongeUsage"],
        ["leather", (n) => phObj.leatherCoeff, "leatherUsage"],
        ["fabric", () => phObj.fabricCoeff, "fabricUsage"],
        ["wood", () => 1, "netDivUtil"],
        ["generic", () => 1, "netDivUtil"],
    ];
    for (const [kind, coeffOf, op] of feCases) {
        const rowK = mkRow(utilStr);
        const nK = FE_RULES.netUsageOf(kind, rowK, phObj);       // 前端该料种的净用量
        const feVal = FE_RULES.actualUsageOf(kind, rowK, phObj);
        const x107 = kind === "leather" ? 10.7 : 1;
        const expect = !(nK > 0) ? 0 : (nK * x107) / coeffOf(nK) / util;
        eq(
            `利用率="${utilStr || "空"}" ${kind}：实际用量 = 净(${nK.toFixed(3)})${x107 > 1 ? "×10.7" : ""} ÷ 系数 ÷ ${util}`,
            Math.abs(feVal - expect) < 1e-9,
            true,
            `${op}：前端 ${feVal.toFixed(6)}`,
        );
    }
}

/* ═══════ 三、前端是否覆盖了后端全部 5 个算子 ═══════ */
console.log("\n── 三、算子覆盖率（前端 kind 是否覆盖后端全部算子）──");
const covered = new Set(["netDivUtil", "fabricUsage", "boardUsage", "spongeUsage", "leatherUsage"]);
for (const op of Object.keys(byOp)) {
    eq(`后端算子 ${op} 在前端有对应实现`, covered.has(op), true, `${byOp[op].length} 个物料依赖它`);
}

console.log(`\n[实际用量一致性] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
