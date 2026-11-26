/**
 * assert-stage-selection.ts —— GB-18 P2：画布选择纯规则 + 轮廓对象点选 / 框选。
 */
import { applyBlankClick, applyItemClick, applyMarquee, normalizeRect, primaryIdOf, rectContainsRect } from "@/app/editor/business/stageChrome/stageSelection";
import { contourBounds, contoursInRect, pickContourAt, pickContourObjectAt, pointInPolygon, type ContourPick } from "@/app/editor/business/pen/hitTest";
import type { Anchor } from "@/app/editor/business/pen/geometry";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail: unknown = "") {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
}

const box = (id: string, pts: [number, number][], closed = true): ContourPick => ({
    id,
    closed,
    points: pts.map(([x, y]) => ({ x, y }) as Anchor),
});

/* 单击 / Shift / 保持多选 */
ok("单击 = 单选", [...applyItemClick(new Set(["a"]), "b", false)].join() === "b");
ok("Shift 加选", [...applyItemClick(new Set(["a"]), "b", true)].sort().join() === "a,b");
ok("Shift 再点已选 = 取消", [...applyItemClick(new Set(["a", "b"]), "a", true)].join() === "b");
ok("点已选且保持 = 多选仍在", [...applyItemClick(new Set(["a", "b"]), "a", false, true)].sort().join() === "a,b");
ok("点空白清空", applyBlankClick().size === 0);

/* 框选 */
ok("位移不足视为点空白", applyMarquee(new Set(["a"]), ["b"], false, 2, 3).size === 0);
ok("框选替换", [...applyMarquee(new Set(["a"]), ["b", "c"], false, 10, 3)].sort().join() === "b,c");
ok("框选追加", [...applyMarquee(new Set(["a"]), ["b"], true, 10, 3)].sort().join() === "a,b");
ok("主对象优先还在集合里的", primaryIdOf(new Set(["a", "b"]), "a") === "a");
ok("主对象否则取最后一个", primaryIdOf(new Set(["a", "b"])) === "b");

const outer = normalizeRect({ x0: 10, y0: 10, x1: 0, y1: 0 });
ok("normalize 任意对角", outer.x === 0 && outer.y === 0 && outer.w === 10 && outer.h === 10);
ok("包含判据", rectContainsRect(outer, { x: 1, y: 1, w: 2, h: 2 }));
ok("伸出则不算包含", !rectContainsRect(outer, { x: 8, y: 8, w: 4, h: 4 }));

/* 点选：填充 / 描边 / 上下重叠 */
const square = box("sq", [[0, 0], [10, 0], [10, 10], [0, 10]]);
const triangle = box("tri", [[20, 0], [30, 0], [25, 8]]);
ok("点在闭合矩形内部命中", pickContourObjectAt([square], { x: 5, y: 5 }, 1) === "sq");
ok("点在外部不命中填充", pickContourObjectAt([square], { x: 15, y: 15 }, 1) == null);
ok("沿边仍可命中", pickContourAt([square], { x: 0, y: 5 }, 1.2) === "sq");
const top = box("top", [[2, 2], [8, 2], [8, 8], [2, 8]]);
ok("重叠时后画的在上", pickContourObjectAt([square, top], { x: 5, y: 5 }, 0.2) === "top");
ok("打开的路径没有填充", pickContourObjectAt([box("open", [[0, 0], [10, 0], [10, 10]], false)], { x: 5, y: 5 }, 0.5) == null);
ok("偶奇规则：点在多边形内", pointInPolygon([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], { x: 5, y: 5 }));

/* 框选按外接框完全包含 */
ok("整框落入才算", contoursInRect([square, triangle], { x: -1, y: -1 }, { x: 11, y: 11 }).join() === "sq");
ok("两个都落入", contoursInRect([square, triangle], { x: -1, y: -1 }, { x: 31, y: 11 }).sort().join() === "sq,tri");
ok("只擦到边不算", contoursInRect([square], { x: 5, y: 5 }, { x: 20, y: 20 }).length === 0);
const b = contourBounds(square.points, true);
ok("外接框尺寸", !!b && Math.abs(b.w - 10) < 1e-6 && Math.abs(b.h - 10) < 1e-6);

console.log(`\nassert-stage-selection: ${pass} 通过，${fail} 失败`);
if (fail) process.exit(1);
