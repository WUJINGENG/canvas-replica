/**
 * assert-pen-commit.mjs —— S8 落库出口断言（commitPenContour 唯一构造器）
 *
 * 目的：证明钢笔锚点能变成**与既有轮廓完全同构**的 ContourData，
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

/* 三角（图像像素绝对坐标）：唯一入口 commitPenContour */
const c = M.commitPenContour(
    [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
    ],
    true,
);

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

/* ══════════════ 五、不写多余字段（局部坐标那套已删）══════════════ */
setGroup("五、不写多余字段");
ok(!("rotation" in c) && !("flipX" in c) && !("originalWidth" in c), "★不写变换字段（与自动提取的老数据同构）", "GB-15");
ok(!("worldPoints" in c) && !("penDrawn" in c), "★不写 worldPoints / penDrawn（GB-15 删除的局部坐标与标记）", "GB-15");

/* ══════════════ 七、rect（1 条）══════════════ */
setGroup("七、rect");
{
    /* 三角形（3 点）应能算出最小面积外接矩形 */
    ok(c.rect !== null && typeof c.rect.angle === "number", "★rect 由既有 getMinAreaRect 算出", "vision L164");
}

/* ══════════════ 八、commitPenContour（轮廓节点入口，6 条）══════════════ */
setGroup("八、commitPenContour（帧内绝对坐标）");
{
    /* 故意用「离原点很远」的坐标：若实现错误地把点平移到包围盒原点（0,0），
       这组断言会立刻炸 —— 这正是我在 S10 接线时修掉的那个 bug。 */
    const anchors = [
        { x: 1000, y: 500 },
        { x: 1100, y: 500 },
        { x: 1100, y: 600 },
    ];
    const c2 = M.commitPenContour(anchors, true);
    eq(
        c2.points.map((p) => [p.x, p.y]),
        [
            [1000, 500],
            [1100, 500],
            [1100, 600],
        ],
        "★points 是图像像素**绝对坐标**，不平移到包围盒原点",
        "types.ts:272（ContourData 语义）",
    );
    eq(
        c2._pathContent[0].params,
        { x: 1000, y: 500 },
        "★_pathContent 与 points 同一坐标空间（首条 move-to 就是绝对坐标）",
        "同空间要求",
    );
    eq(c2._pathContent.length, 4, "闭合 → 3 条边 + 1 条闭合段", "L21566");
    eq(c2._pathContent[3].params, { x: 1000, y: 500 }, "闭合段回到首点", "L21235");
    eq(c2.points.length, 3, "points 不重复存闭合点", "aX L21073");
    eq([c2.color, c2.physicalWidth, c2.physicalHeight], ["", 100, 80], "沿用既有 color/物理尺寸占位", "既有 L407-408");
}

/* ══════════════ 九、holes ══════════════ */
setGroup("九、holes");
ok(Array.isArray(c.holes) && c.holes.length === 0, "holes 为空数组（钢笔只画单条外轮廓）", "S1 设计");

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
