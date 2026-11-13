/**
 * assert-pen-transform.mjs —— L2 变换层断言（24 条）
 *
 * 每条期望值都来自 board.js 源码，注释写行号。
 * 重点：F0/fx 互逆性（含翻转+旋转同时存在）、X0t 的两次变换相减。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/transform.ts");
const OUT = join(HERE, "_pen-transform.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const T = await import(pathToFileURL(OUT).href);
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
const nearPt = (actual, expected, label, tol = 1e-6, src = "") => {
    const pass = Math.abs(actual.x - expected.x) <= tol && Math.abs(actual.y - expected.y) <= tol;
    results.push({ group, label, pass, actual, expected: `{x:${expected.x}, y:${expected.y}} ±${tol}`, src });
};
const ok = (cond, label, src = "") => {
    results.push({ group, label, pass: !!cond, actual: cond, expected: true, src });
};

/** 基准图层：100×50，无变换，位于 (10, 20) */
const base = (over = {}) => ({
    x: 10,
    y: 20,
    width: 100,
    height: 50,
    originalWidth: 100,
    originalHeight: 50,
    ...over,
});

/* ══════════════ 一、SU 旋转（4 条）══════════════ */
setGroup("一、SU 旋转");
nearPt(T.rotateAround({ x: 10, y: 0 }, { x: 0, y: 0 }, Math.PI / 2), { x: 0, y: 10 }, "绕原点转 90°", 1e-9, "L93481");
nearPt(T.rotateAround({ x: 5, y: 5 }, { x: 5, y: 5 }, Math.PI / 3), { x: 5, y: 5 }, "绕自身转 → 不动", 1e-9, "L93481");
eq(T.rotateAround({ x: 3, y: 4 }, { x: 0, y: 0 }, 0), { x: 3, y: 4 }, "角度 0 → 原样返回", "L93482");
nearPt(T.rotateAround({ x: 1, y: 0 }, { x: 0, y: 0 }, Math.PI), { x: -1, y: 0 }, "转 180°", 1e-9, "L93481");

/* ══════════════ 二、ZS 缩放比（4 条）══════════════ */
setGroup("二、ZS 缩放比");
eq(T.scaleOf({ width: 100, height: 50, originalWidth: 100, originalHeight: 50 }), { x: 1, y: 1 }, "未缩放 → 1", "L93494");
eq(T.scaleOf({ width: 200, height: 25, originalWidth: 100, originalHeight: 50 }), { x: 2, y: 0.5 }, "放大 2 倍 / 缩小一半", "L93494");
eq(T.scaleOf({ width: 100, height: 50, originalWidth: 0, originalHeight: 0 }), { x: 1, y: 1 }, "★原始尺寸 0 → 返回 1（不是 NaN）", "L93495");
eq(T.scaleOf({ width: 100, height: 50, originalWidth: -5, originalHeight: -5 }), { x: 1, y: 1 }, "★原始尺寸负数 → 也返回 1", "L93495");

/* ══════════════ 三、F0 局部→世界（5 条）══════════════ */
setGroup("三、F0 局部→世界");
nearPt(T.toWorld({ x: 0, y: 0 }, base()), { x: 10, y: 20 }, "无变换：局部原点 = 图层左上角", 1e-9, "L93498");
nearPt(T.toWorld({ x: 100, y: 50 }, base()), { x: 110, y: 70 }, "无变换：局部右下 = x+w, y+h", 1e-9, "L93498");

/* 缩放：宽 200 原始 100 → sx=2，局部 (50,25) 应落在画布 (10+100, 20+25) */
nearPt(T.toWorld({ x: 50, y: 25 }, base({ width: 200, originalWidth: 100 })), { x: 110, y: 45 }, "缩放 2 倍后局部中点", 1e-9, "L93505");

/* flipX：局部 x=0 应落到右侧 → 10+100 = 110 */
nearPt(T.toWorld({ x: 0, y: 0 }, base({ flipX: true })), { x: 110, y: 20 }, "★flipX：局部 x=0 → 画布右侧", 1e-9, "L93508");

/* 旋转 180°：局部中心不动，四角互换 */
{
    const b = base({ rotation: 180 });
    nearPt(T.toWorld({ x: 50, y: 25 }, b), { x: 60, y: 45 }, "★旋转 180°：中心点不动", 1e-6, "L93514");
    nearPt(T.toWorld({ x: 0, y: 0 }, b), { x: 110, y: 70 }, "旋转 180°：左上 → 右下", 1e-6, "L93514");
}

