/**
 * assert-pen-shapeanchors.mjs —— 形状→锚点断言（14 条）
 *
 * 为什么形状要单独一层：ContourData._pathContent 只认三次贝塞尔，
 * 而 shapes.ts 的矩形用 Q（二次）、椭圆用弧 —— 表达不成。
 * 所以形状改为**直接产出锚点**，走同一条 anchorsToCommands 落库路径。
 * 这里钉住：顶点数、坐标规范化、椭圆 KAPPA 精确性、拖太小兜底。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/shapeAnchors.ts");
const OUT = join(HERE, "_pen-shapeanchors.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const S = await import(pathToFileURL(OUT).href);
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);

/** KAPPA 应与 pathModel 的常量一致（0.5523）*/
const KAPPA = 0.5523;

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

const RECT = { x: 100, y: 200, width: 300, height: 200 };

/* ══════════════ 一、种类与闭合性（3 条）══════════════ */
setGroup("一、种类与闭合性");
eq(
    [...S.SHAPE_ANCHOR_TYPES],
    ["rect", "ellipse", "triangle", "star", "line"],
    "★一期 5 种，与研森形状表 e9 一致（不是我自加的 6/7 种）",
    "board.js L28368-28394",
);
eq(
    S.SHAPE_OPTIONS.map((o) => o.label),
    ["矩形", "圆形", "三角形", "星形", "直线"],
    "★菜单名称照源码原文（ellipse 的文案是「圆形」不是「椭圆」）",
    "L28371/L28376/L28381/L28386/L28391",
);
eq(
    S.SHAPE_ANCHOR_TYPES.map((t) => S.shapeIsClosed(t)),
    [true, true, true, true, false],
    "只有 line 不闭合，其余闭合",
    "L182436-182446",
);

/* ══════════════ 二、矩形（3 条）══════════════ */
setGroup("二、矩形");
{
    const a = S.shapeAnchors("rect", RECT);
    eq(a.length, 4, "矩形 4 个锚点", "");
    eq(
        a.map((p) => [p.x, p.y]),
        [
            [100, 200],
            [400, 200],
            [400, 400],
            [100, 400],
        ],
        "★四角坐标正确（绝对坐标，顺时针）",
        "",
    );
    /* 反向拖拽（宽高为负）必须规范化成同一个矩形 */
    const rev = S.shapeAnchors("rect", { x: 400, y: 400, width: -300, height: -200 });
    eq(
        rev.map((p) => [p.x, p.y]),
        a.map((p) => [p.x, p.y]),
        "★反向拖拽（负宽高）规范化后与正向一致",
        "关键：拖拽方向不该影响结果",
    );
}

/* ══════════════ 三、椭圆精确性（3 条）══════════════ */
setGroup("三、椭圆（KAPPA 精确）");
{
    const a = S.shapeAnchors("ellipse", RECT);
    eq(a.length, 4, "椭圆 4 个锚点（上→右→下→左）", "");
    /* 上顶点：位置 (cx, y)，柄水平 ±KAPPA*rx */
    eq([a[0].x, a[0].y], [250, 200], "上顶点在 (cx, y)", "");
    near(a[0].cpOut.x, KAPPA * 150, 1e-9, "★上顶点 cpOut.x = KAPPA*rx（精确四段圆弧）", "KAPPA 0.5523");
    near(a[0].cpIn.x, -KAPPA * 150, 1e-9, "★上顶点 cpIn.x = -KAPPA*rx", "KAPPA 0.5523");
    /* 右顶点：柄竖直 ±KAPPA*ry */
    near(a[1].cpOut.y, KAPPA * 100, 1e-9, "★右顶点 cpOut.y = KAPPA*ry", "KAPPA 0.5523");
    eq([a[2].x, a[2].y], [250, 400], "下顶点在 (cx, y+h)", "");
}

/* ══════════════ 四、线 / 三角 / 多边形 / 星形（4 条）══════════════ */
setGroup("四、其它形状");
{
    const line = S.shapeAnchors("line", RECT);
    eq(line.length, 2, "线 = 2 个锚点", "L182436");
    eq([line[1].x, line[1].y], [400, 400], "线从左上到右下", "");
}
eq(S.shapeAnchors("triangle", RECT).length, 3, "三角形 3 个顶点（走 polygonVertices）", "O0 L29432");
eq(S.shapeAnchors("star", RECT, { sides: 5 }).length, 10, "★五角星 10 个顶点（外 5 + 内 5）", "Nu L29470");

/* ══════════════ 五、拖拽兜底（2 条）══════════════ */
setGroup("五、拖拽兜底");
{
    /* 正常拖拽 → 直接用拖出来的矩形 */
    const r = S.resolveDragRect("rect", { x: 10, y: 20 }, { x: 130, y: 120 }, 1);
    eq(r, { x: 10, y: 20, width: 120, height: 100 }, "正常拖拽 → 矩形即拖拽范围", "");
    /* 拖得极小（<4 屏幕像素）→ 视为点击，给默认尺寸，且**以点击点为中心** */
    const click = S.resolveDragRect("rect", { x: 500, y: 600 }, { x: 501, y: 600 }, 1);
    const d = S.defaultShapeSize("rect");
    eq(
        [click.width, click.height],
        [d.width, d.height],
        "★拖太小 → 用默认尺寸（点一下也要出形状）",
        "L182462",
    );
    near(click.x + click.width / 2, 500, 1e-9, "★默认尺寸以点击点为中心展开（不是往右下跑）", "L182462");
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
    `\n[钢笔·形状锚点] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`,
);
if (failed.length) process.exit(1);
