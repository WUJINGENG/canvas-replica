/**
 * layout/util2d.ts —— 二维排版的「反推利用率」
 *
 * ══════════ 口径（与一维同一条源码公式）══════════
 *     利用率 = ( Σ实际用量 × 平均原利用率 ) ÷ 排版用量
 *
 * ══════════ 单位（前两次算错的根子，务必看清）══════════
 *   · **Σ实际用量** 用**采购单位**（张 / 件 / SF / 米 / 条）：
 *       实际用量 = 净用量 ÷ 系数 ÷ 该行利用率
 *       系数按材料类别、且**从该行备注的括号里解析**（见 layout/materialRules.ts）
 *   · **排版用量** 用**同一个采购单位**，由 layout/usage.ts 的 `layoutUsageOf` 算：
 *       牛皮  → 逐张相加，末张按填充密度打折（SF）
 *       革/布 → 排版长度（米），宽幅不参与
 *       其余  → (张数−1) 整张 + 末张实排（张/件）
 *
 *   ⚠ 绝不能"分子面积、分母张数"（或反过来）—— 单位不同相除没有意义。
 *     用户原话：「净用量到实际用量不是单纯的加个利用率就能算出来的」。
 *
 * ══════════ 原利用率全空怎么办 ══════════
 *   二维的行来自**核对表**（AI 识别的行），利用率列常常是空的；用料表那列才有值。
 *   全空时按 1（不加权），公式退化为「Σ实际用量 ÷ 排版用量」，仍是有意义的比值，
 *   不因此丢掉整类结果。行级"空 → 当 1"沿用引擎兜底（board.js:52）。
 */
import { COL } from "../reviewRows";
import {
    actualUsageOf,
    materialKindOf,
    netUsageOf,
    parseRemarkParams,
    placeholdersOf,
    materialDescOf,
    bucketKeyOf,
} from "./materialRules";
import type { UsageResult } from "./usage";

export {
    materialKindOf,
    netUsageOf,
    actualUsageOf,
    parseRemarkParams,
    placeholdersOf,
    materialDescOf,
    bucketKeyOf,
};

const num = (v: unknown): number => {
    const n = parseFloat(String(v ?? ""));
    return Number.isFinite(n) ? n : 0;
};

/** 多边形面积（mm²，鞋带公式；容器轮廓面积用）*/
export function polygonAreaMm2(points: ReadonlyArray<readonly [number, number]> | null | undefined): number {
    if (!points || points.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum / 2);
}

/** 该行的原利用率（第 8 列；空/0 → 0，由调用方按"当 1"兜底）*/
export function rowUtil(row: readonly string[]): number {
    return num(row[COL.utilization]);
}

/**
 * 平均原利用率：只算【数量>0 且 利用率>0】的行（源码 materialUsage.js:134-137 / :166）。
 * ⚠ 算术平均，不是按面积加权 —— 别"顺手优化"，那会偏离源码行为。
 */
export function avgUtilOf(rows: readonly (readonly string[])[]): number {
    let sum = 0;
    let n = 0;
    for (const r of rows) {
        if (num(r[COL.qty]) > 0 && rowUtil(r) > 0) { sum += rowUtil(r); n += 1; }
    }
    return n > 0 ? sum / n : 0;
}

/** 桶内 Σ实际用量（采购单位）—— 系数按每行自己的备注解析*/
export function actualUsageSumOf(category: string, rows: readonly (readonly string[])[]): number {
    const kind = materialKindOf(category);
    let sum = 0;
    for (const row of rows) {
        const p = parseRemarkParams(String(row[COL.remark] ?? ""), category);
        const ph = placeholdersOf(p.v1, p.v2);
        sum += actualUsageOf(kind, row, ph);
    }
    return sum;
}

export type Solve2DResult = {
    ok: boolean;
    util?: number;
    reason?: string;
    /** 平均原利用率取不到 → 按 1 不加权（诊断用）*/
    avgFallback?: boolean;
    /** Σ实际用量（采购单位，诊断用）*/
    actualSum?: number;
};

/**
 * 反推利用率。
 *
 * @param category 物料类别（决定净用量公式、系数默认值、口径分组）
 * @param rows     该**桶**参与排样的行（单套口径）
 * @param usage    layoutUsageOf 的结果（排版用量，采购单位）
 */
export function solveUtilization2D(input: {
    category: string;
    rows: readonly (readonly string[])[];
    usage: UsageResult;
}): Solve2DResult {
    const rows = input.rows ?? [];
    const actualSum = actualUsageSumOf(input.category, rows);
    if (!(actualSum > 0)) {
        return { ok: false, reason: "该桶净用量为 0（尺寸缺宽/缺长或数量为 0），算不出利用率", actualSum };
    }
    const consume = num(input.usage?.value);
    if (!(consume > 0)) {
        return { ok: false, reason: "排版用量为 0（拿不到张数/长度/面积），算不出利用率", actualSum };
    }

    const avgRaw = avgUtilOf(rows);
    const avgFallback = !(avgRaw > 0);
    const avg = avgFallback ? 1 : avgRaw;

    const util = (actualSum * avg) / consume;
    if (!(util > 0)) return { ok: false, reason: "算不出有效利用率", actualSum };

    /* ⚠ 故意不设上限：排版比估算更省时 >100% 是正常结果（源码 :193-196 用户口径）*/
    return { ok: true, util, actualSum, ...(avgFallback ? { avgFallback } : {}) };
}
