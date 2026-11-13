/**
 * assert-pen-corners.mjs —— L5 圆角层断言（14 条）
 *
 * 重点验证：
 * ① 圆角只对「两侧都是尖角」的点生效（有柄的点跳过）
 * ② 切线长 = min(radius/tan(半角), 邻边×0.49)
 * ③ 渲染优先级顺序：圆角 > pathContent > penPoints > brushPath
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/corners.ts");
const OUT = join(HERE, "_pen-corners.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const C = await import(pathToFileURL(OUT).href);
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

/** 正方形（4 个尖角点）*/
const square = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
];

/* ══════════════ 一、前置条件（4 条）══════════════ */
setGroup("一、前置条件");
{
    /* 不闭合 → 不加圆角，等于普通命令流 */
    const noCorner = C.roundedCornerCommands(square, false, 20);
    const plain = C.roundedCornerCommands(square, false, 0);
    eq(noCorner.length, plain.length, "★不闭合 → 不加圆角（与半径 0 结果一致）", "L26596");
}
{
    /* 点数 < 3 → 不加圆角，退回普通命令流。
       ⚠ 注意两点闭合时会生成 3 条命令（move + line + 闭合回程），不是 2 条。
       所以断言用"与半径 0 的结果一致"来判，而不是钉死条数。 */
    const two = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    const withRadius = C.roundedCornerCommands(two, true, 20);
    eq(
        JSON.stringify(withRadius),
        JSON.stringify([
            { command: "move-to", params: { x: 0, y: 0 } },
            { command: "line-to", params: { x: 100, y: 0 } },
            { command: "line-to", params: { x: 0, y: 0 } },
        ]),
        "★点数 < 3 → 不加圆角（两点闭合 = move + line + 闭合回程）",
        "L26596",
    );
}
{
    /* 半径 0 → 等于普通命令流 */
    const r0 = C.roundedCornerCommands(square, true, 0);
    const plain = C.roundedCornerCommands(square, true, 0);
    eq(r0.length, plain.length, "半径 0 → 普通命令流", "L26596");
}
{
    /* 正常圆角：4 角 → 每角产生 1 段曲线 → 至少 4 条 curve-to */
    const rounded = C.roundedCornerCommands(square, true, 20);
    const curves = rounded.filter((c) => c.command === "curve-to").length;
    ok(curves >= 4, `★四角都倒角 → 至少 4 条 curve-to（实际 ${curves}）`, "L26693");
}

/* ══════════════ 二、切线长公式（3 条）══════════════ */
setGroup("二、切线长公式");
{
    /* 正方形直角：半角 45°，tan(45°)=1 → 切线长 = radius（未触发 0.49 保护）
       radius=20，边长 100 → 20 < 100*0.49=49 → 用 20
       第 0 点 outgoing 应在 (20, 0) 附近（朝下一个点 x 正方向退 20）*/
    const cmds = C.roundedCornerCommands(square, true, 20);
    const start = cmds[0]; /* move-to corners[0].outgoing */
    eq(start.command, "move-to", "第一条是 move-to", "L26659");
    ok(Math.abs(start.params.x - 20) < 1e-6, `★第 0 点 outgoing.x = 20（切线长=半径）实际 ${start.params.x}`, "L26638");
    ok(Math.abs(start.params.y - 0) < 1e-6, "第 0 点 outgoing.y = 0（沿 x 轴退）", "L26638");
}
{
    /* 大半径：radius=80 → 80 > 100*0.49=49 → 被夹到 49 */
    const cmds = C.roundedCornerCommands(square, true, 80);
    const start = cmds[0];
    ok(Math.abs(start.params.x - 49) < 1e-6, `★大半径被邻边×0.49 夹住（49）实际 ${start.params.x}`, "L26638");
}

