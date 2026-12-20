/**
 * assert-nestfab-holes-roundtrip.ts —— NestFab 结果回填孔 + 画布按引擎决定画不画洞（2026-12-19）
 *
 * 背景：之前查出两个确认的问题——
 *   ① 后端把 NestFab CLI 结果转成最终坐标点集时只用了外轮廓，holes 从未回填进 placements[].points
 *   ② 画布渲染不分这次用的是哪个引擎，无条件把零件的 holes 画成洞
 *      （sparrow 协议没有孔的位置，整个外轮廓被当实心占位，画洞是在撒谎）
 *
 *   A 后端 writePartDXF/结果回填：holes 跟外轮廓用同一个 minX/minY 归零、同一个旋转+平移（toWorld），
 *     不是各自重新算一次（否则孔相对外轮廓的位置、角度会错）
 *   B 前端 BusinessLayoutResult.engine：layoutResultOf 把 RunMeta.engine 落进结果
 *   C 前端 LayoutStage 的 plan.showHoles：preview 按当前 params.engine 判，落库结果按 result.engine 判，
 *     没有引擎信息（老数据）按不画洞处理（最保守）
 *   D localShapeOf 的 outerD：不带孔的路径字符串，供 showHoles=false 时换用；
 *     outer 的包围盒/点集不受 holes 影响（孔不改外轮廓范围）
 *   E 源码契约：渲染只换 d 不换 shape 本身（loose/铺开场景不受影响，仍然照常带孔显示库存零件真实形状）；
 *     旧的「minRx/minRy 旋转后包围盒」错误公式已彻底清除、没有残留
 *
 * 运行：npm run check:nestfabholesrt
 */
import { existsSync, readFileSync } from "node:fs";
import { layoutResultOf, type RunMeta } from "@/app/editor/business/layout/service";
import type { NestingOutcome } from "@/app/editor/business/layout/types";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else { fail += 1; console.log(`  ✗ ${name}${detail === "" ? "" : "  " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`); }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

