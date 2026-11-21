/**
 * assert-group-arrange.ts —— 「整理后组框重算」+ 排列算法的断言
 *
 * ══════════ 2026-11-21 v2：算法按小云雀真实结构重写 ══════════
 *   第一版我把三套 gap 混成一个 24，是错的。现在按原样分三套：
 *     ① f()  简单行列：40 / 40
 *     ② L()  网格布局：120 / 80
 *     ③ F()  导图族  ：横向 240/96、纵向 48/480
 *   并补上小云雀真正有的：
 *     · grid 用「最大宽/高 + gap」做等宽等高网格（原来是按行高，错）
 *     · 重叠松弛 relaxOverlaps（等价 C()）
 *
 * 断言分两部分：
 *   A. 源码结构：整理路径必须重算组框（防回归）
 *   B. 算法正确性：对齐 6 方向、等距分布、5 种排列、重叠松弛、边界
 */

import { readFileSync } from "node:fs";
import {
    alignDeltas,
    distributeDeltas,
    arrangePositions,
    arrangeSimple,
    arrangeGridLayout,
    arrangeDirectedCluster,
    relaxOverlaps,
    ARRANGE_LAYOUTS,
    ARRANGE_LABEL,
    ALIGN_LABEL,
    GAP_F_SIMPLE,
    GAP_L_GRID_H,
    GAP_L_GRID_V,
    GAP_F_DC_HORIZONTAL,
    GAP_F_DC_VERTICAL,
    RELAX_NODE_GAP,
    type ArrangeRect,
} from "@/app/editor/business/groupArrange";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const read = (p: string) => readFileSync(p, "utf8");
const strip = (s: string) =>
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

const rect = (id: string, x: number, y: number, w = 100, h = 50): ArrangeRect => ({ id, x, y, w, h });
const posOf = (arr: { id: string; x: number; y: number }[], id: string) => arr.find((p) => p.id === id)!;
const dOf = (arr: { id: string; dx: number; dy: number }[], id: string) => arr.find((p) => p.id === id)!;

