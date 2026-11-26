/**
 * assert-part-shape.ts —— GB-16 P1：轮廓 → 排版零件的真实尺寸（真函数、真 fixture，不复刻逻辑）
 *
 * 口径（用户 2026-11-26）：
 *   零件多大由几何算（摆正 → 外接框 → 等比出 mm），行尺寸只核对（max ±2% / ±3mm，宽高可互换）；
 *   比例：本图手动校准优先，否则用**这一行**尺寸的长边；两样都没有 → 不能排（绝不把像素当 mm）。
 *   排版（flow/queries.layoutModelOf）与导出 DXF、轮廓卡核对走同一个 contour/export/geometry.partShapeOf。
 *
 * 运行：在 assert:layout 链里（替代已删除的 assert-contour-parts）。
 */
import { readFileSync } from "node:fs";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import type { LayoutPart } from "@/app/editor/business/layout/model";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { rowSizeRefOf } from "@/app/editor/business/contour/row-binding";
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
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

type Graph = { nodes: any[]; connections: any[] };
const FIX: Record<string, Graph> = JSON.parse(readFileSync(new URL("./fixtures/layout-util-real.json", import.meta.url), "utf8"));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const layoutNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout);
const contourNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.contour);
const partsOf = (g: Graph): LayoutPart[] => layoutModelOf(g.nodes as never, g.connections as never, layoutNodeOf(g).id).groups.flatMap((x) => x.parts);
const bb = (pts: Array<[number, number]>) => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return { minX: Math.min(...xs), minY: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};
/** 行身份 → 行的 12 列（从排版模型自己的 rows 里取，与 layoutModelOf 吃的同一份）*/
const rowCellsOf = (g: Graph) => {
    const m = new Map<string, string[]>();
    for (const grp of layoutModelOf(g.nodes as never, g.connections as never, layoutNodeOf(g).id).groups) for (const r of grp.rows) m.set(r.rid, r.c);
    return m;
};

/* ══════ A 真 fixture（按行生成的矩形）：几何出的 mm = 行尺寸，核对全过 ══════ */
for (const key of ["KS1271", "KS1076", "KS1075", "KS1077"]) {
    const g = FIX[key];
    const cells = rowCellsOf(g);
    const parts = partsOf(g).filter((p) => p.points);
    ok(`A0 ${key} 有轮廓几何的零件`, parts.length > 0, parts.length);
    let bad = 0;
    for (const p of parts) {
        const ref = rowSizeRefOf(cells.get(p.rid));
        const b = bb(p.points!);
        const sameSize = !!ref && near(Math.max(b.w, b.h), Math.max(ref.wMm, ref.hMm), 1e-6) && near(Math.min(b.w, b.h), Math.min(ref.wMm, ref.hMm), 1e-6);
        if (!sameSize || !p.sizeCheck?.ok || !near(b.minX, 0) || !near(b.minY, 0)) bad += 1;
    }
    ok(`A1 ${key} 每个零件外框 = 行尺寸、左下角归零、核对通过`, bad === 0, `${bad}/${parts.length} 不符`);
}

/* 以 KS1077 为底改造场景（照片帧：非合成 + 有路径）*/
const base = (): { g: Graph; frame: any; c0: any } => {
    const g = clone(FIX.KS1077);
    const frame = contourNodeOf(g).params.business.contour.frames[0];
    frame.source = { ...frame.source, path: "/uploads/photo.png", mimeType: "image/png", synthetic: undefined };
    return { g, frame, c0: frame.contours[0] };
};
const partOfRid = (g: Graph, rid: string) => partsOf(g).find((p) => p.rid === rid)!;
const scalePts = (c: any, sx: number, sy: number) => {
    c.points = c.points.map((p: any) => ({ ...p, x: p.x * sx, y: p.y * sy }));
    delete c._pathContent; // 让几何走锚点重建（_pathContent 是旧形状的缓存）
};

