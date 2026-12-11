/**
 * assert-transform-chain.mjs —— 变换操作链断言（2026-12-10）
 *
 * 【验的是什么】
 *   ① 用户描述的真实工作流：删规格 → 某规格×2 → 加减尺寸 → 改单价 → 改利用率
 *      按添加顺序执行后，**明细行**与**抬头（规格/尺寸）**都跟着变、且互相一致
 *   ② 按单个规格加减尺寸（旧 UI 漏传 spec 的缺陷）
 *   ③ 删除中间某条操作后结果重算正确（列表里删一条 = 后续序号前移，顺序不变）
 *
 * 纯函数层断言，不需要点界面。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT = join(HERE, "_tm.mjs");

execFileSync(
    "npx",
    ["esbuild", join(ROOT, "src/app/editor/business/transform/transformModel.ts"), "--bundle",
        "--platform=node", "--format=esm", "--external:react", "--external:react-dom",
        "--loader:.css=empty", `--outfile=${OUT}`],
    { cwd: ROOT, stdio: "pipe", shell: true },
);
const { applyTransforms, applyReviewTransforms } = await import(pathToFileURL(OUT).href);
if (existsSync(OUT)) unlinkSync(OUT);

let pass = 0;
let fail = 0;
const ok = (name, cond, extra) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${name}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (name, actual, expected) => ok(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });

/*
 * 12 列（reviewRows.ts 的 REVIEW_COLUMNS，老项目口径）：
 *   0类别 1名称 2子部件 3尺寸 4数量 5包板 6等份 7备注 8利用率 9单价 10拆分 11工艺
 */
const HEAD = new Array(12).fill("");
const row = (split, len, price, util, part = "大身") =>
    /* 第 5 列「包板」必须有数值且 ≠ G —— adjustSize 只处理这类行（transformModel.ts:198）*/
    ["皮革", "PU", part, String(len), "1", String(len), "", "", String(util), String(price), split, ""];

const base = () => [
    HEAD,
    row("左单", 315, 30, 0.85),
    row("右单", 315, 30, 0.85),
    row("中间", 200, 20, 0.8),
];
const review = { productSpec: "左单+右单+中间", productSize: "715*104*87" };

const sizeOf = (data, i) => Number(String(data[i]?.[3] ?? ""));

console.log("═══ 一、按单个规格加减尺寸（旧 UI 漏传 spec 的缺陷）═══");
{
    const ops = [{ type: "adjustSize", delta: 5, spec: "左单" }];
    const out = applyTransforms(base(), ops);
    eq("只动「左单」那一行（315 → 320）", sizeOf(out, 1), 320);
    eq("「右单」不动", sizeOf(out, 2), 315);
    eq("「中间」不动", sizeOf(out, 3), 200);

    /* 抬头：指定规格 → 只加 1 份 */
    const r = applyReviewTransforms(review, ops);
    eq("抬头尺寸只加一份（715 → 720）", r.productSize, "720*104*87");
}
{
    /* 不传 spec → 全部规格各加一份 */
    const r = applyReviewTransforms(review, [{ type: "adjustSize", delta: 5 }]);
    eq("不指定规格 → 加 3 份（715 → 730）", r.productSize, "730*104*87");
}

console.log("═══ 二、用户真实工作流：五步顺序执行 ═══");
{
    const ops = [
        { type: "deleteSpec", spec: "中间", segmentLength: 200 },
        { type: "multiplySpec", spec: "右单", factor: 2, overrideSpecs: ["右单2"], segmentLength: 315 },
        { type: "adjustSize", delta: 5 },
        { type: "setPrice", category: "皮革", price: 45 },
        { type: "setUtil", category: "皮革", util: 0.9 },
    ];
    const out = applyTransforms(base(), ops);
    const r = applyReviewTransforms(review, ops);

    eq("明细只剩 2 行（中间被删）", out.length - 1, 2);
    ok("规格里没有「中间」", out.slice(1).every((x) => String(x[10]) !== "中间"));
    ok("出现了「右单2」", out.slice(1).some((x) => String(x[10]) === "右单2"));
    ok("单价全部改成 45", out.slice(1).every((x) => String(x[9]) === "45"));
    ok("利用率全部改成 0.9", out.slice(1).every((x) => String(x[8]) === "0.9"));
    ok("尺寸按每步加过一次（315 → 320）", out.slice(1).every((x) => Number(String(x[3])) === 320), {
        got: out.slice(1).map((x) => x[3]),
    });

    eq("抬头规格 = 左单+右单2", r.productSpec, "左单+右单2");
    /* 尺寸：715（原） −200（删中间） +315（右单×2 新增一段） +5×2（两步后剩 2 个规格，加 5 各一份）= 840 */
    eq("抬头尺寸随之联动", r.productSize, "840*104*87");
}

