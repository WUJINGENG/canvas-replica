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

/* ══════════════════════════════════════════════════════════════════════════
   分组 / 聚合 —— **口径全部照源项目，不许自己发明**
   ──────────────────────────────────────────────────────────────────────────
   出处：CostPro-AI/src/components/ResultPage.jsx:63-89（BOM 预览页）
        CostPro-AI/src/utils/bomAggregate.js（多维聚合，纯函数）
   用户口径 2026-11-10：BOM 预览的排版与内容按源项目来。
   ══════════════════════════════════════════════════════════════════════════ */

/** 分组里的单条：保留引擎给的全部字段，外加**全局序号** __seq */
export type BomGroupItem = BomItem & { __seq: number };

export type BomSystemGroup = {
    /** 系统名；空值统一归 'Other'（ResultPage.jsx:68）*/
    sys: string;
    items: BomGroupItem[];
    /** 本组金额小计（每加一条就 toFixed(2)，与源项目:72 逐步取整一致）*/
    total: number;
    /** 本组占全局的百分比（源项目:304，分母是全局总额不是可见总额）*/
    pct: number;
};

export type BomGrouping = {
    groups: BomSystemGroup[];
    /** 全局总额（各组小计再相加后 toFixed(2)，ResultPage.jsx:76）*/
    grand: number;
    /** 明细总条数 */
    rowCount: number;
};

/**
 * 按「系统」分组 + 全局序号。
 *
 * 三条必须照抄的细节（错一条导出/对照就对不上）：
 *  ① 分组顺序 = **bomData 里的原始出现顺序**（源项目用 gs.find 首次出现即建组，不是按金额排序）
 *  ② __seq 按**完整数据**递增 —— 筛选/折叠后序号不重排，才能和导出的 BOM 逐行对照（源项目:63 注释原话）
 *  ③ 小计每加一条就 toFixed(2)（源项目:72），不是最后一次性取整
 */
export function groupBomBySystem(items: readonly BomItem[] | null | undefined): BomGrouping {
    const groups: BomSystemGroup[] = [];
    let seq = 0;
    for (const it of items ?? []) {
        if (!it) continue;
        const sys = it.system || "Other";
        let g = groups.find((x) => x.sys === sys);
        if (!g) {
            g = { sys, items: [], total: 0, pct: 0 };
            groups.push(g);
        }
        g.items.push({ ...it, __seq: (seq += 1) });
        g.total = +(g.total + (Number(it.amount) || 0)).toFixed(2);
    }
    const grand = +groups.reduce((s, g) => s + g.total, 0).toFixed(2);
    for (const g of groups) g.pct = grand > 0 ? (g.total / grand) * 100 : 0;
    return { groups, grand, rowCount: seq };
}

export type AggDatum = { key: string; value: number };

/**
 * 某维度的金额聚合（照 bomAggregate.js 逐条复刻）：
 *   · key = it[field] || 'Other'（空值归 Other）
 *   · 值累加 amount，结果 toFixed(2)
 *   · **只保留 value > 0**（源项目注释：金额画出来是空条，没有信息量）
 *   · **金额降序**（读者不用自己找为什么）
 *   · max > 0 时截断（类别取 8、工序取 7，见 ResultPage.jsx:80-81）
 */
export function aggBy(items: readonly BomItem[] | null | undefined, field: "system" | "category" | "process", max = 0): AggDatum[] {
    const m = new Map<string, number>();
    for (const it of items ?? []) {
        if (!it) continue;
        const k = String(it[field] ?? "") || "Other";
        m.set(k, (m.get(k) || 0) + (Number(it.amount) || 0));
    }
    const arr = [...m.entries()].map(([key, value]) => ({ key, value: +value.toFixed(2) })).filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
    return max > 0 ? arr.slice(0, max) : arr;
}

/**
 * 按系统筛选（源项目:85-89）—— **整组保留 / 剔除**。
 * 为什么按整组筛：只按系统筛时每组金额完整保留，小计与占比都基于全局总额，
 * 不会出现"筛选后小计合计 ≠ 100%"的怪现象。
 */
export function filterGroupsBySystem(grouping: BomGrouping, systems: ReadonlySet<string> | null): BomSystemGroup[] {
    if (!systems || systems.size === 0) return grouping.groups;
    return grouping.groups.filter((g) => systems.has(g.sys));
}