/* ══════════════ 四、fx 世界→局部（3 条）══════════════ */
setGroup("四、fx 世界→局部");
nearPt(T.toLocal({ x: 10, y: 20 }, base()), { x: 0, y: 0 }, "无变换：左上 → 局部原点", 1e-9, "L93520");
nearPt(T.toLocal({ x: 110, y: 70 }, base()), { x: 100, y: 50 }, "无变换：右下 → 局部右下", 1e-9, "L93520");
nearPt(T.toLocal({ x: 110, y: 20 }, base({ flipX: true })), { x: 0, y: 0 }, "★flipX 逆运算", 1e-9, "L93531");

/* ══════════════ 五、★互逆性 16 组（4 条汇总）══════════════ */
setGroup("五、★F0/fx 互逆（16 组）");
{
    const variants = [
        { name: "无变换", over: {} },
        { name: "旋转 30°", over: { rotation: 30 } },
        { name: "flipX", over: { flipX: true } },
        { name: "★旋转 30° + flipX + flipY", over: { rotation: 30, flipX: true, flipY: true } },
    ];
    const points = [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
        { x: 37, y: 11 },
        { x: -12.5, y: 88.25 },
    ];
    let worst = 0;
    let worstName = "";
    for (const v of variants) {
        const b = base(v.over);
        for (const p of points) {
            const world = T.toWorld(p, b);
            const back = T.toLocal(world, b);
            const err = Math.max(Math.abs(back.x - p.x), Math.abs(back.y - p.y));
            if (err > worst) { worst = err; worstName = `${v.name} @ (${p.x},${p.y})`; }
        }
    }
    near(worst, 0, `★16 组互逆，最大误差（最差：${worstName}）`, 1e-6, "L93498/L93520");
    ok(worst < 1e-6, "★互逆误差 < 1e-6（若 F0/fx 顺序写错，翻转+旋转那组必挂）", "L93508/L93531");
}

/* ══════════════ 六、X0t 包围盒重算（5 条）══════════════ */
setGroup("六、X0t 包围盒重算");
{
    /* 无变换：包围盒 (0,0)-(100,50) 平移了 (5,5) */
    const r = T.recomputeBox({ minX: 5, minY: 5, maxX: 105, maxY: 55 }, base());
    nearPt({ x: r.x, y: r.y }, { x: 15, y: 25 }, "★无变换：新 x = 旧x + minX", 1e-6, "L93567");
    near(r.width, 100, "无变换：宽度不变", 1e-6, "L93562");
    near(r.originalWidth, 100, "无变换：原始宽度不变", 1e-6, "L93564");
}
{
    /* 缩放 2 倍层：包围盒 100×50 → width 应为 200 */
    const b = base({ width: 200, originalWidth: 100 });
    const r = T.recomputeBox({ minX: 0, minY: 0, maxX: 100, maxY: 50 }, b);
    near(r.width, 200, "★缩放 2 倍：width = 原始 × 缩放比", 1e-6, "L93549");
    near(r.originalWidth, 100, "原始宽度保持包围盒宽度", 1e-6, "L93551");
    near(r.height, 50, "高度按 sy 计算", 1e-6, "L93550");
}
{
    /* ★旋转 90° 层：x/y 必须由两次 F0 相减得出，不能简单相加 */
    const b = base({ rotation: 90 });
    const r = T.recomputeBox({ minX: 0, minY: 0, maxX: 100, maxY: 50 }, b);
    /* 手算：a = toWorld({0,0}, 旧层) = (110, 20)
             新层 {w:100,h:50,rot:90} → c = toWorld({0,0}) = (10+100, 20+0) = (110, 20)
             x = a.x - c.x = 0 ; y = 0
       即"包围盒没变 → 位置也不变"（旋转层上若写成简单相加会得到 100/50 → 错）*/
    nearPt({ x: r.x, y: r.y }, { x: 10, y: 20 }, "★旋转 90°：包围盒不变 → x/y 不变", 1e-6, "L93567");
    near(r.rotation, 90, "rotation 原样保留", 1e-6, "L93553");
}

/* ══════════════ 七、worldCorners 四角包围（2 条）══════════════ */
setGroup("七、worldCorners");
{
    const c = T.worldCorners(base());
    eq([c.left, c.top, c.right, c.bottom], [10, 20, 110, 70], "无变换：四角包围盒", "L93571");
}
{
    /* 旋转 90°：100×50 的层 → 外接盒 50×100 */
    const c = T.worldCorners(base({ rotation: 90 }));
    near(c.right - c.left, 50, "★旋转 90°：外接盒宽 = 原高", 1e-5, "L93571");
    near(c.bottom - c.top, 100, "★旋转 90°：外接盒高 = 原宽", 1e-5, "L93571");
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
console.log(`\n[钢笔·变换] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
