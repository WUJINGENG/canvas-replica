/**
 * bom/bomModel.ts —— 核算结果 → BOM 卡的视图模型（纯函数，只读不改）
 *
 * 【为什么单独一层】
 *   引擎给的是三份互相没有引用关系的东西：bomData（聚合明细）、anomalies（价格异常）、
 *   errors（哪一行没算成）。卡片要的是「合计多少 / 哪些要核对 / 哪几行能点回去」。
 *   换算收在这一处，卡片只消费 —— 不在 JSX 里算账（本工程惯例：规则进纯函数层）。
 *
 * 【金额口径（照 bom.js:121-132）】
 *   bomList 里**含「利润」行**（:70-75 对利润行有特殊取量：用净用量而非实际用量），
 *   所以"全部相加"= 含利润的总成本；另给一份"物料小计（不含利润）"，
 *   两个数都摆出来，不偷偷选一个当唯一答案。
 */
import type { CostingError, CostingOutcome, BomItem, PriceAnomaly } from "./client";
import type { ReviewRow } from "../reviewRows";
import { rowOfEngineRowIndex } from "./table1";

/** 核算方案（源项目只有两态；默认 B —— App.jsx:111「方案默认 B（快速估算）」）*/
export type CostingScheme = "A" | "B";

/** 方案的两句话说明（照 calculatorB.js:122 与 prompts.js:38 的原文口径）*/
export const SCHEME_LABELS: Record<CostingScheme, { name: string; desc: string }> = {
    A: { name: "方案 A · 精细工时", desc: "逐件计算工时，结果更精确" },
    B: { name: "方案 B · 快速估算", desc: "按类别批量估算，不含工时" },
};

export type BomSummary = {
    /** 合计金额（含利润行）*/
    total: number;
    /** 物料小计（不含「利润」类别）*/
    material: number;
    /** 利润行金额合计 */
    profit: number;
    itemCount: number;
    /** 异常条数（价格异常 + 引擎报错）*/
    anomalyCount: number;
    errorCount: number;
    /** 实际产出核算行的行数（stats 的 generatedRows 之和）*/
    generatedRows: number;
};

export function bomSummaryOf(outcome: CostingOutcome | null | undefined): BomSummary {
    const items = outcome?.bomData ?? [];
    let total = 0;
    let material = 0;
    let profit = 0;
    for (const it of items) {
        const amount = Number(it.amount) || 0;
        total += amount;
        if (it.category === "利润") profit += amount;
        else material += amount;
    }
    return {
        total: round4(total),
        material: round4(material),
        profit: round4(profit),
        itemCount: items.length,
        anomalyCount: (outcome?.anomalies ?? []).length,
        errorCount: (outcome?.errors ?? []).length,
        generatedRows: (outcome?.stats ?? []).reduce((n, s) => n + (Number(s.generatedRows) || 0), 0),
    };
}

/**
 * 引擎报错 → 能点回去的行。
 *
 * 为什么可能"点不回去"：rowIndex 越界（引擎给的行号超出我们的行数）时**返回 null，不猜一行**。
 * 源项目对这种情况没有任何提示，用户只能看到"数据缺失或无效"却不知道是哪一行。
 */
export type CostingErrorTarget = {
    error: CostingError;
    /** 命中的行卡片；null = 对不上（不猜）*/
    row: ReviewRow | null;
    /** 该行在用料表里的序号（0 基）；null = 对不上 */
    index: number | null;
};

export function errorTargetsOf(errors: readonly CostingError[], rows: readonly ReviewRow[]): CostingErrorTarget[] {
    return (errors ?? []).map((error) => {
        const row = rowOfEngineRowIndex(rows, error.rowIndex);
        const index = row ? rows.indexOf(row) : null;
        return { error, row, index };
    });
}

/** 价格异常按严重度分组（引擎给的 severity 已经算好，这里只排序不重算）*/
const SEVERITY_ORDER: Record<PriceAnomaly["severity"], number> = { high: 0, medium: 1, low: 2 };

export function anomaliesSorted(anomalies: readonly PriceAnomaly[]): PriceAnomaly[] {
    return (anomalies ?? [])
        .slice()
        .sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3) || parseFloat(b.absoluteDiff) - parseFloat(a.absoluteDiff));
}

/** BOM 明细的展示顺序：按金额降序（钱多的在上面，核对时先看大头）*/
export function bomItemsByAmount(items: readonly BomItem[]): BomItem[] {
    return (items ?? []).slice().sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
}

function round4(n: number): number {
    return Math.round((Number(n) || 0) * 10000) / 10000;
}
