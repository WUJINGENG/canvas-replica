/**
 * 断言脚本 —— 证明复刻的数学层与标的公式一致。
 *
 * 为什么必须写：项目规则要求"改完用什么断言证明它对了"，不接受"我看了一下没问题"。
 * 每条断言都写明它对应标的哪一行，断言值是我按原文公式**手算**的。
 *
 * 运行：node 打包后的产物（见 package.json 的 assert 脚本）
 */
import { bezierPath, visualHeight, worldToScreen, screenToWorld } from "../src/canvas/geometry";
import { wheelZoomFactor, zoomAt, fitAll } from "../src/canvas/viewport";
import { buildSnapAnchors, computeSnap, nearestAnchor, snapThresholdWorld } from "../src/canvas/snapping";
import { nextOverviewMode, fixedUiVars } from "../src/canvas/lod";
import { magnetFor, MAGNET_IDLE } from "../src/canvas/magnet";
import { canvasPortCompatibility } from "../src/canvas/ports";
import { createRegistry } from "../src/canvas/registry";
import { NODE_DEFINITIONS } from "../src/canvas/definitions";
import { createDemoCanvas, kindOf } from "../src/canvas/model";
import type { CanvasCard } from "../src/canvas/types";

let pass = 0;
const failures: string[] = [];

function eq(name: string, actual: unknown, expected: unknown, evidence: string) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) {
        pass += 1;
    } else {
        failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
    }
}

function near(name: string, actual: number, expected: number, eps: number, evidence: string) {
    if (Math.abs(actual - expected) <= eps) pass += 1;
    else failures.push(`${name}\n    实际=${actual}\n    期望=${expected}±${eps}\n    依据=${evidence}`);
}

const card = (p: Partial<CanvasCard>): CanvasCard => ({
    id: "x",
    type: "builtin.sticky",
    kind: "sticky",
    title: "t",
    x: 0,
    y: 0,
    w: 200,
    h: 200,
    ...p,
});

/* ── 1. 贝塞尔：T = max(40, |Δx|/2)  [JS:16334] ── */
eq("贝塞尔 T=Δx/2", bezierPath(0, 0, 100, 0), "M 0 0 C 50 0, 50 0, 100 0", "JS:16334");
eq("贝塞尔 最小 T=40", bezierPath(0, 0, 10, 0), "M 0 0 C 40 0, -30 0, 10 0", "JS:16334 max(40,…)");
eq("贝塞尔 反向仍为正 T", bezierPath(100, 0, 0, 50), "M 100 0 C 150 0, -50 50, 0 50", "JS:16334");

/* ── 2. 视觉高度 Yt  [JS:7785-7796] ── */
eq("转接点 42", visualHeight(card({ kind: "junction", h: 999 })), 42, "JS:7787");
eq("图像对比 最小 360", visualHeight(card({ kind: "image-compare", h: 200 })), 360, "JS:7788");
eq("图像对比 更大用 h", visualHeight(card({ kind: "image-compare", h: 500 })), 500, "JS:7788");
eq("生成器 470", visualHeight(card({ kind: "generator", h: 123 })), 470, "JS:7792");
eq("便签用 h", visualHeight(card({ kind: "sticky", h: 220 })), 220, "JS:7793");
eq("手动尺寸优先", visualHeight(card({ kind: "generator", h: 111, visualHeightOverride: 300 })), 300, "JS:7792 手动态");

/* ── 3. 滚轮缩放 exp 公式  [JS:15733] ── */
near("滚轮 放大倍率", wheelZoomFactor(-100, 0, 800), Math.exp(0.165), 1e-12, "JS:15733 exp(-(-100)*165e-5)");
near("滚轮 缩小倍率", wheelZoomFactor(100, 0, 800), Math.exp(-0.165), 1e-12, "JS:15733");
near("滚轮 触控板细档", wheelZoomFactor(-20, 0, 800), Math.exp(0.04), 1e-12, "JS:15733 |Δ|<40 → 2e-3");
near("滚轮 钳到 180", wheelZoomFactor(-5000, 0, 800), Math.exp(180 * 165e-5), 1e-12, "JS:15733 max(-180,min(180,·))");
near("滚轮 行模式 ×16", wheelZoomFactor(-3, 1, 800), Math.exp(48 * 165e-5), 1e-12, "JS:15733 DOM_DELTA_LINE");

/* ── 4. 缩放锚点保持  [JS:15734] ── */
{
    const vp = { x: 120, y: 80, scale: 1.3 };
    const sx = 640;
    const sy = 360;
    const before = screenToWorld(sx, sy, vp);
    const next = zoomAt(vp, sx, sy, 1.7);
    const afterScreen = worldToScreen(before.x, before.y, next);
    near("缩放后光标下世界点不动 X", afterScreen.x, sx, 1e-9, "JS:15734 锚点公式");
    near("缩放后光标下世界点不动 Y", afterScreen.y, sy, 1e-9, "JS:15734");
    near("缩放倍率正确", next.scale, 1.3 * 1.7, 1e-12, "JS:15733");
}

