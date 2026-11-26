/**
 * assert-contour-stage-p3.ts —— GB-18 P3：异常判定、整条平移、批量删除。
 */
import { anomaliesOf, contourPixelArea, type ContourAnomaly } from "@/app/editor/business/contour/anomaly";
import { DEFAULT_MIN_AREA } from "@/app/editor/business/contour/algo/contourPipeline";
import { removeContours } from "@/app/editor/business/contour/patch";
import { translateContourGeometry } from "@/app/editor/business/contour/writeback";
import type { ContourData } from "@/app/editor/business/contour/algo/contourPipeline";
import type { ContourPick } from "@/app/editor/business/pen/hitTest";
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

const pt = (x: number, y: number): BezierPoint => ({ x, y, type: "corner" });
const pick = (id: string, pts: [number, number][], closed = true): ContourPick => ({
    id,
    closed,
    points: pts.map(([x, y]) => ({ x, y })),
});
const kindOf = (list: ContourAnomaly[], id: string) => list.find((item) => item.id === id)?.kind ?? null;

const image = { width: 1000, height: 800 };
const normal: [number, number][] = [
    [100, 100],
    [400, 100],
    [400, 400],
    [100, 400],
];
const emptyFrame: [number, number][] = [
    [10, 10],
    [990, 10],
    [990, 790],
    [10, 790],
];
const hideSilhouette: [number, number][] = [
    [20, 40],
    [80, 30],
    [200, 20],
    [400, 25],
    [600, 20],
    [800, 30],
    [970, 50],
    [980, 200],
    [970, 400],
    [980, 700],
    [800, 780],
    [500, 770],
    [200, 780],
    [30, 750],
    [20, 500],
    [30, 200],
    [40, 80],
    [60, 50],
    [90, 45],
    [120, 50],
];
const tiny: [number, number][] = [
    [10, 10],
    [14, 10],
    [12, 16],
];

const found = anomaliesOf(
    [pick("n", normal), pick("e", emptyFrame), pick("t", tiny), pick("h", hideSilhouette)],
    image,
);
ok("空大框（4 点铺满画幅）标出来", kindOf(found, "e") === "empty-frame");
ok("多锚点的大轮廓即使铺满也不当空框", kindOf(found, "h") === null);
ok("小尖角标出来", kindOf(found, "t") === "tiny");
ok("正常零件不标", kindOf(found, "n") === null);
ok("提取面积下限仍然是 200", DEFAULT_MIN_AREA === 200);

const onlyTiny = anomaliesOf([pick("t", tiny)], image);
ok("图上只剩小尖角时仍标出来", kindOf(onlyTiny, "t") === "tiny");

const source = {
    id: "a",
    points: [pt(0, 0), pt(40, 0), pt(40, 20), pt(0, 20)],
    holes: [[pt(10, 5), pt(20, 5), pt(20, 15), pt(10, 15)]],
} as unknown as ContourData;
const srcList = [source];
const same = translateContourGeometry(srcList, ["a"], 0, 0);
ok("位移为 0 时数组引用不变", same === srcList);
ok("位移为 0 时对象引用不变", same[0] === source);
const other = { ...source, id: "b" } as unknown as ContourData;
const pair = [source, other];
const moved = translateContourGeometry(pair, ["a"], 12, -4);
ok("只平移指定 id", moved[1] === other && (moved[1] as { points: BezierPoint[] }).points[0].x === 0);
ok("锚点平移了 dx/dy", (moved[0] as { points: BezierPoint[] }).points[0].x === 12 && (moved[0] as { points: BezierPoint[] }).points[0].y === -4);
ok("孔一起平移", (moved[0] as { holes: BezierPoint[][] }).holes[0][0].x === 22 && (moved[0] as { holes: BezierPoint[][] }).holes[0][0].y === 1);
ok("平移后面积不变", Math.abs(contourPixelArea((moved[0] as { points: BezierPoint[] }).points, true) - contourPixelArea(source.points, true)) < 1e-6);
ok("未改的那条引用不变", moved[1] === other);
ok("写出派生路径", !!(moved[0] as { _pathContent?: unknown })._pathContent);

const list = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }] as unknown as ContourData[];
const r1 = removeContours(list, ["b", "c"], "b");
ok("批量删除后落到原位置", r1.contours.map((item) => item.id).join() === "a,d" && r1.activeContourId === "d");
const r2 = removeContours(list, ["b", "c"], "a");
ok("当前选中还在就保留", r2.activeContourId === "a");
const r3 = removeContours(list, ["z"], "a");
ok("找不到时数组引用不变", r3.contours === list && r3.activeContourId === "a");

console.log(`assert-contour-stage-p3: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
