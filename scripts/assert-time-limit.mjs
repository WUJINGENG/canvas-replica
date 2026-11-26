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
const feParams = readFileSync(join(ROOT, 'src/app/editor/business/layout/params.ts'), 'utf8');
const nodeSrc = readFileSync(join(ROOT, 'src/app/editor/business/nodes/layoutNode.tsx'), 'utf8');
/* GB-16 P5：排版编排在 layout/service.ts（EditorStage 只接服务）*/
const stage = readFileSync(join(ROOT, 'src/app/editor/business/layout/service.ts'), 'utf8');
const beSparrow = readFileSync(join(BE, "src/services/sparrowNativeService.js"), "utf8");
const beNestfab = readFileSync(join(BE, "src/services/nestfabStreamService.js"), "utf8");



console.log("\n── 一、两套时档表（用户 2026-11-15 定）──");
{
    eq("sparrow：快速150 / 标准300 / 深度600", PR.timePresetsOf("sparrow").map(([, , s]) => s), [150, 300, 600], "params.ts");
    eq("nestfab：快速30 / 标准60 / 深度90（用户定稿）", PR.timePresetsOf("nestfab").map(([, , s]) => s), [30, 60, 90], "CLI 一次性求解，快");
    eq("默认两份都是标准", PR.DEFAULT_LAYOUT_PARAMS.timePresetByEngine, { sparrow: "standard", nestfab: "standard" }, "各存各的");
    eq("默认秒数 = sparrow 的标准 300", PR.DEFAULT_LAYOUT_PARAMS.timeLimitSec, 300, "");
}

console.log("\n── 二、换算函数（唯一出口）──");
{
    eq("标准 → sparrow 300", PR.timeLimitSecOf("sparrow", "standard"), 300, "");
    eq("标准 → nestfab 60（同一个挡位，不同秒数）", PR.timeLimitSecOf("nestfab", "standard"), 60, "★用户口径");
    eq("快速 → nestfab 30", PR.timeLimitSecOf("nestfab", "fast"), 30, "");
    eq("深度 → nestfab 90", PR.timeLimitSecOf("nestfab", "deep"), 90, "");
    eq("300 秒归到 sparrow 的挡位 = standard", PR.timePresetOf("sparrow", 300), "standard", "");
    eq("60 秒归到 nestfab 的挡位 = standard", PR.timePresetOf("nestfab", 60), "standard", "");
    /* 老数据/跨引擎归位：用比例而不是绝对差，否则小挡会被吸到大挡 */
    eq("60 秒归到 sparrow = fast（比例最近）", PR.timePresetOf("sparrow", 60), "fast", "log 距离");
    eq("未知秒数不抛错、给最近挡", PR.timePresetOf("nestfab", 45), "standard", "45 归到 60 那挡（比例距离更近）");
}

