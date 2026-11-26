/**
 * assert-pen-shape-size-p6.ts —— GB-18 P6：形状按 mm 定宽高，选中后可改尺寸。
 */
import { cardSizeRefOf, inferMmPerPx, scaleMmPerPxOf } from "@/app/editor/business/contour/export/geometry";
import { resizeContourGeometry, scaleContourAabb } from "@/app/editor/business/contour/writeback";
import { defaultShapeSize, resolveDragRect, shapeAnchors } from "@/app/editor/business/pen/shapeAnchors";
import type { ContourData } from "@/app/editor/business/contour/algo/contourPipeline";
import type { BezierPoint } from "@/app/editor/business/contour/algo/bezier-utils";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail: unknown = "") {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
}
function close(a: number, b: number, eps = 1e-6) {
    return Math.abs(a - b) <= eps;
}

ok("校准优先给出 mm/px", scaleMmPerPxOf({ mmPerPx: 0.25, ref: { wMm: 100, hMm: 50, from: "row" } }, 400)?.k === 0.25);
ok("没校准就按参考长边 ÷ 像素长边", close(scaleMmPerPxOf({ ref: { wMm: 100, hMm: 40, from: "row" } }, 200)?.k ?? 0, 0.5));
ok("既没校准也没有参考 → 空", scaleMmPerPxOf({}, 200) === null);

const click = resolveDragRect("rect", { x: 100, y: 80 }, { x: 101, y: 81 }, 1, { width: 80, height: 40 });
ok("点一下且给了尺寸：以点击为中心展开", close(click.width, 80) && close(click.height, 40) && close(click.x, 60) && close(click.y, 60));
const dragged = resolveDragRect("rect", { x: 0, y: 0 }, { x: 50, y: 30 }, 1, { width: 80, height: 40 });
ok("拖够距离时仍按拖出来的矩形，不锁死输入尺寸", close(dragged.width, 50) && close(dragged.height, 30));
const fallback = resolveDragRect("rect", { x: 10, y: 10 }, { x: 10, y: 10 }, 1);
ok("点一下不填尺寸，仍用默认像素", close(fallback.width, defaultShapeSize("rect").width));

const anchors = shapeAnchors("rect", click);
ok("矩形锚点按给定宽高生成", anchors.length === 4 && close(anchors[2]!.x - anchors[0]!.x, 80) && close(anchors[2]!.y - anchors[0]!.y, 40));

const pt = (x: number, y: number): BezierPoint => ({ x, y, type: "corner" });
const rectContour = {
    id: "r",
    label: "钢笔轮廓",
    points: [pt(0, 0), pt(100, 0), pt(100, 50), pt(0, 50)],
    holes: [],
    pointsHistory: [],
    rect: null,
    selectedAnchorIndices: [],
    primarySelectedIdx: null,
    visible: true,
    locked: false,
    color: "",
    physicalWidth: 100,
    physicalHeight: 50,
    copyCount: 1,
} as unknown as ContourData;

const scaled = scaleContourAabb(rectContour, 200, 50);
ok("像素外接框缩放到 200×50，中心不动", !!scaled && close(scaled.points[0]!.x, -50) && close(scaled.points[1]!.x, 150) && close(scaled.points[0]!.y, 0) && close(scaled.points[2]!.y, 50));

const resized = resizeContourGeometry([rectContour], "r", 80, 20, 0.5);
const next = resized.find((item) => item.id === "r");
ok("80mm × 20mm 在 0.5 mm/px 下是 160×40 像素", !!next && close(next.points[1]!.x - next.points[0]!.x, 160) && close(next.points[2]!.y - next.points[0]!.y, 40));

const withRef = { ...rectContour, physicalWidth: 200, physicalHeight: 100 };
ok("没校准可按卡上尺寸推断比例", close(inferMmPerPx(withRef) ?? 0, 2) && cardSizeRefOf(withRef)?.wMm === 200);

console.log(`assert-pen-shape-size-p6: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