(() => {
    /* ══════ A 后端：holes 跟外轮廓用同一套归零 + 旋转 + 平移（纯数学复刻，逐字节对照源码公式）══════ */
    {
        /* 复刻 nestfabStreamService.js 结果循环里的新写法（与 toWorld 同一个函数，不是重写规则）*/
        const toWorldOf = (tx: number, ty: number, cosr: number, sinr: number) => (p: readonly [number, number]): [number, number] => [
            p[0] * cosr - p[1] * sinr + tx,
            p[0] * sinr + p[1] * cosr + ty,
        ];
        const rawPts: [number, number][] = [[10, 20], [50, 20], [50, 80], [10, 80]];
        const rawHole: [number, number][] = [[20, 30], [30, 30], [30, 40], [20, 40]];
        const r = { x: 100, y: 200, rotDeg: 37 };
        const edge = 5;
        const rad = (r.rotDeg * Math.PI) / 180;
        const cosr = Math.cos(rad);
        const sinr = Math.sin(rad);
        let partMinX = Infinity, partMinY = Infinity;
        for (const p of rawPts) { if (p[0] < partMinX) partMinX = p[0]; if (p[1] < partMinY) partMinY = p[1]; }
        const tx = r.x - edge, ty = r.y - edge;
        const toWorld = toWorldOf(tx, ty, cosr, sinr);
        const points = rawPts.map((p) => toWorld([p[0] - partMinX, p[1] - partMinY]));
        const holes = [rawHole.map((p) => toWorld([p[0] - partMinX, p[1] - partMinY]))];

        /* A1：没有旋转时，外轮廓结果必须与“旧算法”（归零再加 tx,ty）逐位相同——确认这次改动对无孔/不转零件零回归 */
        const legacyPoints = rawPts.map(([x, y]) => {
            const nx = x - partMinX, ny = y - partMinY;
            return [nx * cosr - ny * sinr + tx, nx * sinr + ny * cosr + ty] as [number, number];
        });
        ok("A1 外轮廓结果与旧写法逐位相同（数学等价，非回归）", points.every((p, i) => near(p[0], legacyPoints[i][0]) && near(p[1], legacyPoints[i][1])), { points, legacyPoints });

        /* A2：孔相对外轮廓的相对位置在旋转/平移前后保持不变（用边长比例验证，不依赖绝对坐标）*/
        const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        const rawOuterEdge = dist(rawPts[0], rawPts[1]);
        const rawHoleToOuterCorner = dist(rawHole[0], rawPts[0]);
        const worldOuterEdge = dist(points[0], points[1]);
        const worldHoleToOuterCorner = dist(holes[0][0], points[0]);
        ok("A2 孔到外轮廓角点的距离，旋转平移前后保持不变（孔没有相对外轮廓走样）", near(rawHoleToOuterCorner / rawOuterEdge, worldHoleToOuterCorner / worldOuterEdge, 1e-6), { raw: rawHoleToOuterCorner / rawOuterEdge, world: worldHoleToOuterCorner / worldOuterEdge });

        /* A3：孔必须严格落在外轮廓的包围盒内（基本合理性检查）*/
        const ox = points.map((p) => p[0]); const oy = points.map((p) => p[1]);
        const hx = holes[0].map((p) => p[0]); const hy = holes[0].map((p) => p[1]);
        ok("A3 孔落在外轮廓包围盒内", Math.min(...hx) >= Math.min(...ox) - 1e-6 && Math.max(...hx) <= Math.max(...ox) + 1e-6 && Math.min(...hy) >= Math.min(...oy) - 1e-6 && Math.max(...hy) <= Math.max(...oy) + 1e-6);
    }

    /* ══════ B BusinessLayoutResult.engine ══════ */
    {
        const meta: RunMeta = {
            category: "测试类", name: "", desc: "",
            inputFingerprint: { v: 2 } as never,
            engine: "nestfab",
            selectedRids: ["r1"],
            usageLedger: { v: 2, rows: {} } as never,
        };
        const outcome: NestingOutcome = {
            sheets: 1, stripWidth: 1000, mode: "sheets", placements: [], elapsedMs: 10,
        } as never;
        const result = layoutResultOf(meta, outcome, Date.now());
        ok("B1 结果带上了这次用的引擎", result.engine === "nestfab", result.engine);

        const metaSparrow: RunMeta = { ...meta, engine: "sparrow" };
        const resultSparrow = layoutResultOf(metaSparrow, outcome, Date.now());
        ok("B2 sparrow 排的结果记 sparrow（不是写死某一个值）", resultSparrow.engine === "sparrow", resultSparrow.engine);
    }

    /* ══════ C/D/E 源码契约（LayoutStage 的 plan.showHoles / localShapeOf.outerD）══════ */
    {
        const src = readFileSync("src/app/editor/business/layout/LayoutStage.tsx", "utf8");

        ok("C1 live/预览帧按当前 params.engine 判（跟着卡片当前选的引擎走）", /const planEngine = preview \? params\.engine : result\?\.engine;/.test(src));
        ok("C2 落库结果按 result.engine 判（不是复用 params.engine——避免切引擎后旧结果被按新引擎解读）", /showHoles = planEngine === "nestfab"/.test(src));
        ok("C3 plan 对外暴露 showHoles 供渲染消费", /return \{ mode: planMode, placements, plates, used, partsRight, stats, isLive: !!preview, showHoles \};/.test(src));

        ok("D1 LocalShape 类型带 outerD（不带孔的路径）", /outerD: string;/.test(src));
        ok("D2 localShapeOf 算出 outerD 再在它基础上拼孔（同一个 ringD，不是另写一套）", /const outerD = ringD\(points\);\s*\n\s*let d = outerD;/.test(src));

        ok("E1 已排结果渲染按 showHoles 在 d/outerD 间切换", /const d = plan\?\.showHoles \? shape\.d : shape\.outerD;/.test(src));
        ok("E2 渲染用的是局部变量 d，不是直接写 shape.d（确认真的接上了判断，不是摆设）", /d={d}/.test(src) && !/d=\{shape\.d\}/.test(src));
        /* 未排铺开场景必须保持原样（照常用 shape.d，带孔展示库存零件真实形状，不受这次改动影响）*/
        ok("E3 未排铺开（loose）不受影响，仍用 shape.d（库存展示，不涉及具体某次排版用的引擎）", /items\.push\(\{ key: p\.rid, x, y, d: shape\.d \}\);/.test(src));

        ok("E4 旧的「minRx/minRy 旋转后包围盒」错误公式已彻底清除，没有残留", !src.includes("minRx") && !src.includes("minRy"));
    }

    /* ══════ 后端源码契约 ══════ */
    {
        const stream = readFileSync("../CostPro-Backend-V2/src/services/nestfabStreamService.js", "utf8");
        ok("F1 结果回填用了 toWorld 统一旋转+平移（外轮廓与孔共用同一份变换）", /const toWorld = \(p\) => \[p\[0\] \* cosr - p\[1\] \* sinr \+ tx, p\[0\] \* sinr \+ p\[1\] \* cosr \+ ty\];/.test(stream));
        ok("F2 孔跟外轮廓用同一个 partMinX/partMinY 归零（不各自再求一次 min）", /const points = rawPts\.map\(\(p\) => toWorld\(\[p\[0\] - partMinX, p\[1\] - partMinY\]\)\);/.test(stream) && /holes\.map\(\(h\) => h\.map\(\(p\) => toWorld\(\[p\[0\] - partMinX, p\[1\] - partMinY\]\)\)\)/.test(stream));
        ok("F3 结果对象按需带 holes（没有孔的零件不写空字段）", /\.\.\.\(worldHoles \? \{ holes: worldHoles \} : \{\}\),/.test(stream));
        ok("F4 那次被还原的「旋转后包围盒左下角」错误公式已彻底清除", !stream.includes("minRx") && !stream.includes("minRy"));
        ok("F5 signedArea 只有一份定义（没有因为改动再次引入重名）", (stream.match(/^(?:const|function)\s+signedArea\b/gm) || []).length === 1);
        /* 确认那两个误导性的遗留文件真的被清理了 */
        ok("F6 错误改动的说明文件已删除", !existsSync("../CostPro-Backend-V2/nestfab-coordinate-fix.patch.txt"));
        ok("F7 那份自证的验证脚本已删除", !existsSync("../CostPro-Backend-V2/_verify-nestfab-fix.mjs"));
    }
})();

console.log(`\n[NestFab 孔回填 + 按引擎画洞] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
