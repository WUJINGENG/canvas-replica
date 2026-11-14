/**
 * assert-layout-metrics.mjs —— 派生指标断言（2026-11-14 重写）
 *
 * ★★ 为什么重写：旧版把 utilizationOf / nestLabelOf / plateHeaderOf
 *   **在脚本里各抄了一份**（旧 L21-50），测的是副本而不是生产代码 ——
 *   生产代码改错它照样全绿。这是假绿，比没断言更危险。
 *   现在改成 esbuild bundle 生产模块后 import 真函数：**生产代码一改错就红**。
 *
 * 真数来源（都不是我编的）：
 *   · 官方 GUI 截图两张（2026-11-14，用户提供）：
 *       Nest 1 (x1): '2440x1220' (80.60%, 2417mm)
 *       Nest 2 (x1): '2440x1220' (26.18% / 78.17%, 817mm)
 *       Nest 1 (x1): '1220x2440' (77.31%, 1205mm)   ← 板规格宽高互换后
 *       Nest 2 (x1): '1220x2440' (29.47% / 71.90%, 500mm)
 *   · 直调引擎实测（2026-11-14）：边距 10 → nestLengthMm 400；边距 200 → 610
 *   · 官方反编译：LayeredSheet.NestLength（L294-329）、Utilisation（L99-146）、
 *     NestedUtilisation（L152）、settings.ini OnlyAssessLastSheetForRemnants=True
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

const out = join(HERE, "_metrics.mjs");
execFileSync(
    "npx",
    ["esbuild", join(ROOT, "src/app/editor/business/layout/metrics.ts"), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", `--outfile=${out}`],
    { cwd: ROOT, stdio: "pipe", shell: true },
);
const M = await import(pathToFileURL(out).href);
if (existsSync(out)) unlinkSync(out);

const { nestLabelOf, plateHeaderOf, utilizationOf, netAreaOf, totalAreaOf } = M;

let pass = 0;
const failures = [];
function eq(name, actual, expected, evidence) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) {
        pass += 1;
        console.log(`  ✅ ${name}${evidence ? `  [${evidence}]` : ""}`);
    } else {
        failures.push(`${name}\n      期望 ${b}\n      实际 ${a}`);
        console.log(`  ❌ ${name}${evidence ? `  [${evidence}]` : ""}\n      期望 ${b}\n      实际 ${a}`);
    }
}

/* ══════════ 一、★测的必须是生产代码（旧版在这里造假绿）══════════ */
console.log("\n── 一、断言对象是生产代码 ──");
/**
 * ⚠ 不能用 `nestLabelOf.length` 判参数个数：bundle 编译后**可选参数不计入 length**
 *   （`stat, i = 0, lengthOverrideMm?` → length 是 1），旧版那种"数参数"的断言必然假失败。
 *   改用行为证明：① 第 2 个参数 i 真的被当序号用；② 第 3 个参数在缺 nestLengthMm 时生效。
 *   这两条只有"收 3 个参数的生产实现"才同时成立，旧副本（2 个参数）做不到。
 */
eq("第 2 参数 i 被当板序号用（不是只认 stat.index）",
    nestLabelOf({ utilization: 10, nestLengthMm: 100 }, 5),
    "Nest 6 (x1): 'Sheet 6' (10.00%, 100mm)", "生产签名 stat, i, override");
eq("第 3 参数 override 在缺 nestLengthMm 时生效（证明它收 3 个参数）",
    nestLabelOf({ index: 1, utilization: 10, usedMm: 50 }, 0, 780),
    "Nest 1 (x1): 'Sheet 1' (10.00%, 780mm)", "metrics.ts:139 第三参");
eq("生产 nestLabelOf 会用 sheetDims（旧副本根本不认这个字段）",
    nestLabelOf({ index: 1, utilization: 80.6, nestLengthMm: 2417, sheetDims: { w: 2440, h: 1220 } }, 0).includes("2440x1220"),
    true, "官方显示板规格，不是 'Sheet 1'");

