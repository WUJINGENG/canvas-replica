/**
 * assert-time-limit.mjs —— 时档口径（2026-11-15）
 *
 * 【用户口径（最终版）】
 *   "不同模式所用时间不一样，调 CLI 就用之前标准"
 *   → **每个引擎一套时档表**：
 *       · sparrow（多轮越算越好）：快速 150 / 标准 300 / 深度 600
 *       · NestFab（一次性求解，跑完才写 CSV）：快速 10 / 标准 30 / 深度 60
 *   → 存的是**挡位**（用户意图），秒数按引擎查表派生；
 *     切引擎时挡位不变、秒数自动换对。
 *
 * 【修掉的两个真问题】
 *   A. 把裸秒数跨引擎带过去：sparrow 的"标准 300"进了 CLI → 用户等 5 分钟
 *      （反馈原话："一直在那排，不返回数据"）
 *   B. 结果返回后不清运行态 → 用户以为没完 → 去点停止 → 停止用过程解覆盖成品
 *      （反馈原话："一点停止或者实时重排，刚才那条结果展示又消失了"）
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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
async function bundle(entry, out, cwd = ROOT) {
    execFileSync("npx", ["esbuild", entry, "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

const PR = await bundle(join(ROOT, "src/app/editor/business/layout/params.ts"), join(HERE, "_prm.mjs"));
const MT = await bundle(join(ROOT, "src/app/editor/business/layout/metrics.ts"), join(HERE, "_mt.mjs"));
const beSparrow = readFileSync(join(BE, "src/services/sparrowNativeService.js"), "utf8");
const beNestfab = readFileSync(join(BE, "src/services/nestfabStreamService.js"), "utf8");
const stage = readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8");
const node = readFileSync(join(ROOT, "src/app/editor/business/nodes/layoutNode.tsx"), "utf8");

console.log("\n── 一、两套时档表（用户 2026-11-15 定）──");
{
    eq("sparrow：快速150 / 标准300 / 深度600", PR.timePresetsOf("sparrow").map(([, , s]) => s), [150, 300, 600], "params.ts");
    eq("nestfab：快速10 / 标准30 / 深度60（= 之前的量级）", PR.timePresetsOf("nestfab").map(([, , s]) => s), [10, 30, 60], "CLI 一次性求解，快");
    eq("默认挡位 = 标准", PR.DEFAULT_LAYOUT_PARAMS.timePreset, "standard", "存意图不存裸秒数");
    eq("默认秒数 = sparrow 的标准 300", PR.DEFAULT_LAYOUT_PARAMS.timeLimitSec, 300, "");
}

console.log("\n── 二、换算函数（唯一出口）──");
{
    eq("标准 → sparrow 300", PR.timeLimitSecOf("sparrow", "standard"), 300, "");
    eq("标准 → nestfab 30（同一个挡位，不同秒数）", PR.timeLimitSecOf("nestfab", "standard"), 30, "★用户口径");
    eq("快速 → nestfab 10", PR.timeLimitSecOf("nestfab", "fast"), 10, "");
    eq("深度 → nestfab 60", PR.timeLimitSecOf("nestfab", "deep"), 60, "");
    eq("300 秒归到 sparrow 的挡位 = standard", PR.timePresetOf("sparrow", 300), "standard", "");
    eq("30 秒归到 nestfab 的挡位 = standard", PR.timePresetOf("nestfab", 30), "standard", "");
    /* 老数据/跨引擎归位：用比例而不是绝对差，否则小挡会被吸到大挡 */
    eq("60 秒归到 sparrow = fast（比例最近：60/150=0.4 比 60/300=0.2 更近）", PR.timePresetOf("sparrow", 60), "fast", "log 距离");
    eq("未知秒数不抛错、给最近挡", PR.timePresetOf("nestfab", 45), "deep", "45 在 30 与 60 之间，比例上更接近 60");
}

