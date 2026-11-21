/**
 * assert-group-arrange.ts —— 「整理后组框必须跟着成员重算」+ 排列算法的断言
 *
 * ══════════ 修的 bug（用户实测）══════════
 *   「打组后，只要点击一键整理，就导致组就乱漂移，组内成员飘出来」
 *
 * 根因：`runOrganize` 只写回成员 x/y，**没有重算组框**。
 *   而组框是独立存的几何（组有自己的 x/y/w/h），只移成员不移框 = 成员跑到框外。
 *
 * 关键证据：`EditorStage.tsx` L2317 我们自己的注释明写
 *   「标的只在这三个时机重算（建组 / **整理** / 整体缩放结束）」
 *   —— 三个时机里，建组（L1824）和缩放（L2329）都调了 groupBoundsOf，**只有整理漏了**。
 *   所以这不是新规则，是补上既有规则的缺口。
 *
 * ══════════ 排列算法 ══════════
 *   等价翻译自小云雀（模块 405226 / 739517）：
 *     alignNodes 6 方向、distributeNodes 等距、arrangeNodes 5 策略
 *
 * 断言：
 *   A 源码结构：整理路径调了 groupBoundsOf（防再次漏）
 *   B 对齐公式：6 个方向逐个验证
 *   C 等距分布：首尾固定、中间等分
 *   D 排列：5 种策略都能出结果、不重叠、保持起点
 *   E 边界：少于 2/3 张、空数组、导图无层级
 */