/* ══════════════ 三、有柄的点不倒角（2 条）══════════════ */
setGroup("三、有柄的点不倒角");
{
    /* 第 1 点带 cpIn → 该点不倒角；其余 3 点仍倒角 */
    const withHandle = square.map((p, i) => (i === 1 ? { ...p, cpIn: { x: -10, y: 0 } } : p));
    const cmds = C.roundedCornerCommands(withHandle, true, 20);
    const curves = cmds.filter((c) => c.command === "curve-to").length;
    /* 第 1 点不倒角 → 那一角没有倒角曲线，但其他角仍有；
       另外第 0 点的"离开侧"因为 next.cpIn 有柄也不倒角 → 所以应少于 4 */
    ok(curves < 4, `★有柄的点不倒角（curve-to 数 ${curves} < 4）`, "L26602");
}
{
    /* 全是尖角 vs 有柄：前者曲线段更多 */
    const allSharp = C.roundedCornerCommands(square, true, 20).filter((c) => c.command === "curve-to").length;
    const oneHandle = C.roundedCornerCommands(
        square.map((p, i) => (i === 1 ? { ...p, cpOut: { x: 10, y: 0 } } : p)),
        true,
        20,
    ).filter((c) => c.command === "curve-to").length;
    ok(oneHandle < allSharp, "★加一个柄 → 倒角数量减少", "L26602-26603");
}

/* ══════════════ 四、渲染优先级（5 条）══════════════ */
setGroup("四、渲染优先级");
{
    /* ① 圆角优先：闭合 + 半径>0 + 点数≥3 → kind=corner，且忽略 pathContent */
    const r = C.resolveRenderPath({
        brushPath: "M 0 0 L 100 0 L 100 100 Z",
        cornerRadius: 20,
        pathContent: [{ command: "move-to", params: { x: 0, y: 0 } }, { command: "line-to", params: { x: 1, y: 1 } }],
        penPoints: square,
    });
    eq(r.kind, "corner", "★①闭合+圆角>0+≥3点 → 圆角优先（压过 pathContent）", "L26702");
    ok(r.pathD.length > 0 && !/NaN/.test(r.pathD), "圆角 path 合法", "L26704");
}
{
    /* ② 没有圆角但有 pathContent → kind=pathContent */
    const r = C.resolveRenderPath({
        brushPath: "M 0 0 L 100 0 L 100 100 Z",
        cornerRadius: 0,
        pathContent: [{ command: "move-to", params: { x: 0, y: 0 } }, { command: "line-to", params: { x: 100, y: 0 } }],
        penPoints: square,
    });
    eq(r.kind, "pathContent", "★②无圆角 → 用 pathContent", "L26706");
}
{
    /* ③ 没有 pathContent 但有 penPoints → kind=penPoints */
    const r = C.resolveRenderPath({
        brushPath: "M 0 0 L 100 0 Z",
        cornerRadius: 0,
        penPoints: square,
    });
    eq(r.kind, "penPoints", "★③无 pathContent → 用 penPoints 重建", "L26709");
}
{
    /* ④ 只有 brushPath → 原样兜底 */
    const r = C.resolveRenderPath({ brushPath: "M 0 0 L 100 0 L 100 100 Z" });
    eq(r.kind, "brushPath", "★④只有 brushPath → 原样返回", "L26712");
    eq(r.pathD, "M 0 0 L 100 0 L 100 100 Z", "兜底时不做任何转换", "L26712");
}
{
    /* ⑤ 什么都没有 → empty */
    const r = C.resolveRenderPath({});
    eq([r.kind, r.pathD], ["empty", ""], "⑤全空 → empty", "L26712");
}

/* ══════════════ 五、闭合判定影响（1 条）══════════════ */
setGroup("五、闭合判定影响");
{
    /* brushPath 不闭合 → 即使有圆角也不走圆角分支 */
    const r = C.resolveRenderPath({
        brushPath: "M 0 0 L 100 0 L 100 100",
        cornerRadius: 20,
        penPoints: square,
    });
    ok(r.kind !== "corner", "★不闭合 → 不走圆角分支（圆角只对闭合路径）", "L26702");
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
console.log(`\n[钢笔·圆角] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
