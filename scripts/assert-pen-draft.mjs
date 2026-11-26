/**
 * assert-pen-draft.mjs —— L6 状态机断言（绘制态 + 编辑态）
 *
 * 做法：把交互规则写成**事件序列回放**，断言最终状态 / 落库 / 回写结果。
 * GB-15（2026-11-26）起交互按行业习惯（Figma / Illustrator / Sketch），用户拍板，
 * 不再照搬研森；与研森不同的条目在说明里标「行业」。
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


const M = (o = {}) => ({ shift: false, alt: false, mod: false, space: false, ...o });
const CTX = { zoom: 1, autoClose: false };
/** 跑一串事件；返回最终状态 + 每步 outcome */
const run = (draft, events, ctx = CTX) => {
    let cur = draft;
    const outs = [];
    for (const ev of events) {
        const o = D.reducePen(cur, ev, ctx);
        outs.push(o);
        cur = o.draft;
    }
    return { draft: cur, outs, last: outs[outs.length - 1] };
};
let T = 1000;
const down = (x, y, mods = {}) => ({ type: "down", at: { x, y }, mods: M(mods), now: (T += 1000) });
const move = (x, y, mods = {}) => ({ type: "move", at: { x, y }, mods: M(mods) });
const up = () => ({ type: "up" });
const click = (x, y, mods) => [down(x, y, mods), up()];
const drag = (x0, y0, x1, y1, mods, upMods) => [down(x0, y0, mods), move(x1, y1, upMods ?? mods), up()];
const commits = (outs) => outs.filter((o) => o.commit).map((o) => o.commit);
const persists = (outs) => outs.filter((o) => o.persist).map((o) => o.persist);

/* ══════════════ 一、常量与换算 ══════════════ */
setGroup("一、常量（屏幕像素）");
eq(D.HIT_PX, 7, "命中半径 7 屏幕像素", "研森 K0t");
eq(D.DOUBLE_CLICK_MS, 400, "双击间隔 400ms", "L179128");
eq(D.DOUBLE_CLICK_PX, 6, "双击距离 6 屏幕像素", "行业");
eq(D.DRAG_THRESHOLD_PX, 3, "拖动阈值 3 屏幕像素", "行业");
near(D.hitRadius(2), 3.5, "zoom=2 → 命中半径 3.5 图像单位", 1e-9);

/* ══════════════ 二、绘制：加点与出柄 ══════════════ */
setGroup("二、绘制：加点与出柄");
{
    const { draft } = run(D.emptyDraft(), [...click(10, 10)]);
    eq(draft.points, [{ x: 10, y: 10 }], "单击 = 无柄尖角点");
}
{
    const { draft } = run(D.emptyDraft(), drag(0, 0, 30, 10));
    eq(draft.points[0], { x: 0, y: 0, cpOut: { x: 30, y: 10 }, cpIn: { x: -30, y: -10 } }, "★按下拖 = 对称柄（平滑点）");
}
{
    /* 拖动阈值随缩放：zoom 8 时拖 15 单位 = 120 屏幕像素 → 必须出柄（旧版 20 图像单位死区会吞掉）*/
    const { draft } = run(D.emptyDraft(), drag(0, 0, 15, 0), { zoom: 8, autoClose: false });
    ok(!!draft.points[0].cpOut, "★放大 8 倍拖 120 屏幕像素 → 出柄（阈值按屏幕像素）", "行业");
    /* zoom 0.25 时拖 6 单位 = 1.5 屏幕像素 → 不出柄 */
    const r2 = run(D.emptyDraft(), drag(0, 0, 6, 0), { zoom: 0.25, autoClose: false });
    ok(!r2.draft.points[0].cpOut, "★缩小到 0.25 拖 1.5 屏幕像素 → 不出柄（不会误出曲线）", "行业");
}
{
    /* Alt 拖动中途按下：入柄冻结，只动出柄 */
    const { draft } = run(D.emptyDraft(), [down(0, 0), move(30, 0), move(30, 30, { alt: true }), up()]);
    eq(draft.points[0].cpIn, { x: -30, y: 0 }, "★拖到一半按 Alt → 入柄冻结（断开对称）", "行业");
    eq(draft.points[0].cpOut, { x: 30, y: 30 }, "出柄继续跟鼠标");
}
{
    /* 只按下 Alt 不动鼠标也生效（mods 事件）*/
    const { draft } = run(D.emptyDraft(), [down(0, 0), move(30, 0), { type: "mods", mods: M({ alt: true }) }, move(0, 30, { alt: true }), up()]);
    eq(draft.points[0].cpIn, { x: -30, y: 0 }, "★修饰键事件实时生效（不必等鼠标移动）");
}
{
    /* 拖动中按住空格 = 移动这个点，柄不变 */
    const { draft } = run(D.emptyDraft(), [down(0, 0), move(20, 0), move(30, 0, { space: true }), move(50, 10, { space: true }), up()]);
    eq({ x: draft.points[0].x, y: draft.points[0].y }, { x: 20, y: 10 }, "★空格：点跟着鼠标平移", "行业");
    eq(draft.points[0].cpOut, { x: 20, y: 0 }, "空格期间柄不变");
}
{
    const { draft } = run(D.emptyDraft(), [...click(0, 0), ...click(100, 8, { shift: true })]);
    near(draft.points[1].y, 0, "Shift 加点 → 45° 吸附（水平）", 1e-9);
}
{
    /* 点在中间已有点上 = 照常加点（不删）*/
    const { draft } = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), ...click(100, 100), ...click(100, 0)]);
    eq(draft.points.length, 4, "★点中间已有点 → 照常加点，不删除", "行业");
}
{
    /* 末点再拖 = 只改出柄，入柄不动 */
    const base = run(D.emptyDraft(), [...click(0, 0), ...drag(100, 0, 130, 0)]).draft;
    const { draft } = run(base, drag(100, 0, 100, 40));
    eq(draft.points[1].cpIn, { x: -30, y: 0 }, "★点末点再拖 → 入柄不变（上一段形状不变）", "行业");
    eq(draft.points[1].cpOut, { x: 0, y: 40 }, "出柄 = 新拖动方向");
    eq(draft.points.length, 2, "不新增点");
}