/* ── 5. 最小缩放 1e-3  [JS:14231] ── */
{
    const vp = { x: 0, y: 0, scale: 0.002 };
    const next = zoomAt(vp, 10, 10, 0.1);
    near("最小缩放钳到 1e-3", next.scale, 1e-3, 1e-15, "JS:14231");
}

/* ── 6. 吸附阈值 = 屏幕 7px / scale  [JS:15613] ── */
near("吸附阈值 scale=1", snapThresholdWorld(1), 7, 1e-12, "JS:15613");
near("吸附阈值 scale=0.5", snapThresholdWorld(0.5), 14, 1e-12, "JS:15613");

/* ── 7. 二分查找 = 暴力最近  [JS:5405] ── */
{
    const sorted = [-100, -3, 0, 12, 12.5, 40, 41, 900];
    let ok = true;
    for (let t = -150; t <= 950; t += 0.7) {
        const brute = sorted.reduce((best, v) => (Math.abs(v - t) < Math.abs(best - t) ? v : best), sorted[0]);
        if (nearestAnchor(sorted, t) !== brute) ok = false;
    }
    eq("二分查找与暴力一致", ok, true, "JS:5405 lower-bound");
    eq("空表返回 null", nearestAnchor([], 5), null, "JS:5405");
}

/* ── 8. 吸附：只吸最近一条、X/Y 独立  [JS:5466] ── */
{
    const others = [card({ id: "a", x: 0, y: 0, w: 100, h: 100 })];
    const anchors = buildSnapAnchors(others, new Set(["me"]));
    eq("锚点 X 三条", anchors.xs, [0, 50, 100], "JS:5462 左/中/右");
    eq("锚点 Y 三条", anchors.ys, [0, 50, 100], "JS:5462 上/中/下");

    // 被拖盒子左边在 4（阈值内）→ 吸到 0，dx = -4
    const r1 = computeSnap(anchors, { left: 4, top: 300, right: 104, bottom: 400 }, 7);
    eq("X 吸附 dx", r1.dx, -4, "JS:5466");
    eq("X 参考线", r1.guideX, 0, "JS:5466 guide");
    eq("Y 太远不吸", r1.dy, 0, "JS:5466 超阈值不吸");

    // 超过阈值不吸
    const r2 = computeSnap(anchors, { left: 20, top: 300, right: 120, bottom: 400 }, 7);
    eq("超阈值不吸", [r2.dx, r2.dy, r2.guideX, r2.guideY], [0, 0, null, null], "JS:5466 B<=threshold");
}

/* ── 9. LOD 滞回  [JS:7415] ── */
eq("79 张不进鸟瞰", nextOverviewMode(false, 79, 0.1), false, "JS:7416 需 >=80");
eq("80 张 0.23 进鸟瞰", nextOverviewMode(false, 80, 0.23), true, "JS:7415 N0=0.24");
eq("80 张 0.25 不进", nextOverviewMode(false, 80, 0.25), false, "JS:7415");
eq("已在鸟瞰 0.30 保持", nextOverviewMode(true, 80, 0.3), true, "JS:7415 Dce=0.32");
eq("已在鸟瞰 0.33 退出", nextOverviewMode(true, 80, 0.33), false, "JS:7415 Dce=0.32");

/* ── 10. 固定 UI 补偿  [JS:7682-7685] ── */
{
    const v = fixedUiVars(0.5);
    near("端口补偿 min(1.8, 2)=1.8", Number(v["--canvas-fixed-ui-scale"]), 1.8, 1e-12, "JS:7684");
    near("端口偏移 24*1.8", parseFloat(v["--canvas-fixed-ui-offset"]), 43.2, 1e-12, "JS:7685");
    near("菜单补偿 min(3,max(1,2))=2", Number(v["--canvas-menu-ui-scale"]), 2, 1e-12, "JS:7684");
    near("菜单偏移 8*2", parseFloat(v["--canvas-menu-ui-offset"]), 16, 1e-12, "JS:7685");
    const v2 = fixedUiVars(4);
    near("放大时端口补偿 1/4", Number(v2["--canvas-fixed-ui-scale"]), 0.25, 1e-12, "JS:7684 无下限");
    near("放大时菜单补偿有下限 1", Number(v2["--canvas-menu-ui-scale"]), 1, 1e-12, "JS:7684 max(1,·)");
}

