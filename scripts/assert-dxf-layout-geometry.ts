/**
 * assert-dxf-layout-geometry.ts —— DXF 卡 → 排版卡：几何按**行身份**配对（★ 2026-11-26 回归）
 *
 * 用户实测：DXF 卡连排版卡，排版报「缺几何 · 名称对不上 DXF」。实际业务里 DXF 不一定有片名，
 * 而排版原来按「核对表子部件名称 = DXF 片名 pieceName」配几何（layout/model.ts geoByName）：
 *   无片名的片在建索引时被直接丢掉、同名片（左右件）互相冲突、核对表里改个名就断。
 * 现在：dxfProducer 给每片几何带上它那一行的 rid（flow/producers.ts dxfPartsByRowOf，
 *   行 ↔ 裁片走 dxf/part-link.partIdAtIndex），排版按 rid / partKey 配（layout/model.ts dxfByRid）。
 *
 * 真函数、真管线：dxfWrite 造图纸字节 → buildDxfBusiness 解析（同上传）→ 真 producer → flow/queries.layoutModelOf。
 * 运行：在 assert:layout 链里；单跑 npm run check:dxflayout
 */
import { buildDxfBytes, type DxfPolyline, type DxfText } from "@/app/editor/business/contour/export/dxfWrite";
import { buildDxfBusiness } from "@/app/editor/business/dxf/dxf-business";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import type { LayoutPart } from "@/app/editor/business/layout/model";
import { COL } from "@/app/editor/business/reviewRows";
import { layoutModelFromSources } from "@/app/editor/business/layout/model";
import { rowSizeRefOf } from "@/app/editor/business/contour/row-binding";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
};

/** 一片矩形（mm，闭合）*/
const rect = (x: number, y: number, w: number, h: number): DxfPolyline => ({
    layer: "0",
    points: [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
    ],
});
const pieceName = (x: number, y: number, name: string): DxfText => ({ layer: "0", x, y, height: 10, text: `Piece Name: ${name}` });

type Row = { rid: string; c: string[] };
/** 解析一份图纸（与上传同一条路），行改成二维板材桶（类别/名称不来自文件名，免得受推断规则影响）*/
async function dxfCard(id: string, title: string, polylines: DxfPolyline[], texts: DxfText[] = []) {
    const parsed = await buildDxfBusiness({ bytes: buildDxfBytes({ polylines, texts }), fileName: `${id}.dxf`, path: `uploads/${id}.dxf` });
    const rows = parsed.rows.map((r) => {
        const c = r.c.slice();
        c[COL.category] = "环保板材";
        c[COL.name] = "9MM";
        return { ...r, c };
    });
    return { id, nodeType: "infinite-canvas.dxf", title, params: { business: { role: "dxf", ...parsed, rows } } };
}
const LAY = { id: "lay", nodeType: "infinite-canvas.nesting", title: "排版", params: { business: { layout: {} } } };
const wire = (from: string, fromPort: string, toPort: string) => ({ id: `${from}-${fromPort}`, from, to: "lay", kind: "flow", fromPort, toPort });
const graphOf = (card: { id: string }, extra: unknown[] = []) => ({
    nodes: [card, LAY, ...extra],
    connections: [wire(card.id, "rows", "rows"), wire(card.id, "parts", "parts")],
});
const modelOf = (g: { nodes: unknown[]; connections: unknown[] }) => layoutModelOf(g.nodes as never, g.connections as never, "lay");
const partsOf = (g: { nodes: unknown[]; connections: unknown[] }): LayoutPart[] => modelOf(g).groups.flatMap((x) => x.parts);
const rowsOf = (card: { params: { business: { rows: Row[] } } }) => card.params.business.rows;
/** producer 真正发出去的行身份（排版看到的就是它；与真身 rid 是否同一套无关）*/
const sentRidsOf = (card: unknown) =>
    (SOURCE_PRODUCERS.get("dxf")!(card as never, { nodes: [card], connections: [] } as never) ?? []).filter((s) => s.sourceKind === "rows").map((s) => s.identity);

