/**
 * exportNesting.ts —— 排版结果导出：**每张板一份切割 DXF + 一份排版报告**（GB-16 P6，用户 D7）。
 *
 * ══════════ 数据从哪来（不另造第二套几何）══════════
 *   · 板框：resultPlates.platesOfResult（与画布画旧结果同一实现）
 *   · 摆放：落库结果 result.placements（虚拟条带坐标，y 向上，mm）
 *   · 零件形状：排版模型的 LayoutPart.points（与求解请求 / 画布同一份；镜像件已翻好）
 *     → 归零后按 overlaps.toWorldRing 变换（与画布 translate·rotate 同式）
 *   · 皮张轮廓（不规则容器）：卡片 containers 归零（与画布同法）
 *   · 逐板统计：result.costproPlates（标题 / 牛皮用量同一判据 markLastSheet）
 *
 * ══════════ 输出 ══════════
 *   ZIP：`<桶>-排版.zip`
 *     · `板01.dxf`…：**板内局部坐标**（每张板左下角 = 原点），图层 SHEET = 板框 / 皮张外形，
 *       图层 = 零件名（layerNameOf，ET 排料按图层认片名）= 切割外形，图层 LABEL = 件名标注
 *     · `排版报告.csv`（UTF-8 BOM，Excel 直接开）：概况 + 逐板（件数 / 面积 / 利用率 / 已排长度）+ 零件清单（每张几件）
 *   结果过期（D1）照样能导，但报告第一行写明「已过期」及原因 —— 不默默导出一份与现在输入对不上的东西。
 */
import { zipSync } from "fflate";
import { buildDxfBytes, type DxfPolyline, type DxfText } from "../contour/export/dxfWrite";
import { fileBaseOf, layerNameOf, uniqueFileName } from "../contour/export/naming";
import { saveBlobAs, type SaveResult } from "../contour/export/saveBlobAs";
import type { BusinessLayoutContainer, BusinessLayoutParams, BusinessLayoutResult } from "../types";
import { markLastSheet, netAreaOf, sheetNoOf } from "./metrics";
import type { LayoutGroup } from "./model";
import { toWorldRing, type Ring } from "./overlaps";
import { platesOfResult } from "./resultPlates";
import type { NestingPlateBox, NestingPlateMeta } from "./types";
import { normalizePolygonToOrigin } from "./virtualStrip";

export type NestingPiece = {
    rid: string;
    name: string;
    size: string;
    copyIndex: number;
    ring: Ring;
    /** ★ 2026-12-19 挖孔的孔（与 ring 同一个世界坐标——已经跟着外轮廓一起走过 toWorldRing）*/
    holes?: Ring[];
    areaMm2: number;
};
export type NestingSheet = {
    /** 板序号（0 基，= placement.bin）*/
    index: number;
    /** 显示编号（1 起，按实际出板位次 sheetNoOf）*/
    no: number;
    box: NestingPlateBox;
    /** 板框 / 皮张外形（板内局部坐标）*/
    outline: Ring;
    pieces: NestingPiece[];
    meta: NestingPlateMeta | null;
};
export type NestingExportInput = {
    result: BusinessLayoutResult;
    params: BusinessLayoutParams;
    group: Pick<LayoutGroup, "parts" | "category" | "name" | "desc">;
    containers: readonly BusinessLayoutContainer[];
    /** 过期原因（fresh = 空串）*/
    staleText?: string;
};