/* ══════════════ 三、绘制：闭合与结束 ══════════════ */
setGroup("三、绘制：闭合与结束");
{
    const r = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), ...click(100, 100), ...click(2, 1)]);
    eq(commits(r.outs), [{ points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], closed: true }], "★点首点 → 闭合落库");
    eq(r.draft.points.length, 0, "落库后草稿清空");
}
{
    /* 按 Shift 点首点：用鼠标原始位置判，不被吸附带偏 */
    const r = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), ...click(100, 100), ...click(3, 4, { shift: true })]);
    ok(commits(r.outs)[0]?.closed === true, "★Shift + 点首点 → 仍能闭合", "行业");
}
{
    /* 在首点上拖 = 调整闭合处的柄 */
    const r = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), ...click(100, 100), ...drag(0, 0, 0, -20)]);
    const c = commits(r.outs)[0];
    eq(c.points[0].cpIn, { x: -0, y: 20 }, "★首点上拖 → 首点入柄 = 拖动反方向", "行业");
    eq(c.closed, true, "仍是闭合");
}
{
    const evs = [down(0, 0), up(), down(100, 0), up(), { type: "down", at: { x: 102, y: 0 }, mods: M(), now: T + 100 }, up()];
    const r1 = run(D.emptyDraft(), evs, { zoom: 1, autoClose: false });
    eq(commits(r1.outs)[0]?.closed, false, "双击 → 结束（对勾关 → 开放）");
    const r2 = run(D.emptyDraft(), evs, { zoom: 1, autoClose: true });
    eq(commits(r2.outs)[0]?.closed, true, "★双击 → 结束（对勾开 → 闭合）");
}
{
    /* 双击距离随缩放：zoom 4 时 3 单位 = 12 屏幕像素 → 不算双击 */
    T += 5000;
    const evs = [down(0, 0), up(), down(100, 0), up(), { type: "down", at: { x: 103, y: 0 }, mods: M(), now: T + 100 }, up()];
    const r = run(D.emptyDraft(), evs, { zoom: 4, autoClose: false });
    eq(commits(r.outs).length, 0, "★放大 4 倍时相距 12 屏幕像素 → 不当双击", "行业");
}
{
    const base = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0)]).draft;
    const e = D.reducePen(base, { type: "esc" }, CTX);
    eq(e.commit, { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], closed: false }, "★Esc = 结束并保留（不再丢弃整条）", "用户 2026-11-26");
    eq(D.reducePen(base, { type: "esc" }, { zoom: 1, autoClose: true }).commit.closed, true, "Esc 也遵守自动闭合对勾");
    const en = D.reducePen(base, { type: "enter" }, CTX);
    eq(en.commit?.points.length, 2, "回车 = 结束并保留");
    const one = run(D.emptyDraft(), click(5, 5)).draft;
    eq(D.reducePen(one, { type: "esc" }, CTX).commit, undefined, "只有 1 个点 → 画不成路径，丢弃");
    eq(D.reducePen(D.emptyDraft(), { type: "esc" }, CTX).idleEsc, true, "没草稿时 Esc → 交给面板关闭");
}