/* ═══════════════════════════════════════════════════════════════════
 * A. 源码结构：整理路径必须重算组框（这是用户报的 bug 的修复）
 * ═══════════════════════════════════════════════════════════════════ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    const body = (() => {
        const i = stage.indexOf("const runOrganize =");
        if (i < 0) return "";
        const rest = stage.slice(i + 10);
        const j = rest.indexOf("\n    const arrangeGroupContents");
        return j > 0 ? rest.slice(0, j) : rest.slice(0, 4000);
    })();
    ok("A0 找到 runOrganize", body.length > 200);
    /*
     * ★ 2026-11-22 实现换成小云雀算法后，这些断言跟着改：
     *   旧实现「整理后重算组框」有个漏：只收集成员所属的组，组卡自己被移动时收不到
     *   → 组框与成员分离（每点一次整理漂一次）。
     *   新实现改成「组卡位移 → 成员按同一位移平移」，相对关系不变，
     *   **不需要**再重算组框（少一次计算，也不会分离）。
     */
    ok("A1 ★画布级整理调 canvasAutoLayout（小云雀算法，唯一模式）", /canvasAutoLayout\(/.test(body));
    ok("A2 ★组卡位移建成 groupDelta 表（布局结果 vs 当前位置）", /groupDelta\.set\(id, \{ dx: p\.x - n\.x, dy: p\.y - n\.y \}\)/.test(body));
    ok("A3 ★成员按所属组位移平移（不再依赖组框重算）", /n\.x \+ dx/.test(body) && /n\.y \+ dy/.test(body));
    ok("A4 ★沿 groupId 上溯累加位移（支持嵌套组）", /while \(gid && !seen\.has\(gid\)\)/.test(body));
    ok("A5 有防环（seen）", /seen\.has\(gid\)/.test(body));
    ok("A6 ★不再手算组框 min/max（成员跟随即可，无需重算）", !/Math\.min\(\.\.\.(kids|members)\.map/.test(body));
}

/* ═══════════════════════════════════════════════════════════════════
 * B1. 三套 gap 常量（对照小云雀原式）
 * ═══════════════════════════════════════════════════════════════════ */
{
    ok("B1.1 f() 简单行列默认 gap = 40（标的 `i?.horizontalGap ?? 40`）", GAP_F_SIMPLE === 40);
    ok("B1.2 L() 网格默认 hGap = 120（标的 `t?.horizontalGap ?? 120`）", GAP_L_GRID_H === 120);
    ok("B1.3 L() 网格默认 vGap = 80（标的 `t?.verticalGap ?? 80`）", GAP_L_GRID_V === 80);
    ok("B1.4 导图横向 gap 240/96（标的 F()）",
        GAP_F_DC_HORIZONTAL.horizontalGap === 240 && GAP_F_DC_HORIZONTAL.verticalGap === 96);
    ok("B1.5 导图纵向 gap 48/480（标的 F()）",
        GAP_F_DC_VERTICAL.horizontalGap === 48 && GAP_F_DC_VERTICAL.verticalGap === 480);
    ok("B1.6 松弛默认 nodeGap = 40", RELAX_NODE_GAP === 40);
}

/* ═══════════════════════════════════════════════════════════════════
 * B2. 对齐 6 方向（逐条对照 alignNodes 的 case）
 * ═══════════════════════════════════════════════════════════════════ */
{
    /* 包围盒：minX=0, maxX=280, minY=0, maxY=230 */
    const rects = [rect("a", 0, 0, 100, 50), rect("b", 50, 100, 60, 40), rect("c", 200, 200, 80, 30)];

    const left = alignDeltas(rects, "left");
    ok("B2.1 left: dx = minX - x，dy=0", dOf(left, "b").dx === -50 && dOf(left, "c").dx === -200);
    ok("B2.2 left 不动 y", left.every((d) => d.dy === 0));

    const center = alignDeltas(rects, "center");
    /* 中心线 140；a 中心 50 → 90 */
    ok("B2.3 center: 对齐到包围盒中心线", dOf(center, "a").dx === 90);

    const right = alignDeltas(rects, "right");
    ok("B2.4 right: dx = maxX - (x+w)", dOf(right, "a").dx === 180 && dOf(right, "c").dx === 0);

    const top = alignDeltas(rects, "top");
    ok("B2.5 top: dy = minY - y，dx=0", dOf(top, "b").dy === -100 && top.every((d) => d.dx === 0));

    const middle = alignDeltas(rects, "middle");
    /* 中线 115；a 中心 25 → 90 */
    ok("B2.6 middle: 对齐到包围盒中线", dOf(middle, "a").dy === 90);

    const bottom = alignDeltas(rects, "bottom");
    ok("B2.7 bottom: dy = maxY - (y+h)", dOf(bottom, "a").dy === 180 && dOf(bottom, "c").dy === 0);
}

/* ═══════════════════════════════════════════════════════════════════
 * B3. 等距分布（对照 distributeNodes）
 * ═══════════════════════════════════════════════════════════════════ */
{
    /* 已aligned：0/200/400，宽 100 → gap 100，中间项不用动 */
    const aligned = distributeDeltas([rect("a", 0, 0), rect("b", 200, 0), rect("c", 400, 0)], "horizontal");
    ok("B3.1 首尾不动", dOf(aligned, "a").dx === 0 && dOf(aligned, "c").dx === 0);
    ok("B3.2 已aligned时中间项不动", dOf(aligned, "b").dx === 0);

    /* 不aligned：0/120/400 → span 500, used 300, gap 100 → b 应到 200 */
    const misaligned = distributeDeltas([rect("a", 0, 0), rect("b", 120, 0), rect("c", 400, 0)], "horizontal");
    ok("B3.3 ★misaligned时中间项被挪到等分位", dOf(misaligned, "b").dx === 80, dOf(misaligned, "b"));

    /* vert向 */
    const vert = distributeDeltas([rect("a", 0, 0, 50, 100), rect("b", 0, 200, 50, 100), rect("c", 0, 400, 50, 100)], "vertical");
    ok("B3.4 vert向只动 y", vert.every((d) => d.dx === 0));

    ok("B3.5 少于 3 张不做（标的 `if(n<3)return`）",
        distributeDeltas([rect("a", 0, 0), rect("b", 100, 0)], "horizontal").length === 0);
}

/* ═══════════════════════════════════════════════════════════════════
 * B4. 简单行列 / 宫格（对照 f()）
 * ═══════════════════════════════════════════════════════════════════ */
{
    const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 80, 60), rect("c", 0, 200, 120, 40), rect("d", 0, 300, 90, 70)];

    /* horizontal：同一 y，x 用各自宽度累加 */
    const h = arrangeSimple(rects, "horizontal");
    ok("B4.1 horizontal 同一 y", new Set(h.map((p) => p.y)).size === 1);
    ok("B4.2 horizontal 间距 = 各自 w + 40", (() => {
        const sorted = [...h].sort((x, y) => x.x - y.x);
        const first = rects.find((r) => r.id === sorted[0]!.id)!;
        return sorted[1]!.x - sorted[0]!.x === first.w + GAP_F_SIMPLE;
    })(), h);

    /* vertical：同一 x，y 用各自高度累加 */
    const v = arrangeSimple(rects, "vertical");
    ok("B4.3 vertical 同一 x", new Set(v.map((p) => p.x)).size === 1);

    /* ★ grid：用最大宽/高做等宽等高网格 */
    const g = arrangeSimple(rects, "grid");
    const maxW = Math.max(...rects.map((r) => r.w));   // 120
    const maxH = Math.max(...rects.map((r) => r.h));   // 70
    const sorted = [...g].sort((x, y) => (x.y - y.y) || (x.x - y.x));
    const colStep = (() => {
        const row1 = sorted.filter((p) => p.y === sorted[0]!.y);
        return row1.length > 1 ? row1[1]!.x - row1[0]!.x : 0;
    })();
    ok("B4.4 ★grid 列步进 = 最大宽 + gap（不是各自宽）", colStep === maxW + GAP_F_SIMPLE, { colStep, maxW });
    const rowStep = (() => {
        const ys = [...new Set(g.map((p) => p.y))].sort((a, b) => a - b);
        return ys.length > 1 ? ys[1]! - ys[0]! : 0;
    })();
    ok("B4.5 ★grid 行步进 = 最大高 + gap", rowStep === maxH + GAP_F_SIMPLE, { rowStep, maxH });

    /* grid 列数 = ceil(sqrt(n)) */
    const cols = new Set(g.map((p) => p.y)).size;
    ok("B4.6 grid 4 张 → 2 行", cols === 2, cols);

    /* 起点保持包围盒左上 */
    const b = { minX: Math.min(...rects.map((r) => r.x)), minY: Math.min(...rects.map((r) => r.y)) };
    ok("B4.7 起点保持包围盒左上", Math.min(...g.map((p) => p.x)) === b.minX && Math.min(...g.map((p) => p.y)) === b.minY);
}

