/**
 * assert-engine-geometry.ts —— 零件几何进排样引擎前的校验 / 修复（★ 2026-11-26 回归）
 *
 * 用户实测：革布桶 32 件全选「开始排版」→ 底栏「排样失败：Simple poly…」（后半截被截断）。
 *   原文：jagua-rs 1.0.0 io/import.rs:278「Simple polygon has non-consecutive duplicate vertices」，整单失败。
 *   根因：DXF 同一条外轮廓描了两遍，解析器接成绕两圈的点串（解析器不在本次修复范围）。
 * 现在：buildNestingRequest（送排唯一入口）先按引擎导入口径判（layout/engineGeometry.ts），
 *   不收的合并成外圈再送（面积 / 外框不变），修不了的单独跳过并写明零件和原因，其余照排；
 *   底栏的报错 / 跳过提示折行显示，不截断。
 *
 * 真函数、真管线：dxfWrite 造图纸 → buildDxfBusiness（同上传）→ layoutModelOf → 排版服务（假传输）→ freshness。
 * 真实文件（本机有才跑）：人造革-d564a1b479e6e2e9.dxf、KS1313仿皮.dxf，按用户那次的参数组请求。
 * 运行：在 assert:layout 链里；单跑 npm run check:enginegeo
 */
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { engineRingIssue, prepareEngineRing } from "@/app/editor/business/layout/engineGeometry";
import { buildNestingRequest, bucketParamsOf } from "@/app/editor/business/layout/params";
import { createLayoutService, type NestingTransport } from "@/app/editor/business/layout/service";
import { resultFreshnessOf } from "@/app/editor/business/layout/freshness";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { runKeyOf, type NestingOutcome, type NestingRequest } from "@/app/editor/business/layout/types";
import type { NestingCallbacks } from "@/app/editor/business/layout/client";
import type { LayoutGroup, LayoutPart } from "@/app/editor/business/layout/model";
import type { BusinessLayoutParams } from "@/app/editor/business/types";
import { buildDxfBytes, type DxfPolyline } from "@/app/editor/business/contour/export/dxfWrite";
import { buildDxfBusiness } from "@/app/editor/business/dxf/dxf-business";
import { BizPanelShell } from "@/app/editor/business/panel/BizPanelShell";
import { COL } from "@/app/editor/business/reviewRows";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
};

