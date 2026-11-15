/**
 * assert-time-limit.mjs —— 时档口径与"结束即收尾"（2026-11-15）
 *
 * 【用户口径（三条，不许再加花样）】
 *   ① CLI（nestfab）结果返回 = 排版结束 → 落库 → 立刻终止排版显示
 *   ② sparrow：用户点「终止」→ 落库当前最佳 → 终止
 *   ③ sparrow：到时间 → 落库最佳 → 终止
 *
 * 【本轮修的两个真 bug】
 *   A. 时档失灵：前端传 `timeLimitSec`（UI 三挡），而 sparrow 主循环只认 `maxTotalSec`
 *      （默认 600）→ 用户选什么都是 10 分钟。实测日志 `用时 601.6s` = 600 + 收尾。
 *   B. 结果回来不收尾：`onResult` 只落库不清运行态 → 用户以为没完 → 去点停止
 *      → 停止又用过程解覆盖成品 → 结果"消失"。
 *
 * 【本断言守什么】
 *   ① 三挡数值 = 150/300/600（用户 2026-11-15 定）
 *   ② 后端白名单必须包含这三个值（漏一个就会被降级成默认，150 曾踩过）
 *   ③ 后端总时长必须优先取用户选的 timeLimitSec，而不是写死 600
 *   ④ onResult 必须收尾（清运行态 + 标记已落库）
 *   ⑤ 已落库后点终止，不得再覆盖
 */
import { readFileSync, existsSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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

const feParams = readFileSync(join(ROOT, "src/app/editor/business/layout/params.ts"), "utf8");
const beSparrow = readFileSync(join(BE, "src/services/sparrowNativeService.js"), "utf8");
const stage = readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8");

console.log("\n── 一、三挡数值 = 快速150 / 标准300 / 深度600（用户定）──");
{
    eq("快速挡 = 150 秒", /\["fast",\s*"快速",\s*150\]/.test(feParams), true, "params.ts TIME_PRESETS");
    eq("标准挡 = 300 秒", /\["standard",\s*"标准",\s*300\]/.test(feParams), true, "");
    eq("深度挡 = 600 秒", /\["deep",\s*"深度",\s*600\]/.test(feParams), true, "");
    eq("默认时档 = 标准 300（不是旧的 30）", /timeLimitSec:\s*300,/.test(feParams), true, "DEFAULT_LAYOUT_PARAMS");
}

console.log("\n── 二、后端白名单必须收得下这三挡（漏一个就被降级成 30）──");
{
    const whitelist = beSparrow.match(/\[[0-9, ]*600\]/g) ?? [];
    eq("能找到白名单（两处：单轮 + 减板阶段）", whitelist.length, 2, "sparrowNativeService.js:369/581");
    for (const w of whitelist) {
        for (const v of ["150", "300", "600"]) {
            eq(`白名单 ${w} 含 ${v}`, w.includes(v), true, "否则被打成默认值");
        }
    }
}

console.log("\n── 三、总时长必须取用户选的值，不能写死 600 ──");
{
    eq(
        "maxTotalMs 优先 maxTotalSec → timeLimitSec → 600",
        /const maxTotalMs = Math\.max\(10,\s*Number\(p\.maxTotalSec\) \|\| Number\(p\.timeLimitSec\) \|\| 600\) \* 1000;/.test(beSparrow),
        true,
        "修前只认 maxTotalSec（前端从不传）→ 永远 600 秒",
    );
    eq(
        "注释记录了前端传 timeLimitSec 但这里读 maxTotalSec 这个事故",
        /前端传的是 timeLimitSec/.test(beSparrow),
        true,
        "601.6s 的实测证据",
    );
}

console.log("\n── 四、结果一返回 = 排版结束：onResult 必须收尾 ──");
{
    eq(
        "onResult 里调用了 markRunCommitted（标记本轮已落库）",
        /onResult: \(outcome\) => \{[\s\S]{0,4000}?markRunCommitted\(nodeId\)/.test(stage),
        true,
        "EditorStage.tsx",
    );
    eq(
        "onResult 里把运行态清回 IDLE（按钮回到「开始排版」）",
        /onResult: \(outcome\) => \{[\s\S]{0,4000}?patchNestingUi\(nodeId, IDLE_STATE\)/.test(stage),
        true,
        "修前只落库不清态 → 用户以为没完 → 去点停止",
    );
}

console.log("\n── 五、已落库后点终止，不得用过程解覆盖成品 ──");
{
    eq(
        "stopNesting 只在「本轮未落库」时才落过程解",
        /if \(best && !hasRunCommitted\(nodeId\)\)/.test(stage),
        true,
        "这是一点停止结果就没了 的根因",
    );
    eq(
        "stopNesting 落库后会 markRunCommitted（避免重复落库）",
        /persistOutcome\(nodeId, best\);\s*\n\s*markRunCommitted\(nodeId\);/.test(stage),
        true,
        "",
    );
    eq(
        "新一轮开始时清除标记（上一轮状态不带过来）",
        /runCommittedRef\.current\.delete\(nodeId\)/.test(stage),
        true,
        "startNesting 内",
    );
}

console.log("\n── 六、实时用时格式化（真实实现，不是复刻）──");
{
    const out = join(HERE, "_mt.mjs");
    execFileSync("npx", ["esbuild", join(ROOT, "src/app/editor/business/layout/metrics.ts"), "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const M = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    eq("fmtClock 由 metrics 导出（格式化归格式化层，渲染只消费）", typeof M.fmtClock, "function", "metrics.ts:227");
    eq("0 秒 → 0:00", M.fmtClock(0), "0:00", "");
    eq("45 秒 → 0:45", M.fmtClock(45), "0:45", "");
    eq("125 秒 → 2:05（分:秒，秒补零）", M.fmtClock(125), "2:05", "");
    eq("150 秒（快速挡）→ 2:30", M.fmtClock(150), "2:30", "TIME_PRESETS 快速");
    eq("300 秒（标准挡）→ 5:00", M.fmtClock(300), "5:00", "TIME_PRESETS 标准");
    eq("600 秒（深度挡）→ 10:00", M.fmtClock(600), "10:00", "TIME_PRESETS 深度");
    eq("负数不出现 -0:xx", M.fmtClock(-30), "0:00", "夹到 0");
    eq("非数字不出现 NaN:NaN", M.fmtClock(Number.NaN), "0:00", "");
}

console.log(`\n[时档与收尾] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