/* ══════════════ 四、绘制：撤销与临时编辑 ══════════════ */
setGroup("四、绘制：撤销与临时编辑");
{
    const base = run(D.emptyDraft(), [...click(0, 0), ...drag(100, 0, 130, 0), ...click(100, 100)]).draft;
    const u1 = D.reducePen(base, { type: "undo" }, CTX).draft;
    eq(u1.points.length, 2, "★Ctrl+Z → 撤掉最后一个点");
    const u2 = D.reducePen(u1, { type: "delete" }, CTX).draft;
    eq(u2.points.length, 1, "★Backspace/Delete（绘制态）→ 再撤一个（连柄一起，是同一步）");
    eq(D.reducePen(u2, { type: "undo" }, CTX).draft.points.length, 0, "撤到空");
    /* 重做（Ctrl+Shift+Z）：撤几步就能重做几步；有新的一步后重做栈作废 */
    const r1 = D.reducePen(u2, { type: "redo" }, CTX).draft;
    eq(r1.points.length, 2, "★Ctrl+Shift+Z → 重做一步（点回来了）");
    eq(r1.points[1].cpOut, { x: 30, y: 0 }, "重做回来的点带着它的柄");
    eq(D.reducePen(r1, { type: "redo" }, CTX).draft.points.length, 3, "再重做 → 回到 3 点");
    const fresh = run(u2, click(50, 50)).draft;
    eq(fresh.redo.length, 0, "★撤销后又加了点 → 重做栈清空");
    eq(D.reducePen(fresh, { type: "redo" }, CTX).draft.points.length, 2, "重做栈空时 redo 不动");
}
{
    /* Alt + 拖入柄：动的就是入柄（旧版会把出柄拖到鼠标处、入柄翻转）*/
    const base = run(D.emptyDraft(), [...drag(0, 0, 30, 0), ...drag(100, 0, 130, 20)]).draft;
    const { draft } = run(base, [down(70, -20, { alt: true }), move(70, -60, { alt: true }), up()]);
    eq(draft.points[1].cpIn, { x: -30, y: -60 }, "★Alt 拖入柄 → 入柄跟鼠标", "审计 P1-5");
    eq(draft.points[1].cpOut, { x: 30, y: 20 }, "★出柄不动（Alt = 断开）", "审计 P1-6");
    eq(draft.points.length, 2, "不加点");
    eq(D.reducePen(draft, { type: "undo" }, CTX).draft.points[1].cpIn, { x: -30, y: -20 }, "撤销 → 柄复原");
}
{
    const base = run(D.emptyDraft(), [...drag(0, 0, 30, 0), ...click(100, 0)]).draft;
    const { draft } = run(base, click(0, 0, { alt: true }));
    eq(draft.points[0], { x: 0, y: 0 }, "Alt + 点锚点 → 去掉柄（转尖角）");
    eq(draft.points.length, 2, "不加点、不闭合");
}
{
    const base = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), ...click(100, 100)]).draft;
    const { draft } = run(base, [down(100, 0, { mod: true }), move(120, 10, { mod: true }), up()]);
    eq({ x: draft.points[1].x, y: draft.points[1].y }, { x: 120, y: 10 }, "★Ctrl/⌘ 拖已放的点 → 移动它", "Illustrator");
    eq(D.reducePen(draft, { type: "undo" }, CTX).draft.points[1].x, 100, "撤销 → 回原位");
}

/* ══════════════ 五、编辑态：选择 ══════════════ */
setGroup("五、编辑态：选择");
const SQ = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
const ed = () => D.editDraft("c1", SQ, true);
{
    const { draft } = run(ed(), click(100, 0));
    eq(draft.selected, [1], "点锚点 → 单选");
    const s2 = run(draft, click(100, 100, { shift: true })).draft;
    eq(s2.selected, [1, 2], "Shift + 点 → 加选");
    eq(run(s2, click(100, 0, { shift: true })).draft.selected, [2], "Shift 再点 → 减选");
    eq(run(s2, click(100, 0)).draft.selected, [1], "★多选里单击某点（不拖）→ 只选它");
    eq(run(s2, click(50, 50)).draft.selected, [], "点空白 → 取消选择");
}
{
    const { draft } = run(ed(), drag(-10, -10, 110, 20));
    eq(draft.selected, [0, 1], "★框选 → 选中框内点");
    const add = run(draft, drag(-10, 90, 10, 110, { shift: true })).draft;
    eq(add.selected, [0, 1, 3], "Shift 框选 → 追加");
}

