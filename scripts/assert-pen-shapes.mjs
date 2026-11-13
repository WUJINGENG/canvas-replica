/**
 * assert-pen-shapes.mjs —— L4 形状层断言（32 条）
 *
 * 每条期望值都来自 board.js 源码，注释写行号。
 * 重点：9 种形状全出合法 path、圆角上限、边数夹取、落库字段（line 特例）。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/shapes.ts");
const OUT = join(HERE, "_pen-shapes.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const S = await import(pathToFileURL(OUT).href);
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);

const results = [];
let group = "";
const setGroup = (g) => { group = g; };
const eq = (actual, expected, label, src = "") => {
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ group, label, pass, actual, expected, src });
};
const ok = (cond, label, src = "") => {
    results.push({ group, label, pass: !!cond, actual: cond, expected: true, src });
};
const countOf = (s, ch) => (s.match(new RegExp(ch, "g")) || []).length;

/** path d 合法性：以 M 开头、无 NaN/undefined */
const validPath = (d) => typeof d === "string" && d.startsWith("M") && !/NaN|undefined|Infinity/.test(d);

/* ══════════════ 一、形状类型清单（2 条）══════════════ */
setGroup("一、形状清单");
eq(S.SHAPE_TYPES.length, 9, "★共 9 种形状（源码实证，不是 6 种）", "L29349");
ok(
    ["rect", "ellipse", "line", "triangle", "polygon", "star", "bubble", "arrow-left", "arrow-right"].every((t) =>
        S.SHAPE_TYPES.includes(t),
    ),
    "★9 种类型齐全（含 bubble / arrow-left / arrow-right）",
    "L29364-29372",
);

/* ══════════════ 二、9 种形状各出合法 path（9 条）══════════════ */
setGroup("二、9 种形状合法性");
for (const t of S.SHAPE_TYPES) {
    const d = S.shapePathD(t, 100, 50);
    ok(validPath(d), `${t} 生成合法 path d`, "L29349");
}

/* ══════════════ 三、矩形（3 条）══════════════ */
setGroup("三、矩形");
eq(S.shapePathD("rect", 100, 50), "M 0 0 L 100 0 L 100 50 L 0 50 Z", "矩形无圆角 = 4 段直线", "L26725");
ok(S.shapePathD("rect", 100, 50, { cornerRadius: 10 }).includes("Q"), "★圆角矩形含 Q 命令", "L26747");
{
    /* 圆角被夹到 min(w,h)/2 = 25 */
    const d = S.shapePathD("rect", 100, 50, { cornerRadius: 999 });
    ok(d.startsWith("M 25 0"), "★圆角上限 = min(w,h)/2 = 25（999 被夹）", "L26721");
}

/* ══════════════ 四、椭圆与弧形（4 条）══════════════ */
setGroup("四、椭圆/弧形");
{
    const d = S.shapePathD("ellipse", 100, 50);
    eq(countOf(d, "A"), 2, "整圆 = 2 段弧", "L26733");
    ok(d.includes("50 0"), "起点在正上方 (rx=50, y=0)", "L26733");
}
{
    const d = S.shapePathD("ellipse", 100, 100, { arcSweep: 180 });
    ok(d.includes("A"), "★扇形含 A 命令", "L29401");
    ok(d.split("L").length >= 2, "★扇形有从圆心到弧的直线段", "L29401");
}
{
    const d = S.shapePathD("ellipse", 100, 100, { arcSweep: 360, arcInnerRatio: 0.5 });
    ok(validPath(d), "★圆环生成合法 path", "L29405");
    ok(countOf(d, "M") >= 2, "★圆环有内外两条子路径（2 个 M）", "L29406");
}

/* ══════════════ 五、直线（1 条）══════════════ */
setGroup("五、直线");
eq(S.shapePathD("line", 100, 50), "M 8 25 L 92 25", "★直线两端各留 8px", "L29352");

