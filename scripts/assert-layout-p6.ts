/**
 * assert-layout-p6.ts —— GB-16 P6：联动高亮身份 / 模型只随输入重算 / 单件朝向（D6）/ 导出切割 DXF + 报告（D7）/
 *   重叠计算下放 Worker / 撤销 50 步（D8）/ 二维工具条单份 / 死字段删除
 *
 * 真实数据：scripts/fixtures/layout-util-real.json（KS1076 板材 4 桶）。
 */
import { readFileSync } from "node:fs";
import { unzipSync, zipSync } from "fflate";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { linkedRidsOf, trueRidOf } from "@/app/editor/business/flow/commit";
import { bucketParamsOf, buildNestingRequest } from "@/app/editor/business/layout/params";
import { nestFingerprintOf, resultFreshnessOf } from "@/app/editor/business/layout/freshness";
import { nestingExportFiles, nestingSheetsOf } from "@/app/editor/business/layout/exportNesting";
import { nodesContentKeyOf } from "@/app/editor/business/layout/useLayoutModel";
import type { BusinessLayout, BusinessLayoutResult } from "@/app/editor/business/types";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail: unknown = "") {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
}
type Graph = { nodes: any[]; connections: any[] };
const FIX: Record<string, Graph> = JSON.parse(readFileSync(new URL("./fixtures/layout-util-real.json", import.meta.url), "utf8"));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const src = (p: string) => readFileSync(new URL(`../src/app/editor/${p}`, import.meta.url), "utf8");
const layoutNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout?.results);
const layoutOf = (g: Graph): BusinessLayout => layoutNodeOf(g).params.business.layout;
const groupsOf = (g: Graph) => layoutModelOf(g.nodes, g.connections, layoutNodeOf(g).id).groups;
const geoGroupOf = (g: Graph) => groupsOf(g).find((x) => x.parts.some((p) => p.points))!;