/* ══════════════ 六、编辑态：改形 ══════════════ */
setGroup("六、编辑态：改形");
{
    const sel = run(ed(), [...click(100, 0), ...click(100, 100, { shift: true })]).draft;
    const r = run(sel, [down(100, 100), move(110, 105), up()]);
    eq([r.draft.points[1], r.draft.points[2]], [{ x: 110, y: 5 }, { x: 110, y: 105 }], "★拖锚点 → 所有选中点一起移动");
    eq(persists(r.outs).length, 1, "拖完回写一次");
    eq(persists(r.outs)[0].targetId, "c1", "回写的是正在编辑的那条");
    const u = D.reducePen(r.draft, { type: "undo" }, CTX);
    eq(u.draft.points[1], { x: 100, y: 0 }, "★Ctrl+Z → 回到拖之前");
    ok(!!u.persist, "撤销也回写");
    const re = D.reducePen(u.draft, { type: "redo" }, CTX);
    eq(re.draft.points[1], { x: 110, y: 5 }, "★Ctrl+Shift+Z → 重做这次拖动");
    ok(!!re.persist && re.persist.targetId === "c1", "重做也回写同一条");
}
{
    /* 带显式平滑标记的点（来自轮廓数据 type=smooth，两柄不等长）：联动；Alt 拖 → 转尖角 */
    const pts = [{ x: 0, y: 0, smooth: true, cpIn: { x: -10, y: 0 }, cpOut: { x: 30, y: 0 } }, { x: 100, y: 0, smooth: false }];
    const base = run(D.editDraft("c5", pts, false), click(0, 0)).draft;
    const r = run(base, [down(30, 0), move(0, 30), up()]);
    near(r.draft.points[0].cpIn.y, -10, "★type=smooth 的不等长柄 → 对侧联动、保持自己的长度 10", 1e-9);
    const r2 = run(base, [down(30, 0), move(0, 30, { alt: true }), up()]);
    eq([r2.draft.points[0].cpIn, r2.draft.points[0].smooth], [{ x: -10, y: 0 }, false], "★拖到一半按 Alt → 对侧不动、点转尖角");
    eq(persists(r2.outs)[0].points[0].smooth, false, "回写载荷带着 smooth=false");
    const conv = run(D.editDraft("c5", pts, false), [down(100, 0, { alt: true }), move(100, 30, { alt: true }), up()]).draft;
    eq(conv.points[1].smooth, true, "Alt + 拖尖角锚点拉出对称柄 → 标记变平滑");
    eq(run(conv, click(100, 0, { alt: true })).draft.points[1], { x: 100, y: 0, smooth: false }, "Alt + 单击 → 去柄、标记变尖角");
}
{
    /* 装配层的提示（例如点到带孔的轮廓）*/
    const n = D.reducePen(D.editDraft("", [], false), { type: "notice", text: "带孔的轮廓暂不能编辑锚点" }, CTX).draft;
    eq(n.notice, "带孔的轮廓暂不能编辑锚点", "notice 事件 → 面板显示原因");
}
{
    const r = run(ed(), [down(100, 0), move(101, 0), up()], { zoom: 1, autoClose: false });
    eq(persists(r.outs).length, 0, "移动不到拖动阈值 → 不算编辑、不回写");
}
{
    /* 点线段插点：直线段插无柄点，形状不变 */
    const r = run(ed(), click(50, 0));
    eq(r.draft.points.length, 5, "★点线段 → 插入一个点");
    eq(r.draft.points[1], { x: 50, y: 0 }, "插在点击处（直线段不造柄）");
    eq(r.draft.selected, [1], "新点被选中");
    eq(persists(r.outs).length, 1, "插点回写");
}
{
    /* 平滑点拖柄：对侧保持长度反向；Alt 断开 */
    const smooth = [{ x: 0, y: 0, cpIn: { x: -10, y: 0 }, cpOut: { x: 20, y: 0 } }, { x: 100, y: 0 }];
    const sm = [{ x: 0, y: 0, cpIn: { x: -20, y: 0 }, cpOut: { x: 20, y: 0 } }, { x: 100, y: 0 }];
    const base = run(D.editDraft("c2", sm, false), click(0, 0)).draft;
    const r = run(base, [down(20, 0), move(0, 40), up()]);
    eq(r.draft.points[0].cpOut, { x: 0, y: 40 }, "拖出柄 → 出柄跟鼠标");
    near(r.draft.points[0].cpIn.y, -20, "★平滑点 → 入柄反向联动、保持原长度", 1e-9, "行业");
    const r2 = run(base, [down(20, 0, { alt: true }), move(0, 40, { alt: true }), up()]);
    eq(r2.draft.points[0].cpIn, { x: -20, y: 0 }, "★Alt 拖柄 → 对侧不动（断开）", "行业");
    void smooth;
}
{
    const r = run(ed(), [down(100, 0, { alt: true }), move(100, 30, { alt: true }), up()]);
    eq(r.draft.points[1].cpOut, { x: 0, y: 30 }, "Alt + 拖锚点 → 拉出出柄");
    eq(r.draft.points[1].cpIn, { x: -0, y: -30 }, "…以及对称的入柄");
    const back = run(r.draft, click(100, 0, { alt: true })).draft;
    eq(back.points[1], { x: 100, y: 0 }, "Alt + 单击锚点 → 去掉柄");
}
{
    const r = run(ed(), [{ type: "dblclick", at: { x: 100, y: 0 } }]);
    ok(D.reducePen(ed(), { type: "dblclick", at: { x: 100, y: 0 } }, CTX).persist, "双击锚点 → 回写");
    ok(!!r.draft.points[1].cpOut && !!r.draft.points[1].cpIn, "★双击尖角点 → 变平滑（生成对称柄）");
    const back = run(r.draft, [{ type: "dblclick", at: { x: 100, y: 0 } }]).draft;
    eq(back.points[1], { x: 100, y: 0 }, "★再双击 → 回尖角");
}
{
    const sel = run(ed(), click(100, 0)).draft;
    const r = D.reducePen(sel, { type: "delete" }, CTX);
    eq(r.draft.points.length, 3, "★Delete → 删选中点");
    ok(!!r.persist, "删点回写");
    const tri = run(D.editDraft("c3", SQ.slice(0, 3), true), click(100, 0)).draft;
    const r2 = D.reducePen(tri, { type: "delete" }, CTX);
    eq(r2.draft.points.length, 3, "★闭合路径只剩 3 点 → 拒绝再删");
    ok(!r2.persist && !!r2.draft.notice, "拒绝时不回写、给出提示");
}
{
    const sel = run(ed(), click(100, 0)).draft;
    const ev = D.keyToPenEvent({ key: "ArrowRight", shift: true, mod: false }, sel);
    eq(ev, { type: "nudge", dx: 10, dy: 0 }, "Shift + → = 微调 10px");
    const r = D.reducePen(sel, { type: "nudge", dx: 1, dy: 0 }, CTX);
    eq(r.draft.points[1].x, 101, "★方向键微调选中点");
    ok(!!r.persist, "微调回写");
}
{
    const sel = run(ed(), click(100, 0)).draft;
    const e1 = D.reducePen(sel, { type: "esc" }, CTX).draft;
    eq([e1.mode, e1.selected], ["edit", []], "★Esc 第一下 → 取消选择");
    eq(D.reducePen(e1, { type: "esc" }, CTX).draft.mode, "draw", "Esc 第二下 → 退出编辑");
    /* 拖到一半按 Esc：取消这次拖动，回到按下前，不回写 */
    const mid = run(sel, [down(100, 0), move(140, 30)]).draft;
    const c = D.reducePen(mid, { type: "esc" }, CTX);
    eq([c.draft.points[1], c.draft.drag, c.draft.mode], [{ x: 100, y: 0 }, null, "edit"], "★拖到一半 Esc → 取消拖动、留在编辑态");
    ok(!c.persist && D.reducePen(c.draft, { type: "up" }, CTX).persist === undefined, "取消的拖动不回写（松手也不）");
    const ins = run(ed(), [down(50, 0), move(50, 40)]).draft;
    eq(D.reducePen(ins, { type: "esc" }, CTX).draft.points.length, 4, "点线段插点后拖到一半 Esc → 插的点也撤掉");
}
{
    /* 正在画的草稿进编辑：先收尾落库，不丢点 */
    const base = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0)]).draft;
    const r = D.reducePen(base, { type: "beginEdit", targetId: "c9", points: SQ, closed: true }, CTX);
    eq(r.commit?.points.length, 2, "★画到一半切编辑 → 草稿先落库");
    eq([r.draft.mode, r.draft.targetId], ["edit", "c9"], "随后进入编辑态");
}

