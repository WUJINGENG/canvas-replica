/**
 * assert-synth-contours.mjs —— 「按用料表人工行合成矩形轮廓」断言（22 条）
 *
 * 这条链路的产物会直接进排版/算料，所以每一环都要钉住：
 *   · 类别识别（漏一类 = 整类零件悄悄消失，最难查）
 *   · 尺寸解析（复用核算的 parseSizeNums，cm→mm ×10）
 *   · 堆叠排布（不做排样）
 *   · 轮廓对象与「有底图的轮廓」**字段同构**（用户要求"格式一样"）
 *   · 幂等（重跑不会越生成越多）
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/contour/synthFromRows.ts");
const OUT = join(HERE, "_synth.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const S = await import(pathToFileURL(OUT).href);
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

/** 造一行 12 列（列序：0类别 1名称 2子部件 3尺寸 4数量 …）*/
const mkRow = (rid, cat, name, size, qty = "1") => {
    const cells = new Array(12).fill("");
    cells[0] = cat;
    cells[1] = name;
    cells[3] = size;
    cells[4] = qty;
    return { rid, cells };
};

/* ══════════════ 一、类别识别（5 条）══════════════ */
setGroup("一、类别识别");
eq(S.SYNTH_CATEGORIES, ["环保板材", "海绵"], "只管两类：环保板材 / 海绵", "用户口径");
eq(S.synthCategoryOf("环保板材"), "环保板材", "完全相等能识别", "C_CAT L179");
eq(S.synthCategoryOf("  海绵  "), "海绵", "★首尾空格不影响（trim）", "实测文本常带空格");
eq(S.synthCategoryOf("环保板材（A类）"), "环保板材", "★带后缀也能识别（包含匹配，不用全等）", "全等会静默漏整类");
eq(S.synthCategoryOf("五金"), null, "非目标类别 → null（忽略，不算异常）", "");

/* ══════════════ 二、尺寸解析（6 条）══════════════ */
setGroup("二、尺寸解析（cm→mm ×10）");
eq(S.parseRowSizeMm("54*36"), { wMm: 540, hMm: 360 }, "★54*36 → 540×360 毫米", "用户给的写法");
eq(S.parseRowSizeMm("60×50"), { wMm: 600, hMm: 500 }, "全角乘号 × 也能解析（复用 parseSizeNums）", "实测数据形态");
eq(
    S.parseRowSizeMm("400×300×9"),
    { wMm: 4000, hMm: 3000 },
    "★三段尺寸只取前两段（板材厚度 9 被忽略）",
    "parseSizeNums 只取前两个数",
);
eq(S.parseRowSizeMm("41*46.5空25*24"), { wMm: 410, hMm: 465 }, "★「空」挖空段被排除（取主尺寸）", "parseSizeNums L184");
eq(S.parseRowSizeMm(""), null, "空尺寸 → null（跳过，不猜）", "");
eq(S.parseRowSizeMm("0*5"), null, "★0 边 → null（退化矩形不可用）", "防 NaN/零面积");

/* ══════════════ 三、分组与堆叠（6 条）══════════════ */
setGroup("三、分组与堆叠");
{
    const rows = [
        mkRow("r1", "环保板材", "9MM板", "54*36", "2"),
        mkRow("r2", "环保板材", "12MM板", "30*30", "1"),
        mkRow("r3", "海绵", "25D海绵", "40*40", "3"),
        mkRow("r4", "五金", "螺丝", "5*5", "10"),
        mkRow("r5", "环保板材", "坏行", "", "1"),
    ];
    const plan = S.planSynthFrames(rows);
    eq(plan.frames.length, 2, "★两个类别 → 两张虚拟图（一个类别一张）", "用户第4条");
    eq(plan.frames.map((f) => f.category), ["环保板材", "海绵"], "输出顺序固定（环保板材在前）", "");
    eq(plan.frames[0].rects.length, 2, "环保板材 2 条（坏行被跳过）", "");
    eq(plan.skipped, [{ rid: "r5", reason: "no-size" }], "★尺寸空的行进 skipped（界面要提示条数）", "");
    eq(plan.frames[1].rects[0].qty, 3, "件数从数量列读（parseQty）", "C_QTY L180");
    /* 堆叠：第二块在下方，间距 = SYNTH_GAP_MM */
    const [a, b] = plan.frames[0].rects;
    near(b.yPx - (a.yPx + a.hPx), S.SYNTH_GAP_MM * S.SYNTH_PX_PER_MM, 1e-9, "★纵向堆叠间距 = 20mm", "不做排样");
    /* 水平居中：窄的左边距更大 */
    ok(b.xPx > a.xPx, "★窄矩形水平居中（x 比最宽的大）", "maxW 居中");
    /* 画布宽度 = 最宽 + 两侧留白 */
    near(
        plan.frames[0].imageWidth,
        (540 + 2 * S.SYNTH_PAD_MM) * S.SYNTH_PX_PER_MM,
        1e-9,
        "★虚拟画布宽 = 最宽矩形 + 两侧留白",
        "",
    );
}