/** 落库结果 → 逐板（板内局部坐标）。零件现在缺几何的摆放计入 missing（不猜形状）*/
export function nestingSheetsOf(input: Omit<NestingExportInput, "staleText">): { sheets: NestingSheet[]; missing: number } {
    const { result, params, group, containers } = input;
    const boxes = platesOfResult(result, params);
    const metas = markLastSheet(result.costproPlates ?? null) ?? [];
    const outlines = (result.costproContainers?.length ?? 0) > 0 && containers.length ? containers.map((c) => normalizePolygonToOrigin(c.points)) : null;
    const partByRid = new Map(group.parts.map((p) => [p.rid, p]));
    const localByRid = new Map<string, Array<[number, number]>>();
    /** ★ 2026-12-19 孔跟着外轮廓用同一个平移量归零（与 layout/params.ts 的 holesShiftedLike 同规矩）*/
    const localHolesByRid = new Map<string, Array<[number, number]>[]>();
    for (const p of group.parts) {
        if (!p.points || p.points.length < 3) continue;
        let minX = Infinity;
        let minY = Infinity;
        for (const [x, y] of p.points) {
            if (Number.isFinite(x) && x < minX) minX = x;
            if (Number.isFinite(y) && y < minY) minY = y;
        }
        localByRid.set(p.rid, normalizePolygonToOrigin(p.points));
        if (p.holes?.length) localHolesByRid.set(p.rid, p.holes.map((h) => h.map(([x, y]) => [x - minX, y - minY] as [number, number])));
    }

    const sheets: NestingSheet[] = boxes.map((box, i) => ({
        index: i,
        no: sheetNoOf(metas[i], i),
        box,
        outline: outlines?.[i] ?? [[0, 0], [box.w, 0], [box.w, box.h], [0, box.h]],
        pieces: [],
        meta: metas[i] ?? null,
    }));
    let missing = 0;
    for (const pl of result.placements) {
        const sheet = sheets[pl.bin];
        const local = localByRid.get(pl.rid);
        const part = partByRid.get(pl.rid);
        if (!sheet || !local || !part) {
            missing += 1;
            continue;
        }
        const ring = toWorldRing(local, pl.xMm - sheet.box.x, pl.yMm, pl.angleDeg);
        const localHoles = localHolesByRid.get(pl.rid);
        const holes = localHoles?.length ? localHoles.map((h) => toWorldRing(h, pl.xMm - sheet.box.x, pl.yMm, pl.angleDeg)) : undefined;
        sheet.pieces.push({ rid: pl.rid, name: part.name, size: part.size, copyIndex: pl.copyIndex, ring, ...(holes ? { holes } : {}), areaMm2: netAreaOf(local) });
    }
    return { sheets: sheets.filter((s) => s.pieces.length > 0), missing };
}

const closed = (ring: Ring) => ring.map(([x, y]) => ({ x, y }));

/** 一张板的切割 DXF（复用轮廓导出的 R12 + GBK 写法，中文件名不乱码）*/
export function sheetDxfBytes(sheet: NestingSheet): Uint8Array {
    const polylines: DxfPolyline[] = [{ layer: "SHEET", points: closed(sheet.outline) }];
    const texts: DxfText[] = [];
    const layerByName = new Map<string, string>();
    for (const piece of sheet.pieces) {
        let layer = layerByName.get(piece.name);
        if (!layer) {
            layer = layerNameOf({ label: piece.name }, layerByName.size);
            layerByName.set(piece.name, layer);
        }
        polylines.push({ layer, points: closed(piece.ring) });
        /* ★ 2026-12-19 孔和外轮廓同一图层（与 exportContourDxf.ts 轮廓导出、nestfabStreamService.writePartDXF 同一约定），
           让终端 CAM 软件按图层认片名时这两条线一起认成同一个零件 */
        for (const h of piece.holes ?? []) polylines.push({ layer, points: closed(h) });
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const [x, y] of piece.ring) {
            minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
        }
        const height = Math.max(2, Math.min(maxX - minX, maxY - minY) * 0.08);
        texts.push({ layer: "LABEL", x: (minX + maxX) / 2, y: (minY + maxY) / 2, height, text: piece.name || piece.rid });
    }
    return buildDxfBytes({ polylines, texts });
}

const csvCell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const m2 = (mm2: number) => (mm2 / 1e6).toFixed(3);

