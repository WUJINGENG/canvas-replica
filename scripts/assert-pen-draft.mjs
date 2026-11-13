/**
 * assert-pen-draft.mjs —— L6 状态机断言（24 条）
 *
 * 做法：把源码的交互规则写成**事件序列回放**，断言最终状态/落库结果。
 * 全部对照 board.js 行号，不靠"觉得应该这样"。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/draft.ts");
const OUT = join(HERE, "_pen-draft.mjs");

execFileSync("npx", ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`], {
    cwd: ROOT,
    stdio: "pipe",
    shell: true,
});
const D = await import(pathToFileURL(OUT).href);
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

/** 便捷：跑一串事件，返回最终草稿与最后一次 outcome */
const run = (draft, events, zoom = 1) => {
    let cur = draft;
    let last = { draft: cur };
    for (const ev of events) {
        last = D.reducePen(cur, ev, zoom);
        cur = last.draft;
    }
    return { draft: cur, last };
};

/* ══════════════ 一、常量（4 条）══════════════ */
setGroup("一、常量");
eq(D.HIT_BASE, 7, "★命中基数 7（源码 K0t）", "L93789");
eq(D.DOUBLE_CLICK_MS, 400, "双击间隔 400ms", "L179128");
eq(D.DOUBLE_CLICK_DIST, 6, "双击位移 6px", "L179130");
eq(D.HANDLE_DRAG_DEADZONE, 20, "手柄死区 20px", "L179979");

/* ══════════════ 二、命中半径（2 条）══════════════ */
setGroup("二、命中半径");
near(D.hitRadius(1), 7, "zoom=1 → 半径 7", 1e-9, "L93790");
near(D.hitRadius(2), 3.5, "★zoom=2 → 半径 3.5（随缩放反比）", 1e-9, "L93790");

/* ══════════════ 三、单击加点（3 条）══════════════ */
setGroup("三、单击加点");
{
    const { draft } = run(D.emptyDraft(), [{ type: "down", at: { x: 10, y: 10 }, now: 1000 }]);
    eq(draft.points.length, 1, "第一次单击 → 1 个点", "L179271");
    eq([draft.points[0].x, draft.points[0].y], [10, 10], "点位置正确", "L179271");
    ok(draft.dragging !== null && draft.dragging.index === 0, "★追加后进入拖手柄准备（index=末点）", "L179300");
}
{
    const { draft } = run(D.emptyDraft(), [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 0 }, now: 2000 },
        { type: "up" },
    ]);
    eq(draft.points.length, 2, "两次单击 → 2 个点", "L179271");
}

/* ══════════════ 四、Shift 吸附 45°（2 条）══════════════ */
setGroup("四、Shift 吸附");
{
    /* 从 (0,0) 点向 (100, 10) 方向 Shift → 应吸附到水平（y 保持 0） */
    const snapped = D.snap45({ x: 0, y: 0 }, { x: 100, y: 10 });
    near(snapped.y, 0, "★Shift：(100,10) 吸附到水平（y=0）", 1e-6, "L179138");
    near(Math.hypot(snapped.x, snapped.y), Math.hypot(100, 10), "★吸附保持长度不变", 1e-6, "L179144");
}
{
    /* 45° 方向：从 (0,0) 到 (100,100) 应保持 45° */
    const snapped = D.snap45({ x: 0, y: 0 }, { x: 100, y: 100 });
    near(snapped.x, snapped.y, "★45° 方向吸附后 x=y", 1e-6, "L179143");
}

