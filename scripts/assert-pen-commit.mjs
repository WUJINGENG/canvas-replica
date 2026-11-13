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
/* land.ts 也要打包：第 9 组要对比"快照入口"与"锚点入口"，buildBrushSnapshot 在 land.ts 里 */
const SRC_LAND = join(ROOT, "src/app/editor/business/pen/land.ts");
const OUT_LAND = join(HERE, "_pen-land-for-commit.mjs");

const bundle = (src, out) =>
    execFileSync("npx", ["esbuild", src, "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
bundle(SRC, OUT);
bundle(SRC_LAND, OUT_LAND);

const M0 = await import(pathToFileURL(OUT).href);
const L = await import(pathToFileURL(OUT_LAND).href);
/**
 * ESM 的命名空间对象是**不可扩展**的（不能往上挂属性），
 * 所以这里合成一个新对象把两个 bundle 的导出并起来，后面统一用 M.xxx 访问。
 */
const M = { ...M0, buildBrushSnapshot: L.buildBrushSnapshot };
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);
if (existsSync(OUT_LAND) && !process.env.KEEP_PEN) unlinkSync(OUT_LAND);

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

/* ══════════════ 九、两种入口的差异（2 条，防混淆）══════════════ */
setGroup("九、两种入口不可混用");
{
    /* 快照入口用局部坐标（研森 brush 图层形态）；锚点入口用绝对坐标。
       同一批点走两个入口，结果必须**不同** —— 若相同，说明有一处实现错了。 */
    const anchors = [
        { x: 1000, y: 500 },
        { x: 1100, y: 500 },
        { x: 1100, y: 600 },
    ];
    const fromAnchors = M.commitPenContour(anchors, true);
    const snap = M.buildBrushSnapshot(anchors, true);
    const fromSnapshot = M.commitPenToContour({ snapshot: snap });
    ok(
        fromAnchors.points[0].x === 1000 && fromSnapshot.points[0].x === 0,
        "★锚点入口=绝对坐标(1000)，快照入口=局部坐标(0)：两者必须不同",
        "设计区分",
    );
    ok(
        Array.isArray(fromAnchors.holes) && fromAnchors.holes.length === 0,
        "holes 为空数组（钢笔一期单条外轮廓，孔洞留给布尔/编辑态）",
        "S1 设计",
    );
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