/* ═══════════════════════════════════════════════════════════════════
 * B5. 网格布局（对照 L()，gap 120/80）
 * ═══════════════════════════════════════════════════════════════════ */
{
    /* 用 4 张：ceil(sqrt(4))=2 列，第一行正好 2 张可测列步进 */
    const rects = [rect("a", 10, 20, 100, 50), rect("b", 0, 0, 100, 50), rect("c", 0, 0, 100, 50), rect("d", 0, 0, 100, 50)];
    const g = arrangeGridLayout(rects);
    const row1 = g.filter((p) => p.y === g[0]!.y).sort((x, y) => x.x - y.x);
    const maxW = Math.max(...rects.map((r) => r.w));
    ok("B5.1 L() 列步进 = 最大宽 + 120", row1.length >= 2 && row1[1]!.x - row1[0]!.x === maxW + GAP_L_GRID_H, {
        step: row1.length >= 2 ? row1[1]!.x - row1[0]!.x : -1,
        cols: row1.length,
    });
    ok("B5.2 L() 起点 = 包围盒 minX", Math.min(...g.map((p) => p.x)) === 0);
}

/* ═══════════════════════════════════════════════════════════════════
 * B6. 导图族（对照 H()/U()）
 * ═══════════════════════════════════════════════════════════════════ */
{
    const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 100, 50), rect("c", 0, 200, 100, 50), rect("d", 0, 300, 100, 50)];
    const levels = new Map([["a", 0], ["b", 0], ["c", 1], ["d", 1]]);

    /* 横向：层往右，层内往下 */
    const h = arrangeDirectedCluster(rects, "horizontal-directed-cluster", { levels });
    const xOf = (id: string) => posOf(h, id).x;
    ok("B6.1 ★左右导图：第 1 层在第 0 层右侧", xOf("c") > xOf("a"), { a: xOf("a"), c: xOf("c") });
    ok("B6.2 左右导图：同层同一 x", xOf("a") === xOf("b") && xOf("c") === xOf("d"));
    ok("B6.3 左右导图：层间距 = 240（主方向 gap）", (() => {
        const d = xOf("c") - xOf("a");
        /* 层间距 = 该层最大宽(100) + mainGap(240)，松弛可能微调 */
        return Math.abs(d - (100 + GAP_F_DC_HORIZONTAL.horizontalGap)) < 60;
    })(), { gap: xOf("c") - xOf("a") });

    /* 纵向：层往下，层内往右 */
    const v = arrangeDirectedCluster(rects, "vertical-directed-cluster", { levels });
    const yOf = (id: string) => posOf(v, id).y;
    ok("B6.4 ★上下导图：第 1 层在第 0 层下方", yOf("c") > yOf("a"), { a: yOf("a"), c: yOf("c") });
    ok("B6.5 上下导图：同层同一 y", yOf("a") === yOf("b"));

    /* 无层级 → 全落第 0 层，退化成单列/单行，不崩不重叠 */
    const noLevel = arrangeDirectedCluster([rect("a", 0, 0), rect("b", 0, 0)], "horizontal-directed-cluster");
    ok("B6.6 无层级不崩", noLevel.length === 2);
    ok("B6.7 无层级不重叠", (() => {
        const a = posOf(noLevel, "a"), b = posOf(noLevel, "b");
        return !(Math.abs(a.x - b.x) < 100 && Math.abs(a.y - b.y) < 50);
    })());
}

