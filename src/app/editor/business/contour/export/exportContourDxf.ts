/**
 * contour/export/exportContourDxf.ts —— 轮廓卡「导出 DXF」的**唯一编排入口**
 *
 * 分两层：
 *   · planContourDxf   纯函数：轮廓 → 若干 DXF 文件（字节）+ 跳过清单 + 下载名（可在 Node 断言）
 *   · exportContourDxf 打包（单文件直出 / 多文件 fflate ZIP）+ 另存为
 *
 * 排布（源项目 ImageProcessor.tsx:4011-4090 同口径）：
 *   · 每条轮廓一行，件数 copyCount 份横向排开，间距 = 1.3 × 件宽
 *   · 行距：rowY -= max(上一行高, 本行高) × 1.5；行高下限 = min(物理宽高) × 0.2
 *   · 行的累计是**全局**的（所有桶共用一个 rowY），各桶文件里的件位置与源项目一致
 *
 * 边界（详见 docs/轮廓卡导出DXF-设计方案.md §6）：
 *   · visible === false → 跳过（与排版 contourToPart 同口径）
 *   · 点 <3 / 外接框退化 → 跳过（几何无效）
 *   · 物理宽或高 ≤0 → 跳过（像素当 mm 导出会产出尺寸错误的 CAD 文件）
 *   · partName 空 → 归 parts 桶
 *   · 未绑定行 → 照常导出，只计数提示
 *   · 长短边缩放偏差 > 2% → 照常导出（外框一致是硬口径），提示里点名
 *
 * ⚠ 只读：不写节点、不触发 flow、不影响排版卡与用量账本。
 * ⚠ 本文件含中文，必须以 UTF-8 保存（2026-11-25 曾被按 GBK 误读再存成 UTF-8，整文件乱码）。
 */
import { zipSync } from "fflate";
import type { ContourData } from "../algo/contourPipeline";
import { buildDxfBytes, polylineEntityCount, type DxfPolyline, type DxfText } from "./dxfWrite";
import { contourToExportShape, type ShapeFailReason } from "./geometry";
import { annotationLines, annotationPositions, textHeightOf, type AreaUnit } from "./annotate";
import { bucketKeyOf, fileBaseOf, layerNameOf, uniqueFileName, zipFileNameOf } from "./naming";
import { gbkMissingChars } from "./gbk";
import { saveBlobAs } from "./saveBlobAs";

export type SkipReason = "hidden" | ShapeFailReason;

export const SKIP_LABEL: Record<SkipReason, string> = {
    hidden: "已隐藏",
    noGeometry: "点数不足",
    degenerate: "几何退化",
    uncalibrated: "未填物理尺寸",
};

/** 原版 sparrow 导入上限（源项目实测报错原文 "DXF exceeds 10,000 entities including vertices."）*/
export const SPARROW_ENTITY_LIMIT = 10000;

/** 长短边缩放偏差超过它就在导出提示里点名（用户 2026-11-25 定：2%）*/
export const STRETCH_WARN = 0.02;

export type ExportFile = {
    fileName: string;
    /** 分桶名（物料名称；空 = parts 桶）*/
    bucket: string;
    bytes: Uint8Array;
    contours: number;
    pieces: number;
    entities: number;
};

export type ExportPlan = {
    files: ExportFile[];
    skipped: Array<{ id: string; name: string; reason: SkipReason }>;
    /** 导出了但没绑定用料表行的条数（只提示）*/
    unbound: number;
    /** 被非等比拉伸超过 STRETCH_WARN 的轮廓（stretch = |长边比/短边比 − 1|）*/
    stretched: Array<{ id: string; name: string; stretch: number }>;
    /** 写成 '?' 的字符（去重）*/
    gbkMissing: string[];
    /** 单文件 = 该 .dxf；多文件 = 型号.zip；无文件 = "" */
    downloadName: string;
};

export type ExportContext = { modelNumber?: string; areaUnit?: AreaUnit };

type Bucket = { key: string; polylines: DxfPolyline[]; texts: DxfText[]; contours: number; pieces: number };

