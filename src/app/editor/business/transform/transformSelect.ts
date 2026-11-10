/**
 * transformSelect.ts —— 变换面板的**下选项**（纯函数，逐字移植）
 *
 * 来源：CostPro-AI/src/labor-test/costingTransform.js L159-221
 *
 * 四类选项都来自同一张引擎输入表（table1Data）：
 *   规格 ← 拆分列（COL.split）
 *   部件 ← 子部件列（COL.subPart），经 classifyPart 归类成 屏架/座架/手架
 *   类别 ← 类别列（COL.category）
 *   名称 ← 名称列（COL.name），可按类别过滤（"名称下拉跟着类别联动"）
 *
 * 共同口径（源注释）：都跳过表头与「列数 < 10」的行，**去重但保持出现顺序**。
 */
import { COL } from "../reviewRows";
import type { Table1Data } from "./transformModel";
import { classifyPart } from "./transformModel";
import { splitSpecs, trim } from "./transformSpec";

/** 该行是否可读（表头 / 列数不足 → 跳过）*/
const readable = (r: string[] | undefined, i: number): r is string[] => i > 0 && !!r && r.length >= 10;

/** 从源表提取全部规格（去重，保持出现顺序）—— 源文件 L159-170 */
export function extractSpecs(table1Data: Table1Data): string[] {
    const seen: string[] = [];
    const set = new Set<string>();
    for (let i = 0; i < table1Data.length; i += 1) {
        const r = table1Data[i];
        if (!readable(r, i)) continue;
        for (const s of splitSpecs(r[COL.split])) {
            if (!set.has(s)) { set.add(s); seen.push(s); }
        }
    }
    return seen;
}

/** 从源表提取部件清单（有值去重，保持顺序；空部件不计）—— 源文件 L182-192 */
export function extractParts(table1Data: Table1Data): string[] {
    const seen: string[] = [];
    const set = new Set<string>();
    for (let i = 0; i < table1Data.length; i += 1) {
        const r = table1Data[i];
        if (!readable(r, i)) continue;
        const p = classifyPart(r[COL.subPart]);
        if (p && !set.has(p)) { set.add(p); seen.push(p); }
    }
    return seen;
}

/** 从源表提取物料类别（去重保序）—— 供"统一改单价/利用率"下拉用，源文件 L195-205 */
export function extractCategories(table1Data: Table1Data): string[] {
    const seen: string[] = [];
    const set = new Set<string>();
    for (let i = 0; i < table1Data.length; i += 1) {
        const r = table1Data[i];
        if (!readable(r, i)) continue;
        const c = trim(r[COL.category]);
        if (c && !set.has(c)) { set.add(c); seen.push(c); }
    }
    return seen;
}

/**
 * 从源表提取物料名称（去重保序）—— 源文件 L208-221。
 * 给了 category 就只取该类别的名称；category 为空 = 全部名称。
 * 用途：面板"名称"下拉跟着已选类别联动（名称留空 = 不限）。
 */
export function extractNames(table1Data: Table1Data, category?: string): string[] {
    const cat = trim(category);
    const seen: string[] = [];
    const set = new Set<string>();
    for (let i = 0; i < table1Data.length; i += 1) {
        const r = table1Data[i];
        if (!readable(r, i)) continue;
        if (cat && trim(r[COL.category]) !== cat) continue;
        const n = trim(r[COL.name]);
        if (n && !set.has(n)) { set.add(n); seen.push(n); }
    }
    return seen;
}
