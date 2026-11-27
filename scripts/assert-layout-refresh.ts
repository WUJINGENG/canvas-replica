/**
 * assert-layout-refresh.ts —— 排版结果「刷新后仍新鲜」与签名规范化（★ 2026-11-27 回归）
 *
 * 用户实测：DXF → 排版卡，排完一刷新就「已过期」（34 个零件现在缺几何），要删线 / 重连 / 重排才恢复。
 *   根因：DXF 几何不落库、刷新后异步重新解析；判过期时几何还没到 → 当成缺几何；解析完排版卡也不重算。
 * 现在：
 *   · 签名 v2：零件 = { 形状指纹, 件数, 尺寸, 朝向 }，形状指纹取引擎实际收到的几何、规范化（engineGeometry.shapeDigestOf）
 *   · DXF 解析时把每片的几何指纹存进存档（business.dxf.pieceDigests，同一个函数）：刷新后几何还没到也能当场判新鲜
 *   · 几何缓存可订阅：几何一到就重算、再核对一次；老存档没有指纹 → 「核对中」，不判过期
 *   · 跳过件（引擎收不了也修不了）进签名：结果新鲜、可以反写
 *
 * 真函数、真管线、真文件：人造革 / KS1313 → buildDxfBusiness（同上传）→ 排版服务（假传输）→ 存档 JSON 往返
 *   → migrateAllBusiness（同载入）→ 清几何缓存（= 刷新）→ layoutModelOf / resultFreshnessOf / nesting producer。
 * 运行：在 assert:layout 链里；单跑 npm run check:refresh
 */
