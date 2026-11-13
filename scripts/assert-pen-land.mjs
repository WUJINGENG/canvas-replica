/**
 * assert-pen-land.mjs —— L3 落库层断言（28 条）
 *
 * 重点验证三件事（都是源码里最容易做错的地方）：
 * ① 闭合阈值：首尾 9px → 闭合；11px → 不闭合（阈值 10，不是 1e-6）
 * ② _penPoints 是局部坐标、_brushPoints 是世界坐标（两者并存）
 * ③ 平滑标记：两柄反向等长 → true
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/land.ts");
const OUT = join(HERE, "_pen-land.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const L = await import(pathToFileURL(OUT).href);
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
const ok = (cond, label, src = "") => {
    results.push({ group, label, pass: !!cond, actual: cond, expected: true, src });
};

/* ══════════════ 一、闭合阈值（6 条，本步最关键）══════════════ */
setGroup("一、★闭合阈值 10px");
{
    /* 首尾相距 9px → 应闭合 */
    const p9 = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 9, y: 0 }];
    ok(L.shouldAutoClose(p9) === true, "★首尾 9px → 自动闭合", "L211307");

    /* 首尾相距 11px → 不闭合 */
    const p11 = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 11, y: 0 }];
    ok(L.shouldAutoClose(p11) === false, "★首尾 11px → 不闭合", "L211307");

    /* 刚好 10px → 边界（< 10 才算，所以 10 不闭合） */
    const p10 = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 0 }];
    ok(L.shouldAutoClose(p10) === false, "首尾恰好 10px → 不闭合（用 < 不是 <=）", "L211307");

    eq(L.shouldAutoClose([{ x: 0, y: 0 }]), false, "单点不闭合", "L211307");
    eq(L.shouldAutoClose(p11, true), true, "forceClosed 强制闭合", "L211307");
    eq(L.AUTO_CLOSE_PX, 10, "阈值常量 = 10", "L211307");
}

/* ══════════════ 二、平滑标记初值（5 条）══════════════ */
setGroup("二、平滑标记初值");
{
    /* 两柄反向等长 → 平滑 */
    const smooth = [{ x: 0, y: 0, cpIn: { x: -10, y: 0 }, cpOut: { x: 10, y: 0 } }];
    eq(L.initialSmoothFlags(smooth), [true], "★两柄反向等长 → 平滑", "L211339");

    /* 两柄同向 → 尖角 */
    const corner = [{ x: 0, y: 0, cpIn: { x: 10, y: 0 }, cpOut: { x: 10, y: 0 } }];
    eq(L.initialSmoothFlags(corner), [false], "两柄同向 → 尖角", "L211339");

    /* 只有一侧柄 → 尖角 */
    eq(L.initialSmoothFlags([{ x: 0, y: 0, cpOut: { x: 10, y: 0 } }]), [false], "只有一侧柄 → 尖角", "L211339");
    eq(L.initialSmoothFlags([{ x: 0, y: 0 }]), [false], "无柄 → 尖角", "L211339");

    /* 反向但长度差很多（和向量 > 0.5）→ 尖角 */
    const uneven = [{ x: 0, y: 0, cpIn: { x: -2, y: 0 }, cpOut: { x: 10, y: 0 } }];
    eq(L.initialSmoothFlags(uneven), [false], "★反向但长度差大 → 尖角（和向量不接近零）", "L211339");
}

/* ══════════════ 三、绘制落库快照（9 条）══════════════ */
setGroup("三、绘制落库快照");
{
    const pts = [
        { x: 50, y: 60 },
        { x: 150, y: 60 },
        { x: 150, y: 160 },
    ];
    const snap = L.buildBrushSnapshot(pts);
    ok(!!snap, "3 点 → 能出快照", "L211289");
    eq(snap.x, 50, "快照 x = 包围盒 minX", "L211323");
    eq(snap.y, 60, "快照 y = 包围盒 minY", "L211324");
    eq(snap.width, 100, "快照 width = 包围盒宽", "L211310");
    eq(snap.height, 100, "快照 height = 包围盒高", "L211311");
}
{
    /* ★局部 vs 世界并存 */
    const pts = [
        { x: 50, y: 60 },
        { x: 150, y: 60 },
    ];
    const snap = L.buildBrushSnapshot(pts);
    eq(snap.penPoints[0], { x: 0, y: 0, cpIn: undefined, cpOut: undefined }, "★_penPoints 是局部坐标（首点 = 0,0）", "L211293");
    eq(snap.brushPoints[0], { x: 50, y: 60 }, "★_brushPoints 是世界坐标（首点 = 50,60）", "L211329");
}
{
    const snap = L.buildBrushSnapshot([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
    ]);
    eq(snap.closed, false, "首尾远 → 不闭合", "L211307");
    ok(typeof snap.brushPath === "string" && snap.brushPath.startsWith("M"), "brushPath 以 M 开头", "L211309");
    ok(Array.isArray(snap.pathContent) && snap.pathContent.length >= 2, "pathContent 有内容", "L211308");
}
{
    eq(L.buildBrushSnapshot([{ x: 0, y: 0 }]), null, "单点 → null", "L211289");
    eq(L.buildBrushSnapshot([]), null, "空数组 → null", "L211289");
}

