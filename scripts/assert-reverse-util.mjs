/**
 * assert-reverse-util.mjs —— 反写利用率的口径断言（2026-11-14）
 *
 * 【用户的定义（这是唯一判据）】
 *   实际用量是**估算**（按零部件最大外接矩形 + 给的损耗=利用率）；
 *   排版用量是**真实**的。所以"反写利用率"要解决的是：
 *     **把利用率改成多少，代回实际用量公式后，算出的量正好等于真实排版用量。**
 *   即解方程：Σ实际用量(U′) = 排版用量
 *
 *   引擎的实际用量公式（operators.js:84-99，全部 5 个）：
 *     netDivUtil   = 净 ÷ U
 *     fabricUsage  = 净 ÷ fabricCoeff ÷ U
 *     boardUsage   = 净 ÷ boardCoeff ÷ U
 *     spongeUsage  = 净 ÷ spongeDivisor ÷ U
 *     leatherUsage = 净 × 10.7 ÷ leatherCoeff ÷ U
 *   → 通式：实际用量_i = A_i ÷ U_i（A_i = 不含 U 的部分）
 *   → 要 Σ(A_i ÷ U′) = 排版用量 ⇒ **U′ = ΣA_i ÷ 排版用量**
 *     而 ΣA_i = Σ(实际用量_i × U_i) ← 逐行乘回自己的 U
 *
 * 【本断言守三件事】
 *   ① 异利用率场景：反解值代回必须**精确等于**排版用量（旧公式在此必红）
 *   ② 同利用率场景：新旧结果相同（不改变正常场景）
 *   ③ 二维与一维**同一口径**（不能一个逐行还原、一个用平均）
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};
const near = (name, a, b, tol, ev) => eq(name, Math.abs(a - b) <= tol, true, `${ev ?? ""}（${a.toFixed(6)} vs ${b.toFixed(6)}）`);

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", join(ROOT, entry), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

const U2 = await bundle("src/app/editor/business/layout/util2d.ts", join(HERE, "_u2.mjs"));
const W1 = await bundle("src/app/editor/business/layout/wood1d.ts", join(HERE, "_w1.mjs"));
const RR = await bundle("src/app/editor/business/reviewRows.ts", join(HERE, "_rr.mjs"));
const COL = RR.COL;

/* ═══════ 造行：板材类（board），尺寸 1000cm×100cm? 用 areaCM 口径 ═══════ */
const mkRow = (lenCm, widCm, qty, utilStr) => {
    const r = new Array(20).fill("");
    r[COL.size] = `${lenCm}*${widCm}`;
    r[COL.qty] = String(qty);
    r[COL.utilization] = utilStr;
    return r;
};

/** 用"实际用量公式"代回验证：Σ(净_i ÷ 系数 ÷ U′) 是否等于排版用量 */
const verifyClosure = (rows, category, utilPrime, targetConsume) => {
    const kind = U2.materialKindOf(category);
    let sum = 0;
    for (const row of rows) {
        if (!(utilPrime > 0)) return NaN;
        /* 直接复用生产函数：把该行的 U 临时设成 U′，看实际用量加起来是否等于目标 */
        const r2 = [...row];
        r2[COL.utilization] = String(utilPrime);
        sum += U2.actualUsageOf(kind, r2, U2.placeholdersOf(undefined, undefined));
    }
    return sum;
};