type Ring = Array<[number, number]>;
const area = (r: ReadonlyArray<readonly [number, number]>) => {
    let s = 0;
    for (let i = 0; i < r.length; i += 1) {
        const a = r[i];
        const b = r[(i + 1) % r.length];
        s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s / 2);
};
const box = (r: ReadonlyArray<readonly [number, number]>) => {
    const xs = r.map((p) => p[0]);
    const ys = r.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const boxDiff = (a: ReadonlyArray<readonly [number, number]>, b: ReadonlyArray<readonly [number, number]>) => {
    const x = box(a);
    const y = box(b);
    return Math.max(...x.map((v, i) => Math.abs(v - y[i])));
};
const w = (r: ReadonlyArray<readonly [number, number]>) => box(r)[2] - box(r)[0];
const h = (r: ReadonlyArray<readonly [number, number]>) => box(r)[3] - box(r)[1];

/* 形状：细长条（90×1005，同用户画布里的长条）、尖拱、蝴蝶结（自交，修不了）*/
const strip: Ring = [[0, 0], [90, 0], [90, 1005], [0, 1005]];
const arch: Ring = [[0, 0], [300, 0], [300, 200], ...Array.from({ length: 19 }, (_, i) => {
    const t = ((i + 1) / 20) * Math.PI;
    return [150 + 150 * Math.cos(t), 200 + 260 * Math.sin(t)] as [number, number];
}), [0, 200]];
const twice = (r: Ring): Ring => [...r, ...r];
const bowtie: Ring = [[0, 0], [200, 200], [200, 0], [0, 200]];

/* ══════ A 引擎收不收（复刻 jagua 导入口径）══════ */
console.log("\n[A] 引擎口径");
{
    ok("A1 正常细长条：收", engineRingIssue(strip) === null);
    ok("A2 正常尖拱：收", engineRingIssue(arch) === null);
    ok("A3 绕两圈：拒（不相邻重复顶点 = 用户那条报错）", /不相邻的重复顶点/.test(engineRingIssue(twice(strip)) ?? ""), engineRingIssue(twice(strip)));
    ok("A4 蝴蝶结：拒（自相交）", /自相交/.test(engineRingIssue(bowtie) ?? ""), engineRingIssue(bowtie));
    ok("A5 首尾重复收尾点、顺时针：收（引擎自己会去收尾点、转逆时针）", engineRingIssue([...strip].reverse().concat([[0, 1005]])) === null);
    /* f32：f64 下不同、f32 下相同的两个不相邻点 → 引擎眼里就是重复点 */
    const f32dup: Ring = [[0, 0], [100, 0], [100.000001, 50], [100, 100], [0, 100], [100.0000011, 50]];
    ok("A6 f64 不重、f32 重的点：按引擎（f32）判为拒", engineRingIssue(f32dup) !== null, engineRingIssue(f32dup));
    ok("A7 点不足 3 个：拒", engineRingIssue([[0, 0], [1, 1]]) !== null);
}

/* ══════ B 修复：面积 / 外框不变；修不了给原因 ══════ */
console.log("\n[B] 修复");
{
    const good = prepareEngineRing(strip);
    ok("B1 收的原样放行（点逐个相同、不标修复）", good.ok && !good.repaired && JSON.stringify(good.points) === JSON.stringify(strip));
    for (const [label, shape] of [["细长条", strip], ["尖拱", arch]] as const) {
        const r = prepareEngineRing(twice(shape as Ring));
        ok(`B2 ${label}绕两圈 → 修好`, r.ok && r.repaired, r);
        if (r.ok) {
            ok(`B3 ${label}面积不变`, Math.abs(area(r.points) - area(shape)) < 1e-6 * area(shape), { got: area(r.points), want: area(shape) });
            ok(`B4 ${label}外框 / 尺寸不变`, boxDiff(r.points, shape) < 1e-9 && Math.abs(w(r.points) - w(shape)) < 1e-9 && Math.abs(h(r.points) - h(shape)) < 1e-9);
            ok(`B5 ${label}修好后引擎收`, engineRingIssue(r.points) === null);
        }
    }
    const bad = prepareEngineRing(bowtie);
    ok("B6 蝴蝶结修不了，原因写明", !bad.ok && /自相交/.test(bad.reason) && /裂成 2 块/.test(bad.reason), bad);
}

/* ══════ C 送排入口：能修的不整单失败，修不了的单独跳过且带零件名 ══════ */
console.log("\n[C] buildNestingRequest");
const P = (over: Partial<BusinessLayoutParams> = {}): BusinessLayoutParams => ({
    engine: "sparrow",
    containerKind: "strip",
    binWidth: 1400,
    binLength: 2440,
    rotations: "half",
    spacing: 10,
    margin: 10,
    timeLimitSec: 300,
    sets: 1,
    ...over,
});
const part = (rid: string, name: string, points: Ring): LayoutPart => ({ rid, name, size: "", qty: 1, points });
const group = (parts: LayoutPart[]): LayoutGroup => ({ category: "人造革", parts, totalQty: parts.length, missingGeo: 0 }) as unknown as LayoutGroup;
{
    const built = buildNestingRequest({ params: P(), group: group([part("r1", "细长条", twice(strip)), part("r2", "尖拱", twice(arch)), part("r3", "床边侧", strip)]) });
    ok("C1 全是能修的 → 照排，不跳过", built.ok && built.skipped.length === 0 && built.request.parts.length === 3, built);
    if (built.ok) {
        ok("C2 送出去的每片引擎都收", built.request.parts.every((p) => engineRingIssue(p.points as Ring) === null));
        ok("C3 送出去的面积 = 单圈面积", Math.abs(area(built.request.parts[0].points as Ring) - area(strip)) < 1e-6 && Math.abs(area(built.request.parts[1].points as Ring) - area(arch)) < 1e-6);
    }
    const mixed = buildNestingRequest({ params: P(), group: group([part("r1", "细长条", twice(strip)), part("r2", "坏件A", bowtie), part("r3", "床边侧", strip)]) });
    ok("C4 有一件修不了 → 其余照排", mixed.ok && mixed.request.parts.length === 2 && mixed.ridByIndex.join() === "r1,r3", mixed);
    ok("C5 跳过的零件带名字和原因", mixed.ok && mixed.skipped.length === 1 && mixed.skipped[0].name === "坏件A" && mixed.skipped[0].rid === "r2" && /自相交/.test(mixed.skipped[0].reason), mixed.ok && mixed.skipped);
    const allBad = buildNestingRequest({ params: P(), group: group([part("r1", "坏件A", bowtie), part("r2", "坏件B", bowtie)]) });
    ok("C6 全部修不了才报错，错误里列出零件名", !allBad.ok && /「坏件A」/.test(allBad.error) && /「坏件B」/.test(allBad.error), allBad);
}

/* ══════ D 整条管线：DXF → 排版服务 → 提示 / 过期原因 ══════ */
console.log("\n[D] 管线");
{
    const pl = (pts: Ring): DxfPolyline => ({ layer: "0", points: pts.map(([x, y]) => ({ x, y })) });
    const shift = (r: Ring, dx: number): Ring => r.map(([x, y]) => [x + dx, y] as [number, number]);
    const edges = (r: Ring) => r.map((p, i) => pl([p, r[(i + 1) % r.length]]));
    /*
     * 照 KS1313仿皮.dxf 的真实写法：外轮廓拆成逐条边的开口 POLYLINE（70=0），整圈边**再写一遍**
     *   → 解析器 connectElements 接成绕两圈的 8 点串。另加蝴蝶结（修不了）与首尾重合的尖拱（正常）。
     *   dxfWrite 一律写闭合标志，这里把 70 改回 0（开口），与真实文件一致。
     */
    const polylines = [...edges(strip), ...edges(strip), ...edges(shift(bowtie, 400)), pl([...shift(arch, 900), shift(arch, 900)[0]])];
    const lines = new TextDecoder().decode(buildDxfBytes({ polylines })).split("\r\n");
    for (let i = 0; i < lines.length; i += 1) {
        if (lines[i].trim() !== "POLYLINE") continue;
        const k = lines.findIndex((l, j) => j > i && j < i + 10 && l.trim() === "70");
        if (k > 0) lines[k + 1] = lines[k + 1].replace("1", "0");
    }
    const bytes = new TextEncoder().encode(lines.join("\r\n"));
    const parsed = await buildDxfBusiness({ bytes, fileName: "geo.dxf", path: "uploads/geo.dxf" } as never);
    const rows = (parsed as { rows: Array<{ c: string[] }> }).rows.map((r) => {
        const c = r.c.slice();
        c[COL.category] = "环保板材";
        c[COL.name] = "9MM";
        return { ...r, c };
    });
    const card = { id: "geo", nodeType: "infinite-canvas.dxf", title: "几何图纸", params: { business: { role: "dxf", ...parsed, rows } } };
    const LAY = { id: "lay", nodeType: "infinite-canvas.nesting", title: "排版", params: { business: { layout: { params: { engine: "sparrow" } } } } };
    const graph = {
        nodes: [card, LAY] as any[],
        connections: [
            { id: "a", from: "geo", to: "lay", kind: "flow", fromPort: "rows", toPort: "rows" },
            { id: "b", from: "geo", to: "lay", kind: "flow", fromPort: "parts", toPort: "parts" },
        ] as any[],
    };
    const g0 = layoutModelOf(graph.nodes, graph.connections, "lay").groups[0];
    const doubled = g0?.parts.find((p) => p.points && p.points.length === 8);
    ok("D0 前提：解析器把描两遍的细长条接成了绕两圈（8 点）", !!doubled, g0?.parts.map((p) => p.points?.length));
    const bowName = g0?.parts.find((p) => p.points && p.points.length === 4 && engineRingIssue(p.points) !== null)?.name ?? "?";

    const streams: Array<{ request: NestingRequest; cb: NestingCallbacks }> = [];
    const transport: NestingTransport = {
        stream(request, _ridByIndex, cb) {
            streams.push({ request, cb });
            return { abort: () => {}, isDone: () => false };
        },
        stop: () => {},
        status: async () => ({ state: "unknown" }),
        ledger: async () => ({ rows: [], sheetSpec: null }),
    };
    let saved: unknown[] = [];
    const svc = createLayoutService({
        getNodes: () => graph.nodes,
        getConnections: () => graph.connections,
        patchNodes: (fn) => (graph.nodes = fn(graph.nodes as never) as any[]),
        transport,
        pending: { load: () => saved as never, save: (l) => (saved = l) },
    });
    svc.enqueue("lay", [g0.key]);
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    ok("D1 有坏件也照常起排（不整单失败）", streams.length === 1 && svc.snapshot()[runKeyOf("lay", g0.key)]?.status === "running", svc.snapshot());
    const sent = streams[0]?.request.parts ?? [];
    ok("D2 送排 2 片（细长条修好、尖拱原样），蝴蝶结没送", sent.length === 2 && sent.every((p) => engineRingIssue(p.points as Ring) === null), sent.map((p) => p.points.length));
    ok("D3 修好的细长条面积 / 尺寸 = 单圈", sent.some((p) => Math.abs(area(p.points as Ring) - area(strip)) < 1e-6 && Math.abs(w(p.points as Ring) - 90) < 1e-9 && Math.abs(h(p.points as Ring) - 1005) < 1e-9));
    const outcome = {
        mode: "strip", sheets: 1, sets: 1, stripWidth: 1400, unplaced: 0, elapsedMs: 10, density: 0.5,
        placements: [{ rid: "x", copyIndex: 0, bin: 0, xMm: 0, yMm: 0, angle: 0, points: [] }],
        costproPlates: [{ bin: 0, utilization: 0.5 }],
    } as unknown as NestingOutcome;
    streams[0]?.cb.onResult(outcome);
    await new Promise((r) => setTimeout(r, 0));
    const st = svc.snapshot()[runKeyOf("lay", g0.key)];
    ok("D4 排完留提示：写明跳过的零件名和原因", st?.status === "notice" && st.message.includes(`「${bowName}」`) && /自相交/.test(st.message), st);
    const lay = graph.nodes.find((n) => n.id === "lay");
    const result = lay.params.business.layout.results?.[g0.key];
    ok("D5 结果照常落库", !!result && result.sheets === 1);
    const g1 = layoutModelOf(graph.nodes, graph.connections, "lay").groups[0];
    const bp = bucketParamsOf(lay.params.business.layout, g1);
    const fr = resultFreshnessOf(result, { params: bp.params, containers: bp.containers, group: g1 });
    /* ★ 2026-11-27 口径改了（用户）：跳过件进签名（带跳过前缀），结果算新鲜、可以反写；跳过只在排完提示（D4）*/
    ok("D6 有跳过件的结果刚排完 → 新鲜（跳过件是输入的一部分，不是过期原因）", fr.state === "fresh", fr);
    const fpParts = (result.inputFingerprint?.parts ?? {}) as Record<string, { g: string }>;
    ok("D7 签名里收了跳过件（形状指纹带跳过前缀 x）", Object.values(fpParts).some((s) => /^x\d+:/.test(s.g)) && Object.keys(fpParts).length === 3, fpParts);
}

/* ══════ E 底栏文案不截断 ══════ */
console.log("\n[E] 底栏");
{
    const long = "排样失败：3 个零件的轮廓都无法送排：「人造革-d564a1b479e6e2e9.dxf #1」（轮廓自相交（第 3、9 条边相交），合并后裂成 2 块，无法判断哪块是零件）；「床边侧」（轮廓面积为 0）";
    const html = renderToStaticMarkup(createElement(BizPanelShell, { icon: "", title: "排版", note: long, noteWrap: true }));
    const small = /<small[^>]*>([^<]*)<\/small>/.exec(html);
    ok("E1 底栏全文都在（不截字）", !!small && small[1].replace(/&quot;/g, '"').includes("「床边侧」（轮廓面积为 0）"), html);
    ok("E2 noteWrap：折行、不省略号、超出可滚动", /white-space:normal/.test(html) && /text-overflow:clip/.test(html) && /overflow-y:auto/.test(html), html);
    ok("E3 悬停也给全文", html.includes(`title="${long}"`));
    const plain = renderToStaticMarkup(createElement(BizPanelShell, { icon: "", title: "x", note: "就绪" }));
    ok("E4 普通卡片不传 noteWrap：保持原来的单行样式（不带内联样式）", !/<small[^>]*style=/.test(plain), plain);
}

/* ══════ F 真实文件（本机有才跑）══════ */
console.log("\n[F] 真实文件");
const REAL = [
    "D:/应用盘/CostPro-Backend-V2/uploads/attachments/5b56eea3-1bd1-4974-82f8-31f7a510cd95/人造革-d564a1b479e6e2e9.dxf",
    "D:/应用盘/CostPro-Backend/uploads/attachments/KS1313仿皮-e39cc6bcbaeb402e.dxf",
];
for (const file of REAL) {
    if (!existsSync(file)) {
        console.log(`  （跳过：本机没有 ${file}）`);
        continue;
    }
    const name = file.split("/").pop()!;
    const parsed = await buildDxfBusiness({ bytes: new Uint8Array(readFileSync(file)), fileName: name, path: `uploads/${name}` } as never);
    const card = { id: "d", nodeType: "infinite-canvas.dxf", title: name, params: { business: { role: "dxf", ...parsed } } };
    const LAY = { id: "lay", nodeType: "infinite-canvas.nesting", title: "排版", params: { business: { layout: {} } } };
    const conns = [
        { id: "a", from: "d", to: "lay", kind: "flow", fromPort: "rows", toPort: "rows" },
        { id: "b", from: "d", to: "lay", kind: "flow", fromPort: "parts", toPort: "parts" },
    ];
    const grp = layoutModelOf([card, LAY] as never, conns as never, "lay").groups[0];
    const raw = grp.parts.filter((p) => p.points);
    const rejected = raw.filter((p) => engineRingIssue(p.points!) !== null).length;
    const built = buildNestingRequest({ params: P(), group: grp });
    ok(`F1 ${name}：修前引擎拒收 ${rejected}/${raw.length}（复现用户报错）`, rejected > 0, rejected);
    ok(`F2 ${name}：修后全部送排、0 跳过`, built.ok && built.skipped.length === 0 && built.request.parts.length === raw.length, built.ok ? built.skipped : built);
    if (built.ok) {
        const byRid = new Map(raw.map((p) => [p.rid, p.points!]));
        let worstArea = 0;
        let worstBox = 0;
        let badEngine = 0;
        built.request.parts.forEach((p, i) => {
            const orig = byRid.get(built.ridByIndex[i])!;
            const pts = p.points as Ring;
            if (engineRingIssue(pts) !== null) badEngine += 1;
            /* 面积基准 = 原点串有向面积 / 圈数（解析器的 areaMm2 是外框面积，不能当基准）*/
            const turns = Math.max(1, Math.round(area(orig) / area(pts)));
            worstArea = Math.max(worstArea, Math.abs(area(orig) / turns - area(pts)) / area(pts));
            worstBox = Math.max(worstBox, Math.abs(w(orig) - w(pts)), Math.abs(h(orig) - h(pts)));
        });
        ok(`F3 ${name}：送出的每片引擎都收`, badEngine === 0, badEngine);
        ok(`F4 ${name}：面积不变（最大相对误差 ${worstArea.toExponential(1)}）`, worstArea <= 1e-3, worstArea);
        ok(`F5 ${name}：尺寸不变（最大误差 ${worstBox.toFixed(4)}mm）`, worstBox <= 0.01, worstBox);
    }
}

console.log(`\n[引擎几何关口] 通过 ${pass} 条，失败 ${fail} 条`);
if (fail) process.exit(1);