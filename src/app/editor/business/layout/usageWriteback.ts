/**
 * 排版 · 利用率落行（纯函数，照源项目 laborWriteBack.js:219-256）
 *
 * ══════════ 一件事 ══════════
 *   把「某个规格算出新利用率」按**行身份 rid** 写进用料表行对应的「利用率」列。
 *   只改目标列，其余字段（rid / box / src / locked / img…）原样带走 ——
 *   源项目原话（laborWriteBack.js:14-16）：
 *     「行的 rid（稳定行号）/ box（文字定位框）一旦被白名单复制吃掉，就会出现
 *       "整表进入有框、点行进入没框"这类只在另一条存储路径上才现形的 bug」
 *
 * ══════════ 为什么按 rid 而不是「类别+名称+尺寸」══════════
 *   laborWriteBack.js:222-226 原文：
 *     「按 rid 落行是精确的：同名不同类别、同名多行、尺寸后来被改过，都不会写错行；
 *       而"按类别+名称+尺寸"拼键在"同一名称有多行"时只能全部一起改」
 *
 * ══════════ 值口径 ══════════
 *   用料表「利用率」列存的是**小数**（0.885 = 88.5%），见 material-rules.ts 的 COL.utilization
 *   与本文件 4 位小数（源项目 WoodPage.jsx:816 `Math.round(r.util * 10000) / 10000` 同口径）
 */
import { COL, type ReviewRow } from "../reviewRows";

/**
 * 用料表「利用率」列序号 = **COL.utilization**（不硬编码）。
 * ⚠ 列号唯一 owner 是 reviewRows.ts 的 REVIEW_COLUMNS（由列定义派生，改顺序自动跟着变）。
 *   源项目 laborWriteBack.js:24 是 8，我们这里**按自己的 COL 取**——两边列序不同，
 *   照抄源项目常量会写错列（reviewRows.ts:52 那条过时注释就是这种混淆的产物）。
 */
export const SHEET_UTILIZATION_COL = COL.utilization;

/** 一条落行请求：目标行身份 + 新利用率（小数 0~1）*/
export type UtilizationPatch = { rid: string; util: number };

export type UtilizationWriteResult = {
    /** 新行数组（未命中的行是**同一个引用**，便于上层做引用比较）*/
    rows: ReviewRow[];
    /** 实际改动的行（便于界面回报"改了哪几行"）*/
    changed: { rid: string; rowIndex: number; from: number; to: number }[];
    /** 给了补丁但在表里找不到的行（数据异常，要提示而不是静默）*/
    missing: string[];
    /** true = 一行都没改（调用方据此跳过落盘）*/
    unchanged: boolean;
};

/** 单元格文本 → 数字（空/非法 → 0）*/
function numOf(value: unknown): number {
    const n = Number.parseFloat(String(value ?? ""));
    return Number.isFinite(n) ? n : 0;
}

/** 利用率统一到 4 位小数（源项目 WoodPage.jsx:816 同口径）*/
export function roundUtil(value: number): number {
    return Math.round(value * 10000) / 10000;
}

/**
 * 按 rid 把利用率写进用料表行。
 *
 * @param rows   用料表行（ReviewRow：`{ rid, c: [...], ... }`）
 * @param patches 落行请求（rid + util 小数）
 */
export function applyUtilizationPatches(
    rows: readonly ReviewRow[],
    patches: readonly UtilizationPatch[],
): UtilizationWriteResult {
    /* 过滤无效补丁（没 rid / util 非法）——源项目 :234-235 同款过滤 */
    const valid = patches.filter(
        (p) => p && p.rid && p.util !== undefined && p.util !== null && Number.isFinite(p.util),
    );
    const byRid = new Map<string, UtilizationPatch>();
    for (const p of valid) byRid.set(String(p.rid), p);

    const changed: { rid: string; rowIndex: number; from: number; to: number }[] = [];
    const seen = new Set<string>();

    const nextRows = (Array.isArray(rows) ? rows : []).map((row, rowIndex) => {
        const rid = String(row?.rid ?? "");
        const patch = rid ? byRid.get(rid) : undefined;
        if (!patch) return row;
        seen.add(rid);

        const cells = row.c;
        if (!Array.isArray(cells)) return row;

        const from = numOf(cells[SHEET_UTILIZATION_COL]);
        const to = roundUtil(Number(patch.util));
        /* 值没变 → 不算改动（源项目 :250 同款；避免无谓整表落盘）*/
        if (!Number.isFinite(to) || to === from) return row;

        changed.push({ rid, rowIndex, from, to });

        /* 只覆盖目标列，其余字段（rid/box/src/locked/img…）**原样带走** */
        const nextCells = [...cells];
        nextCells[SHEET_UTILIZATION_COL] = String(to);
        return { ...row, c: nextCells };
    });

    const missing = valid.filter((p) => !seen.has(String(p.rid))).map((p) => String(p.rid));

    return { rows: nextRows, changed, missing, unchanged: changed.length === 0 };
}
