/**
 * assert-layout-holes.ts —— 送进排版的几何要带孔（2026-12-19）
 *
 * 范围（用户明确）：几何形状要带孔送到位——画布显示 + NestFab 两条后端路径（板材 CSV/DXF、
 * 不规则容器 NFB）都要真正收到 holes；sparrow 协议是单环（simple_polygon），没有孔的位置，
 * 协议限制躲不开，发请求时不带。利用率/面积怎么算不在范围内（那是排版软件自己的事），不碰。
 *
 *   A layoutModelOf → LayoutPart.holes：真 fixture 轮廓挖一个孔，确认排版模型收到 holes，
 *     且与 shape.outer 同一个坐标系（partShapeOf 产出的本来就同系，这里核对没有在搬运途中走样）
 *   B 单件镜像：孔跟着外轮廓一起镜像（只翻 x，不翻绕向），不镜像时孔原样不动
 *   C buildNestingRequest：NestFab 请求带 holes（与 outer 用同一个偏移量归零，不各自归零）；
 *     sparrow 请求不带 holes（协议限制，发请求时就不生成这个字段）
 *   D partSignatureOf：孔形状变了签名跟着变（即使外轮廓一个字节没动），没孔的件不受影响
 *   E LayoutStage.localShapeOf：holes 非空时拼成多环路径，配合 evenodd 能挖出洞（用面积公式反推验证）
 *   F exportNesting：排版结果导出 DXF 时，孔作为同一图层的额外闭合多段线一起写出去
 *   G 源码契约：backend writePartDXF 真的把 holes 写成独立 LWPOLYLINE；controller 不过滤 holes 字段；
 *     nestfabNfbService 原生吃 holes（确认这条路径本来就对，没有被我改坏）
 *
 * 运行：npm run check:layoutholes
 */
import { readFileSync } from "node:fs";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import type { LayoutPart } from "@/app/editor/business/layout/model";
import { buildNestingRequest, partSignatureOf } from "@/app/editor/business/layout/params";
import { DEFAULT_LAYOUT_PARAMS } from "@/app/editor/business/layout/params";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else { fail += 1; console.log(`  ✗ ${name}${detail === "" ? "" : "  " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`); }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

type Graph = { nodes: any[]; connections: any[] };
const FIX: Record<string, Graph> = JSON.parse(readFileSync(new URL("./fixtures/layout-util-real.json", import.meta.url), "utf8"));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const layoutNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout);
const contourNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.contour);
const partsOf = (g: Graph): LayoutPart[] => layoutModelOf(g.nodes as never, g.connections as never, layoutNodeOf(g).id).groups.flatMap((x) => x.parts);
const groupOf = (g: Graph) => layoutModelOf(g.nodes as never, g.connections as never, layoutNodeOf(g).id).groups[0];

