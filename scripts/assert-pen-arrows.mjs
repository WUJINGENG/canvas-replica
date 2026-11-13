/**
 * assert-pen-arrows.mjs —— 方向箭头断言（14 条）
 *
 * 背景（用户 2026-11-13 反馈）："我们路径中间箭头与锚点重合了，研森的是在路径中间的"
 *   → 第一版把箭头画在**端点**上，与锚点圆圈重叠。
 *   → 读源码 board.js L94346-94382 后确认：箭头沿线段离端点 `120*H` 处，
 *     最多到线段中点；位置按**三次贝塞尔**取样、方向取**切向量**。
 *
 * 这份断言就是要钉住"不在端点、在中途"，以及"曲线取样而非直线插值"。
 * 期望值是按源码公式手算出来的**字面量**（不是用被测代码自己算自己），
 * 所以实现若漂移会立刻失败。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/arrows.ts");
const OUT = join(HERE, "_pen-arrows.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const A = await import(pathToFileURL(OUT).href);
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);

const results = [];
let group = "";
const setGroup = (g) => {
    group = g;
};
const eq = (a, b, label, src = "") =>
    results.push({ group, label, pass: JSON.stringify(a) === JSON.stringify(b), actual: a, expected: b, src });
const ok = (cond, label, src = "") => results.push({ group, label, pass: !!cond, src });
const near = (a, b, tol, label, src = "") =>
    results.push({ group, label, pass: Math.abs(a - b) <= tol, actual: a, expected: b, src });

/** 从箭头 path 里取"底边中点"＝采样点（tip 在采样点前方，不能直接当位置用）
 *  形状：M tipX tipY L b1x b1y L b2x b2y Z */
function baseMidOf(d) {
    const m = /^M ([-\d.]+) ([-\d.]+) L ([-\d.]+) ([-\d.]+) L ([-\d.]+) ([-\d.]+) Z$/.exec(d);
    if (!m) return null;
    const b1x = Number(m[3]);
    const b1y = Number(m[4]);
    const b2x = Number(m[5]);
    const b2y = Number(m[6]);
    return { x: (b1x + b2x) / 2, y: (b1y + b2y) / 2, tipX: Number(m[1]), tipY: Number(m[2]) };
}

/* ══════════════ 一、位置：不在端点上（5 条）══════════════ */
setGroup("一、位置（★不在端点）");
{
    /* 长线段 (0,0)→(1000,0)，H=1，无控制柄。
     *
     * ★这里必须先讲清一个源码特性（我第一版断言就栽在这）：
     *   源码把 `Et = 120*H` 当作预算，但它算出的是**贝塞尔参数 t**，不是弧长。
     *   无控制柄时三次贝塞尔退化为 P1=P0、P2=P3，参数化不是等距的（像 smoothstep）：
     *     Pt = min(0.5*Et/Rt, 0.5)，Rt = 弦长/2 = 500 → Pt = 0.12
     *     x = 3(1-t)t²·1000 + t³·1000 = 3·0.88·0.0144·1000 + 0.001728·1000
     *       = 38.02 + 1.73 = 39.70     ← 几何上只有 4%，不是 12%
     *   另一端 pe = 1-0.12 = 0.88 → x = 960.26（距末点同样是 39.7）
     * 这就是研森的实际行为（典型短线段会落在 30~50% 处，看起来就是"中间"；
     * 只有很长的直段会贴着两端）。我们照源码，不自己改成"弧长 120"。 */
    const arrows = A.directionArrowPaths(
        [
            { x: 0, y: 0 },
            { x: 1000, y: 0 },
        ],
        false,
        1,
    );
    eq(arrows.length, 2, "开放两段路径 → 2 个箭头（首段 + 末段）", "L94363/L94377");
    const a0 = baseMidOf(arrows[0]);
    const a1 = baseMidOf(arrows[1]);
    ok(a0 !== null && a1 !== null, "箭头 path 格式可解析（M tip L b1 L b2 Z）", "zb L93874");
    near(a0.x, 39.7, 0.05, "首段箭头位置 = 源码参数公式结果 39.7（不是端点 0）", "L94365-94368");
    near(a1.x, 960.26, 0.05, "末段箭头位置 = 960.26（距末点 39.7，不是端点）", "L94377-94380");
    /* ★这才是用户真正的诉求：箭头与锚点圆圈**不能重合**。
       锚点圆半径 5*H、命中区 9*H，所以离端点至少要明显大于 9。 */
    ok(
        Math.min(a0.x, 1000 - a1.x) > 20,
        "★箭头离端点足够远（>20），不会与锚点圆圈重合 —— 用户反馈的那条",
        "用户 2026-11-13",
    );
}