/* ══════ A 不带片名的 DXF：几何必须进排版，不报缺几何 ══════ */
{
    const card = await dxfCard("noname", "无片名图纸", [rect(0, 0, 400, 300), rect(600, 0, 500, 200), rect(1300, 0, 400, 300)]);
    const rows = rowsOf(card);
    ok("A0 解析出 3 片、片名全空", rows.length === 3 && rows.every((r) => !r.c[COL.subPart]), rows.map((r) => r.c[COL.subPart]));
    const geo = (SOURCE_PRODUCERS.get("dxf")!(card as never, { nodes: [card], connections: [] } as never) ?? []).find((s) => s.sourceKind === "dxf");
    const sent = ((geo?.payload as { parts?: Array<{ rid: string; label: string }> })?.parts ?? []);
    const rids = sentRidsOf(card);
    ok("A1 每片几何带它那一行的 rid（= 同一张卡发出的行源身份）", rids.length === 3 && sent.map((p) => p.rid).join() === rids.join(), { sent: sent.map((p) => p.rid), rids });
    const parts = partsOf(graphOf(card));
    ok("A2 3 行都进了排版", parts.length === 3, parts.length);
    ok("A3 每行都有几何（不再缺几何）", parts.every((p) => Array.isArray(p.points) && p.points.length >= 3), parts.map((p) => p.missingReason));
    ok("A4 桶的缺几何数 = 0", modelOf(graphOf(card)).groups.every((g) => g.missingGeo === 0));
    /* 每行的几何外框 = 这一行自己的尺寸列（行和片没错位）；三片尺寸互不相同，错位必然对不上 */
    const misplaced = parts.filter((p) => {
        const ref = rowSizeRefOf(rows[rids.indexOf(p.rid)]?.c);
        const xs = (p.points ?? []).map((q) => q[0]);
        const ys = (p.points ?? []).map((q) => q[1]);
        const w = Math.max(...xs) - Math.min(...xs);
        const h = Math.max(...ys) - Math.min(...ys);
        return !ref || Math.abs(Math.max(w, h) - Math.max(ref.wMm, ref.hMm)) > 1 || Math.abs(Math.min(w, h) - Math.min(ref.wMm, ref.hMm)) > 1;
    });
    ok("A5 几何对的是自己那片（外框 = 本行尺寸）", misplaced.length === 0, misplaced.map((p) => p.rid));
    ok("A6 显示名兜底 = DXF 卡名 #行号", parts.map((p) => p.name).join() === "无片名图纸 #1,无片名图纸 #2,无片名图纸 #3", parts.map((p) => p.name));
    ok("A7 没有冲突", parts.every((p) => !p.conflict));
}

/* ══════ B 对照：带片名、且同名两片（左右件）══════ */
{
    const card = await dxfCard(
        "named",
        "有片名图纸",
        [rect(0, 0, 400, 300), rect(600, 0, 400, 300), rect(1200, 0, 300, 300)],
        [pieceName(100, 100, "侧板"), pieceName(700, 100, "侧板"), pieceName(1300, 100, "背板")],
    );
    const rows = rowsOf(card);
    ok("B0 片名解析进子部件名称", rows.map((r) => r.c[COL.subPart]).join() === "侧板,侧板,背板", rows.map((r) => r.c[COL.subPart]));
    const parts = partsOf(graphOf(card));
    ok("B1 全部有几何", parts.length === 3 && parts.every((p) => p.points), parts.map((p) => p.missingReason));
    ok("B2 同名两片各配各的，不再报冲突", parts.every((p) => !p.conflict));
    ok("B3 显示名 = 子部件名称", parts.map((p) => p.name).join() === "侧板,侧板,背板", parts.map((p) => p.name));

    /* 核对表里把名字改了（真身行的子部件名称变了）→ 身份没变，几何照样跟着 */
    rows[2].c[COL.subPart] = "背板（改）";
    const renamed = partsOf(graphOf(card)).find((p) => p.rid === sentRidsOf(card)[2]);
    ok("B4 改名不断几何", !!renamed?.points && renamed.name === "背板（改）", renamed);
}

/* ══════ C 不按名字撞：别的表来的行，名字和 DXF 片名一样也不配 ══════ */
{
    const card = await dxfCard("solo", "图纸", [rect(0, 0, 400, 300)], [pieceName(100, 100, "侧板")]);
    const c = new Array<string>(12).fill("");
    c[COL.category] = "环保板材";
    c[COL.name] = "9MM";
    c[COL.subPart] = "侧板";
    c[COL.size] = "40*30";
    c[COL.qty] = "1";
    /* 行来自另一张卡（这里用另一张 DXF 卡只接 rows 口），几何来自本卡 —— 子部件名称同为「侧板」*/
    const foreignBiz = { ...card.params.business, dxf: { ...card.params.business.dxf, sourceSha256: "f".repeat(64) }, rows: [{ rid: "foreign-row", c }] };
    const foreign = { ...card, id: "foreign", params: { business: foreignBiz } };
    const foreignRid = sentRidsOf(foreign)[0];
    const g = { nodes: [card, foreign, LAY], connections: [wire(card.id, "parts", "parts"), wire("foreign", "rows", "rows")] };
    const parts = partsOf(g);
    const p = parts.find((x) => x.rid === foreignRid);
    ok("C1 行身份不在 DXF 里 → 缺几何（不按同名去撞）", !!p && !p.points && p.missingReason === "noMatch", p);
}

/* ══════ D 拆分行：靠零件身份 partKey 共用原行那片 ══════ */
{
    const card = await dxfCard("split", "图纸", [rect(0, 0, 400, 300)]);
    const rows = rowsOf(card);
    /* 核对表把第 1 行拆成两行：拆出来的那行带零件身份 partKey = 原行 rid（核对表 rowsProducer 按 rowParts 算好随行下发）*/
    const sources = SOURCE_PRODUCERS.get("dxf")!(card as never, { nodes: [card], connections: [] } as never) ?? [];
    const kidRow = { fromNodeId: "review", fromPort: "rows", sourceKind: "rows", identity: "split-child", payload: { rid: "split-child", c: rows[0].c.slice(), partKey: sentRidsOf(card)[0] } };
    const model = layoutModelFromSources([...sources.filter((s) => s.sourceKind === "rows"), kidRow] as never, sources.filter((s) => s.sourceKind === "dxf"), undefined);
    const kid = model.groups.flatMap((x) => x.parts).find((x) => x.rid === "split-child");
    ok("D1 拆分出来的行也有几何（partKey = 原行）", !!kid?.points, kid);
}

console.log(`\n[DXF → 排版 几何按行身份] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);