/* ══════════════ 六、多边形（5 条）══════════════ */
setGroup("六、多边形");
{
    const v3 = S.polygonVertices(100, 100, 3);
    eq(v3.length, 3, "三角形 3 个顶点", "L29432");
    const v5 = S.polygonVertices(100, 100, 5);
    eq(v5.length, 5, "五边形 5 个顶点", "L29432");
    /* 从正上方开始：第一个点 x 应等于中心 x */
    ok(Math.abs(v5[0].x - 50) < 1e-6, "★第一个顶点在正上方（x = 宽/2）", "L29435");
}
{
    const d = S.shapePathD("polygon", 100, 100, { sides: 5 });
    eq(countOf(d, "L"), 4, "无圆角五边形 = 1M + 4L + Z", "L29660");
    ok(d.endsWith("Z"), "多边形闭合", "L29660");
}
{
    /* 边数夹取：传 2 → 变 3；传 50 → 变 30 */
    ok(S.shapePathD("polygon", 100, 100, { sides: 2 }).length > 0, "边数 2 → 夹到 3（仍能出 path）", "L29356");
    eq(S.polygonVertices(100, 100, 30).length, 30, "边数 30 允许", "L29356");
}

/* ══════════════ 七、星形（4 条）══════════════ */
setGroup("七、星形");
{
    const v = S.starVertices(100, 100, 5, 0.45);
    eq(v.length, 10, "★五角星 = 5×2 = 10 个顶点", "L29473");
    /* 交替半径：偶数位在外、奇数位在内 → 偶数位到中心距离 > 奇数位 */
    const cx = 50;
    const cy = 50;
    const d0 = Math.hypot(v[0].x - cx, v[0].y - cy);
    const d1 = Math.hypot(v[1].x - cx, v[1].y - cy);
    ok(d0 > d1, "★顶点半径交替（外 > 内）", "L29475");
}
{
    const d = S.shapePathD("star", 100, 100, { sides: 5, starInnerRatio: 0.45 });
    eq(d.split("L").length - 1, 9, "★无圆角 10 顶点 = 1M + 9L + Z", "L29660");
}
{
    ok(validPath(S.shapePathD("star", 100, 100, { starInnerRatio: 0.45, cornerRadius: 5 })), "★星形圆角生成合法 path", "L29693");
}
{
    /* 内径比夹取 */
    ok(validPath(S.shapePathD("star", 100, 100, { starInnerRatio: 0 })), "内径比 0 → 夹到 0.01 仍合法", "L29361");
}

/* ══════════════ 八、bubble / arrow（3 条）══════════════ */
setGroup("八、bubble/arrow");
{
    const d = S.shapePathD("bubble", 100, 100);
    ok(d.includes("L 45") || d.includes("L 48"), "★气泡有尾巴（含 L 到 0.45/0.48 处）", "L29366");
    ok(d.endsWith("Z") && d.startsWith("M"), "气泡闭合", "L29366");
}
{
    /* arrow-left 与 arrow-right 应镜像（宽不同方向） */
    const l = S.shapePathD("arrow-left", 100, 50);
    const r = S.shapePathD("arrow-right", 100, 50);
    ok(l.startsWith("M 8 25"), "★arrow-left 尖头在左（起点 x=8）", "L29370");
    ok(r.startsWith("M 92 25"), "★arrow-right 尖头在右（起点 x=w-8=92）", "L29372");
}

/* ══════════════ 九、形状落库（5 条）══════════════ */
setGroup("九、形状落库");
{
    const s = S.buildShapeSnapshot("rect", { x: 10, y: 20, width: 100, height: 50 });
    eq(s.kind, "shape", "★落库 kind 是 shape（不是 brush）", "Page L10842");
    eq(s.cornerRadius, 0, "默认圆角 0", "Page L10849");
    eq(s.sides, undefined, "矩形没有 sides", "Page L10850");
    eq([s.x, s.y, s.width, s.height], [10, 20, 100, 50], "位置与尺寸原样", "Page L10861");
}
{
    eq(S.buildShapeSnapshot("triangle", { x: 0, y: 0, width: 10, height: 10 }).sides, 3, "★triangle 默认 sides=3", "Page L10851");
    eq(S.buildShapeSnapshot("polygon", { x: 0, y: 0, width: 10, height: 10 }).sides, 5, "★polygon 默认 sides=5", "Page L10851");
    const star = S.buildShapeSnapshot("star", { x: 0, y: 0, width: 10, height: 10 });
    eq([star.sides, star.starInnerRatio], [5, 0.45], "★star 默认 sides=5 / innerRatio=0.45", "Page L10854");
    const ell = S.buildShapeSnapshot("ellipse", { x: 0, y: 0, width: 10, height: 10 });
    eq([ell.arcSweep, ell.arcInnerRatio], [360, 0], "★ellipse 默认整圆", "Page L10858");
}

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) { console.log(`\n── ${r.group} ──`); last = r.group; }
    const mark = r.pass ? "✅" : "❌";
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${mark} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(`\n[钢笔·形状] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