/* ══════ A 联动高亮：一个身份（真身 rid），三张卡同一判据 ══════ */
console.log("\n[A] 联动高亮身份");
{
    const g = clone(FIX.KS1076);
    const group = geoGroupOf(g);
    const rid = group.parts[0].rid;
    const owner = trueRidOf(g.nodes, rid);
    ok("trueRidOf 给出真身（非空）", !!owner, owner);
    ok("高亮真身 → 这件亮", linkedRidsOf(g.nodes, owner, [rid]).has(rid));
    ok("高亮别的身份 → 不亮", !linkedRidsOf(g.nodes, "no-such-rid", [rid]).has(rid));
    ok("没有高亮 → 空集", linkedRidsOf(g.nodes, null, [rid]).size === 0);
    ok("排版卡传给画布 / 列表的是 linkedRids", /linkedRidsOf\(allNodes, highlightedRid/.test(src("business/nodes/layoutNode.tsx")));
    ok("轮廓卡读同一判据", /linkedRidsOf\(doc\.allNodes\(\), highlightedRid/.test(src("business/nodes/contourNode.tsx")));
    ok("选中绑定轮廓 = 设高亮身份", /doc\.highlightRid\?\.\(trueRidOf\(doc\.allNodes\(\), rid\)\)/.test(src("business/nodes/contourNode.tsx")));
    const core = src("business/table/TableEditorCore.tsx");
    ok("表格内核只画 review-row-linked、不碰选区", core.includes('linkedRowIds?.has(row.rid) ? "review-row-linked"') && !/linkedRowIds[\s\S]{0,80}setSelectedRows/.test(core));
    ok("核对表 / 用料表都传 linkedRowIds", src("business/nodes/reviewNode.tsx").includes("linkedRowIds={linkedRowIds}") && src("business/nodes/SheetBizNode.tsx").includes("linkedRowIds={linkedRowIds}"));
}

/* ══════ B 模型只随输入内容重算（不挂 doc）══════ */
console.log("\n[B] useLayoutModel 输入键");
{
    const g = clone(FIX.KS1076);
    const k0 = nodesContentKeyOf(g.nodes);
    const moved = g.nodes.map((n, i) => (i === 0 ? { ...n, x: (n.x ?? 0) + 50, y: (n.y ?? 0) + 9, w: 999 } : n));
    const k1 = nodesContentKeyOf(moved);
    ok("只挪位置 / 改尺寸 → 键不变", k0.length === k1.length && k0.every((v, i) => v === k1[i]));
    const edited = g.nodes.map((n, i) => (i === 0 ? { ...n, params: { ...n.params } } : n));
    const k2 = nodesContentKeyOf(edited);
    ok("改内容（params 换引用）→ 键变", !k0.every((v, i) => v === k2[i]));
    const ln = src("business/nodes/layoutNode.tsx");
    ok("排版卡不再 useMemo(layoutModelOf…[doc…])", !/layoutModelOf\(doc\.allNodes\(\), conns, node\.id\), \[doc/.test(ln) && ln.includes("useLayoutModel(allNodes"));
}

/* ══════ C D6 单件朝向：模型翻镜像 → 请求带单件旋转 → 指纹 / 过期原因 ══════ */
console.log("\n[C] D6 单件旋转 / 镜像");
{
    const g = clone(FIX.KS1076);
    const group = geoGroupOf(g);
    const part = group.parts.find((p) => p.points)!;
    ok("零件带 orientation.key（= 零件身份）", !!part.orientation?.key);
    const before = part.points!.map(([x, y]) => [x, y]);

    const bp0 = bucketParamsOf(layoutOf(g), group);
    const req0 = buildNestingRequest({ group, params: bp0.params, containers: bp0.containers });
    ok("没覆盖 → 请求里零件不带 rotations（与以前逐字节相同）", req0.ok && req0.request.parts.every((p) => !("rotations" in p)));
    const fp0 = nestFingerprintOf({ params: bp0.params, containers: bp0.containers, group, sentRids: req0.ok ? req0.ridByIndex : [] });
    ok("没覆盖 → 指纹里零件不带朝向（v2：零件签名的 o）", Object.values(fp0.parts).every((s) => !("o" in s)));

    layoutOf(g).partOverrides = { [part.orientation.key]: { rotations: "none", mirror: true } };
    const group2 = groupsOf(g).find((x) => x.key === group.key)!;
    const part2 = group2.parts.find((p) => p.rid === part.rid)!;
    ok("模型读出覆盖", part2.orientation.rotations === "none" && part2.orientation.mirror === true, part2.orientation);
    ok("镜像在模型层翻好（x 取反）", part2.points!.every(([x, y], i) => x === -before[i][0] && y === before[i][1]));
    const bp2 = bucketParamsOf(layoutOf(g), group2);
    const req2 = buildNestingRequest({ group: group2, params: bp2.params, containers: bp2.containers });
    const sent = req2.ok ? req2.request.parts[req2.ridByIndex.indexOf(part.rid)] : null;
    ok("请求里这件带 rotations = 不转", JSON.stringify(sent?.rotations) === JSON.stringify({ kind: "discrete", degrees: [0] }), sent?.rotations);
    ok("其它件不带", req2.ok && req2.request.parts.filter((p) => "rotations" in p).length === 1);

    /* 过期：旧结果（按 fp0 排的）→ 现在朝向改了 → 只报朝向，不误报形状 */
    const result = { inputFingerprint: fp0 } as Pick<BusinessLayoutResult, "inputFingerprint" | "usageLedger">;
    const f = resultFreshnessOf(result, { params: bp2.params, containers: bp2.containers, group: group2 });
    const text = f.state === "stale" ? f.reasons.join("；") : "";
    ok("改朝向 → 已过期，原因说朝向", f.state === "stale" && text.includes("朝向"), text);
    ok("镜像不误报「形状改了」", !text.includes("形状改了"), text);
    const fp2 = nestFingerprintOf({ params: bp2.params, containers: bp2.containers, group: group2, sentRids: req2.ok ? req2.ridByIndex : [] });
    ok("新指纹记下朝向", fp2.parts[part.rid]?.o === "none|mirror", fp2.parts[part.rid]);
    ok("镜像前后形状指纹相同（镜像只记在朝向）", fp2.parts[part.rid]?.g === fp0.parts[part.rid]?.g, [fp0.parts[part.rid], fp2.parts[part.rid]]);
    const f2 = resultFreshnessOf({ inputFingerprint: fp2 } as never, { params: bp2.params, containers: bp2.containers, group: group2 });
    ok("按新指纹 → 朝向不再报过期", f2.state === "fresh" || !(f2.reasons.join("").includes("朝向")), f2);
    ok("卡片改朝向不删结果（D1 标过期）", !/setPartOverride[\s\S]{0,600}delete nextResults/.test(src("business/nodes/layoutNode.tsx")));
}

/* ══════ D D7 导出：每张板一份切割 DXF + 报告 ══════ */
console.log("\n[D] D7 导出");
{
    const g = clone(FIX.KS1076);
    const group = geoGroupOf(g);
    const bp = bucketParamsOf(layoutOf(g), group);
    const parts = group.parts.filter((p) => p.points).slice(0, 2);
    const result = {
        category: group.category,
        name: group.name,
        sheets: 2,
        stripWidth: 1220,
        mode: "sheets",
        elapsedMs: 1,
        at: Date.UTC(2026, 10, 26),
        costproSheets: 2,
        costproPlateL: 2440,
        costproPlateW: 1220,
        costproGap: 100,
        costproSheetOffsets: [0, 2540],
        costproPlates: [
            { index: 1, name: "Sheet 1", items: 1, utilization: 12.5, usedMm: 800 },
            { index: 2, name: "Sheet 2", items: 1, utilization: 3.25, usedMm: 400 },
        ],
        placements: [
            { rid: parts[0].rid, copyIndex: 0, bin: 0, xMm: 10, yMm: 20, angleDeg: 0 },
            { rid: parts[1 % parts.length].rid, copyIndex: 0, bin: 1, xMm: 2540 + 1200, yMm: 40, angleDeg: 90 },
            { rid: "gone-rid", copyIndex: 0, bin: 1, xMm: 2600, yMm: 0, angleDeg: 0 },
        ],
    } as unknown as BusinessLayoutResult;
    const input = { result, params: bp.params, group, containers: [], staleText: "" };
    const { sheets, missing } = nestingSheetsOf(input);
    ok("两张板各 1 件", sheets.length === 2 && sheets.every((s) => s.pieces.length === 1), sheets.map((s) => s.pieces.length));
    ok("现在缺几何的摆放计入 missing（不猜形状）", missing === 1, missing);
    const inPlate = sheets.every((s) => s.pieces.every((p) => p.ring.every(([x]) => x >= -1e-6 && x <= s.box.w + 1e-6)));
    ok("坐标是板内局部坐标（第 2 张也从 0 起）", inPlate);
    const out = nestingExportFiles(input);
    const names = Object.keys(out.files).sort();
    ok("ZIP 内：板01.dxf、板02.dxf、排版报告.csv", JSON.stringify(names) === JSON.stringify(["排版报告.csv", "板01.dxf", "板02.dxf"]), names);
    const dxf = new TextDecoder("latin1").decode(out.files["板01.dxf"]);
    ok("DXF：板框 SHEET + 1 条切割外形", (dxf.match(/\nPOLYLINE\n/g) ?? []).length === 2 && dxf.includes("\nSHEET\n"));
    ok("DXF：毫米单位（$INSUNITS 4）", /\$INSUNITS\n70\n4\n/.test(dxf));
    const csvBytes = out.files["排版报告.csv"];
    ok("报告带 UTF-8 BOM", csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf);
    const csv = new TextDecoder().decode(csvBytes.slice(3));
    ok("报告：逐板利用率", csv.includes(",12.50,") && csv.includes(",3.25,"), csv);
    ok("报告：缺几何未导出写明", csv.includes("缺几何"));
    const stale = new TextDecoder().decode(nestingExportFiles({ ...input, staleText: "结果已过期：参数改了" }).files["排版报告.csv"].slice(3));
    ok("过期结果导出：报告第一行写明", stale.split("\r\n")[0].includes("已过期"));
    const zipped = unzipSync(zipSync(out.files));
    ok("可打包 / 解包", Object.keys(zipped).length === 3);
    ok("卡片底部有导出键", src("business/nodes/layoutNode.tsx").includes("void exportNesting({"));
}

/* ══════ E 重叠计算下放 Worker；流解析不再两两求交 ══════ */
console.log("\n[E] 重叠 → Worker");
{
    const place = src("business/layout/place.ts");
    ok("place.ts 不再调 computeOverlaps（只带 overlapInput）", !place.includes("computeOverlaps(") && place.includes("overlapInput:"));
    ok("Worker 调唯一实现 computeOverlaps", src("business/layout/overlaps.worker.ts").includes("computeOverlaps(items)"));
    const hook = src("business/layout/useLiveOverlaps.ts");
    ok("hook：懒起 Worker + 最新者胜 + 卸载 terminate", hook.includes('new Worker(new URL("./overlaps.worker.ts", import.meta.url)') && hook.includes("r.pending = input") && hook.includes("terminate()"));
    ok("画布用 hook 的红区", src("business/layout/LayoutStage.tsx").includes("useLiveOverlaps(overlapItems)") && src("business/layout/LayoutStage.tsx").includes("overlapInputOf("));
}

/* ══════ F D8 撤销 50 步 / 工具条单份 / 死字段删除 ══════ */
console.log("\n[F] 杂项");
{
    ok("撤销上限 50", /const LIMIT = 50;/.test(src("state/canvasHistory.ts")));
    const stage = src("business/layout/LayoutStage.tsx");
    ok("二维画布用 StageToolbar（不再手抄工具条）", stage.includes("<StageToolbar") && !stage.includes('className="layout-stage-tools"'));
    const pipe = src("business/contour/algo/contourPipeline.ts");
    ok("轮廓数据没有 rotation / flipX / flipY / originalWidth / originalHeight", !/\b(flipX|flipY|originalWidth|originalHeight)\??\s*:/.test(pipe) && !/^\s*rotation\??:/m.test(pipe));
    ok("钢笔不再因旋转翻转拦编辑", !src("business/pen/commitContour.ts").includes("旋转或翻转过的轮廓"));
}

console.log(`\nassert-layout-p6: ${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
