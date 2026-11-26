/**
 * assert-pen-land.mjs —— L3 落库判定断言
 *
 * ① 平滑标记：草稿点按几何判（两柄反向等长 → true）；带显式 smooth 的点以它为准（GB-15）
 * ② 自动闭合对勾
 * （局部坐标快照 buildBrushSnapshot / patchPathSnapshot 及其断言已随 GB-15 删除）
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/land.ts");
const OUT = join(HERE, "_pen-land.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const L = await import(pathToFileURL(OUT).href);
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);

const results = [];
let group = "";
const setGroup = (g) => { group = g; };
const eq = (actual, expected, label, src = "") => {
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ group, label, pass, actual, expected, src });
};
const near = (actual, expected, label, tol = 1e-6, src = "") => {
    const pass = typeof actual === "number" && Math.abs(actual - expected) <= tol;
    results.push({ group, label, pass, actual, expected: `${expected} ±${tol}`, src });
};
const ok = (cond, label, src = "") => {
    results.push({ group, label, pass: !!cond, actual: cond, expected: true, src });
};

/* ══════════════ 二、平滑标记初值（5 条）══════════════ */
setGroup("二、平滑标记初值");
{
    /* 两柄反向等长 → 平滑 */
    const smooth = [{ x: 0, y: 0, cpIn: { x: -10, y: 0 }, cpOut: { x: 10, y: 0 } }];
    eq(L.initialSmoothFlags(smooth), [true], "★两柄反向等长 → 平滑", "L211339");

    /* 两柄同向 → 尖角 */
    const corner = [{ x: 0, y: 0, cpIn: { x: 10, y: 0 }, cpOut: { x: 10, y: 0 } }];
    eq(L.initialSmoothFlags(corner), [false], "两柄同向 → 尖角", "L211339");

    /* 只有一侧柄 → 尖角 */
    eq(L.initialSmoothFlags([{ x: 0, y: 0, cpOut: { x: 10, y: 0 } }]), [false], "只有一侧柄 → 尖角", "L211339");
    eq(L.initialSmoothFlags([{ x: 0, y: 0 }]), [false], "无柄 → 尖角", "L211339");

    /* 反向但长度差很多（和向量 > 0.5）→ 尖角 */
    const uneven = [{ x: 0, y: 0, cpIn: { x: -2, y: 0 }, cpOut: { x: 10, y: 0 } }];
    eq(L.initialSmoothFlags(uneven), [false], "★反向但长度差大 → 尖角（和向量不接近零）", "L211339");

    /* GB-15：编辑已有轮廓时锚点带显式 smooth（来自 point.type）→ 以它为准，不按几何重判 */
    eq(L.initialSmoothFlags([{ ...uneven[0], smooth: true }]), [true], "★显式 smooth=true（共线不等长）→ 平滑，不被几何判成尖角", "GB-15");
    eq(L.initialSmoothFlags([{ ...smooth[0], smooth: false }]), [false], "★显式 smooth=false（对称柄）→ 尖角，保留数据里的类型", "GB-15");
    eq(L.initialSmoothFlags([{ x: 0, y: 0, cpOut: { x: 10, y: 0 }, smooth: true }]), [true], "显式 smooth 的端点（单侧柄）→ 原样写回平滑", "GB-15");
}

/* ══════════════ 七、自动闭合对勾（4 条）══════════════ */
setGroup("七、自动闭合对勾");
/* ★这个开关源码没有（三个反编译文件搜 自动闭合/闭合/autoClose 零命中），
   是按用户 2026-11-13 要求新增的。判定逻辑简单，但必须钉住：
   否则"勾了不闭合"或"没勾却闭合"这类错只能靠肉眼发现。 */
eq(L.shouldCloseOnFinish(true, 3), true, "★对勾开 + 3 点 → 结束时应闭合", "新增规则");
eq(L.shouldCloseOnFinish(true, 1), false, "对勾开但只有 1 点 → 不闭合（连线段都没有）", "边界");
eq(L.shouldCloseOnFinish(false, 5), false, "★对勾关 + 5 点 → 结束时应为开放路径", "新增规则");
eq(L.shouldCloseOnFinish(true, 2), true, "对勾开 + 2 点 → 闭合（会得到 3 条命令：move+line+闭合线）", "边界");

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) { console.log(`\n── ${r.group} ──`); last = r.group; }
    const mark = r.pass ? "✅" : "❌";
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${mark} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(`\n[钢笔·落库] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