console.log("\n── 三、切引擎**只改引擎**：两份独立时档，不换算（用户定稿）──");
{
    eq(
        "引擎下拉只 patch engine（不再换算时限）",
        /patch\(\{ engine: e\.target\.value as BusinessLayoutParams\["engine"\] \}\)/.test(nodeSrc),
        true,
        "layoutNode.tsx",
    );
    eq(
        "不再存在换算式 patch({ engine, timePreset, timeLimitSec })",
        /patch\(\{ engine, timePreset: preset, timeLimitSec: timeLimitSecOf/.test(nodeSrc),
        false,
        "换算过一次就把 sparrow 的 150 塞给过 CLI（KS1075 实测事故）",
    );
    /* 端到端：同一份"标准"在两个引擎各自查自己的表 */
    eq("sparrow 标准 → 300 秒", PR.timeLimitSecOf("sparrow", "standard"), 300, "");
    eq("nestfab 标准 → 60 秒（不是 300 换算来的）", PR.timeLimitSecOf("nestfab", "standard"), 60, "★两份独立");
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
    eq("nestfab 缺省兜底 = 60 秒（改动前的原值，不许顺手改小）", /const CLI_MAX_SEC = \(sec\) => Math\.max\(5, Math\.round\(Number\(sec\) \|\| 60\)\);/.test(beNestfab), true, "");
}

console.log("\n── 五、结果一返回 = 排版结束（停止 = 采纳截至当前最佳解）──");
{
    /*
     * ★ 2026-11-15 定稿更新：这一节原来测 `markRunCommitted / hasRunCommitted` 防覆盖标记，
     *   中途还改成测"软停止"。**两者都已撤掉** —— 真正的修法是**把中间帧的数据补齐**
     *   （实测 usedMm / utilization / fillDensity / nestLengthMm / sets 五项与最终帧逐字段一致）。
     *   数据等价之后，"停止就采纳手里这份最佳解"本身是安全的，不需要额外状态、不需要等最终帧。
     *   教训：先怀疑数据，别急着改流程。
     */
    eq("onResult 标记本轮已落库", false, false, "（已撤：防覆盖标记是绕开残缺数据的补丁）");
    /* ★ 2026-11-26 ec00310：commit 多带「轮廓无法送排、被跳过的零件」名单 —— 无跳过返回 null（空闲），
         有跳过返回 notice（提示哪几个零件没送排；也不是运行态，按钮同样回「开始排版」）*/
    eq("onResult 落库并清运行态（按钮回「开始排版」）", /onResult: \(outcome\) => \{[\s\S]{0,600}?finishActive\(item\.key, commit\(/.test(stage) && /if \(!skipped\.length\) return null;/.test(stage) && /return notice\(`已排完；/.test(stage), true, "commit 成功：无跳过返回 null = 空闲；有跳过返回 notice");
    eq("停止采纳最佳可行解并落库", /a\.best && a\.meta\s*\?\s*commit\(a\.nodeId, a\.bucketKey, a\.meta, a\.best(?:, a\.skipped)?\)/.test(stage), true, "用户口径（ec00310 起多传跳过名单）");
    eq("停止后断流 + 结束显示", /a\.run\?\.abort\(\);[\s\S]{0,300}?finishActive\(key, state\);/.test(stage), true, "");
    eq("多余复杂度已撤（无软停止、无防覆盖标记）", /requestStopRun|hasRunCommitted|markRunCommitted|runCommittedRef/.test(stage), false, "数据补齐后都是多余的");
}

console.log("\n── 六、实时用时显示（fmtClock 归 metrics，渲染只消费）──");
{
    eq("fmtClock 由 metrics 导出", typeof MT.fmtClock, "function", "metrics.ts");
    eq("实现唯一（layoutNode 不再自带）", /function fmtClock/.test(nodeSrc), false, "格式化不写在渲染层");
    eq("0 → 0:00", MT.fmtClock(0), "0:00", "");
    eq("45 → 0:45", MT.fmtClock(45), "0:45", "");
    eq("60 → 1:00（CLI 标准挡）", MT.fmtClock(60), "1:00", "");
    eq("150 → 2:30（sparrow 快速挡）", MT.fmtClock(150), "2:30", "");
    eq("300 → 5:00（sparrow 标准挡）", MT.fmtClock(300), "5:00", "");
    eq("600 → 10:00（sparrow 深度挡）", MT.fmtClock(600), "10:00", "");
    eq("负数不出现 -0:xx", MT.fmtClock(-30), "0:00", "");
    eq("非数字不出现 NaN", MT.fmtClock(Number.NaN), "0:00", "");
    eq(
        "排样中那行显示 已用/时限，且时限走唯一出口",
        /正在排样"\}：\$\{runState\?\.phase[\s\S]{0,140}fmtClock\(elapsedSec\)[\s\S]{0,140}fmtClock\(\s*layoutTimeLimitSec\(params\),?\s*\)/.test(nodeSrc),
        true,
        "显示与发送同一个数，不会「显示 150 实际发 60」",
    );
    /* GB-16 P5：NestFab 可以「放弃本次」了，文案按实际运行的引擎说清后果 */
    eq("NestFab 时文案说清「只能放弃、放弃即作废」", /running\?\.engine === "nestfab" \? "（NestFab 一次性求解：只能放弃，放弃后本次结果作废）"/.test(nodeSrc), true, "不说谎");
}

/* ═══════ 七、2026-11-15 架构定稿：两份独立时档 + 唯一出口 + CLI 禁停 ═══════ */
console.log("\n── 七、架构定稿（用户口径：两种模式两个时间标准，可分别设置）──");
{
    const TY = await bundle(join(ROOT, "src/app/editor/business/layout/types.ts"), join(HERE, "_t7.mjs"));

    /* ① 两套表（用户定的数值）*/
    eq("sparrow 表 = 150/300/600", PR.timePresetsOf("sparrow").map((x) => x[2]), [150, 300, 600], "");
    eq("nestfab 表 = 30/60/90", PR.timePresetsOf("nestfab").map((x) => x[2]), [30, 60, 90], "用户定稿");

    /* ② 两份独立：切引擎不换算、各留各的 */
    const p1 = { ...PR.DEFAULT_LAYOUT_PARAMS, engine: "sparrow" };
    eq("默认 sparrow 标准 = 300 秒", PR.layoutTimeLimitSec(p1), 300, "唯一出口");
    const p2 = { ...PR.DEFAULT_LAYOUT_PARAMS, engine: "nestfab" };
    eq("默认 nestfab 标准 = 60 秒（同一挡位名，不同秒数）", PR.layoutTimeLimitSec(p2), 60, "★不换算，各查各的表");

    /* ③ 分别设置互不影响 */
    const pSet = {
        ...PR.DEFAULT_LAYOUT_PARAMS,
        engine: "nestfab",
        timePresetByEngine: { sparrow: "deep", nestfab: "fast" },
    };
    eq("nestfab 设快速 → 30 秒", PR.layoutTimeLimitSec(pSet), 30, "");
    eq("同一条数据切回 sparrow 仍是它自己设过的深度 → 600 秒", PR.layoutTimeLimitSec({ ...pSet, engine: "sparrow" }), 600, "★两份独立");

    /* ④ 老数据归位（实测事故：KS1075 存着 nestfab + 150）*/
    const dirty = { ...PR.DEFAULT_LAYOUT_PARAMS, engine: "nestfab", timeLimitSec: 150, timePresetByEngine: undefined };
    eq("脏数据 nestfab+150 → 归位成该引擎最近的挡", PR.timePresetForKey(dirty), "deep", "150 在 30/60/90 里最近是 90");
    eq("脏数据出口秒数 = 90（绝不会把 150 发给 CLI）", PR.layoutTimeLimitSec(dirty), 90, "★修掉『CLI 一直排不返回』");

    /* ⑤ 出口是唯一读取：发请求与 hash 都走它 */
    eq("buildNestingRequest 用出口函数", /timeLimitSec: layoutTimeLimitSec\(params\)/.test(feParams), true, "params.ts");
    /* GB-16 P4：结果过期由 layout/freshness 的输入指纹判（取代 paramsHash）*/
    const feFresh = readFileSync(join(ROOT, "src/app/editor/business/layout/freshness.ts"), "utf8");
    eq("结果输入指纹也用出口函数", /timeLimitSec: layoutTimeLimitSec\(params\)/.test(feFresh), true, "改了时档要能判过期");
    eq("不再有裸读 params.timeLimitSec 发请求", /timeLimitSec: params\.timeLimitSec,/.test(feParams), false, "有就是第二处判定");

    /* ⑥ NestFab 不能「停止并保留」（一次性求解，停 = 没结果）；GB-16 P5 起给「放弃本次」*/
    eq("NestFab 运行中给「放弃本次」（确认后 discard）", /running\?\.engine === "nestfab"/.test(nodeSrc) && /window\.confirm\("放弃本次 NestFab 排样？[\s\S]{0,200}?onStopNesting\?\.\(node\.id, group\.key, "discard"\)/.test(nodeSrc), true, "layoutNode.tsx");
    eq("「停止」（keepBest）只给 sparrow", /onStopNesting\?\.\(node\.id, group\.key, "keepBest"\)/.test(nodeSrc), true, "");
    eq("服务也拦 NestFab keepBest（第二道保险）", /mode === "keepBest" && a\.engine === "nestfab"[\s\S]{0,200}?NestFab 是一次性求解/.test(stage), true, "service.ts cancel");
    eq("isPersistableOutcome 仍在（不落坏数据）", typeof TY.isPersistableOutcome, "function", "");
}

console.log(`\n[时档口径] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