console.log("\n── 一、★异利用率场景：反解值代回必须精确等于排版用量 ──");
{
    /*
     * 3 行板材，利用率各不相同（这是旧公式必错的场景）：
     *   行1: 100×50cm × 2 件, U=0.5
     *   行2: 100×50cm × 2 件, U=0.8
     *   行3: 100×50cm × 2 件, U=1.0
     */
    const rows = [mkRow(100, 50, 2, "0.5"), mkRow(100, 50, 2, "0.8"), mkRow(100, 50, 2, "1.0")];
    const category = "环保板材";
    const kind = U2.materialKindOf(category);
    const ph = U2.placeholdersOf(undefined, undefined);

    /* 先算出"每行不含 U 的量 A_i" = 实际用量_i × U_i */
    let sumA = 0;
    for (const row of rows) {
        const actual = U2.actualUsageOf(kind, row, ph);
        const u = Number(row[COL.utilization]);
        sumA += actual * u;
    }
    /* 选一个真实排版用量：故意不等于 sumA，检验反解是否正确 */
    const target = sumA * 0.87;
    const solved = U2.solveUtilization2D({ category, rows, usage: { value: target, formula: "" } });
    eq("反解得出了利用率", solved.ok, true, "solveUtilization2D");

    /* ① 核心判据：代回后 Σ实际用量 == 排版用量 */
    const back = verifyClosure(rows, category, solved.util, target);
    near("★ 代回验证：Σ实际用量 = 排版用量（这是用户的验收标准）", back, target, 1e-9, "逐行还原");

    /* ② 对照：旧的"× 平均利用率"写法在同一场景必然不闭合（证明修复有效） */
    const avg = U2.avgUtilOf(rows);
    let sumActual = 0;
    for (const row of rows) sumActual += U2.actualUsageOf(kind, row, ph);
    const oldUtil = (sumActual * avg) / target;
    const oldBack = verifyClosure(rows, category, oldUtil, target);
    eq("（对照）旧公式在此场景**不**闭合 —— 证明这个修复是必要的", Math.abs(oldBack - target) > 1e-6, true,
        `旧解 ${oldUtil.toFixed(4)} 代回 ${oldBack.toFixed(2)} ≠ ${target.toFixed(2)}`);
}

console.log("\n── 二、同利用率场景：新旧结果相同（不破坏正常场景）──");
{
    const rows = [mkRow(100, 50, 2, "0.8"), mkRow(80, 60, 3, "0.8")];
    const category = "环保板材";
    const kind = U2.materialKindOf(category);
    const ph = U2.placeholdersOf(undefined, undefined);
    let sumActual = 0;
    let sumA = 0;
    for (const row of rows) {
        const a = U2.actualUsageOf(kind, row, ph);
        sumActual += a;
        sumA += a * 0.8;
    }
    const target = sumA / 0.65;
    const solved = U2.solveUtilization2D({ category, rows, usage: { value: target, formula: "" } });
    const oldUtil = (sumActual * U2.avgUtilOf(rows)) / target;
    near("同利用率时新旧结果一致", solved.util, oldUtil, 1e-9, "仅在 U 全同时等价");
    near("代回仍精确闭合", verifyClosure(rows, category, solved.util, target), target, 1e-9, "");
}

console.log("\n── 三、一维木方：同一口径（逐行还原，不用平均）──");
{
    /*
     * 木方 3 行，利用率不同；股票长 400cm
     * 用 solveUtilization 直接验：它收到的分子必须是 Σ(A_i)，不是 actual × avg
     */
    const lines = [
        { lenCm: 200, qty: 2, util: 0.5 },
        { lenCm: 200, qty: 2, util: 0.8 },
        { lenCm: 200, qty: 2, util: 1.0 },
    ];
    const stockCm = 400;
    const weighted = W1.woodActualWeightedQtyPerSet(lines, stockCm);
    const plain = W1.woodActualQtyPerSet(lines, stockCm);
    const avg = W1.woodAvgUtil(lines);

    /* ΣA_i：每行 net = len*qty/stock，A_i = net（因为 actual = net/U，乘回 U 得 net） */
    const sumA = lines.reduce((s, l) => s + (l.lenCm * l.qty) / stockCm, 0);
    near("woodActualWeightedQtyPerSet = ΣA_i（逐行还原）", weighted, sumA, 1e-9, "");
    eq("它 ≠ 旧写法（actual × 平均）—— 异利用率时两者不同", Math.abs(weighted - plain * avg) > 1e-9, true,
        `新 ${weighted.toFixed(4)} vs 旧 ${(plain * avg).toFixed(4)}`);

    /* 代回验证：Σ(net_i ÷ U′) == 排版用量 */
    const target = 1.2;
    const solved = W1.solveUtilization(weighted, target);
    eq("反解成功", solved.ok, true, "solveUtilization");
    let back = 0;
    for (const l of lines) back += (l.lenCm * l.qty) / stockCm / solved.util;
    near("★ 代回验证：Σ(净÷U′) = 排版用量", back, target, 1e-9, "一维同口径");
}