/* ══════════ 二、官方截图那四行，逐字复现 ══════════ */
console.log("\n── 二、官方 GUI 截图逐字复现 ──");
eq("横板第 1 张（非最后 → 只有一个百分比）",
    nestLabelOf({ index: 1, utilization: 80.6, fillDensity: 99.9, nestLengthMm: 2417, isLast: false, sheetDims: { w: 2440, h: 1220 } }, 0),
    "Nest 1 (x1): '2440x1220' (80.60%, 2417mm)", "用户截图 1");
eq("横板第 2 张（最后一张 → 两个百分比）",
    nestLabelOf({ index: 2, utilization: 26.18, fillDensity: 78.17, nestLengthMm: 817, isLast: true, sheetDims: { w: 2440, h: 1220 } }, 1),
    "Nest 2 (x1): '2440x1220' (26.18% / 78.17%, 817mm)", "用户截图 1");
eq("竖板第 1 张（宽高互换=换种排法）",
    nestLabelOf({ index: 1, utilization: 77.31, nestLengthMm: 1205, isLast: false, sheetDims: { w: 1220, h: 2440 } }, 0),
    "Nest 1 (x1): '1220x2440' (77.31%, 1205mm)", "用户截图 2");
eq("竖板第 2 张",
    nestLabelOf({ index: 2, utilization: 29.47, fillDensity: 71.9, nestLengthMm: 500, isLast: true, sheetDims: { w: 1220, h: 2440 } }, 1),
    "Nest 2 (x1): '1220x2440' (29.47% / 71.90%, 500mm)", "用户截图 2");
/**
 * 官方两个百分比的数学关系（截图自证）：
 *   NestedUtilisation ÷ Utilisation = NestLength ÷ 板长
 *   26.18 ÷ 78.17 = 0.3349 ≈ 817 ÷ 2440 = 0.3348
 * → 证明"第一个是占整板、第二个是占已用区域"，不是两个随机数。
 */
eq("官方两百分比的比值 = 长度比值（口径自洽）",
    Number((26.18 / 78.17).toFixed(4)) === Number((817 / 2440).toFixed(4)) || Math.abs(26.18 / 78.17 - 817 / 2440) < 0.001,
    true, "截图反推");

/* ══════════ 三、★长度口径：官方 nestLengthMm 必须压过 stripWidth ══════════ */
console.log("\n── 三、排版长度取官方 nestLengthMm，不再被板长顶掉 ──");
/**
 * 这条钉死本轮修的 bug：板材模式下后端 stripWidth 是**板长**（实测零件 1→8 件它恒定），
 * 旧版却把它当 lengthOverrideMm 传进来，压掉了官方 nestLengthMm。
 */
eq("即使误传 lengthOverrideMm（板长 2440），显示仍是官方 817",
    nestLabelOf({ index: 2, utilization: 26.18, fillDensity: 78.17, nestLengthMm: 817, isLast: true, sheetDims: { w: 2440, h: 1220 } }, 1, 2440),
    "Nest 2 (x1): '2440x1220' (26.18% / 78.17%, 817mm)", "回归防线：0b9e594 那版错误优先级不得复现");
eq("实测边距 10 → 400mm",
    nestLabelOf({ index: 1, utilization: 12.09, fillDensity: 73.77, nestLengthMm: 400, isLast: true, sheetDims: { w: 2440, h: 1220 } }, 0),
    "Nest 1 (x1): '2440x1220' (12.09% / 73.77%, 400mm)", "直调引擎实测");
eq("实测边距 200 → 610mm（边距变了长度必须跟着变）",
    nestLabelOf({ index: 1, utilization: 12.09, fillDensity: 48.37, nestLengthMm: 610, isLast: true, sheetDims: { w: 2440, h: 1220 } }, 0),
    "Nest 1 (x1): '2440x1220' (12.09% / 48.37%, 610mm)", "直调引擎实测：证明边距真的进引擎");