import { existsSync, readFileSync } from "node:fs";
import { buildDxfBusiness } from "@/app/editor/business/dxf/dxf-business";
import {
    cachedDxfParts,
    clearDxfPartsCache,
    dxfPartsVersion,
    primeDxfPartsCache,
    subscribeDxfParts,
} from "@/app/editor/business/dxf/use-dxf-parts";
import { parseDxfToParts } from "@/app/editor/business/dxf/parts.js";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import type { LayoutUtilPayload } from "@/app/editor/business/flow/source";
import { createLayoutService, type NestingTransport } from "@/app/editor/business/layout/service";
import { FINGERPRINT_VERSION, resultFreshnessOf, type Freshness } from "@/app/editor/business/layout/freshness";
import { bucketParamsOf, buildNestingRequest } from "@/app/editor/business/layout/params";
import { prepareEngineRing, SHAPE_DIGEST_VERSION, shapeDigestOf } from "@/app/editor/business/layout/engineGeometry";
import { migrateAllBusiness } from "@/app/editor/business/migrate";
import { COL } from "@/app/editor/business/reviewRows";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)}`);
    }
};
type Ring = Array<[number, number]>;
const tick = () => new Promise((r) => setTimeout(r, 0));
const reasons = (f: Freshness) => (f.state === "stale" ? f.reasons.join("；") : f.state === "checking" ? `（核对中）${f.reason}` : "");

const REAL = [
    "D:/应用盘/CostPro-Backend-V2/uploads/attachments/5b56eea3-1bd1-4974-82f8-31f7a510cd95/人造革-d564a1b479e6e2e9.dxf",
    "D:/应用盘/CostPro-Backend/uploads/attachments/KS1313仿皮-e39cc6bcbaeb402e.dxf",
];
const present = REAL.filter((f) => existsSync(f));
if (!present.length) {
    console.log("  （跳过：本机没有真实 DXF）");
    process.exit(0);
}

/** 一张画布：DXF 卡（行 + 几何）→ 排版卡；行里填好利用率，排完能反写 */
async function canvasOf(file: string) {
    const name = file.split("/").pop()!;
    const bytes = new Uint8Array(readFileSync(file));
    const path = `uploads/${name}`;
    const parsed = await buildDxfBusiness({ bytes, fileName: name, path } as never);
    const rows = (parsed.rows as Array<{ rid: string; c: string[] }>).map((r) => {
        const c = r.c.slice();
        c[COL.utilization] = "0.8";
        return { ...r, c };
    });
    const card = { id: "d", nodeType: "infinite-canvas.dxf", title: name, params: { business: { role: "dxf", ...parsed, rows } } };
    const LAY = {
        id: "lay",
        nodeType: "infinite-canvas.nesting",
        title: "排版",
        params: { business: { role: "nesting", layout: { params: { engine: "sparrow", containerKind: "strip", binWidth: 1400, spacing: 10, margin: 10, rotations: "half" } } } },
    };
    const graph = {
        nodes: [card, LAY] as any[],
        connections: [
            { id: "a", from: "d", to: "lay", kind: "flow", fromPort: "rows", toPort: "rows" },
            { id: "b", from: "d", to: "lay", kind: "flow", fromPort: "parts", toPort: "parts" },
        ] as any[],
    };
    return { name, bytes, path, graph };
}

/** 跑一次排版（真服务、假传输：引擎回一份结果；账本按送排行给 ok）*/
async function nest(graph: { nodes: any[]; connections: any[] }) {
    const transport: NestingTransport = {
        stream(_req, ridByIndex, cb) {
            setTimeout(() =>
                cb.onResult({
                    mode: "strip", sheets: 1, sets: 1, stripWidth: 1400, unplaced: 0, elapsedMs: 10, density: 0.5,
                    costproStripLength: 2000, costproStripWidth: 1400,
                    placements: ridByIndex.map((rid, i) => ({ rid, copyIndex: 0, bin: 0, xMm: i, yMm: 0, angle: 0, points: [] })),
                    costproPlates: [{ bin: 0, utilization: 0.5 }],
                } as never), 0);
            return { abort: () => {}, isDone: () => false };
        },
        stop: () => {},
        status: async () => ({ state: "unknown" }) as never,
        ledger: async (rows: Array<{ rid: string }>) => ({
            rows: rows.map((r) => ({ rid: r.rid, ok: true, skipped: false, code: "ok", base: 1, netUsage: 1, actualUsage: 1.25, unit: "米", hollow: false, specMissing: false })),
            sheetSpec: null,
        }),
    } as never;
    let saved: unknown[] = [];
    const svc = createLayoutService({
        getNodes: () => graph.nodes,
        getConnections: () => graph.connections,
        patchNodes: (fn: (n: any[]) => any[]) => (graph.nodes = fn(graph.nodes)),
        transport,
        pending: { load: () => saved as never, save: (l: unknown[]) => (saved = l) },
    } as never);
    const keys = layoutModelOf(graph.nodes, graph.connections, "lay").groups.map((g) => g.key);
    for (const k of keys) {
        svc.enqueue("lay", [k]);
        for (let i = 0; i < 30; i += 1) await tick();
    }
    return { keys, svc };
}

const freshOf = (nodes: any[], conns: any[], key: string): Freshness => {
    const g = layoutModelOf(nodes, conns, "lay").groups.find((x) => x.key === key) ?? null;
    const lay = nodes.find((n) => n.id === "lay");
    const bp = bucketParamsOf(lay.params.business.layout, g);
    return resultFreshnessOf(lay.params.business.layout.results[key], { params: bp.params, containers: bp.containers, group: g });
};
const produce = (nodes: any[], conns: any[]) =>
    SOURCE_PRODUCERS.get("nesting")!(nodes.find((n) => n.id === "lay"), { nodes, connections: conns, producers: SOURCE_PRODUCERS } as never).map(
        (s) => s.payload as LayoutUtilPayload,
    );
/** 存档往返 + 载入迁移 + 清几何缓存 = 刷新页面 */
const reload = (nodes: any[]) => {
    const loaded = JSON.parse(JSON.stringify(nodes));
    const out = (migrateAllBusiness(loaded as never) ?? loaded) as any[];
    clearDxfPartsCache();
    return out;
};
const mapDxf = (nodes: any[], fn: (biz: any, node: any) => any) =>
    nodes.map((n) => (n.id !== "d" ? n : { ...n, params: { ...n.params, business: fn(n.params.business, n) } }));

for (const file of present) {
    const { name, bytes, path, graph } = await canvasOf(file);
    console.log(`\n══════ ${name}`);
    const parts0 = cachedDxfParts(path)!;

    /* ── 1 同一份 DXF 解析两次，指纹相同（产品函数：parseDxfToParts / buildDxfBusiness / shapeDigestOf）── */
    const again = parseDxfToParts(bytes, { fileName: name }).parts;
    ok(`1a ${name}：再解析一次，每片形状指纹都相同`, again.length === parts0.length && again.every((p, i) => shapeDigestOf(p.points) === shapeDigestOf(parts0[i].points)));
    const reparsed = await buildDxfBusiness({ bytes, fileName: name, path } as never);
    const digests = graph.nodes[0].params.business.dxf.pieceDigests as string[];
    ok(`1b ${name}：存档几何指纹两次上传逐个相同、带版本前缀 g${SHAPE_DIGEST_VERSION}:`, JSON.stringify(reparsed.dxf.pieceDigests) === JSON.stringify(digests) && digests.length === parts0.length && digests.every((d) => d.startsWith(`g${SHAPE_DIGEST_VERSION}:`)), digests.slice(0, 3));

    /* ── 2 绕两圈 = 绕一圈；3 反向 / 换起点 / 平移不变；4 真改形状必变（真实零件逐片）── */
    let doubledReal = 0;
    let bad2 = 0;
    let bad3 = 0;
    let bad4 = 0;
    for (const p of parts0) {
        const raw = p.points as Ring;
        const prep = prepareEngineRing(raw);
        if (!prep.ok) continue;
        const one = prep.points.map(([x, y]) => [x, y] as [number, number]);
        const d = shapeDigestOf(raw);
        if (prep.repaired) {
            doubledReal += 1;
            /* 解析器给的绕两圈点串 vs 合并后的一圈 */
            if (shapeDigestOf(one) !== d) bad2 += 1;
        }
        /* 同一圈原样走两遍 */
        if (shapeDigestOf([...one, ...one]) !== shapeDigestOf(one)) bad2 += 1;
        const rev = one.slice().reverse();
        const rot = one.slice(7 % one.length).concat(one.slice(0, 7 % one.length));
        const moved = one.map(([x, y]) => [x + 1234.56, y - 789.01] as [number, number]);
        if (![rev, rot, moved].every((r) => shapeDigestOf(r) === shapeDigestOf(one))) bad3 += 1;
        const k = Math.floor(one.length / 2);
        const dent = one.map(([x, y], i) => (i === k ? [x + 0.5, y + 0.5] : [x, y]) as [number, number]);
        const bigger = one.map(([x, y]) => [x * 1.01, y * 1.01] as [number, number]);
        if (shapeDigestOf(dent) === shapeDigestOf(one) || shapeDigestOf(bigger) === shapeDigestOf(one)) bad4 += 1;
    }
    ok(`2a ${name}：真实文件里确有绕两圈的零件（解析器描两遍）`, name.startsWith("人造革") || doubledReal > 0, doubledReal);
    ok(`2b ${name}：绕两圈与绕一圈指纹相同（${doubledReal} 片解析器双圈 + 每片原样走两遍）`, bad2 === 0, bad2);
    ok(`3 ${name}：方向反转 / 起点不同 / 整体平移，指纹都相同`, bad3 === 0, bad3);
    ok(`4 ${name}：挪一个顶点 0.5mm、放大 1%，指纹都变`, bad4 === 0, bad4);

    /* ── 排版 ── */
    const { keys } = await nest(graph);
    const key = keys[0];
    const lay0 = graph.nodes.find((n) => n.id === "lay");
    const fp = lay0.params.business.layout.results[key].inputFingerprint;
    ok(`R0 ${name}：结果带签名版本号 v${FINGERPRINT_VERSION}，零件签名是形状指纹 + 件数 + 尺寸`, fp?.v === FINGERPRINT_VERSION && Object.values(fp.parts).every((s: any) => /^g\d+:/.test(s.g) && s.q >= 1 && typeof s.s === "string"), fp && Object.values(fp.parts).slice(0, 2));
    ok(`R0' ${name}：刚排完新鲜`, freshOf(graph.nodes, graph.connections, key).state === "fresh", reasons(freshOf(graph.nodes, graph.connections, key)));

    /* ── 5 刷新后不做任何操作，结果仍新鲜（几何还没解析：按存档几何指纹判）── */
    const loaded = reload(graph.nodes);
    const gL = layoutModelOf(loaded, graph.connections, "lay").groups.find((x) => x.key === key)!;
    ok(`5a ${name}：刷新后几何还在加载（零件 points 为空、标加载中、不算缺几何）`, cachedDxfParts(path) === null && gL.parts.every((p) => !p.points && p.geoLoading) && gL.missingGeo === 0, { missing: gL.missingGeo });
    const f5 = freshOf(loaded, graph.connections, key);
    ok(`5b ${name}：刷新后、解析前 → 新鲜（存档几何指纹）`, f5.state === "fresh", reasons(f5));
    const p5 = produce(loaded, graph.connections);
    ok(`5c ${name}：刷新后、解析前 producer 不报过期 / 核对中（照常反写）`, p5.length > 0 && p5.every((x) => x.issue?.code !== "stale" && x.issue?.code !== "checking"), p5.map((x) => x.issue ?? x.util));
    const b5 = buildNestingRequest({ params: bucketParamsOf(loaded[1].params.business.layout, gL).params, group: gL });
    ok(`5d ${name}：几何加载中不让开排（不拿半份零件去排）`, !b5.ok && /在加载/.test(b5.error), b5);
    const model5 = layoutModelOf(loaded, graph.connections, "lay");
    ok(`5e ${name}：模型报出待解析的 DXF（useLayoutModel 据此触发解析，不靠 DXF 卡挂载）`, model5.pendingDxf.length === 1 && model5.pendingDxf[0].path === path && model5.pendingDxf[0].fileName === name, model5.pendingDxf);
    let heard = 0;
    const off = subscribeDxfParts(() => (heard += 1));
    const v0 = dxfPartsVersion();
    /* DXF 解析完（use-dxf-parts.loadParts 同一个调用：parseDxfToParts → 进缓存）*/
    primeDxfPartsCache(path, parseDxfToParts(bytes, { fileName: name }).parts);
    off();
    ok(`5f ${name}：几何到了通知订阅方（版本号变）—— 排版卡 / 变换卡据此重算`, heard === 1 && dxfPartsVersion() === v0 + 1, { heard });
    const f5g = freshOf(loaded, graph.connections, key);
    ok(`5g ${name}：解析完按真几何再核对一次 → 仍新鲜`, f5g.state === "fresh", reasons(f5g));

    /* ── 改名称 / 卡标题不算过期；真改几何 / 数量 / 尺寸 / 参数才过期 ── */
    /* 改第 1 行（按位置，不按 rid —— 行身份与零件 rid 的对应归 producer 管，这里只看「改了行 → 排版看到的零件变没变」）*/
    const renamed = mapDxf(loaded, (b) => ({ ...b, rows: b.rows.map((r: any, ri: number) => (ri !== 0 ? r : { ...r, c: r.c.map((x: string, i: number) => (i === COL.subPart ? `${x}改名` : x)) })) }));
    ok(`N1 ${name}：只改子部件名称 → 新鲜`, freshOf(renamed, graph.connections, key).state === "fresh", reasons(freshOf(renamed, graph.connections, key)));
    const retitled = loaded.map((n) => (n.id === "d" ? { ...n, title: "改了卡名" } : n));
    ok(`N2 ${name}：只改 DXF 卡标题 → 新鲜`, freshOf(retitled, graph.connections, key).state === "fresh", reasons(freshOf(retitled, graph.connections, key)));
    const qty = mapDxf(loaded, (b) => ({ ...b, rows: b.rows.map((r: any, ri: number) => (ri !== 0 ? r : { ...r, c: r.c.map((x: string, i: number) => (i === COL.qty ? String((Number(x) || 1) + 1) : x)) })) }));
    ok(`N3 ${name}：改数量 → 过期「零件数量改了 1 个」`, /零件数量改了 1 个/.test(reasons(freshOf(qty, graph.connections, key))), reasons(freshOf(qty, graph.connections, key)));
    const size = mapDxf(loaded, (b) => ({ ...b, rows: b.rows.map((r: any, ri: number) => (ri !== 0 ? r : { ...r, c: r.c.map((x: string, i: number) => (i === COL.size ? `${x}*2` : x)) })) }));
    ok(`N4 ${name}：改尺寸 → 过期「零件尺寸改了 1 个」`, /零件尺寸改了 1 个/.test(reasons(freshOf(size, graph.connections, key))), reasons(freshOf(size, graph.connections, key)));
    const spaced = loaded.map((n) => (n.id !== "lay" ? n : { ...n, params: { ...n.params, business: { ...n.params.business, layout: { ...n.params.business.layout, params: { ...n.params.business.layout.params, spacing: 3 } } } } }));
    ok(`N5 ${name}：改间隙 → 过期「参数改了：间隙 10 → 3」`, /间隙 10 → 3/.test(reasons(freshOf(spaced, graph.connections, key))), reasons(freshOf(spaced, graph.connections, key)));
    const real = cachedDxfParts(path)!;
    /* 整片放大 1%（绕两圈的零件引擎收的是合并后的一圈：只挪其中一圈的一个点可能被另一圈盖住，引擎收到的几何没变 —— 那不该判过期）*/
    primeDxfPartsCache(path, real.map((p, i) => (i !== 0 ? p : { ...p, points: p.points.map(([x, y]) => [x * 1.01, y * 1.01] as [number, number]) })));
    const fShape = freshOf(loaded, graph.connections, key);
    ok(`N6 ${name}：DXF 几何真变了（解析完核对出来）→ 过期「零件形状改了 1 个」`, /零件形状改了 1 个/.test(reasons(fShape)), reasons(fShape));
    primeDxfPartsCache(path, real);

    /* ── 6 老存档没有几何指纹字段：刷新后「核对中」，不判过期；几何到了 → 新鲜 ── */
    const old = reload(mapDxf(graph.nodes, (b) => ({ ...b, dxf: Object.fromEntries(Object.entries(b.dxf).filter(([k]) => k !== "pieceDigests")) })));
    const f6 = freshOf(old, graph.connections, key);
    ok(`6a ${name}：老存档（没有 pieceDigests）刷新后 → 核对中，不是过期`, f6.state === "checking", reasons(f6));
    const p6 = produce(old, graph.connections);
    ok(`6b ${name}：核对中 producer 不报过期（code = checking）`, p6.length > 0 && p6.every((x) => x.issue?.code === "checking"), p6.map((x) => x.issue));
    primeDxfPartsCache(path, parseDxfToParts(bytes, { fileName: name }).parts);
    ok(`6c ${name}：老存档几何到了 → 新鲜`, freshOf(old, graph.connections, key).state === "fresh", reasons(freshOf(old, graph.connections, key)));
}