console.log("═══ 三、顺序真的影响结果（列表序号＝执行顺序）═══");
{
    /* 先删再乘：中间没了，右单×2 */
    const a = applyReviewTransforms(review, [
        { type: "deleteSpec", spec: "中间", segmentLength: 200 },
        { type: "multiplySpec", spec: "右单", factor: 2, overrideSpecs: ["右单2"], segmentLength: 315 },
    ]);
    /* 先乘再删：乘的时候规格数不同，但本例两者互不影响文本；用尺寸判断顺序敏感性 */
    const b = applyReviewTransforms(review, [
        { type: "adjustSize", delta: 10, spec: "左单" },
        { type: "deleteSpec", spec: "左单", segmentLength: 315 },
    ]);
    const c = applyReviewTransforms(review, [
        { type: "deleteSpec", spec: "左单", segmentLength: 315 },
        { type: "adjustSize", delta: 10, spec: "左单" },
    ]);
    eq("先乘后删：规格 = 左单+右单2", a.productSpec, "左单+右单2");
    /* 尺寸差 10 证明顺序有效（先加后删仍加了那一份；先删后加则那一份不再存在）*/
    /*
     * 为什么换成这组：
     *   · 删规格 + 加减尺寸 → 尺寸不变、规格文本也不受尺寸影响（两者互不干扰）
     *   · 真正对顺序敏感的是「×N 之后再加尺寸」：
     *       先 ×2 再加 → 抬头按 3 个规格各加一份
     *       先加尺寸再 ×2 → 按 2 个规格各加一份（×2 新增的那份没加过）
     *     这条直接验证「列表序号＝执行顺序」是真在生效。
     */
    const mulFirst = applyReviewTransforms(review, [
        { type: "multiplySpec", spec: "右单", factor: 2, overrideSpecs: ["右单2", "右单3"], segmentLength: 315 },
        { type: "adjustSize", delta: 10 },
    ]);
    const sizeFirst = applyReviewTransforms(review, [
        { type: "adjustSize", delta: 10 },
        { type: "multiplySpec", spec: "右单", factor: 2, overrideSpecs: ["右单2", "右单3"], segmentLength: 315 },
    ]);
    ok("×N 在前 vs 尺寸在前 → 结果不同（顺序有效）", mulFirst.productSize !== sizeFirst.productSize, {
        mulFirst: mulFirst.productSize,
        sizeFirst: sizeFirst.productSize,
    });
}

console.log("═══ 四、删掉中间一条后重算（列表删行）═══");
{
    const full = [
        { type: "deleteSpec", spec: "中间", segmentLength: 200 },
        { type: "multiplySpec", spec: "右单", factor: 2, overrideSpecs: ["右单2"], segmentLength: 315 },
        { type: "adjustSize", delta: 5 },
    ];
    /* 删掉第 2 条（×2），剩下两条 */
    const without = [full[0], full[2]];
    const r1 = applyReviewTransforms(review, full);
    const r2 = applyReviewTransforms(review, without);
    ok("少一条后规格不同", r1.productSpec !== r2.productSpec, { full: r1.productSpec, without: r2.productSpec });
    ok("少一条后尺寸不同", r1.productSize !== r2.productSize, { full: r1.productSize, without: r2.productSize });
    eq("删×2 后规格为 左单+右单（中间已在第 1 步删除）", r2.productSpec, "左单+右单");
}

console.log("═══ 五、空操作不改变结果（防止空点）═══");
{
    const r0 = applyReviewTransforms(review, []);
    eq("空 ops → 规格不变", r0.productSpec, review.productSpec);
    eq("空 ops → 尺寸不变", r0.productSize, review.productSize);
}

console.log("");
console.log(`  ${pass} 通过 / ${pass + fail} 断言`);
if (fail) {
    console.log(`  ❌ ${fail} 条失败`);
    process.exit(1);
}