export function planContourDxf(contours: readonly ContourData[], ctx: ExportContext = {}): ExportPlan {
    const unit: AreaUnit = ctx.areaUnit === "ft2" ? "ft2" : "m2";
    const buckets = new Map<string, Bucket>();
    const skipped: ExportPlan["skipped"] = [];
    const stretched: ExportPlan["stretched"] = [];
    const missing = new Set<string>();
    let unbound = 0;

    let rowY = 0;
    let prevContainerH = 0;

    contours.forEach((c, index) => {
        const layer = layerNameOf(c, index);
        if (c.visible === false) {
            skipped.push({ id: c.id, name: layer, reason: "hidden" });
            return;
        }
        const res = contourToExportShape(c);
        if (!res.ok) {
            skipped.push({ id: c.id, name: layer, reason: res.reason });
            return;
        }
        const shape = res.shape;
        if (shape.stretch > STRETCH_WARN) stretched.push({ id: c.id, name: layer, stretch: shape.stretch });
        if (!String(c.partRowId ?? "").trim()) unbound += 1;

        const key = bucketKeyOf(c);
        let b = buckets.get(key);
        if (!b) {
            b = { key, polylines: [], texts: [], contours: 0, pieces: 0 };
            buckets.set(key, b);
        }
        b.contours += 1;

        const physW = Number(c.physicalWidth) || 0;
        const physH = Number(c.physicalHeight) || 0;
        const containerH = Math.max(shape.hMm, Math.min(physW, physH) * 0.2);
        if (prevContainerH > 0) rowY -= Math.max(prevContainerH, containerH) * 1.5;
        prevContainerH = containerH;

        const cnt = Math.max(1, Math.round(Number(c.copyCount) || 1));
        const lines = annotationLines(c, layer, shape, unit);
        for (const t of lines) for (const ch of gbkMissingChars(t)) missing.add(ch);
        for (const ch of gbkMissingChars(layer)) missing.add(ch);
        const height = textHeightOf(physW, physH);
        const local = annotationPositions(shape.centroid, height, lines.length);

        for (let copy = 0; copy < cnt; copy++) {
            const dx = copy * shape.wMm * 1.3;
            const at = (p: { x: number; y: number }) => ({ x: p.x + dx, y: p.y + rowY });
            b.polylines.push({ layer, points: shape.outer.map(at) });
            for (const h of shape.holes) b.polylines.push({ layer, points: h.map(at) });
            lines.forEach((text, i) => {
                const p = at(local[i]);
                b!.texts.push({ layer, x: p.x, y: p.y, height, text });
            });
            b.pieces += 1;
        }
    });

    const used = new Set<string>();
    const files: ExportFile[] = [...buckets.values()].map((b) => ({
        fileName: uniqueFileName(used, fileBaseOf(b.key), "dxf"),
        bucket: b.key,
        bytes: buildDxfBytes({ polylines: b.polylines, texts: b.texts }),
        contours: b.contours,
        pieces: b.pieces,
        entities: b.polylines.reduce((n, pl) => n + polylineEntityCount(pl), 0) + b.texts.length,
    }));

    const downloadName = files.length === 0 ? "" : files.length === 1 ? files[0].fileName : zipFileNameOf(ctx.modelNumber);
    return { files, skipped, unbound, stretched, gbkMissing: [...missing], downloadName };
}

/** 导出结果的一句话（卡片 notice 用）*/
export function planSummary(plan: ExportPlan): string {
    const pieces = plan.files.reduce((n, f) => n + f.pieces, 0);
    const parts: string[] = [];
    if (plan.files.length) parts.push(`已导出 ${plan.files.length} 个 DXF（${pieces} 件）`);
    else parts.push("没有可导出的轮廓");
    if (plan.skipped.length) {
        const by = new Map<SkipReason, number>();
        for (const s of plan.skipped) by.set(s.reason, (by.get(s.reason) ?? 0) + 1);
        parts.push(`跳过：${[...by].map(([r, n]) => `${SKIP_LABEL[r]} ${n}`).join("、")}`);
    }
    if (plan.unbound) parts.push(`未绑定行 ${plan.unbound}`);
    if (plan.stretched.length) {
        const top = [...plan.stretched].sort((a, b) => b.stretch - a.stretch);
        const list = top.slice(0, 3).map((s) => `${s.name} ${(s.stretch * 100).toFixed(1)}%`).join("、");
        parts.push(
            `⚠ ${plan.stretched.length} 条按卡上宽高被拉伸（${list}${top.length > 3 ? " 等" : ""}）：外框已与宽×高一致，形状有变形，请核对宽/高 mm`,
        );
    }
    if (plan.gbkMissing.length) parts.push(`${plan.gbkMissing.length} 个字无法写入（已写成 ?）`);
    const big = plan.files.filter((f) => f.entities > SPARROW_ENTITY_LIMIT);
    if (big.length) parts.push(`${big.map((f) => f.fileName).join("、")} 超过 1 万实体（原版 sparrow 导入会拒绝，CAD 不受影响）`);
    return parts.join(" · ");
}

export type ExportOutcome = { ok: boolean; canceled?: boolean; error?: string; plan: ExportPlan };

export async function exportContourDxf(contours: readonly ContourData[], ctx: ExportContext = {}): Promise<ExportOutcome> {
    const plan = planContourDxf(contours, ctx);
    if (!plan.files.length) return { ok: false, plan };
    // ⚠ MIME 不能带 charset=utf-8：字节是 GBK（HEADER 已声明 ANSI_936）
    // `as BlobPart`：TS 5.9 起 Uint8Array 默认是 Uint8Array<ArrayBufferLike>（含 SharedArrayBuffer），
    //   BlobPart 只收 ArrayBufferView<ArrayBuffer>。字节实际来自 Uint8Array.from / zipSync（普通 ArrayBuffer），
    //   断言安全；与 bom/bomExport.ts:299 同一写法（项目既有口径）。
    const blob =
        plan.files.length === 1
            ? new Blob([plan.files[0].bytes as BlobPart], { type: "application/dxf" })
            : new Blob([zipSync(Object.fromEntries(plan.files.map((f) => [f.fileName, f.bytes]))) as BlobPart], { type: "application/zip" });
    const saved = await saveBlobAs(blob, plan.downloadName);
    if (saved.ok) return { ok: true, plan };
    if ("canceled" in saved && saved.canceled) return { ok: false, canceled: true, plan };
    return { ok: false, error: (saved as { error?: string }).error, plan };
}