/* ═══════ 四、2026-11-15：利用率有空 → 不产出（用户口径「有空就提醒，不产出」）═══════ */
console.log("\n── 四、利用率有空 → 拒绝反写（不给编造的利用率）──");
{
    const mkR = (utilStr) => {
        const r = new Array(20).fill("");
        r[COL.size] = "100*50";
        r[COL.qty] = "2";
        r[COL.utilization] = utilStr;
        return r;
    };
    const category = "环保板材";
    const usage = { value: 1, formula: "" };

    /* 全空 */
    const allEmpty = U2.solveUtilization2D({ category, rows: [mkR(""), mkR("")], usage });
    eq("利用率全空 → ok=false（不产出）", allEmpty.ok, false, "用户实测暴露的 bug");
    eq("全空时给出可操作原因（提示去补利用率）", /没填「利用率」/.test(String(allEmpty.reason)), true, "");
    eq("全空时标记 needsUtilInput", allEmpty.needsUtilInput, true, "");
    eq("全空时列出缺哪几行", allEmpty.missingUtilRows, [1, 2], "1-based 行号");

    /* 部分空：只要有空就拒（用户 2026-11-15 明确）*/
    const partly = U2.solveUtilization2D({ category, rows: [mkR("0.8"), mkR(""), mkR("1")], usage });
    eq("★ 部分空也拒绝（有空就提醒，不产出）", partly.ok, false, "用户口径");
    eq("部分空时只列出空的那行", partly.missingUtilRows, [2], "");

    /* 全填 → 正常产出 */
    const full = U2.solveUtilization2D({ category, rows: [mkR("0.8"), mkR("0.9")], usage });
    eq("全部填了 → 正常产出", full.ok, true, "");
    eq("不再有 avgFallback 字段（编数分支已删）", "avgFallback" in full, false, "util2d.ts 已清理");
}

/* ═══════ 五、2026-11-15：缺利用率按**桶**隔离，不牵连别的桶（用户口径）═══════ */
console.log("\n── 五、缺利用率只影响本桶（别的桶照常产出）──");
{
    /* 两个桶：桶A（环保板材 1220*2440）有空行；桶B（封板 1920*920）全填 */
    const mkB = (size, qty, utilStr) => {
        const r = new Array(20).fill("");
        r[COL.size] = size;
        r[COL.qty] = qty;
        r[COL.utilization] = utilStr;
        return r;
    };
    const usage = { value: 1, formula: "" };

    const bucketA = [mkB("100*50", "2", "0.8"), mkB("100*50", "2", "")];   // 有空行
    const bucketB = [mkB("120*60", "3", "0.9")];                            // 全填

    const rA = U2.solveUtilization2D({ category: "环保板材", rows: bucketA, usage });
    const rB = U2.solveUtilization2D({ category: "封板", rows: bucketB, usage });

    eq("桶A（有空行）→ 不产出", rA.ok, false, "缺依据");
    eq("桶A 报出缺哪行（第2行）", rA.missingUtilRows, [2], "");
    eq("★ 桶B（全填）→ 照常产出，不被桶A牵连", rB.ok, true, "用户口径：别的桶没有就不影响本桶");
    eq("桶B 有可用利用率", rB.util > 0, true, `${(rB.util ?? 0).toFixed(4)}`);
}

/* ═══════ 六、2026-11-15：提示时机——没排版数据不提示（用户口径）═══════ */
console.log("\n── 六、提示时机：先有排版数据，才谈缺利用率 ──");
{
    /*
     * 判定顺序（生产代码 transformNode.tsx 的 hasLayoutResult → utilGapByBucket）：
     *   ① 上游排版节点必须已有 results（排过版）
     *   ② 才去看行利用率是否缺失
     * 这里用源码级断言钉住这个顺序，因为它是渲染层逻辑，纯函数测不到。
     */
    const src = readFileSync(join(ROOT, "src/app/editor/business/nodes/transformNode.tsx"), "utf8");
    eq(
        "utilGapByBucket 开头先判 hasLayoutResult（没排版数据直接返回空）",
        /if \(!hasLayoutResult\) return new Map<string, \{ key: string; label: string; rows: number\[\] \}>\(\);/.test(src),
        true,
        "transformNode.tsx",
    );
    eq(
        "hasLayoutResult 依据是上游 layout.results（不是 suggestions.length）",
        /const results = businessOf\(up as never\)\?\.layout\?\.results;/.test(src),
        true,
        "results 是排版结果的唯一落点",
    );
    eq(
        "注释记录了口径：不能用 suggestions 反推（缺利用率时它本来就没有）",
        /不能用 `suggestions\.length > 0` 反推/.test(src),
        true,
        "第一版踩过的坑",
    );
}

console.log(`\n[反写利用率口径] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
