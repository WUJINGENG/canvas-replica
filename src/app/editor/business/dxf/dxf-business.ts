/**
 * DXF 字节 → 业务数据补丁 —— **上传**与**重新解析**共用同一份逻辑。
 *
 * 为什么抽出来：这两条路做的事**逐字相同**（拉字节 → 算指纹 → 解析裁片 → 生成 12 列行
 * → 预热几何缓存 → 写进 params.business）。若各写一份，改解析口径时必然漏一处。
 *
 * 与源项目的一致性：
 *   · 行/裁片/统计全部来自 `parseDxfBytes`（它逐字移植源项目 parse-dxf.ts，已用 6 份真实
 *     图纸对拍过 rows/partIds/pieceKeys/stats/warnings/droppedCount/parserVersion）
 *   · 行号种子 = **完整 sha256**（dxf/rowId.ts dxfRowIdOf）→ 同一份图纸行号稳定，且与下游同一套
 */
import type { BusinessAttachment, BusinessDxf } from "../types";
import type { ReviewRow } from "../reviewRows";
import { parseDxfBytes, sha256OfBytes } from "./parse-dxf";
import { primeDxfPartsCache } from "./use-dxf-parts";
import { shapeDigestOf } from "../layout/engineGeometry";
import { dxfRowIdOf } from "./rowId";

export type DxfParseResult = {
    attachment: BusinessAttachment;
    /** 12 列行（带 rid；列顺序见 reviewRows.ts） */
    rows: ReviewRow[];
    dxf: BusinessDxf;
};

/**
 * 把一份 DXF 字节解析成「要写进 params.business 的那三块」。
 *
 * @param bytes      图纸原始字节
 * @param fileName   文件名（存进附件信息；解析时也用它的扩展名判类型）
 * @param mimeType   附件类型
 * @param path       后端附件仓库相对路径（几何缓存以它为键）
 * @param sourceSha256 已知的图纸指纹；不传则现算
 * @param keepWaste  保留的旧空余结果。**重新解析同一份图纸时传进旧的**（几何没变，
 *                   算过的空余不该白丢）；上传新图纸时不传（几何全变，留着无意义）。
 */
export async function buildDxfBusiness(args: {
    bytes: Uint8Array;
    fileName: string;
    mimeType?: string;
    path: string;
    sourceSha256?: string;
    keepWaste?: BusinessDxf["waste"];
}): Promise<DxfParseResult> {
    const { bytes, fileName, mimeType, path, sourceSha256, keepWaste } = args;
    const sha = sourceSha256 || (await sha256OfBytes(bytes));

    /*
     * 解析（裁片几何 → 12 列行）。行号走**唯一生成器** dxfRowIdOf(完整 sha, i)。
     * ★ 2026-11-25：原来这里传 `sha.slice(0, 8)` 当种子，而下游 producer 用完整 sha 现算 →
     *   同一行两套 rid（见 docs/DXF行身份统一-设计与改动.md §1）。
     *   sha 算不出（理论上不会）时退回 "nofile"：与旧逻辑兜底同值，行号仍确定。
     */
    const seed = sha || "nofile";
    const outcome = parseDxfBytes(bytes, fileName, (index) => dxfRowIdOf(seed, index));
    // 预热几何缓存：卡片挂载时不必再解析一遍（大图纸实测 158~432ms）
    primeDxfPartsCache(path, outcome.parts);

    return {
        attachment: { path, fileName, mimeType: mimeType || "application/dxf" },
        rows: outcome.rows,
        dxf: {
            sourceSha256: sha,
            parserVersion: outcome.parserVersion,
            partIds: outcome.partIds,
            pieceKeys: outcome.pieceKeys,
            /* ★ 2026-11-27 几何指纹落库（与排版签名同一个函数）：刷新后几何还没解析完，排版结果也能当场判新鲜 */
            pieceDigests: outcome.parts.map((part) => shapeDigestOf(part.points)),
            stats: {
                partCount: outcome.parts.length,
                namedCount: outcome.stats.namedCount,
                holeCount: outcome.stats.holeCount,
            },
            warnings: outcome.warnings,
            waste: keepWaste ?? {},
        },
    };
}