/* ══════════════ 四、闭合时的快照（3 条）══════════════ */
setGroup("四、闭合快照");
{
    /* 首尾重合 → 闭合 → brushPath 带 Z */
    const pts = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 0 },
    ];
    const snap = L.buildBrushSnapshot(pts);
    eq(snap.closed, true, "首尾重合 → 闭合", "L211307");
    ok(/Z$/.test(snap.brushPath), "★闭合 → brushPath 以 Z 结尾", "L21566");
    /* 闭合时命令流最后一条回到首点（局部 0,0） */
    const last = snap.pathContent[snap.pathContent.length - 1];
    near(last.params.x, 0, "闭合段回到首点 x=0", 1e-9, "L21235");
    near(last.params.y, 0, "闭合段回到首点 y=0", 1e-9, "L21235");
}

/* ══════════════ 五、编辑后重算（5 条）══════════════ */
setGroup("五、编辑后重算");
{
    const box = { x: 10, y: 20, width: 100, height: 50, originalWidth: 100, originalHeight: 50 };
    /* 一条三角形命令流（世界坐标） */
    const cmds = [
        { command: "move-to", params: { x: 10, y: 20 } },
        { command: "line-to", params: { x: 110, y: 20 } },
        { command: "line-to", params: { x: 110, y: 70 } },
    ];
    const snap = L.patchPathSnapshot(box, cmds);
    ok(!!snap, "能重算", "L99703");
    eq(snap.penPoints.length, 3, "★平移后锚点数不变", "L99717");
    eq(snap.penPoints[0], { x: 0, y: 0 }, "★命令流平移到原点（首点变 0,0）", "L99727");
    eq(snap.closed, false, "不闭合", "L99739");
    ok(snap.originalWidth > 0 && snap.originalHeight > 0, "原始尺寸有效", "L99771");
}
{
    const box = { x: 0, y: 0, width: 100, height: 100, originalWidth: 100, originalHeight: 100 };
    /* 首尾重合 → 闭合判定 */
    const cmds = [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "line-to", params: { x: 50, y: 0 } },
        { command: "line-to", params: { x: 0, y: 0 } },
    ];
    const snap = L.patchPathSnapshot(box, cmds);
    eq(snap.closed, true, "★首尾重合 → 闭合（1e-6 判定）", "L99739");
}
{
    eq(L.patchPathSnapshot({ x: 0, y: 0, width: 10, height: 10, originalWidth: 10, originalHeight: 10 }, []), null, "空命令 → null", "L99704");
}

/* ══════════════ 六、命令流反推平滑（3 条）══════════════ */
setGroup("六、命令流反推平滑");
{
    /* 三点，中间点两柄反向 → 中间点应平滑 */
    const cmds = [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "curve-to", params: { x: 50, y: 0, c1x: 10, c1y: 0, c2x: 40, c2y: 0 } },
        { command: "curve-to", params: { x: 100, y: 0, c1x: 60, c1y: 0, c2x: 90, c2y: 0 } },
    ];
    const pts = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }];
    const flags = L.smoothFlagsFromCommands(cmds, pts);
    eq(flags.length, 3, "标记数量 = 锚点数", "L22421");
    ok(Array.isArray(flags) && flags.every((x) => typeof x === "boolean"), "全是布尔值", "L22421");
}
{
    eq(L.smoothFlagsFromCommands([], []), [], "空输入 → 空数组", "L22399");
    eq(L.smoothFlagsFromCommands([{ command: "move-to", params: { x: 0, y: 0 } }], [{ x: 0, y: 0 }]), [false], "只有 move-to → 全 false", "L22400");
}

/* ══════════════ 七、自动闭合对勾（4 条）══════════════ */
setGroup("七、自动闭合对勾");
/* ★这个开关源码没有（三个反编译文件搜 自动闭合/闭合/autoClose 零命中），
   是按用户 2026-11-13 要求新增的。判定逻辑简单，但必须钉住：
   否则"勾了不闭合"或"没勾却闭合"这类错只能靠肉眼发现。 */
eq(L.shouldCloseOnFinish(true, 3), true, "★对勾开 + 3 点 → 结束时应闭合", "新增规则");
eq(L.shouldCloseOnFinish(true, 1), false, "对勾开但只有 1 点 → 不闭合（连线段都没有）", "边界");
eq(L.shouldCloseOnFinish(false, 5), false, "★对勾关 + 5 点 → 结束时应为开放路径", "新增规则");
eq(L.shouldCloseOnFinish(true, 2), true, "对勾开 + 2 点 → 闭合（会得到 3 条命令：move+line+闭合线）", "边界");

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) { console.log(`\n── ${r.group} ──`); last = r.group; }
    const mark = r.pass ? "✅" : "❌";
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${mark} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(`\n[钢笔·落库] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