/* ══════ B 照片帧、没校准：比例按行尺寸长边，与像素大小无关 ══════ */
{
    const { g, c0 } = base();
    const ref = rowSizeRefOf(rowCellsOf(g).get(c0.partRowId))!;
    scalePts(c0, 3.7, 3.7); // 照片分辨率不同 → 像素变大，mm 不该变
    const p = partOfRid(g, c0.partRowId);
    const b = bb(p.points!);
    ok("B1 像素放大 3.7 倍，mm 尺寸仍 = 行尺寸", near(Math.max(b.w, b.h), Math.max(ref.wMm, ref.hMm)) && near(Math.min(b.w, b.h), Math.min(ref.wMm, ref.hMm)), b);
    ok("B2 核对通过", !!p.sizeCheck?.ok, p.sizeCheck);
}

/* ══════ C 几何对不上（高多描了 30%）：按几何排，标出差多少 ══════ */
{
    const { g, c0 } = base();
    const ref = rowSizeRefOf(rowCellsOf(g).get(c0.partRowId))!;
    scalePts(c0, 1, 1.3);
    const p = partOfRid(g, c0.partRowId);
    ok("C1 照常有几何（可排）", !!p.points);
    ok("C2 核对不通过", !!p.sizeCheck && !p.sizeCheck.ok, p.sizeCheck);
    const b = bb(p.points!);
    ok("C3 形状没被拉回行尺寸（短边 ≠ 行短边）", Math.abs(Math.min(b.w, b.h) - Math.min(ref.wMm, ref.hMm)) > 3, b);
}

/* ══════ D 本图校准：按校准出尺寸，行尺寸只核对 ══════ */
{
    const { g, frame, c0 } = base();
    const ref = rowSizeRefOf(rowCellsOf(g).get(c0.partRowId))!;
    /* 校准成「真实尺寸是像素的 2 倍」→ 外框应是像素外框 × 2，行尺寸（= 像素 × 1）对不上 */
    frame.calibration = { mmPerPx: 2, contourId: c0.id, longMm: 0 };
    const src = SOURCE_PRODUCERS.get("contour")!(contourNodeOf(g), { nodes: g.nodes, connections: g.connections, producers: SOURCE_PRODUCERS } as never);
    ok("D0 轮廓卡出口带本图校准 mmPerPx", (src[0]?.payload as any)?.mmPerPx === 2, src[0]?.payload);
    const p = partOfRid(g, c0.partRowId);
    const b = bb(p.points!);
    ok("D1 校准优先：外框 = 行尺寸 × 2", near(Math.max(b.w, b.h), 2 * Math.max(ref.wMm, ref.hMm), 1e-3), b);
    ok("D2 行尺寸只核对 → 标不通过", !!p.sizeCheck && !p.sizeCheck.ok);
}

/* ══════ E 没校准 + 行没尺寸 → 不知道多大，不能排（不把像素当 mm）══════ */
{
    const { g, c0 } = base();
    for (const n of g.nodes) for (const rc of n.params?.protocolParams?.table?.rowCards ?? []) if (rc.rid === c0.partRowId) rc.c[COL.size] = "";
    const p = partOfRid(g, c0.partRowId);
    ok("E1 缺几何，原因 = uncalibrated", !p.points && p.missingReason === "uncalibrated", p);
}

/* ══════ F 隐藏的轮廓不进排样（原因 hidden）══════ */
{
    const { g, c0 } = base();
    c0.visible = false;
    const p = partOfRid(g, c0.partRowId);
    ok("F1 隐藏 → 缺几何，原因 hidden", !p.points && p.missingReason === "hidden", p);
}

/* ══════ G 行尺寸解析：单位 cm、挖空段不算、读不出 → null ══════ */
{
    const row = (size: string) => { const c = new Array(12).fill(""); c[COL.size] = size; return c; };
    const r1 = rowSizeRefOf(row("80*20"));
    ok("G1 80*20（cm）→ 800×200 mm", !!r1 && near(r1.wMm, 800) && near(r1.hMm, 200), r1);
    const r2 = rowSizeRefOf(row("41*46.5空25*24"));
    ok("G2 挖空段不算", !!r2 && near(r2.wMm, 410) && near(r2.hMm, 465), r2);
    ok("G3 读不出 → null", rowSizeRefOf(row("见图")) === null && rowSizeRefOf(undefined) === null);
}

console.log(`\n零件真实尺寸（GB-16 P1）：${pass} 通过 / ${fail} 失败`);
if (fail) process.exit(1);