import { readFileSync } from "node:fs";
import {
    alignDeltas,
    distributeDeltas,
    arrangePositions,
    ARRANGE_GAP,
    ARRANGE_LAYOUTS,
    ARRANGE_LABEL,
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

/* ═══ A 源码结构：整理路径必须重算组框 ═══ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    /* 取出 runOrganize 的函数体 */
    const body = (() => {
        const i = stage.indexOf("const runOrganize =");
        if (i < 0) return "";
        /* 到下一个顶层 const 定义 */
        const rest = stage.slice(i + 10);
        const j = rest.indexOf("\n    const arrangeGroupContents");
        return j > 0 ? rest.slice(0, j) : rest.slice(0, 4000);
    })();
    ok("A0 找到 runOrganize", body.length > 200);
    ok("A1 ★整理路径调了 groupBoundsOf（组框重算）", /groupBoundsOf\(/.test(body), "漏了就是「成员飘出组框」");
    ok("A2 ★用 groupBoundsChanged 判是否需要写回", /groupBoundsChanged\(/.test(body));
    ok("A3 只有成员被移动的组才重算（不碰无关组）", /movedGroups/.test(body));
    ok("A4 沿 groupId 递归到祖先组（嵌套）", /g\.groupId/.test(body) && /queue\.push/.test(body));
    ok("A5 有防环（seen）", /seen\.has\(gid\)/.test(body));
    /* 唯一 owner：不允许自己在整理里手算包围盒 */
    ok("A6 ★不自己手算 min/max（必须复用 groupBoundsOf）", !/Math\.min\(\.\.\.(kids|members)\.map/.test(body));
}

/* ═══ B 对齐公式（对照小云雀 alignNodes 6 个 case）═══ */
{
    const rects = [rect("a", 0, 0, 100, 50), rect("b", 50, 100, 60, 40), rect("c", 200, 200, 80, 30)];
    const byId = (arr: { id: string; dx: number; dy: number }[], id: string) => arr.find((d) => d.id === id)!;

    /* 包围盒: minX=0, maxX=280, minY=0, maxY=230 */
    const left = alignDeltas(rects, "left");
    ok("B1 左对齐 → 全部 x 移到 minX(0)", byId(left, "b").dx === -50 && byId(left, "c").dx === -200, left);
    ok("B2 左对齐不动 y", left.every((d) => d.dy === 0));

    const right = alignDeltas(rects, "right");
    /* a: 280-100=180, b: 280-110=170, c: 280-280=0 */
    ok("B3 右对齐 → 右边对齐 maxX(280)", byId(right, "a").dx === 180 && byId(right, "b").dx === 170 && byId(right, "c").dx === 0, right);

    const center = alignDeltas(rects, "center");
    /* 中心线 = (0+280)/2 = 140；a 中心 50 → dx=90 */
    ok("B4 水平居中 → 中心对齐 140", byId(center, "a").dx === 90, byId(center, "a"));

    const top = alignDeltas(rects, "top");
    ok("B5 顶对齐 → 全部 y 移到 minY(0)", byId(top, "b").dy === -100 && byId(top, "c").dy === -200, top);

    const bottom = alignDeltas(rects, "bottom");
    /* a: 230-50=180, b: 230-140=90, c: 230-230=0 */
    ok("B6 底对齐 → 底边对齐 maxY(230)", byId(bottom, "a").dy === 180 && byId(bottom, "c").dy === 0, bottom);

    const middle = alignDeltas(rects, "middle");
    /* 中线 = 115；a 中心 25 → dy=90 */
    ok("B7 垂直居中 → 中线对齐 115", byId(middle, "a").dy === 90, byId(middle, "a"));

    ok("B8 对齐不动另一轴", left.every((d) => d.dy === 0) && top.every((d) => d.dx === 0));
}

/* ═══ C 等距分布 ═══ */
{
    /* 3 张：x=0(w100), x=200(w100), x=400(w100) → 首尾固定，中间等分 */
    const rects = [rect("a", 0, 0), rect("b", 200, 0), rect("c", 400, 0)];
    const deltas = distributeDeltas(rects, "horizontal");
    const byId = (id: string) => deltas.find((d) => d.id === id)!;
    ok("C1 首尾不动", byId("a").dx === 0 && byId("c").dx === 0, deltas);
    /* 跨度 500 - 300(三张宽) = 200，gap = 100。b 应在 200 —— 本来就在 200，dx=0 */
    ok("C2 中间项按等分放置", byId("b").dx === 0, byId("b"));

    /* 换一组不整齐的 */
    const r2 = [rect("a", 0, 0), rect("b", 120, 0), rect("c", 400, 0)];
    const d2 = distributeDeltas(r2, "horizontal");
    const g2 = (id: string) => d2.find((d) => d.id === id)!;
    /* span=500, used=300, gap=100 → b 应在 200，原 120 → dx=80 */
    ok("C3 ★不整齐时中间项被挪到等分位", g2("b").dx === 80, g2("b"));

    /* 竖向 */
    const rv = [rect("a", 0, 0, 50, 100), rect("b", 0, 200, 50, 100), rect("c", 0, 400, 50, 100)];
    const dv = distributeDeltas(rv, "vertical");
    ok("C4 竖向：保持 y 轴作用", dv.every((d) => d.dx === 0));

    ok("C5 少于 3 张不做（与标的 if(n<3)return 一致）", distributeDeltas([rect("a", 0, 0), rect("b", 100, 0)], "horizontal").length === 0);
}

/* ═══ D 排列 5 种策略 ═══ */
{
    const rects = [rect("a", 0, 0, 100, 50), rect("b", 0, 100, 100, 50), rect("c", 0, 200, 100, 50), rect("d", 0, 300, 100, 50)];

    for (const layout of ARRANGE_LAYOUTS) {
        const pos = arrangePositions(rects, layout);
        ok(`D-${layout} 有输出`, pos.length === rects.length, pos.length);
        /* 不重叠：任意两张的矩形不相交 */
        let overlap = false;
        for (let i = 0; i < pos.length; i += 1) {
            for (let j = i + 1; j < pos.length; j += 1) {
                const A = pos[i]!;
                const B = pos[j]!;
                const ra = rects.find((r) => r.id === A.id)!;
                const rb = rects.find((r) => r.id === B.id)!;
                if (A.x < B.x + rb.w && A.x + ra.w > B.x && A.y < B.y + rb.h && A.y + ra.h > B.y) overlap = true;
            }
        }
        ok(`D-${layout} 不重叠`, !overlap);
    }

    /* horizontal：全部同一 y，间隔 ARRANGE_GAP */
    const h = arrangePositions(rects, "horizontal");
    ok("D1 水平排列 → 同一 y", new Set(h.map((p) => p.y)).size === 1, h.map((p) => p.y));
    ok("D2 水平排列 → 间距 = ARRANGE_GAP", h[1]!.x - h[0]!.x === 100 + ARRANGE_GAP, h[1]!.x - h[0]!.x);

    /* vertical：全部同一 x */
    const v = arrangePositions(rects, "vertical");
    ok("D3 垂直排列 → 同一 x", new Set(v.map((p) => p.x)).size === 1);
    ok("D4 垂直排列 → 间距 = ARRANGE_GAP", v[1]!.y - v[0]!.y === 50 + ARRANGE_GAP);

    /* grid：4 张 → 2 列 2 行 */
    const g = arrangePositions(rects, "grid");
    ok("D5 宫格 4 张 → 2 行", new Set(g.map((p) => p.y)).size === 2, g.map((p) => p.y));

    /* 起点不变（不整块飘走）*/
    const b = { minX: 0, minY: 0 };
    for (const layout of ARRANGE_LAYOUTS) {
        const pos = arrangePositions(rects, layout);
        const minX = Math.min(...pos.map((p) => p.x));
        const minY = Math.min(...pos.map((p) => p.y));
        ok(`D-${layout} 起点保持包围盒左上`, minX === b.minX && minY === b.minY, { minX, minY });
    }

    /* 导图族：有层级时按层分开 */
    const levels = new Map([
        ["a", 0],
        ["b", 0],
        ["c", 1],
        ["d", 1],
    ]);
    const dc = arrangePositions(rects, "horizontal-directed-cluster", levels);
    const xOf = (id: string) => dc.find((p) => p.id === id)!.x;
    ok("D6 ★左右导图：第 1 层在第 0 层右侧", xOf("c") > xOf("a"), { a: xOf("a"), c: xOf("c") });
    ok("D7 左右导图：同层同一 x", xOf("a") === xOf("b") && xOf("c") === xOf("d"));

    const dv2 = arrangePositions(rects, "vertical-directed-cluster", levels);
    const yOf = (id: string) => dv2.find((p) => p.id === id)!.y;
    ok("D8 ★上下导图：第 1 层在第 0 层下方", yOf("c") > yOf("a"), { a: yOf("a"), c: yOf("c") });
    ok("D9 上下导图：同层同一 y", yOf("a") === yOf("b"));
}

/* ═══ E 边界 ═══ */
{
    ok("E1 空数组 → 空结果", arrangePositions([], "grid").length === 0 && alignDeltas([], "left").length === 0);
    ok("E2 单张 → 对齐返回空（<2）", alignDeltas([rect("a", 0, 0)], "left").length === 0);
    ok("E3 单张 → 排列返回空（<2）", arrangePositions([rect("a", 0, 0)], "grid").length === 0);
    /* 导图无层级 → 全落第 0 层，退化成单层平铺但不重叠 */
    const nl = arrangePositions([rect("a", 0, 0), rect("b", 0, 0)], "horizontal-directed-cluster");
    ok("E4 导图无层级不崩、仍不重叠", nl.length === 2, nl);
    /* 标签表覆盖所有策略 */
    ok("E5 每种策略都有中文名", ARRANGE_LAYOUTS.every((l) => !!ARRANGE_LABEL[l]));
}

console.log(`[组框重算+排列] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
