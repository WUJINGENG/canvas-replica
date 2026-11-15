/**
 * assert-thickness.mjs —— 板材厚度提取必须与后端逐位一致（2026-11-15）
 *
 * 【用户实测指出的错】
 *   名称 `E1夹板-4MM双像`，物料描述显示 `2400*1220*1` —— 厚度成了 1，应该是 4。
 *   原因：前端只实现了后端 extractNumberFromName 的**第②段**（"第一个数字"），
 *   漏了第①段（"数字+mm/毫米/厘，取最后一个"）→ 取到的是 `E1` 里的 1。
 *   厚度进桶键（类别|名称|描述），所以这错会同时搞坏：描述显示、分桶、反写匹配。
 *
 * 【本断言的判据】
 *   同一批名称，前端 materialDescOf 与**后端 extractNumberFromName 真实实现**逐位相等。
 *   不是我自己写一份"我认为对"的期望值 —— 那样只会重复同一个误解。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const BE = join(ROOT, "..", "CostPro-Backend-V2");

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

async function bundle(absEntry, out, cwd) {
    execFileSync("npx", ["esbuild", absEntry, "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

/* 后端真实实现（直接 import，不是我复刻的）*/
const BP = await bundle(join(BE, "src/engine/utils/parser.js"), join(HERE, "_bp.mjs"), BE);
const MR = await bundle(join(ROOT, "src/app/editor/business/layout/materialRules.ts"), join(HERE, "_mr.mjs"), ROOT);
const RR = await bundle(join(ROOT, "src/app/editor/business/reviewRows.ts"), join(HERE, "_rr.mjs"), ROOT);
const COL = RR.COL;

const names = [
    "E1夹板-4MM双像",       // 用户报的那条：E1 的 1 vs 4MM 的 4
    "E0中纤板-9MM",
    "12MM多层板",
    "9厘密度板",             // 厘（不跟米）
    "1.2厘米纤维板",         // 厘米 —— 不能当毫米
    "夹板 18 毫米",
    "封板-12MM-双面",        // 多个带单位的 → 取最后一个
    "5厘板-12MM",            // 两个带单位 → 取最后一个 12
    "E2板",                  // 无厚度单位 → 退回第一个数字 2
    "纯名无数字",             // 无数字 → 0
];

console.log("\n── 一、厚度提取：前端 vs 后端 extractNumberFromName 逐位一致 ──");
for (const n of names) {
    const row = new Array(20).fill("");
    row[COL.category] = "环保板材";
    row[COL.name] = n;
    const ph = MR.parseRemarkParams("(2400*1220)", "环保板材");
    const feDesc = MR.materialDescOf("board", row, ph);
    const beThick = BP.extractNumberFromName(n);
    const feThick = Number(feDesc.split("*")[2]);
    eq(`${n} → 厚度与后端一致`, feThick, beThick, `后端=${beThick} 前端=${feThick} 描述=${feDesc}`);
}

console.log("\n── 二、用户报的那条必须修好 ──");
{
    const row = new Array(20).fill("");
    row[COL.category] = "环保板材";
    row[COL.name] = "E1夹板-4MM双像";
    const ph = MR.parseRemarkParams("(2400*1220)", "环保板材");
    const desc = MR.materialDescOf("board", row, ph);
    eq("E1夹板-4MM双像 的厚度是 4（不是 E1 的 1）", desc.split("*")[2], "4", desc);
    eq("完整描述 = 2400*1220*4", desc, "2400*1220*4", "");
    const key = MR.bucketKeyOf("环保板材", "E1夹板-4MM双像", desc);
    eq("桶键带的是正确厚度", key, "环保板材|E1夹板-4MM双像|2400*1220*4", "厚度进桶键，错分会割裂同类料");
}

console.log("\n── 三、单位口径细节（后端原文的两条约束）──");
{
    const descOf = (n) => {
        const r = new Array(20).fill("");
        r[COL.category] = "环保板材";
        r[COL.name] = n;
        return MR.materialDescOf("board", r, MR.parseRemarkParams("(2400*1220)", "环保板材"));
    };
    /* 后端 ①：`厘(?!米)` —— "厘米"不算毫米，所以退回 ② 的第一个数字 1.2 */
    eq("「1.2厘米」不被当成 1.2mm（两端口径一致）", Number(descOf("1.2厘米纤维板").split("*")[2]), BP.extractNumberFromName("1.2厘米纤维板"), "");
    /* 后端 ①：多个带单位的数字 → 取最后一个（板厚写在末尾）*/
    eq("「5厘板-12MM」取最后一个 12", Number(descOf("5厘板-12MM").split("*")[2]), 12, "extractNumberFromName 原文注释");
    /* 数值口径：无数字 → 0（与后端一致，不是省略整段）*/
    eq("无数字名称 → 厚度 0 且描述保留三段", descOf("纯名无数字"), "2400*1220*0", "后端返回 0，前端不能抹掉整段");
}

console.log(`\n[厚度提取] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