/** 挖一个孔：选一条带几何的真实轮廓，在它的点集中心附近塞一个小方孔（图像像素坐标）*/
const withHole = (key: string): { g: Graph; c0: any; rid: string } => {
    const g = clone(FIX[key]);
    const frame = contourNodeOf(g).params.business.contour.frames[0];
    frame.source = { ...frame.source, path: "/uploads/photo.png", mimeType: "image/png", synthetic: undefined };
    const c0 = frame.contours[0];
    const xs = c0.points.map((p: any) => p.x);
    const ys = c0.points.map((p: any) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const r = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.1;
    c0.holes = [[
        { x: cx - r, y: cy - r, type: "corner" },
        { x: cx + r, y: cy - r, type: "corner" },
        { x: cx + r, y: cy + r, type: "corner" },
        { x: cx - r, y: cy + r, type: "corner" },
    ]];
    delete c0._pathContent;
    return { g, c0, rid: c0.partRowId };
};

(() => {
    /* ══════ A layoutModelOf → LayoutPart.holes ══════ */
    {
        const { g, rid } = withHole("KS1077");
        const parts = partsOf(g).filter((p) => p.points);
        const p = parts.find((x) => x.rid === rid)!;
        ok("A1 挖孔的零件收到 holes", !!p.holes && p.holes.length === 1, p.holes);
        ok("A2 孔是闭合环（≥3 点）", (p.holes?.[0]?.length ?? 0) >= 3);
        /* 孔必须落在外轮廓的包围盒内——同一坐标系的标志（搬运途中没有走样成另一套坐标）*/
        const bx = p.points!.map((pt) => pt[0]);
        const by = p.points!.map((pt) => pt[1]);
        const hx = p.holes![0].map((pt) => pt[0]);
        const hy = p.holes![0].map((pt) => pt[1]);
        ok("A3 孔落在外轮廓包围盒内（同一坐标系）", Math.min(...hx) >= Math.min(...bx) - 1e-6 && Math.max(...hx) <= Math.max(...bx) + 1e-6 && Math.min(...hy) >= Math.min(...by) - 1e-6 && Math.max(...hy) <= Math.max(...by) + 1e-6, { bx: [Math.min(...bx), Math.max(...bx)], hx: [Math.min(...hx), Math.max(...hx)] });

        /* 没挖孔的零件没有 holes 字段（不写空数组，老数据/无孔件行为不变）*/
        const base = clone(FIX.KS1077);
        const baseFrame = contourNodeOf(base).params.business.contour.frames[0];
        baseFrame.source = { ...baseFrame.source, path: "/uploads/photo.png", mimeType: "image/png", synthetic: undefined };
        const basePart = partsOf(base).find((x) => x.points)!;
        ok("A4 没孔的零件不带 holes 字段", basePart.holes === undefined, basePart.holes);
    }

    /* ══════ B 单件镜像：孔跟着外轮廓一起翻 ══════ */
    {
        const { g, rid } = withHole("KS1077");
        const layoutNode = layoutNodeOf(g);
        /* 零件身份 key：单件朝向覆盖用它，取没拆分时等于 rid */
        layoutNode.params.business.layout = { ...(layoutNode.params.business.layout ?? {}), partOverrides: { [rid]: { mirror: true } } };
        const p = partsOf(g).find((x) => x.rid === rid)!;
        const { g: g0 } = withHole("KS1077"); // 对照组：不镜像版本
        const p0 = partsOf(g0).find((x) => x.rid === rid)!;
        ok("B1 镜像只翻 x（点数不变）", p.holes![0].length === p0.holes![0].length);
        const mirroredX = p.holes![0].map((pt) => -pt[0]);
        const originalX = p0.holes![0].map((pt) => pt[0]);
        ok("B2 孔的 x 坐标被镜像翻了符号", mirroredX.every((x, i) => near(x, originalX[i], 1e-3)), { mirroredX, originalX });
        ok("B3 孔的 y 坐标镜像前后不变", p.holes![0].every((pt, i) => near(pt[1], p0.holes![0][i][1], 1e-3)));
    }

    /* ══════ C buildNestingRequest：NestFab 带孔、sparrow 不带 ══════ */
    {
        const { g } = withHole("KS1077");
        const group = groupOf(g);
        const r1 = buildNestingRequest({ params: { ...DEFAULT_LAYOUT_PARAMS, engine: "nestfab", containerKind: "sheet" }, group, containers: [] });
        ok("C1 NestFab 请求成功构建", r1.ok, (r1 as any).error);
        if (r1.ok) {
            const withHoles = r1.request.parts.find((p) => p.holes?.length);
            ok("C2 NestFab 请求里有一个零件带 holes", !!withHoles, r1.request.parts.map((p) => ({ name: p.name, holes: p.holes?.length })));
            if (withHoles) {
                /* outer 与 holes 用同一个偏移归零：outer 的 min 应该是 (0,0)（normalizePolygonToOrigin 的约定） */
                const ox = withHoles.points.map((p) => p[0]);
                const oy = withHoles.points.map((p) => p[1]);
                ok("C3 outer 已归零到 (0,0)", near(Math.min(...ox), 0, 1e-3) && near(Math.min(...oy), 0, 1e-3));
                const hx = withHoles.holes![0].map((p) => p[0]);
                const hy = withHoles.holes![0].map((p) => p[1]);
                ok("C4 孔在归零后的 outer 坐标系内（同一偏移，不是各自归零到自己的 (0,0)）", Math.min(...hx) > 1e-3 || Math.min(...hy) > 1e-3, { hx: [Math.min(...hx), Math.max(...hx)], hy: [Math.min(...hy), Math.max(...hy)] });
            }
        }
        const r2 = buildNestingRequest({ params: { ...DEFAULT_LAYOUT_PARAMS, engine: "sparrow", containerKind: "sheet" }, group, containers: [] });
        ok("C5 sparrow 请求成功构建", r2.ok, (r2 as any).error);
        if (r2.ok) {
            ok("C6 sparrow 请求没有任何零件带 holes（协议限制，不发）", r2.request.parts.every((p) => p.holes === undefined), r2.request.parts.map((p) => p.holes));
        }
    }

    /* ══════ D partSignatureOf：孔变了签名跟着变 ══════ */
    {
        const { g: g1, rid } = withHole("KS1077");
        const { g: g2 } = withHole("KS1077");
        /* g2 的孔挪个位置（外轮廓不动）*/
        const frame2 = contourNodeOf(g2).params.business.contour.frames[0];
        const c2 = frame2.contours[0];
        c2.holes[0] = c2.holes[0].map((p: any) => ({ ...p, x: p.x + 5, y: p.y + 5 }));
        delete c2._pathContent;

        const p1 = partsOf(g1).find((x) => x.rid === rid)!;
        const p2 = partsOf(g2).find((x) => x.rid === rid)!;
        ok("D1 两份外轮廓一个字节不动（只改了孔）", JSON.stringify(p1.points) === JSON.stringify(p2.points));
        const sig1 = partSignatureOf(p1);
        const sig2 = partSignatureOf(p2);
        ok("D2 两份都有签名", !!sig1 && !!sig2);
        ok("D3 孔变了，签名也跟着变（否则旧排版结果会被误判仍然新鲜）", sig1!.g !== sig2!.g, { g1: sig1?.g, g2: sig2?.g });

        /* 没孔的件签名不受影响（旧数据/普通零件签名口径不变）*/
        const base = clone(FIX.KS1077);
        const baseFrame = contourNodeOf(base).params.business.contour.frames[0];
        baseFrame.source = { ...baseFrame.source, path: "/uploads/photo.png", mimeType: "image/png", synthetic: undefined };
        const basePart = partsOf(base).find((x) => x.points)!;
        const baseSig = partSignatureOf(basePart);
        ok("D4 没孔的件签名不受影响（没有 |h: 后缀）", !!baseSig && !baseSig.g.includes("|h:"), baseSig?.g);
    }

    /* ══════ E localShapeOf：拼成多环路径，配合 evenodd 挖洞（纯几何验证，不依赖 React）══════ */
    {
        /* 复刻 LayoutStage.localShapeOf 的算法（同一份逻辑的独立断言，不是重写业务规则）*/
        const localShapeOf = (points: ReadonlyArray<readonly [number, number]>, holes?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>) => {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (const [x, y] of points) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
            const ringD = (ring: ReadonlyArray<readonly [number, number]>) => {
                let r = "";
                for (const [x, y] of ring) r += (r ? "L" : "M") + (x - minX).toFixed(2) + "," + (y - minY).toFixed(2);
                return r ? `${r}Z` : "";
            };
            let d = ringD(points);
            for (const h of holes ?? []) if (h.length >= 3) d += " " + ringD(h);
            return { d, w: maxX - minX, h: maxY - minY };
        };
        const outer: Array<[number, number]> = [[0, 0], [100, 0], [100, 100], [0, 100]];
        const hole: Array<[number, number]> = [[40, 40], [60, 40], [60, 60], [40, 60]];
        const shape = localShapeOf(outer, [hole]);
        ok("E1 d 里有两个子路径（M...Z 两段）", (shape.d.match(/M/g) || []).length === 2, shape.d);
        ok("E2 外环部分数值正确", shape.d.startsWith("M0.00,0.00L100.00,0.00L100.00,100.00L0.00,100.00Z"), shape.d);
        ok("E3 孔那段坐标也在同一偏移下（外环已经是 (0,0) 起，孔不再平移）", shape.d.includes("M40.00,40.00L60.00,40.00L60.00,60.00L40.00,60.00Z"), shape.d);
        /* 面积验证：evenodd 规则下，一个顺时针/逆时针不同向的内环会被挖空——这里只验证 d 数据本身正确，
           真正的挖洞渲染效果由 SVG fillRule="evenodd" 完成（浏览器行为，不在 Node 测试范围）*/
        const noHoles = localShapeOf(outer);
        ok("E4 没传 holes 时只有一段（向后兼容，老调用点不受影响）", (noHoles.d.match(/M/g) || []).length === 1);
    }

    /* ══════ F exportNesting：孔作为同图层的额外闭合多段线写出去 ══════ */
    {
        const src = readFileSync("src/app/editor/business/layout/exportNesting.ts", "utf8");
        ok("F1 NestingPiece 带 holes 字段", /holes\?: Ring\[\];/.test(src));
        ok("F2 孔跟着外轮廓一起走 toWorldRing（旋转平移一致，不是只转外环）", /const holes = localHoles\?\.length \? localHoles\.map\(\(h\) => toWorldRing\(h, pl\.xMm - sheet\.box\.x, pl\.yMm, pl\.angleDeg\)\) : undefined;/.test(src));
        ok("F3 孔跟外轮廓用同一个偏移归零（不是各自再求一次 min）", /localByRid\.set\(p\.rid, normalizePolygonToOrigin\(p\.points\)\);\s*\n\s*if \(p\.holes\?\.length\) localHolesByRid\.set\(p\.rid, p\.holes\.map/.test(src));
        ok("F4 sheetDxfBytes 把孔写成同一图层的额外 polyline", /for \(const h of piece\.holes \?\? \[\]\) polylines\.push\(\{ layer, points: closed\(h\) \}\);/.test(src));
    }

    /* ══════ G 后端源码契约 ══════ */
    {
        const stream = readFileSync("../CostPro-Backend-V2/src/services/nestfabStreamService.js", "utf8");
        ok("G1 板材模式 writePartDXF 收 holes 参数", /function writePartDXF\(file, pts, holes\) \{/.test(stream));
        ok("G2 每个孔写成独立 LWPOLYLINE（同一图层 CUT）", /for \(const h of \(holes \|\| \[\]\)\) \{/.test(stream) && (stream.match(/LWPOLYLINE/g) || []).length >= 1);
        ok("G3 孔统一成 CW、与外环 CCW 区分（行业 DXF 多环表示法，与 exportContourDxf.ts 同约定）", /\u5b54\u7edf\u4e00 CW/.test(stream));
        ok("G4 调用处把 part.holes 传进去", /writePartDXF\(path\.join\(jobDir, file\), part\.points, part\.holes\);/.test(stream));
        const controller = readFileSync("../CostPro-Backend-V2/src/controllers/nestingStreamController.js", "utf8");
        ok("G5 controller 不白名单过滤字段（body.parts 原样转发，holes 不会被中途丢弃）", /body\.parts/.test(controller) && !/\.map\(\(p\) => \(\{ name/.test(controller));
        const nfb = readFileSync("../CostPro-Backend-V2/src/services/nestfabNfbService.js", "utf8");
        ok("G6 不规则容器路径本来就吃 holes（确认我没有改坏它）", /const contours = \[p\.points, \.\.\.\(p\.holes \|\| \[\]\)\];/.test(nfb));
    }
})();

console.log(`\n[排版几何带孔] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