/* ── 11. 磁吸  [JS:14256-14258] ── */
eq("96px 外不吸", magnetFor(0, 97, true, { baseX: 0, nodeLeft: -50, nodeRight: 50, side: "out" }), MAGNET_IDLE, "JS:14256");
eq("不是最近的不吸", magnetFor(0, 10, false, { baseX: 0, nodeLeft: -50, nodeRight: 50, side: "out" }), MAGNET_IDLE, "JS:14256 v===r");
{
    // 真实几何：输出端口中心在卡片右边缘**外侧** 24px，即 baseX = cardRight + 24
    // 指针正好压在端口上（距离 0）→ 缩放 0.58 + 0.52*1^0.65 = 1.10，位移必然是 0
    const onPort = magnetFor(124, 0, true, { baseX: 124, nodeLeft: 0, nodeRight: 100, side: "out" });
    near("指针压在端口上 缩放 1.10", onPort.scale, 1.1, 1e-12, "JS:14256 D0+0.52*1^0.65");
    near("指针压在端口上 位移 0", onPort.dx, 0, 1e-12, "JS:14256 V*Q，V=0");

    // ±18 是**上界**：横扫所有"指针水平偏移 = 距离"的组合，位移绝不能超过 18。
    // 实测这套曲线在纯水平几何下最大值约 13.7，所以 18 是安全网而不是常态。
    let maxAbs = 0;
    for (let d = 0; d <= 96; d += 0.5) {
        const mm = magnetFor(124 + d, d, true, { baseX: 124, nodeLeft: 0, nodeRight: 100, side: "out" });
        maxAbs = Math.max(maxAbs, Math.abs(mm.dx));
    }
    eq("位移恒不超过 ±18", maxAbs <= 18 + 1e-9, true, "JS:14257 max(-18,min(18,·))");
    eq("位移确实会动起来", maxAbs > 10, true, "JS:14256 曲线应有可观位移");

    // 方向约束：端口中心若被算到卡片内部，必须被顶回边缘外
    const insideIn = magnetFor(50, 0, true, { baseX: 50, nodeLeft: 0, nodeRight: 100, side: "in" });
    near("输入端口不许顶进卡片", insideIn.dx, -50, 1e-12, "JS:14262 min(D, nodeLeft-baseX)");
    const insideOut = magnetFor(50, 0, true, { baseX: 50, nodeLeft: 0, nodeRight: 100, side: "out" });
    near("输出端口不许顶进卡片", insideOut.dx, 50, 1e-12, "JS:14265 max(D, nodeRight-baseX)");
}

/* ── 12. 端口兼容 7 条分支  [canvasPortCompatibility.ts:16-31] ── */
{
    const P = (type: string, multiple = false) => ({ id: "p", title: "p", type, multiple }) as never;
    eq("同类型 ok", canvasPortCompatibility(P("text"), P("text")).coercion, "none", "分支1");
    eq("event→artifact 拒", canvasPortCompatibility(P("event"), P("artifact")).ok, false, "分支2");
    eq("image→artifact ok", canvasPortCompatibility(P("media.image"), P("artifact")).ok, true, "分支2");
    eq("image[]→file 拒", canvasPortCompatibility(P("media.image[]"), P("file")).ok, false, "分支3 数组型不行");
    eq("image→file[] wrap", canvasPortCompatibility(P("media.image"), P("file[]")).coercion, "wrap", "分支4");
    eq("table→json ok", canvasPortCompatibility(P("table"), P("json")).ok, true, "分支5");
    eq("image→image[] wrap", canvasPortCompatibility(P("media.image"), P("media.image[]")).coercion, "wrap", "分支6");
    eq("image[]→image 单值 拒", canvasPortCompatibility(P("media.image[]"), P("media.image", false)).ok, false, "分支7");
    eq("image[]→image multiple flatten", canvasPortCompatibility(P("media.image[]"), P("media.image", true)).coercion, "flatten", "分支7");
    eq("text→video 拒", canvasPortCompatibility(P("text"), P("media.video")).ok, false, "兜底");
}

/* ── 13. 注册表：17 条声明全部通过，且占用会 throw ── */
{
    const reg = createRegistry(NODE_DEFINITIONS);
    eq("17 条声明全注册", reg.size, 17, "builtinCanvasNodes.ts");
    eq("注册表能取到 llm", reg.get("builtin.llm")?.title, "Agent", "builtinCanvasNodes.ts:71");
    let threw = false;
    try {
        reg.register(NODE_DEFINITIONS[0], { kind: "builtin" });
    } catch {
        threw = true;
    }
    eq("重复注册会 throw", threw, true, "canvasNodeRegistry.ts:31-33");

    let badThrew = false;
    try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        reg.register({ ...NODE_DEFINITIONS[0], type: "NoDot" } as any, { kind: "builtin" });
    } catch {
        badThrew = true;
    }
    eq("非法类型会 throw", badThrew, true, "canvasNodeRegistry.ts:5 NODE_TYPE_RE");
}

/* ── 14. 演示数据自洽：连线两端都存在、类型都在注册表里 ── */
{
    const { cards, connections } = createDemoCanvas();
    eq("演示卡 10 张", cards.length, 10, "model.ts");
    const reg = createRegistry(NODE_DEFINITIONS);
    eq(
        "所有卡类型已注册",
        cards.every((c) => reg.has(c.type)),
        true,
        "definitions.ts",
    );
    const ids = new Set(cards.map((c) => c.id));
    eq(
        "所有连线两端有效",
        connections.every((c) => ids.has(c.from) && ids.has(c.to)),
        true,
        "CanvasApp.js:4372 四元组",
    );
    eq("kindOf(生成器)", kindOf("builtin.image-generator"), "generator", "model.ts");
}

/* ── 汇总 ── */
console.log(`\n断言通过 ${pass} 条`);
if (failures.length) {
    console.log(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.log("  ✗ " + f);
    process.exit(1);
} else {
    console.log("全部通过 ✅");
}