/* ══════════════ 七、键盘映射 ══════════════ */
setGroup("七、键盘映射");
{
    const dr = D.emptyDraft();
    eq(D.keyToPenEvent({ key: "Backspace", shift: false, mod: false }, dr), { type: "delete" }, "Backspace → delete");
    eq(D.keyToPenEvent({ key: "z", shift: false, mod: true }, dr), { type: "undo" }, "Ctrl+Z → undo");
    eq(D.keyToPenEvent({ key: "Z", shift: true, mod: true }, dr), { type: "redo" }, "★Ctrl+Shift+Z → redo");
    eq(D.keyToPenEvent({ key: "y", shift: false, mod: true }, dr), { type: "redo" }, "Ctrl+Y → redo");
    eq(D.keyToPenEvent({ key: "ArrowLeft", shift: false, mod: false }, dr), null, "绘制态方向键不处理");
    eq(D.keyToPenEvent({ key: "Escape", shift: false, mod: false }, dr), { type: "esc" }, "Esc → esc");
}

/* ══════════════ 八、光标语义 ══════════════ */
setGroup("八、光标语义");
{
    const tri = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), ...click(100, 100), move(2, 2)]).draft;
    eq(D.penCursorKind(tri, M(), 1), "close", "★靠近首点 → 闭合光标");
    const far = run(tri, [move(50, 60)]).draft;
    eq(D.penCursorKind(far, M(), 1), "pen", "其余 → 钢笔");
    const e = run(ed(), [move(50, 1)]).draft;
    eq(D.penCursorKind(e, M(), 1), "add", "★编辑态悬停线段 → 加点光标");
    const a = run(ed(), [move(100, 1)]).draft;
    eq(D.penCursorKind(a, M(), 1), "move", "悬停锚点 → 移动光标");
    eq(D.penCursorKind(a, M({ alt: true }), 1), "convert", "悬停锚点 + Alt → 转换光标");
    const n = run(ed(), [move(50, 50)]).draft;
    eq(D.penCursorKind(n, M(), 1), "select", "空白处 → 默认箭头");
}