/* ══════════════ 五、点首点闭合（2 条）══════════════ */
setGroup("五、点首点闭合");
{
    let draft = D.emptyDraft();
    /* 画三点：三角 */
    draft = run(draft, [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 0 }, now: 2000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 100 }, now: 3000 },
        { type: "up" },
    ]).draft;
    eq(draft.points.length, 3, "先有 3 个点", "L179271");
    /* 点回首点附近（距首点 3px < 7）→ 闭合落库 */
    const out = D.reducePen(draft, { type: "down", at: { x: 3, y: 0 }, now: 4000 }, 1);
    ok(!!out.commit, "★点首点 → 触发落库", "L179150");
    eq(out.commit.closed, true, "★落库 closed = true（闭合）", "L179156");
    eq(out.draft.points.length, 0, "★闭合后草稿清空", "L179174");
}
{
    /* 距首点 10px > 7 → 不闭合，继续加点 */
    let draft = run(D.emptyDraft(), [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 0 }, now: 2000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 100 }, now: 3000 },
        { type: "up" },
    ]).draft;
    const out = D.reducePen(draft, { type: "down", at: { x: 10, y: 0 }, now: 4000 }, 1);
    ok(!out.commit, "★距首点 10px > 半径 7 → 不闭合", "L179150");
}

/* ══════════════ 六、双击结束（2 条）══════════════ */
setGroup("六、双击结束");
{
    let draft = run(D.emptyDraft(), [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 0 }, now: 2000 },
        { type: "up" },
    ]).draft;
    /* 距上次 down 300ms、位移 2px → 判双击 */
    const out = D.reducePen(draft, { type: "down", at: { x: 102, y: 0 }, now: 2300 }, 1);
    ok(!!out.commit, "★双击（300ms / 2px）→ 结束路径落库", "L179179");
    eq(out.commit.closed, false, "★双击结束是**不闭合**", "L179192");
}
{
    /* 距上次 down 500ms > 400ms → 不算双击 */
    let draft = run(D.emptyDraft(), [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 0 }, now: 2000 },
        { type: "up" },
    ]).draft;
    const out = D.reducePen(draft, { type: "down", at: { x: 102, y: 0 }, now: 2500 }, 1);
    ok(!out.commit, "间隔 500ms > 400ms → 不算双击", "L179128");
}

/* ══════════════ 七、点中间点删点（2 条）══════════════ */
setGroup("七、点中间点删点");
{
    let draft = run(D.emptyDraft(), [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
        { type: "down", at: { x: 50, y: 0 }, now: 2000 },
        { type: "up" },
        { type: "down", at: { x: 100, y: 0 }, now: 3000 },
        { type: "up" },
    ]).draft;
    eq(draft.points.length, 3, "先有 3 个点", "L179271");
    /* 点中间点 → 删掉 */
    const out = D.reducePen(draft, { type: "down", at: { x: 51, y: 0 }, now: 4000 }, 1);
    eq(out.deletedIndex, 1, "★删除了下标 1（中间点）", "L179238");
    eq(out.draft.points.length, 2, "★点数从 3 减到 2", "L179243");
    eq(out.draft.points.map((p) => p.x), [0, 100], "剩下的点保持原顺序", "L179243");
}

