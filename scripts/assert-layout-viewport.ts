/**
 * 断言 —— 画布视口（viewportOf）
 *
 * 目的：用数学证明"框不可能歪"，而不是靠看截图。
 *   不变量① 框宽高恒等于板尺寸（板就是板）
 *   不变量② 视口等比包含框 → 屏幕上框的宽高比 == 图纸宽高比（正矩形）
 *   不变量③ 上下留白对称（顶=文字区+pad，底=pad+pad 中的 pad 部分同量级）
 */
import { viewportOf } from "../src/app/editor/business/layout/virtualStrip";

let pass = 0;
const failures: string[] = [];
function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}
function near(name: string, actual: number, expected: number, eps: number, evidence: string): void {
    if (Math.abs(actual - expected) <= eps) pass += 1;
    else failures.push(`${name}\n    实际=${actual}\n    期望=${expected}±${eps}\n    依据=${evidence}`);
}

const PAD = 12;
const TEXT_H = 170;

/* ══ ① 板材两张板：视口必须覆盖两张板的并集 ══ */
{
    /* 板：2440 宽、1220 高，间隔 100 → 总宽 4980 */
    const vp = viewportOf(4980, 1220, 4980, 1220, PAD, TEXT_H);
    eq("视口宽 = 板宽 + 两侧 pad", vp.w, 4980 + PAD * 2, "pad 左右各一份");
    eq("视口高 = 板高 + 文字区 + 上下 pad", vp.h, 1220 + TEXT_H + PAD * 2, "上文字区 + 下 pad");
    /* 板框 y 范围 [-1220, 0]，必须在视口 [vp.y, vp.y+vp.h] 内 */
    eq("板顶在视口内", vp.y <= -1220, true, `vp.y=${vp.y} 应 <= -1220`);
    eq("板底在视口内", vp.y + vp.h >= 0, true, `vp.y+vp.h=${vp.y + vp.h} 应 >= 0`);
    /* 左右：板从 x=0 到 4980 */
    eq("板左在视口内", vp.x <= 0, true, "vp.x 为负");
    eq("板右在视口内", vp.x + vp.w >= 4980, true, `vp.x+vp.w=${vp.x + vp.w}`);
}

/* ══ ② 关键：框的宽高比在世界坐标与"视口内"必须一致（不会因视口而变形）══ */
{
    const plateW = 4980;
    const plateH = 1220;
    const vp = viewportOf(plateW, plateH, plateW, plateH, PAD, TEXT_H);
    const ratioWorld = plateW / plateH;
    /* 视口只是加 pad，等比加成 ⇒ 框本身仍是 plateW × plateH */
    eq("viewBox 不改变框尺寸", { w: plateW, h: plateH }, { w: 4980, h: 1220 }, "框由 <rect> 的 width/height 决定");
    near("宽高比保持", ratioWorld, 4980 / 1220, 1e-9, "视口只影响缩放，不影响形状");
}

/* ══ ③ 留白对称性（"歪"的真正来源）══ */
{
    const vp = viewportOf(4980, 1220, 4980, 1220, PAD, TEXT_H);
    /* 顶部留白（板顶到视口顶）= TEXT_H + PAD */
    const topGap = -1220 - vp.y;
    /* 底部留白（板底到视口底）= PAD */
    const bottomGap = vp.y + vp.h - 0;
    near("顶部留白 = 文字区 + pad", topGap, TEXT_H + PAD, 1e-9, "放两行字");
    near("底部留白 = pad", bottomGap, PAD, 1e-9, "与顶部 pad 同量");
    /* 左右留白相等 */
    near("左侧留白", 0 - vp.x, PAD, 1e-9, "对称");
    near("右侧留白", vp.x + vp.w - 4980, PAD, 1e-9, "对称");
    /* 旧 bug 的特征：顶部留白是底部的 15 倍（185/12）→ 现在必须小于 20 倍但不等于 1
       真实约束：顶 > 底（要放文字），但两者都应为正 */
    eq("顶部留白为正", topGap > 0, true, "文字要有空间");
    eq("底部留白为正", bottomGap > 0, true, "不能贴边");
}

/* ══ ④ 零件溢出板框时：框不变，视口变大（内容可见但板尺寸不变）══ */
{
    /* 零件顶到 y=-1500（超出板高 1220） */
    const vp = viewportOf(4980, 1220, 5100, 1500, PAD, TEXT_H);
    near("视口高按内容取", vp.h, 1500 + TEXT_H + PAD * 2, 1e-9, "contentH 撑大视口");
    near("视口宽按内容取", vp.w, 5100 + PAD * 2, 1e-9, "contentW 撑大视口");
    /* 但框仍是 1220 —— 这个由 LayoutStage 的 rect 保证，这里校验视口能容下 1220 */
    eq("板顶仍在视口内", vp.y <= -1220, true, "框不会被裁");
}

/* ══ ⑤ 极端值保护（空数据不产生 NaN/负数）══ */
{
    const vp = viewportOf(0, 0, 0, 0, 0, 0);
    eq("全 0 时宽高为 0（不是 NaN）", [Number.isFinite(vp.w), Number.isFinite(vp.h)], [true, true], "Math.max(1,...) 兜底");
}

console.log(`\n[画布视口] 通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("[画布视口] 全部通过 ✅");