/* ══════════════ 九、手柄可见性（源码 vy）══════════════ */
setGroup("九、手柄可见性");
{
    const ctx = { editMode: "draw", pointsLength: 4, isClosed: false };
    ok([0, 1, 2, 3].every((i) => D.handleVisible(i, ctx)), "draw 模式 → 全部可见", "L93924");
    const c2 = { editMode: "move", pointsLength: 4, isClosed: false, selectedIndices: new Set([1]) };
    eq([0, 1, 2, 3].map((i) => D.handleVisible(i, c2)), [true, true, true, false], "选中 1 → 0/1/2 可见", "L93927");
    const c3 = { editMode: "move", pointsLength: 4, isClosed: true, selectedIndices: new Set([0]) };
    eq([0, 1, 2, 3].map((i) => D.handleVisible(i, c3)), [true, true, false, true], "闭合：首尾相邻", "L93928");
    const c4 = { editMode: "move", pointsLength: 2, isClosed: false, selectedIndices: new Set() };
    ok(D.handleVisible(0, c4) === false, "无选中 → 不显示（只管手柄，不门控锚点）", "L94409");
}

/* ══════════════ 十、橡皮筋线 ══════════════ */
setGroup("十、橡皮筋线");
{
    const base = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), move(150, 50)]).draft;
    const d = D.rubberBandPath(base, 1);
    ok(d && d.startsWith("M 100.0 0.0 L") && d.includes("150.0"), "无柄 → 直线到鼠标", "L94332");
    const tri = run(D.emptyDraft(), [...click(0, 0), ...click(100, 0), ...click(100, 100), move(3, 2)]).draft;
    ok(D.rubberBandPath(tri, 1).includes("0.0 0.0"), "★靠近首点 → 吸附首点（闭合预览）", "L94319");
    const dragging = run(D.emptyDraft(), [...click(0, 0), down(100, 0), move(120, 0)]).draft;
    eq(D.rubberBandPath(dragging, 1), null, "拖柄过程中不画橡皮筋");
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
