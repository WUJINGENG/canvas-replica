/**
 * assert-layout-stage-p4.ts —— GB-18 P4：当前件旋转、包围盒、重叠输入。
 */
import { toWorldRing } from "@/app/editor/business/layout/overlaps";
import { anomaliesOf, contourOriginOf } from "@/app/editor/business/contour/anomaly";
import {
    canvasAabbOf,
    normalizeAngleDeg,
    overlapInputOf,
    rotatePlacementAngle,
} from "@/app/editor/business/layout/stagePose";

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

function areaOf(ring: ReadonlyArray<readonly [number, number]>): number {
    let sum = 0;
    for (let i = 0; i < ring.length; i += 1) {
        const [x0, y0] = ring[i]!;
        const [x1, y1] = ring[(i + 1) % ring.length]!;
        sum += x0 * y1 - x1 * y0;
    }
    return Math.abs(sum) / 2;
}

ok("normalize 0", normalizeAngleDeg(0) === 0);
ok("normalize 360", normalizeAngleDeg(360) === 0);
ok("normalize -90", normalizeAngleDeg(-90) === 270);
ok("normalize 450", normalizeAngleDeg(450) === 90);
ok("R 从 0 到 90", rotatePlacementAngle(0) === 90);
ok("R 从 270 到 0", rotatePlacementAngle(270) === 0);
ok("Shift+R 从 0 到 270", rotatePlacementAngle(0, -90) === 270);
ok("两次 R 等于 180", rotatePlacementAngle(rotatePlacementAngle(15)) === 195);

const rect: Array<readonly [number, number]> = [
    [0, 0],
    [10, 0],
    [10, 20],
    [0, 20],
];
const box0 = canvasAabbOf(rect, 0, 0, 0);
ok("0° 包围盒宽 10 高 20", !!box0 && close(box0.w, 10) && close(box0.h, 20));
ok("0° 包围盒原点在画布 y 向下", !!box0 && close(box0.x, 0) && close(box0.y, -20));

const box90 = canvasAabbOf(rect, 0, 0, 90);
ok("90° 包围盒宽 20 高 10", !!box90 && close(box90.w, 20) && close(box90.h, 10));
ok("90° 包围盒位置", !!box90 && close(box90.x, -20) && close(box90.y, -10));

const a0 = areaOf(toWorldRing(rect, 5, 8, 0));
const a90 = areaOf(toWorldRing(rect, 5, 8, 90));
ok("旋转 90° 后世界多边形面积不变", close(a0, 200) && close(a90, 200));

const moved = canvasAabbOf(rect, 30, 40, 0);
ok("平移后包围盒跟着走", !!moved && close(moved.x, 30) && close(moved.y, -(40 + 20)));

const items = overlapInputOf([
    { key: "a-0-0", points: rect, xMm: 0, yMm: 0, angleDeg: 0 },
    { key: "b-0-0", points: rect, xMm: 0, yMm: 0, angleDeg: 90 },
    { key: "skip", points: [[0, 0], [1, 0]], xMm: 0, yMm: 0, angleDeg: 0 },
]);
ok("重叠输入跳过不足 3 点的件", items.length === 2 && items[0]?.key === "a-0-0" && items[1]?.key === "b-0-0");
ok("重叠输入外环是世界坐标", items[1]!.outer.length === 4 && close(items[1]!.outer[1]![0], -0) && close(items[1]!.outer[1]![1], 10));
ok("空点列没有包围盒", canvasAabbOf([[0, 0]], 0, 0, 0) === null);

const tinyRect = [
    { x: 10, y: 10 },
    { x: 24, y: 10 },
    { x: 24, y: 22 },
    { x: 10, y: 22 },
];
const image = { width: 1000, height: 800 };
const extractedBig = {
    id: "part",
    origin: "extract" as const,
    points: [
        { x: 100, y: 100 },
        { x: 500, y: 100 },
        { x: 500, y: 500 },
        { x: 100, y: 500 },
    ],
};
ok("origin=pen 的小矩形不标异常", anomaliesOf([{ id: "hand", origin: "pen", points: tinyRect }, extractedBig], image).every((item) => item.id !== "hand"));
ok("origin=extract 的小矩形仍标异常", anomaliesOf([{ id: "dust", origin: "extract", points: tinyRect }, extractedBig], image).some((item) => item.id === "dust"));
ok("旧数据默认名「钢笔轮廓」也不标", anomaliesOf([{ id: "old", label: "钢笔轮廓", points: tinyRect }, extractedBig], image).every((item) => item.id !== "old"));
ok("旧数据「钢笔轮廓 副本」不标", anomaliesOf([{ id: "copy", label: "钢笔轮廓 副本", points: tinyRect }, extractedBig], image).every((item) => item.id !== "copy"));
ok("缺 origin 且不是钢笔默认名，按提取检查", anomaliesOf([{ id: "auto", label: "轮廓 1", points: tinyRect }, extractedBig], image).some((item) => item.id === "auto"));
ok("contourOriginOf 认笔和提取", contourOriginOf({ origin: "pen" }) === "pen" && contourOriginOf({ origin: "extract" }) === "extract" && contourOriginOf({ label: "轮廓 2" }) === "extract");

console.log(`assert-layout-stage-p4: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