/* ── 跳过件：结果新鲜、可以反写；刷新后照样新鲜 ── */
console.log("\n[跳过件]");
{
    const { name, path, graph } = await canvasOf(present[present.length - 1]);
    /* 让其中一片变成引擎收不了也修不了的蝴蝶结（自交）：缓存与存档指纹一起换（= 一份带坏片的 DXF）*/
    const bow: Ring = [[0, 0], [300, 300], [300, 0], [0, 300]];
    const parts = cachedDxfParts(path)!.map((p, i) => (i === 0 ? { ...p, points: bow } : p));
    primeDxfPartsCache(path, parts);
    graph.nodes = mapDxf(graph.nodes, (b) => ({ ...b, dxf: { ...b.dxf, pieceDigests: b.dxf.pieceDigests.map((d: string, i: number) => (i === 0 ? shapeDigestOf(bow) : d)) } }));
    const { keys, svc } = await nest(graph);
    const key = keys[0];
    const st = Object.values(svc.snapshot())[0] as any;
    ok(`S1 ${name}：排完提示跳过的零件和原因`, st?.status === "notice" && /无法送排/.test(st.message) && /自相交/.test(st.message), st);
    const f = freshOf(graph.nodes, graph.connections, key);
    ok(`S2 ${name}：有跳过件 → 结果新鲜`, f.state === "fresh", reasons(f));
    const p = produce(graph.nodes, graph.connections);
    ok(`S3 ${name}：有跳过件 → producer 不拦（不报过期 / 核对中，照常反写）`, p.length > 0 && p.every((x) => x.issue?.code !== "stale" && x.issue?.code !== "checking"), p.map((x) => x.issue ?? x.util));
    const loaded = reload(graph.nodes);
    ok(`S4 ${name}：有跳过件的结果刷新后（解析前）仍新鲜`, freshOf(loaded, graph.connections, key).state === "fresh", reasons(freshOf(loaded, graph.connections, key)));
}

console.log(`\n[刷新后结果新鲜] 通过 ${pass} 条，失败 ${fail} 条`);
if (fail) process.exit(1);
