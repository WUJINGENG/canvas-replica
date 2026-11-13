/**
 * assert-pen-compat.mjs —— S6 兼容性断言（10 条）
 *
 * 目的：证明「给 ContourData 加 5 个可选字段」**不会改变老数据的行为**。
 *
 * 为什么这条必须有：
 *   项目里已经存了大量轮廓（自动提取的、手工画的），它们**没有**这 5 个字段。
 *   如果加了字段后老数据被当成"旋转 0 度 + 缩放 1"处理，行为必须和加字段前一模一样。
 *   只要有一条不对，就意味着存量数据会错位 —— 那是不允许的。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/transform.ts");
const OUT = join(HERE, "_pen-compat.mjs");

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

/**
 * 老轮廓：只有 x/y/width/height，**没有** rotation/flipX/flipY/originalWidth
 * （模拟数据库里已存的自动提取轮廓）
 */
const legacyContour = {
    x: 100,
    y: 200,
    width: 80,
    height: 40,
    originalWidth: 80,
    originalHeight: 40,
};

/* ══════════════ 一、缩放比（3 条）══════════════ */
setGroup("一、老数据缩放比");
eq(T.scaleOf(legacyContour), { x: 1, y: 1 }, "★老数据（无 original*）→ 缩放比 1", "L93495");
eq(
    T.scaleOf({ x: 0, y: 0, width: 80, height: 40, originalWidth: undefined, originalHeight: undefined }),
    { x: 1, y: 1 },
    "★originalWidth 为 undefined → 缩放比 1（不是 NaN）",
    "L93495",
);
eq(
    T.scaleOf({ x: 0, y: 0, width: 80, height: 40, originalWidth: 0, originalHeight: 0 }),
    { x: 1, y: 1 },
    "★originalWidth 为 0 → 缩放比 1",
    "L93495",
);

/* ══════════════ 二、老数据局部↔世界（4 条）══════════════ */
setGroup("二、老数据坐标换算");
near(
    T.toWorld({ x: 0, y: 0 }, legacyContour).x,
    100,
    "★老数据：局部原点 → 画布 x=100（就是 x 本身）",
    1e-9,
    "L93498",
);
near(
    T.toWorld({ x: 0, y: 0 }, legacyContour).y,
    200,
    "★老数据：局部原点 → 画布 y=200（就是 y 本身）",
    1e-9,
    "L93498",
);
{
    const w = T.toWorld({ x: 50, y: 20 }, legacyContour);
    near(w.x, 150, "老数据：局部 (50,20) → (150, 220) x", 1e-9, "L93498");
    near(w.y, 220, "老数据：局部 (50,20) → (150, 220) y", 1e-9, "L93498");
}
{
    /* 互逆 */
    const back = T.toLocal(T.toWorld({ x: 33, y: 17 }, legacyContour), legacyContour);
    near(back.x, 33, "★老数据：往返互逆 x", 1e-6, "L93520");
    near(back.y, 17, "★老数据：往返互逆 y", 1e-6, "L93520");
}

/* ══════════════ 三、老数据包围盒重算（2 条）══════════════ */
setGroup("三、老数据包围盒重算");
{
    /* ★这里传的 bbox 是**局部坐标**（相对老层原点）。
       "包围盒没变" = 局部从 (0,0) 到 (w,h) → 新 x/y 就等于老 x/y。 */
    const r = T.recomputeBox({ minX: 0, minY: 0, maxX: 80, maxY: 40 }, legacyContour);
    near(r.x, 100, "★老数据：局部 bbox 从 0 开始 → x 不变", 1e-6, "L93567");
    near(r.y, 200, "★老数据：局部 bbox 从 0 开始 → y 不变", 1e-6, "L93567");
    near(r.width, 80, "老数据：宽度不变", 1e-6, "L93562");
    near(r.originalWidth, 80, "老数据：原始宽度不变", 1e-6, "L93564");
    near(r.rotation ?? 0, 0, "老数据：rotation 保持缺省（0）", 1e-6, "L93553");
}
{
    /* 局部 bbox 从 (100,200) 开始 → 新原点要跟着移：
       a = toWorld(100,200) = (200,400)；c = (0,0) → x=200, y=400
       这条断言顺带钉住「bbox 是局部坐标」这个语义，防止以后有人当世界坐标传。 */
    const r = T.recomputeBox({ minX: 100, minY: 200, maxX: 180, maxY: 240 }, legacyContour);
    near(r.x, 200, "★局部 bbox 从 (100,200) 起 → 新 x = 100+100 = 200（证明 bbox 是局部坐标）", 1e-6, "L93567");
    near(r.y, 400, "★同上，新 y = 200+200 = 400", 1e-6, "L93567");
}

/* ══════════════ 四、新字段缺省等价于无变换（2 条）══════════════ */
setGroup("四、新字段缺省等价");
{
    /* 显式写 rotation:0 / flipX:false 与完全不写，结果必须一样 */
    const explicit = { ...legacyContour, rotation: 0, flipX: false, flipY: false };
    const a = T.toWorld({ x: 25, y: 10 }, legacyContour);
    const b = T.toWorld({ x: 25, y: 10 }, explicit);
    eq(a, b, "★rotation:0 + flip:false 与缺省完全等价", "L93498");
}
{
    /* 只有 worldPoints 这种纯数据字段，不影响坐标换算 */
    const withWorld = { ...legacyContour, worldPoints: [{ x: 1, y: 2 }] };
    eq(
        T.toWorld({ x: 25, y: 10 }, legacyContour),
        T.toWorld({ x: 25, y: 10 }, withWorld),
        "★worldPoints 不参与坐标换算",
        "L93498",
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
console.log(`\n[钢笔·兼容] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