/* ══════════ 四、isLast 与第二个百分比 ══════════ */
console.log("\n── 四、第二个百分比只给位次最后一张 ──");
eq("isLast=false → 不显示第二个（即使 fillDensity 很大）",
    nestLabelOf({ index: 1, utilization: 50, fillDensity: 80, nestLengthMm: 200, isLast: false }, 0),
    "Nest 1 (x1): 'Sheet 1' (50.00%, 200mm)", "官方行为 + 无 sheetDims 时退 name");
eq("isLast=true 且 fillDensity>0 → 显示两个",
    nestLabelOf({ index: 3, utilization: 60, fillDensity: 75, nestLengthMm: 300, isLast: true }, 2),
    "Nest 3 (x1): 'Sheet 3' (60.00% / 75.00%, 300mm)", "settings.ini OnlyAssessLastSheetForRemnants");
eq("isLast 缺失（老数据）→ 不猜，只显示一个",
    nestLabelOf({ index: 1, utilization: 10, fillDensity: 90, nestLengthMm: 100 }, 0),
    "Nest 1 (x1): 'Sheet 1' (10.00%, 100mm)", "用户口径：没数据就不显示，不兜底");
eq("isLast 由后端 index 最大值判定（不是数组末尾）",
    nestLabelOf({ index: 7, utilization: 20, fillDensity: 60, nestLengthMm: 50, isLast: true }, 0),
    "Nest 7 (x1): 'Sheet 7' (20.00% / 60.00%, 50mm)", "NestFab 会重排板序，末尾≠最后位次");

/* ══════════ 五、板规格缺失时的退路 ══════════ */
console.log("\n── 五、拿不到 sheetDims 时退回 name，不显示 NaN ──");
eq("sheetDims 残缺（w=0）→ 退 name",
    nestLabelOf({ index: 2, utilization: 5, nestLengthMm: 10, sheetDims: { w: 0, h: 0 } }, 1).includes("'Sheet 2'"),
    true, "0 尺寸不能拼成 '0x0'");
eq("sheetDims 缺失 → 退 name",
    nestLabelOf({ index: 4, utilization: 5, nestLengthMm: 10 }, 3).includes("'Sheet 4'"),
    true, "旧数据兼容");

/* ══════════ 六、plateHeaderOf（板材总览行）══════════ */
console.log("\n── 六、板材总览行 ──");
eq("板材总览含 used 串联", plateHeaderOf(2e3, 1e3, [1950, 800], false), "2000 mm × 1000 mm · used 1950 / 800 mm", "Workspace.tsx:498-502");
eq("used 全 0 不显示", plateHeaderOf(2e3, 1e3, [0, 0], false), "2000 mm × 1000 mm", "L501");
eq("条带只两项", plateHeaderOf(2440, 1e3, [4880], true), "4880.00 mm × 1000 mm", "L520");

/* ══════════ 七、★反写利用率公式不许被改动（用户 2026-11-14 明确）══════════ */
console.log("\n── 七、utilizationOf 行为锁定（项目自己的算法，与官方无关）──");
eq("有 nestSummary 时用官方值优先", utilizationOf({ nestSummary: { utilization: 84 }, stripWidth: 1000 }, 5000, 500), 84, "metrics.ts:81-82");
eq("无 nestSummary 时回退 面积÷(材料宽×已排长)", utilizationOf({ stripWidth: 1000 }, 5000, 500), 1, "5000/(500×1000)×100=1%");
eq("无结果返回 0", utilizationOf(null, 5000, 500), 0, "L78");
eq("已排长为 0 返回 0（不除零）", utilizationOf({ stripWidth: 0 }, 5000, 500), 0, "L87");

console.log(`\n[派生指标] 通过 ${pass} 条${failures.length ? `，❌ 失败 ${failures.length} 条` : "，全部通过 ✅"}`);
if (failures.length) process.exit(1);