/** 排版报告（CSV 文本，不含 BOM）*/
export function nestingReportCsv(input: NestingExportInput, sheets: readonly NestingSheet[], missing: number): string {
    const { result, group } = input;
    const rows: unknown[][] = [];
    if (input.staleText) rows.push(["⚠ " + input.staleText]);
    rows.push(["桶", [group.category, group.name, group.desc].filter(Boolean).join(" / ")]);
    rows.push(["排版时间", new Date(result.at).toLocaleString("zh-CN", { hour12: false })]);
    rows.push(["套数", result.sets ?? 1]);
    rows.push(["用板张数", result.sheets]);
    if ((result.unplaced ?? 0) > 0) rows.push(["未排件数", result.unplaced]);
    if (missing > 0) rows.push(["⚠ 现在缺几何、未导出的件", missing]);
    rows.push([]);
    rows.push(["张", "名称", "件数", "零件面积(m²)", "板面积(m²)", "利用率(%)", "已排长度(mm)"]);
    for (const s of sheets) {
        const partArea = s.meta?.partAreaMm2 ?? s.pieces.reduce((n, p) => n + p.areaMm2, 0);
        const sheetArea = s.meta?.sheetAreaMm2 ?? netAreaOf(s.outline);
        const util = s.meta?.utilization ?? (sheetArea > 0 ? (partArea / sheetArea) * 100 : 0);
        rows.push([
            s.no,
            s.meta?.name ?? `板 ${s.no}`,
            s.pieces.length,
            m2(partArea),
            m2(sheetArea),
            Number(util).toFixed(2),
            s.meta?.usedMm != null ? Math.round(s.meta.usedMm) : "",
        ]);
    }
    rows.push([]);
    rows.push(["零件", "尺寸", "已排件数", "分布（张×件）"]);
    const byRid = new Map<string, { name: string; size: string; total: number; per: Map<number, number> }>();
    for (const s of sheets) {
        for (const p of s.pieces) {
            const e = byRid.get(p.rid) ?? { name: p.name, size: p.size, total: 0, per: new Map<number, number>() };
            e.total += 1;
            e.per.set(s.no, (e.per.get(s.no) ?? 0) + 1);
            byRid.set(p.rid, e);
        }
    }
    for (const e of byRid.values()) {
        rows.push([e.name, e.size, e.total, [...e.per.entries()].sort((a, b) => a[0] - b[0]).map(([no, n]) => `${no}×${n}`).join("; ")]);
    }
    return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** 打包：每张板一个 DXF + 报告 → ZIP 的文件表（纯函数，断言直接测它）*/
export function nestingExportFiles(input: NestingExportInput): { files: Record<string, Uint8Array>; zipName: string; sheets: number; missing: number } {
    const { sheets, missing } = nestingSheetsOf(input);
    const files: Record<string, Uint8Array> = {};
    const used = new Set<string>();
    for (const s of sheets) {
        const name = uniqueFileName(used, `板${String(s.no).padStart(2, "0")}`, "dxf");
        used.add(name.toLowerCase());
        files[name] = sheetDxfBytes(s);
    }
    const csv = nestingReportCsv(input, sheets, missing);
    files["排版报告.csv"] = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(csv)]);
    const base = fileBaseOf([input.group.category, input.group.name].filter(Boolean).join("-"));
    return { files, zipName: `${base}-排版.zip`, sheets: sheets.length, missing };
}

/** 导出并另存（卡片按钮调这个）*/
export async function exportNesting(input: NestingExportInput): Promise<SaveResult & { sheets: number; missing: number }> {
    const { files, zipName, sheets, missing } = nestingExportFiles(input);
    if (!sheets) return { ok: false, error: "这份结果里没有能导出的板（零件现在都缺几何？）", sheets, missing };
    const blob = new Blob([zipSync(files) as BlobPart], { type: "application/zip" });
    return { ...(await saveBlobAs(blob, zipName)), sheets, missing };
}