/* ══════════════ 二、短线段：最多到中点（2 条）══════════════ */
setGroup("二、短线段（≤半弦则取中点）");
{
    const arrows = A.directionArrowPaths(
        [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
        ],
        false,
        1,
    );
    const a0 = baseMidOf(arrows[0]);
    const a1 = baseMidOf(arrows[1]);
    near(a0.x, 50, 0.02, "★弦长 100 < 240 → 箭头在 50（中点），不会超出线段", "Math.min(...,0.5)");
    near(a1.x, 50, 0.02, "★另一端同理落在中点（两个箭头重合于中点，源码就这样）", "Math.max(...,0.5)");
}

/* ══════════════ 三、闭合路径：第二个箭头在闭合段（2 条）══════════════ */
setGroup("三、闭合路径");
{
    /* 三角形 (0,0)→(600,0)→(600,600) 闭合：第二个箭头应在「末点(600,600)→首点(0,0)」那段上 */
    const pts = [
        { x: 0, y: 0 },
        { x: 600, y: 0 },
        { x: 600, y: 600 },
    ];
    const arrows = A.directionArrowPaths(pts, true, 1);
    eq(arrows.length, 2, "闭合且 ≥3 点 → 2 个箭头", "L94369");
    const a1 = baseMidOf(arrows[1]);
    /* 闭合段 (600,600)→(0,0)，弦长 848.53，半弦 424.26
       bn = min(60/424.26, 0.5) = 0.1414
       退化三次在 t=0.1414 处的进度 s = 3(1-t)t² + t³ = 0.0543
       → 位置 = 末点 + (首点-末点)·s = 600 - 600·0.0543 = 567.4
       （与首段那 39.7 同一来源：源码算的是参数，不是弧长）*/
    near(a1.x, 567.4, 0.05, "★闭合时第二个箭头在「末点→首点」段上（源码参数公式值 567.4）", "L94370-94374");
    near(a1.y, 567.4, 0.05, "★同上 y 坐标", "L94370-94374");
}

/* ══════════════ 四、曲线取样（不是直线插值）（3 条）══════════════ */
setGroup("四、曲线取样（★不是直线）");
{
    /* 一条明显弯曲的线：起点 (0,0) 出柄向上 (0,-400)，终点 (1000,0) 入柄向下 (0,400)
       曲线会向上鼓。若按直线插值，y 恒为 0；按贝塞尔取样，y 明显 < 0。 */
    const pts = [
        { x: 0, y: 0, cpOut: { x: 0, y: -400 } },
        { x: 1000, y: 0, cpIn: { x: 0, y: 400 } },
    ];
    const arrows = A.directionArrowPaths(pts, false, 1);
    const a0 = baseMidOf(arrows[0]);
    ok(a0 !== null, "曲线情况下箭头 path 可解析", "zb");
    ok(a0.y < -20, "★箭头位置按贝塞尔取样（曲线中点明显偏上，直线插值会得 0）", "_1 L93876");
    /* 位置必须在首段的前半（0 < x < 500），而不是被拉到端点或跑出线段 */
    ok(a0.x > 0 && a0.x < 500, "箭头落点在线段前半部分内（0 < x < 500）", "L94367");
    /* 切向必须来自曲线导数：此处切线指向上方，箭头尖端 y 应比采样点更小 */
    ok(a0.tipY < a0.y, "★箭头方向取切向量（沿曲线切线指向前方，不是直线方向）", "L93886-93887");
}

/* ══════════════ 五、边界（3 条）══════════════ */
setGroup("五、边界");
eq(A.directionArrowPaths([], false, 1), [], "0 点 → 无箭头", "L94346");
eq(A.directionArrowPaths([{ x: 0, y: 0 }], false, 1), [], "1 点 → 无箭头（Ot<2）", "L94360");
{
    /* 两个重合点：切向为 0 → 三角形 path 为空串，整个箭头被丢弃（源码 zb 提前返回 ""）*/
    const arrows = A.directionArrowPaths(
        [
            { x: 5, y: 5 },
            { x: 5, y: 5 },
        ],
        false,
        1,
    );
    eq(arrows.filter((d) => d !== "").length, 0, "两点重合 → 切向为 0 → 不出箭头（不画退化三角形）", "L93861");
}

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) {
        console.log(`\n── ${r.group} ──`);
        last = r.group;
    }
    const d = r.pass
        ? ""
        : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${r.pass ? "✅" : "❌"} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(
    `\n[钢笔·方向箭头] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`,
);
if (failed.length) process.exit(1);