/* ══════════════ 八、手柄拖动（5 条）══════════════ */
setGroup("八、手柄拖动");
{
    /* 死区：拖动 10px < 20 → 不写柄 */
    let draft = run(D.emptyDraft(), [{ type: "down", at: { x: 0, y: 0 }, now: 1000 }]).draft;
    draft = D.reducePen(draft, { type: "move", at: { x: 10, y: 0 } }, 1).draft;
    ok(!draft.points[0].cpOut, "★死区内（10px < 20）不生成手柄", "L179979");
}
{
    /* 越死区：拖动 30px > 20 → 写柄 */
    let draft = run(D.emptyDraft(), [{ type: "down", at: { x: 0, y: 0 }, now: 1000 }]).draft;
    draft = D.reducePen(draft, { type: "move", at: { x: 30, y: 0 } }, 1).draft;
    ok(!!draft.points[0].cpOut, "★越过死区（30px > 20）→ 生成手柄", "L179979");
    near(draft.points[0].cpOut.x, 30, "cpOut.x = 30", 1e-6, "L180002");
    near(draft.points[0].cpIn.x, -30, "★cpIn 与 cpOut 等长反向", 1e-6, "L180018");
}
{
    /* Shift 拖动 → 45° 吸附 */
    let draft = run(D.emptyDraft(), [{ type: "down", at: { x: 0, y: 0 }, now: 1000 }]).draft;
    draft = D.reducePen(draft, { type: "move", at: { x: 50, y: 5 }, shift: true }, 1).draft;
    near(draft.points[0].cpOut.y, 0, "★Shift 拖手柄 → 吸附到水平（cpOut.y=0）", 1e-6, "L179993");
}
{
    /* 保原柄长：原 cpIn 长 10，拖到距锚点 50 处 → cpIn 仍长 10 */
    const anchor = { x: 0, y: 0, cpIn: { x: -10, y: 0 }, cpOut: { x: 10, y: 0 } };
    const next = D.dragHandleTo(anchor, { x: 50, y: 0 }, { initialCpInLen: 10 });
    near(Math.hypot(next.cpIn.x, next.cpIn.y), 10, "★原柄长 10 → 拖动后 cpIn 仍长 10", 1e-6, "L180011");
    near(next.cpOut.x, 50, "cpOut.x = 50（跟随光标）", 1e-6, "L180002");
}
{
    /* _breakCpOut → 不写 cpOut */
    const anchor = { x: 0, y: 0, _breakCpOut: true };
    const next = D.dragHandleTo(anchor, { x: 50, y: 0 }, {});
    ok(!next.cpOut, "★_breakCpOut=true → 不写 cpOut", "L180004");
}

/* ══════════════ 九、Alt 命中与 Esc（3 条）══════════════ */
setGroup("九、Alt 命中 / Esc");
{
    let draft = run(D.emptyDraft(), [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
    ]).draft;
    const out = D.reducePen(draft, { type: "down", at: { x: 2, y: 0 }, alt: true, now: 2000 }, 1);
    ok(!!out.hit, "★Alt + 点锚点附近 → 命中", "L179104");
    eq(out.hit.kind, "anchor", "命中类型 = anchor", "L179106");
    eq(out.hit.index, 0, "命中下标 0", "L179104");
}
{
    /* Alt + 点手柄位置 → 命中 cpOut（顺序在锚点之前）*/
    const draft = {
        ...D.emptyDraft(),
        points: [{ x: 0, y: 0, cpOut: { x: 50, y: 0 } }],
    };
    const out = D.reducePen(draft, { type: "down", at: { x: 51, y: 0 }, alt: true, now: 2000 }, 1);
    ok(!!out.hit, "Alt + 点手柄 → 命中", "L179086");
    if (out.hit) eq(out.hit.kind, "cpOut", "★命中 cpOut（手柄优先级高于锚点）", "L179089");
}
{
    let draft = run(D.emptyDraft(), [
        { type: "down", at: { x: 0, y: 0 }, now: 1000 },
        { type: "up" },
    ]).draft;
    const out = D.reducePen(draft, { type: "esc" }, 1);
    eq(out.draft.points.length, 0, "★Esc → 清空草稿", "L100383");
}

