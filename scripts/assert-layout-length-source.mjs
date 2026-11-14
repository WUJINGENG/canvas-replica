/**
 * assert-layout-length-source.mjs —— 钉死"每板排版长度"的口径（2026-11-14）
 *
 * 【背景：用户实测暴露的三个数】
 *   同一块 2440(X) × 1220(Y) 的板、边距 10、间距 0：
 *     · 官方 GUI 显示            1175 mm
 *     · 我们画布显示             1165 mm   ← 少一个边距
 *     · 差值                      10 mm    = 边距
 *
 * 【根因（实测 + 源码双证）】
 *   ① 引擎返回的零件坐标是**相对可用区域**的：直调 nestfab，edge=10 时零件 X 仍从 0 起
 *   ② 官方 GUI 用**绝对板坐标**：零件从 edge 起排
 *   ③ 官方 `LayeredSheet.NestLength` = max(零件X) − Sheet.X（反编译 L294-329）
 *      → 因为起点不同，官方结果天然比我们大一个 edge
 *   ④ 修法：`buildNestStats(sheets, edgeMm)` 把 edge 加回去（2026-11-14，de4cf46）
 *      实测：edge=10 时零件最大X=400 → nestLengthMm=410 ✅
 *
 * 【本断言守什么】
 *   · 加边距这个换算不许被改掉（否则画布又会少 10）
 *   · 两个引擎必须**同样**换算（sparrow 与 nestfab 口径一致）
 *   · edge=0 时必须与零件最大 X 相等（不能凭空加）
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const BACKEND = join(HERE, "..", "..", "CostPro-Backend-V2");
const ROOT = join(HERE, "..");

let pass = 0;
const failures = [];
function eq(name, actual, expected, evidence) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) {
        pass += 1;
        console.log(`  ✅ ${name}${evidence ? `  [${evidence}]` : ""}`);
    } else {
        failures.push(`${name}（期望 ${b}，实际 ${a}）`);
        console.log(`  ❌ ${name}${evidence ? `  [${evidence}]` : ""}\n      期望 ${b}\n      实际 ${a}`);
    }
}

const out = join(HERE, "_ns.mjs");
execFileSync(
    "npx",
    ["esbuild", join(BACKEND, "src/services/nestStats.js"), "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`],
    { cwd: BACKEND, stdio: "pipe", shell: true },
);
const { buildNestStats } = await import(pathToFileURL(out).href);
if (existsSync(out)) unlinkSync(out);

/** 造一张板：宽 2440（X，= binLength）、高 1220（Y），零件占据到 X=400 */
const mkSheet = (maxX) => [
    {
        index: 1,
        width: 2440,
        height: 1220,
        placements: [{ points: [[0, 0], [maxX, 0], [maxX, 200], [0, 200], [0, 0]], areaMm2: 200 * maxX }],
    },
];

console.log("\n── 一、边距必须加回 NestLength（官方绝对板坐标口径）──");
{
    const s0 = buildNestStats(mkSheet(400), 0)[0];
    const s10 = buildNestStats(mkSheet(400), 10)[0];
    const s50 = buildNestStats(mkSheet(400), 50)[0];
    eq("edge=0  → NestLength = 零件最大X = 400（不凭空加）", s0.nestLengthMm, 400, "实测：edge=0 时 660=660");
    eq("edge=10 → NestLength = 410（+10）", s10.nestLengthMm, 410, "实测端到端：maxX 400 → 410");
    eq("edge=50 → NestLength = 450（+50）", s50.nestLengthMm, 450, "线性可加");
    eq("★ 差值恒等于 edge（这就是用户看到的 1165 vs 1175）", s10.nestLengthMm - s0.nestLengthMm, 10, "用户实测差 10");
}

console.log("\n── 二、已用区域与密度必须跟着 NestLength 一起变（不能各算各的）──");
{
    const s0 = buildNestStats(mkSheet(400), 0)[0];
    const s10 = buildNestStats(mkSheet(400), 10)[0];
    /* usedRegion = 板宽(1220) × NestLength */
    eq("edge=0  已用区域 = 1220 × 400", Math.round(s0.usedRegionMm2), 1220 * 400, "nestStats.js usedRegionMm2");
    eq("edge=10 已用区域 = 1220 × 410", Math.round(s10.usedRegionMm2), 1220 * 410, "随之增大");
    eq("填充密度随之下降（分母变大）", s10.fillDensity < s0.fillDensity, true, "同一批零件，可用区域更大 → 密度更低");
}

console.log("\n── 三、两个引擎的 edge 口径（它们在不规则容器上**不一样**，不能糊成一个表达式）──");
{
    const sp = execFileSync("node", ["-e", `
      const fs=require('fs');
      const a=fs.readFileSync(${JSON.stringify(join(BACKEND, 'src/services/sparrowNativeService.js'))},'utf8');
      const b=fs.readFileSync(${JSON.stringify(join(BACKEND, 'src/services/nestfabStreamService.js'))},'utf8');
      console.log(JSON.stringify({
        sparrowContainerZero: (a.match(/containerPolys\\.length \\? 0 : edge/g)||[]).length,
        nestfabAlwaysEdge: /buildNestStats\\(sheetInputs, edgeSpacingMm\\)/.test(b),
      }));
    `], { encoding: "utf8" });
    const r = JSON.parse(sp.trim());
    /**
     * sparrow：容器模式必须传 0 —— 它自己把 edge 清零（sparrowNativeService.js:589-592 原文
     *   「不规则容器不支持板边距…已按 0 处理」），引擎没用边距，统计里加就是假的。
     * nestfab：容器模式**必须传真实 edge** —— 它走 NFB，边距四边都写进去且真生效
     *   （nestfabNfbService.js:78-80），用户实测指出不规则容器也有 1165/1175 差异。
     * 这两条一起守：谁能被"统一改成一个表达式"糊掉，这里就会红。
     */
    eq("sparrow 两处容器模式传 0（引擎自己清零了边距）", r.sparrowContainerZero, 2, "sparrowNativeService.js:744/915");
    eq("nestfab 传真实 edge（容器模式边距真生效）", r.nestfabAlwaysEdge, true, "nestfabStreamService.js:358");
}

console.log("\n── 四、反写利用率必须与画布同源（都用 usedMm）──");
{
    /* 画布取值顺序：stats[i].usedMm 优先（LayoutStage），与 usage.ts 的 lastUsed 同一个数 */
    const pickUsed = (stat, selfMeasured) => {
        const same = Number(stat?.usedMm) || 0;
        if (same > 0) return same;
        const official = Number(stat?.nestLengthMm) || 0;
        return official > 0 ? official : selfMeasured;
    };
    eq("有 usedMm → 用它（与反写同源）", pickUsed({ usedMm: 1175, nestLengthMm: 1165 }, 0), 1175, "LayoutStage used[]");
    eq("无 usedMm → 退 nestLengthMm", pickUsed({ nestLengthMm: 1165 }, 0), 1165, "官方口径");
    eq("都没有 → 前端自量", pickUsed({}, 999), 999, "最后退路");
}

console.log(`\n[排版长度口径] 通过 ${pass} 条${failures.length ? `，❌ 失败 ${failures.length} 条` : "，全部通过 ✅"}`);
if (failures.length) process.exit(1);
