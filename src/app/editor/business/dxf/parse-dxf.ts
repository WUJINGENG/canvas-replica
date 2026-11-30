// parse-dxf.ts —— DXF 文件 → 核对表 12 列行（新架构唯一入口）
//
// 分工（边界）：
//   · parts.js（照抄原项目）：字节 → 裁片（几何/片名/尺寸/内孔）—— 算法一行不改
//   · 本文件：裁片 → 12 列行 + 把"轻数据/重数据"分开
//
// 存储口径（交接文档 7.4）：**几何点不进画布文档**。
//   画布 metadata 只存 rows + partIds + sourceSha256 + 统计；
//   原始几何留在内存（parts 字段），只在当次会话用于预览/调试。

import { parseDxfToParts, PARSER_VERSION, type DxfParseStats, type DxfPart } from "./parts.js";
import { applySubPartRules } from "./sub-part-rules.js";
import { COL, REVIEW_COLUMN_COUNT, REVIEW_HEADERS, type ReviewRow } from "../reviewRows";

// 12 列下标不再在这里写死：一律从 lib/review-rows.ts 的 COL 取（全项目唯一来源）

export type DxfParseOutcome = {
    /** 12 列行（可直接写进核对表/用料表的 reviewRows） */
    rows: ReviewRow[];
    /** 与 rows 一一对应的轮廓序号（重数据索引；画布只存这个，不存几何） */
    partIds: number[];
    /**
     * 与 rows 一一对应的**裁片稳定身份**：`pieceId` 或 `pieceId#出现序号`
     * （来自原项目 pieceId.js 的几何内容哈希）。
     * 为什么和 partIds 并存：partIds 是本轮解析的**内部序号**（顺序/解析器变了就可能变），
     * pieceKeys 是**几何身份**（顺序怎么变都不变）→ 下游节点靠它认片。
     */
    pieceKeys: string[];
    stats: DxfParseStats;
    /** 被当作碎渣滤掉的轮廓数（小于 400mm²） */
    droppedCount: number;
    parserVersion: string;
    /** 给用户看的提示（没找到裁片 / 滤掉碎渣 / 文字游离） */
    warnings: string[];
    /** 原始裁片（含几何点）。**不要写进画布文档**，只用于当次预览 */
    parts: DxfPart[];
};

/** 内容指纹：判断"是不是当初那份图纸"（用**字节**算，不用文本形态，避免自己跟自己不一致） */
export async function sha256OfBytes(bytes: Uint8Array): Promise<string> {
    if (typeof crypto !== "undefined" && crypto.subtle) {
        // 复制一份：TS 5.7 起 digest 只接受 ArrayBuffer 支撑的视图（Uint8Array<ArrayBuffer>），
        // 而外部传进来的可能是 SharedArrayBuffer 支撑的视图，直接传会类型不兼容。
        const copy = new Uint8Array(bytes);
        const digest = await crypto.subtle.digest("SHA-256", copy);
        return Array.from(new Uint8Array(digest))
            .map((byte) => byte.toString(16).padStart(2, "0"))
            .join("");
    }
    return "";
}

/**
 * 一个裁片 → 一行 12 列。
 * 规则**照抄**原项目 dxfItem.js 的 buildRowForPart（只去掉子部件规则，那属于后续节点）：
 *   类别/名称 ← 文件名推断；子部件 ← DXF 片名；尺寸 ← 外形 cm（不带空）；数量 ← 1；工艺 ← 位置标注或材料标记
 */
function rowForPart(part: DxfPart, preset: { category?: string; name?: string }, rid: string): ReviewRow {
    const c = new Array<string>(REVIEW_COLUMN_COUNT).fill("");
    c[COL.category] = preset.category || "";
    c[COL.name] = preset.name || "";
    c[COL.subPart] = part.pieceName || "";
    // 尺寸列只写**外形**，不自动带「空」段 —— 与原项目 dxfItem.js 第 27-31 行同一口径：
    // 用户口径是「空」（挖空/空余）要**针对那一行自己算**（面板上的「算空余」按钮或手动填）。
    c[COL.size] = String(part.sizeCm || "").split("空")[0];
    c[COL.qty] = String(part.qty || 1);
    c[COL.process] = part.spec || "";
    // 子部件规则：按"子部件名称"补 包板 / 等份 / 拆分（原项目 dxfItem.js 第 34 行就在同一位置套）
    //   ⚠ 规则本身**原样搬自** CostPro-AI/src/utils/subPartRules.js（只补空、不清空）
    const filled = applySubPartRules(c, REVIEW_HEADERS) || c;
    return { rid, c: filled as string[] };
}

/**
 * 解析一个 DXF。
 * @param bytes    文件字节（浏览器里来自 File.arrayBuffer()）
 * @param fileName 原始文件名（用于推断类别/名称）
 * @param rowIdOf  第 i 行的行号。★ 2026-11-25 由调用方决定（不再在这里拼种子）：
 *                 业务卡一律传 `dxf/rowId.ts dxfRowIdOf(完整 sha, i)`，保证真身与下游同一套 rid；
 *                 只要几何、不落行的调用方（如排版卡导入容器）可传任意确定函数。
 */
export function parseDxfBytes(bytes: Uint8Array, fileName: string, rowIdOf: (index: number) => string): DxfParseOutcome {
    const res = parseDxfToParts(bytes, { fileName });
    const rows = res.parts.map((part, index) => rowForPart(part, res.preset || {}, rowIdOf(index)));

    const warnings: string[] = [];
    if (res.parts.length === 0) warnings.push(`${fileName} 里没找到闭合裁片`);
    if (res.droppedCount > 0) warnings.push(`滤掉碎渣 ${res.droppedCount} 个`);
    if (res.orphanTextCount > 0) warnings.push(`${res.orphanTextCount} 条文字没归属到裁片`);

    return {
        rows,
        partIds: res.parts.map((part) => part.id),
        // 裁片稳定身份：`pieceId` + 重复片序号（第 2 片起带 #n，与老项目 pieceRefOf 同一写法）
        pieceKeys: res.parts.map((part) => {
            const id = String(part.pieceId || "");
            const occurrence = Number(part.pieceOccurrence) || 1;
            if (!id) return "";
            return occurrence > 1 ? `${id}#${occurrence}` : id;
        }),
        stats: res.stats,
        droppedCount: res.droppedCount || 0,
        parserVersion: res.parserVersion || PARSER_VERSION,
        warnings,
        parts: res.parts,
    };
}
