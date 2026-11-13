/**
 * assert-pen-commit.mjs —— S8 落库出口断言（14 条）
 *
 * 目的：证明钢笔快照能变成**与既有轮廓完全同构**的 ContourData，
 *      且不引入第二套字段口径。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/commitContour.ts");
const OUT = join(HERE, "_pen-commit.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const M = await import(pathToFileURL(OUT).href);
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);

const results = [];
let group = "";
const setGroup = (g) => { group = g; };
const eq = (actual, expected, label, src = "") => {
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ group, label, pass, actual, expected, src, });
};
const ok = (cond, label, src = "") => {
    results.push({ group, label, pass: !!cond, actual: cond, expected: true, src });
};

/* 造一个三角快照（图像像素空间坐标）*/
const triSnapshot = {
    penPoints: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
    ],
    brushPoints: [
        { x: 50, y: 60 },
        { x: 150, y: 60 },
        { x: 150, y: 160 },
    ],
    pathContent: [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "line-to", params: { x: 100, y: 0 } },
        { command: "line-to", params: { x: 100, y: 100 } },
        { command: "line-to", params: { x: 0, y: 0 } },
    ],
    brushPath: "M 0 0 L 100 0 L 100 100 L 0 0 Z",
    smoothPoints: [false, false, false],
    x: 50,
    y: 60,
    width: 100,
    height: 100,
    originalWidth: 100,
    originalHeight: 100,
    closed: true,
};

const c = M.commitPenToContour({ snapshot: triSnapshot });

/* ══════════════ 一、字段齐全（与既有构造一致）（3 条）══════════════ */
setGroup("一、字段齐全");
{
    const required = [
        "id",
        "label",
        "points",
        "holes",
        "_pathContent",
        "pointsHistory",
        "rect",
        "selectedAnchorIndices",
        "primarySelectedIdx",
        "visible",
        "locked",
        "color",
        "physicalWidth",
        "physicalHeight",
        "copyCount",
    ];
    const missing = required.filter((k) => !(k in c));
    eq(missing, [], "★15 个必需字段全部存在（与 contourPipeline:388-411 同口径）", "既有惯例");
}
eq(c.visible, true, "visible = true（既有默认）", "既有 L399");
eq(c.locked, false, "locked = false（既有默认）", "既有 L400");

/* ══════════════ 二、既有决定被尊重（3 条）══════════════ */
setGroup("二、沿用既有决定");
eq(c.color, "", "★color 空串 = 用令牌默认色（用户 2026-11-08 明确否掉彩虹色）", "既有 L407");
eq([c.physicalWidth, c.physicalHeight], [100, 80], "★物理尺寸占位 100×80（与自动提取一致，不猜毫米数）", "既有 L408");
eq(c.copyCount, 1, "copyCount = 1", "既有 L410");

/* ══════════════ 三、主数据源（3 条）══════════════ */
setGroup("三、主数据源 _pathContent");
ok(Array.isArray(c._pathContent) && c._pathContent.length === 4, "★_pathContent 有 4 条（3 边 + 闭合段）", "fyt L211340");
eq(c._pathContent[0].command, "move-to", "首条是 move-to", "L21133");
eq(c._pathContent[3].params, { x: 0, y: 0 }, "闭合段回到首点", "L21235");

/* ══════════════ 四、points 形态（3 条）══════════════ */
setGroup("四、points 形态");
eq(c.points.length, 3, "★points 是 3 个（闭合点不重复存，与 _pathContent 的 4 条不同）", "aX L21073");
ok(
    c.points.every((p) => typeof p.type === "string" && ["smooth", "corner", "symmetric"].includes(p.type)),
    "★每个点都有 type 字段（BezierPoint 要求）",
    "bezier-utils L45",
);
eq(c.points[0].type, "corner", "平滑标记 false → type=corner", "smoothToType L49");

/* ══════════════ 五、世界坐标并存（2 条）══════════════ */
setGroup("五、世界坐标并存");
ok(Array.isArray(c.worldPoints) && c.worldPoints.length === 3, "★worldPoints 有 3 个（对应源码 _brushPoints）", "L211329");
eq([c.worldPoints[0].x, c.worldPoints[0].y], [50, 60], "★worldPoints 是世界坐标，points 是局部坐标", "L211329/L211293");

/* ══════════════ 六、变换字段只在有值时写（2 条）══════════════ */
setGroup("六、变换字段按需写");
{
    const plain = M.commitPenToContour({ snapshot: triSnapshot });
    ok(!("rotation" in plain), "★无变换时不写 rotation 字段（与老数据完全一致）", "S6 设计");
    ok(!("flipX" in plain) && !("originalWidth" in plain), "无变换时也不写 flipX / originalWidth", "S6 设计");
}
{
    const rotated = M.commitPenToContour({
        snapshot: triSnapshot,
        transform: { rotation: 30, flipX: true, originalWidth: 100, originalHeight: 100 },
    });
    eq([rotated.rotation, rotated.flipX, rotated.originalWidth], [30, true, 100], "★传了变换才写字段", "S6 设计");
}

/* ══════════════ 七、rect（1 条）══════════════ */
setGroup("七、rect");
{
    /* 三角形（3 点）应能算出最小面积外接矩形 */
    ok(c.rect !== null && typeof c.rect.angle === "number", "★rect 由既有 getMinAreaRect 算出", "vision L164");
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
console.log(`\n[钢笔·落库出口] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