console.log("\n── 三、切引擎时秒数必须重算（不能把 300 带进 CLI）──");
{
    eq(
        "引擎下拉里同时 patch engine + timePreset + timeLimitSec",
        /patch\(\{ engine, timePreset: preset, timeLimitSec: timeLimitSecOf\(engine, preset\) \}\)/.test(node),
        true,
        "layoutNode.tsx",
    );
    /* 端到端模拟：sparrow 标准 300 → 切 nestfab 应得 30 */
    const preset = PR.timePresetOf("sparrow", 300);
    eq("sparrow 标准 300 切到 nestfab → 30 秒（不是 300）", PR.timeLimitSecOf("nestfab", preset), 30, "★修掉'一直排不返回'");
    eq("反向：nestfab 标准 30 切到 sparrow → 300 秒", PR.timeLimitSecOf("sparrow", PR.timePresetOf("nestfab", 30)), 300, "");
}

console.log("\n── 四、后端：白名单要收得下全部挡位，且 CLI 照传来的值跑 ──");
{
    const wl = beSparrow.match(/\[[0-9, ]*600\]/g) ?? [];
    eq("sparrow 白名单存在（两处：单轮 + 减板）", wl.length, 2, "sparrowNativeService.js:369/581");
    for (const w of wl) {
        for (const v of ["10", "30", "60", "150", "300", "600"]) {
            eq(`白名单含 ${v}`, w.includes(v), true, "漏一个会被静默打成默认值");
        }
    }
    eq("sparrow 总时长优先取用户选的 timeLimitSec", /Number\(p\.maxTotalSec\) \|\| Number\(p\.timeLimitSec\) \|\| 600/.test(beSparrow), true, "原来只认 maxTotalSec（前端从不传）→ 永远 600 秒");
    eq("nestfab 用传来的 timeLimitSec（不再自己写死）", (beNestfab.match(/CLI_MAX_SEC\(timeLimitSec\)/g) ?? []).length, 3, "两处 -c + 一处硬超时兜底");
    eq("nestfab 缺省兜底 = 30 秒", /const CLI_MAX_SEC = \(sec\) => Math\.max\(5, Math\.round\(Number\(sec\) \|\| 30\)\);/.test(beNestfab), true, "");
}

console.log("\n── 五、结果一返回 = 排版结束（收尾 + 停止不降级）──");
{
    eq("onResult 标记本轮已落库", /onResult: \(outcome\) => \{[\s\S]{0,4000}?markRunCommitted\(nodeId\)/.test(stage), true, "");
    eq("onResult 清运行态（按钮回「开始排版」）", /onResult: \(outcome\) => \{[\s\S]{0,4000}?patchNestingUi\(nodeId, IDLE_STATE\)/.test(stage), true, "");
    eq("stopNesting 只在未落库时才落过程解", /if \(best && !hasRunCommitted\(nodeId\)\)/.test(stage), true, "修掉'一点停止结果就没了'");
    eq("新一轮开始清除标记", /runCommittedRef\.current\.delete\(nodeId\)/.test(stage), true, "");
}

console.log("\n── 六、实时用时显示（fmtClock 归 metrics，渲染只消费）──");
{
    eq("fmtClock 由 metrics 导出", typeof MT.fmtClock, "function", "metrics.ts");
    eq("实现唯一（layoutNode 不再自带）", /function fmtClock/.test(node), false, "格式化不写在渲染层");
    eq("0 → 0:00", MT.fmtClock(0), "0:00", "");
    eq("45 → 0:45", MT.fmtClock(45), "0:45", "");
    eq("30 → 0:30（CLI 标准挡）", MT.fmtClock(30), "0:30", "");
    eq("150 → 2:30（sparrow 快速挡）", MT.fmtClock(150), "2:30", "");
    eq("300 → 5:00（sparrow 标准挡）", MT.fmtClock(300), "5:00", "");
    eq("600 → 10:00（sparrow 深度挡）", MT.fmtClock(600), "10:00", "");
    eq("负数不出现 -0:xx", MT.fmtClock(-30), "0:00", "");
    eq("非数字不出现 NaN", MT.fmtClock(Number.NaN), "0:00", "");
    eq("排样中那行显示 已用/时限", /正在排样：\$\{runState\?\.phase[\s\S]{0,80}fmtClock\(elapsedSec\)[\s\S]{0,80}fmtClock\(params\.timeLimitSec\)/.test(node), true, "");
}

console.log(`\n[时档口径] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