/* ══════════════ 四、轮廓对象与图片轮廓同构（5 条）══════════════ */
setGroup("四、轮廓对象同构");
{
    const rows = [mkRow("r1", "环保板材", "9MM板", "54*36", "2")];
    const built = S.buildSynthContours(S.planSynthFrames(rows));
    eq(built.length, 1, "一个类别一组", "");
    const c = built[0].contours[0];
    eq(c.partRowId, "r1", "★绑定 partRowId（排版靠它认零件）", "row-binding.ts:48");
    eq(c.partName, "9MM板", "零件名写入 partName", "");
    eq(c.copyCount, 2, "★件数写入 copyCount（排版按它复制）", "原为硬编码 1");
    eq([c.physicalWidth, c.physicalHeight], [540, 360], "★物理尺寸用**毫米**（不是像素）", "导出尺寸靠它");
    /* 与图片轮廓同构：必填结构一个不少 */
    ok(
        Array.isArray(c.points) && c.points.length === 4 && Array.isArray(c._pathContent) && c._pathContent.length > 0,
        "★points + _pathContent 都有（与钢笔/图片轮廓同一构造器）",
        "commitPenContour 唯一构造器",
    );
    ok(c.visible === true && c.locked === false && c.holes.length === 0 && c.rect !== null,
        "★visible/locked/holes/rect 等必填项齐全（缺一个就渲染不出来）",
        "ContourData 必填项");
}

/* ══════════════ 五、幂等（3 条）══════════════ */
setGroup("五、幂等");
{
    const rows = [mkRow("r1", "环保板材", "A", "54*36"), mkRow("r2", "海绵", "B", "40*40")];
    const one = S.buildSynthContours(S.planSynthFrames(rows));
    const two = S.buildSynthContours(S.planSynthFrames(rows));
    const ids1 = one.flatMap((g) => g.contours.map((c) => c.id));
    const ids2 = two.flatMap((g) => g.contours.map((c) => c.id));
    eq(ids1, ids2, "★同样的行重跑 → 同样的轮廓 id（不会越生成越多）", "contourId 由行身份派生");
    ok(ids1.every((id) => id.startsWith("synth-")), "id 带 synth- 前缀（与手工轮廓一眼分得开）", "");
    eq(new Set(ids1).size, ids1.length, "同一批内 id 不重复", "");
}

/* ══════════════ 六、帧身份（4 条）══════════════ */
setGroup("六、帧身份（防撞车）");
{
    /* frames.ts 只依赖 types，能单独打包 */
    const F_OUT = join(HERE, "_synth-frames.mjs");
    execFileSync(
        "npx",
        ["esbuild", join(ROOT, "src/app/editor/business/contour/frames.ts"), "--bundle", "--platform=node", "--format=esm", `--outfile=${F_OUT}`],
        { cwd: ROOT, stdio: "pipe", shell: true },
    );
    const F = await import(pathToFileURL(F_OUT).href);
    if (existsSync(F_OUT) && !process.env.KEEP_PEN) unlinkSync(F_OUT);

    const mk = (category) => ({ nodeId: "sheet-1", path: "", mimeType: "", synthetic: { category } });
    const a = F.frameIdOf(mk("环保板材"));
    const b = F.frameIdOf(mk("海绵"));
    ok(a !== b, "★两个类别是同一条来源节点 → 帧 id **不能相同**（否则后一张覆盖前一张）", "frameIdOf 用类别做身份");
    eq(F.frameIdOf(mk("环保板材")), a, "同类别重算 → 同一个帧 id（幂等）", "");
    /* 指纹必须区分合成帧：否则"只有合成帧"时指纹恒为空，变化被当成没变 */
    ok(
        F.framesKeyOf([mk("环保板材")]) !== F.framesKeyOf([mk("海绵")]),
        "★来源指纹区分合成类别（否则刷新会被短路）",
        "framesKeyOf",
    );
    ok(
        F.framesKeyOf([mk("环保板材")]) !== F.framesKeyOf([{ nodeId: "sheet-1", path: "", mimeType: "" }]),
        "★合成帧与空 path 的图片帧指纹不同",
        "framesKeyOf",
    );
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
    `\n[用料表合成轮廓] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`,
);
if (failed.length) process.exit(1);