/* ═══════════════════════════════════════════════════════════════════
 * B7. 重叠松弛（对照 C()）
 * ═══════════════════════════════════════════════════════════════════ */
{
    /* 两张完全重叠 → 应被推开 */
    const overlapped = relaxOverlaps([rect("a", 0, 0, 100, 50), rect("b", 0, 0, 100, 50)], 40);
    const a = overlapped.find((r) => r.id === "a")!;
    const b = overlapped.find((r) => r.id === "b")!;
    const stillOverlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    ok("B7.1 ★完全重叠的两张被推开", !stillOverlap, { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });

    /* 已经分开的不动 */
    const apart = relaxOverlaps([rect("a", 0, 0, 100, 50), rect("b", 500, 0, 100, 50)], 40);
    ok("B7.2 已分开的不动", apart[0]!.x === 0 && apart[1]!.x === 500);

    /* 单张不崩 */
    ok("B7.3 单张不崩", relaxOverlaps([rect("a", 0, 0)], 40).length === 1);
    ok("B7.4 空数组不崩", relaxOverlaps([], 40).length === 0);
}

/* ═══════════════════════════════════════════════════════════════════
 * B8. 统一入口 + 边界
 * ═══════════════════════════════════════════════════════════════════ */
{
    const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 100, 50), rect("c", 0, 200, 100, 50), rect("d", 0, 300, 100, 50)];

    for (const layout of ARRANGE_LAYOUTS) {
        const pos = arrangePositions(rects, layout);
        ok(`B8-${layout} 有输出`, pos.length === rects.length, pos.length);
        /* 不重叠 */
        let overlap = false;
        for (let i = 0; i < pos.length; i += 1) {
            for (let j = i + 1; j < pos.length; j += 1) {
                const A = pos[i]!, B = pos[j]!;
                const ra = rects.find((r) => r.id === A.id)!, rb = rects.find((r) => r.id === B.id)!;
                if (A.x < B.x + rb.w && A.x + ra.w > B.x && A.y < B.y + rb.h && A.y + ra.h > B.y) overlap = true;
            }
        }
        ok(`B8-${layout} 不重叠`, !overlap);
    }

    ok("B8.1 空数组 → 空", arrangePositions([], "grid").length === 0 && alignDeltas([], "left").length === 0);
    ok("B8.2 单张 → 空", arrangePositions([rect("a", 0, 0)], "grid").length === 0);
    ok("B8.3 每种策略都有中文名", ARRANGE_LAYOUTS.every((l) => !!ARRANGE_LABEL[l]));
    ok("B8.4 每个对齐方向都有中文名", (["left", "center", "right", "top", "middle", "bottom"] as const).every((d) => !!ALIGN_LABEL[d]));
}

console.log(`[组框重算+排列] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