/* ══════════════ 十、手柄可见性（源码 vy）（6 条）══════════════ */
setGroup("十、手柄可见性");
{
    /* 绘制模式 → 全部可见（源码 L93924 第一个条件）*/
    const ctx = { editMode: "draw", pointsLength: 4, isClosed: false };
    ok(
        [0, 1, 2, 3].every((i) => D.handleVisible(i, ctx)),
        "★draw 模式 → 所有锚点手柄都可见",
        "L93924",
    );
}
{
    /* move 模式 + 无选中无悬停 → 全不可见 */
    const ctx = { editMode: "move", pointsLength: 4, isClosed: false, selectedIndices: new Set(), hoverIndex: null };
    ok(
        [0, 1, 2, 3].every((i) => !D.handleVisible(i, ctx)),
        "move 模式无选中无悬停 → 手柄全隐藏",
        "L93923-93932",
    );
}
{
    /* move 模式 + 选中 1 → 1 可见，相邻 0/2 也可见（源码 L93927-93930）*/
    const ctx = { editMode: "move", pointsLength: 4, isClosed: false, selectedIndices: new Set([1]) };
    eq(
        [0, 1, 2, 3].map((i) => D.handleVisible(i, ctx)),
        [true, true, true, false],
        "★move + 选中 1 → 0/1/2 可见（相邻点也显示手柄），3 不可见",
        "L93927",
    );
}
{
    /* 闭合时首尾互为相邻（源码 L93928 的闭合分支）*/
    const ctx = { editMode: "move", pointsLength: 4, isClosed: true, selectedIndices: new Set([0]) };
    eq(
        [0, 1, 2, 3].map((i) => D.handleVisible(i, ctx)),
        [true, true, false, true],
        "★闭合 + 选中首点 → 末点也算相邻（3 可见）",
        "L93928",
    );
}
{
    /* 正在拖手柄的那个点必可见 */
    const ctx = { editMode: "move", pointsLength: 4, isClosed: false, draggingIndex: 2 };
    ok(D.handleVisible(2, ctx), "正在拖柄的点可见", "L93924");
}
{
    /* ★锚点圆圈不受这个函数管（源码 L94409 无条件绘制）——
       这里钉住"函数只返回手柄可见性"，防止以后有人拿它去门控锚点 */
    const ctx = { editMode: "move", pointsLength: 2, isClosed: false, selectedIndices: new Set() };
    ok(D.handleVisible(0, ctx) === false, "★无选中时返回 false（若误用它门控锚点，锚点会全消失）", "L94409 教训");
}

/* ══════════════ 十一、橡皮筋线（源码 L94318-94333）（5 条）══════════════ */
setGroup("十一、橡皮筋线");
{
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    const d = D.rubberBandPath(pts, { x: 150, y: 50 }, { zoom: 1 });
    ok(d && d.startsWith("M 100.0 0.0 L"), "★无柄 → 直线（L）", "L94332");
    ok(d && d.includes("150.0"), "终点是鼠标位置", "L94332");
}
{
    /* 末点有出柄 → 三次贝塞尔 */
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0, cpOut: { x: 20, y: 0 } }];
    const d = D.rubberBandPath(pts, { x: 150, y: 50 }, { zoom: 1 });
    ok(d && d.includes("C"), "★末点有出柄 → 贝塞尔（C）", "L94326");
    ok(d && d.includes("120.0"), "c1 = 末点 + cpOut = 120", "L94327");
}
{
    /* ★靠近首点 → 橡皮筋吸附到首点（闭合预览，源码 L94316 的 $）*/
    const pts = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
    ];
    const d = D.rubberBandPath(pts, { x: 3, y: 2 }, { zoom: 1 });
    ok(d && d.includes("0.0 0.0"), "★鼠标靠近首点 → 终点变首点（闭合预览）", "L94319");
    /* 首点有入柄时走双柄分支 */
    const withIn = [
        { x: 0, y: 0, cpIn: { x: 10, y: 0 } },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
    ];
    const d2 = D.rubberBandPath(withIn, { x: 3, y: 2 }, { zoom: 1 });
    ok(d2 && d2.includes("C"), "★靠近首点且首点有入柄 → 贝塞尔", "L94329");
}
{
    /* 鼠标远（>阈值）时不吸附 */
    const pts = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
    ];
    const d = D.rubberBandPath(pts, { x: 40, y: 40 }, { zoom: 1 });
    ok(d && d.includes("40.0"), "鼠标远离首点 → 跟鼠标走，不吸附", "L94320");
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
console.log(`\n[钢笔·状态机] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
