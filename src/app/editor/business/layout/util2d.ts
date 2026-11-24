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

/**
 * 整板规格（mm）—— 排版结果里冻结的 costproPlateL × costproPlateW（= 当次排版卡参数）。
 *
 * ★ 2026-11-24 用户定稿：**板材反推的分子分母用同一个板规格 = 排版卡参数**。
 *   修前：分子 boardCoeff 按备注解析（如 2400×1220 = 2.928㎡），分母（张）按排版板 2440×1220
 *   排 → 同一张板两种面积，反推利用率系统性偏约 1.7%（14 份真实板材结果全是这种情况）。
 *   只作用于板材（board）；海绵/牛皮/革布的系数照旧从备注解析。
 *   不传（或缺长宽）= 照旧按备注 —— 老调用方行为不变。
 */
export type SheetSpec = { lengthMm: number; widthMm: number };

/** 一行的系数（唯一入口：备注解析 + 板材按排版板规格覆盖 boardCoeff）*/
function placeholdersOfRow(category: string, row: readonly string[], sheetSpec?: SheetSpec) {
    const p = parseRemarkParams(String(row[COL.remark] ?? ""), category);
    const ph = placeholdersOf(p.v1, p.v2);
    const L = num(sheetSpec?.lengthMm);
    const W = num(sheetSpec?.widthMm);
    if (materialKindOf(category) === "board" && L > 0 && W > 0) return { ...ph, boardCoeff: (L * W) / 1e6 };
    return ph;
}

/** 桶内 Σ实际用量（采购单位）—— 系数按每行自己的备注解析（板材可按排版板规格，见 SheetSpec）*/
export function actualUsageSumOf(category: string, rows: readonly (readonly string[])[], sheetSpec?: SheetSpec): number {
    const kind = materialKindOf(category);
    let sum = 0;
    for (const row of rows) sum += actualUsageOf(kind, row, placeholdersOfRow(category, row, sheetSpec));
    return sum;
}

/**
 * 桶内 **Σ(实际用量_i × U_i)** —— 反推利用率用的分子（2026-11-14 新增）。
 *
 * 为什么需要它：`actualUsageOf` 已经除过该行的 U（`净 ÷ 系数 ÷ U`），
 * 而"反解 U′"要的是**不含 U 的量**，所以每行必须乘回自己的 U 还原：
 *     U′ = Σ(实际用量_i × U_i) ÷ 排版用量
 * 这样把 U′ 代回「实际用量 = 净 ÷ 系数 ÷ U′」时，Σ实际用量 才精确等于排版用量。
 *
 * ⚠ 用**该行自己的 U**，不是平均值。旧写法用 `平均利用率`，在"各行 U 不同"时
 *   满足不了上面的等式（实测 0.90 vs 应为 0.80，见 solveUtilization2D 注释）。
 * ⚠ U 空/≤0 时按 1（与 actualUsageOf 的兜底一致：除 1 = 没除）。
 */
export function actualUsageWeightedSumOf(
    category: string,
    rows: readonly (readonly string[])[],
    sheetSpec?: SheetSpec,
): number {
    const kind = materialKindOf(category);
    let sum = 0;
    for (const row of rows) {
        const actual = actualUsageOf(kind, row, placeholdersOfRow(category, row, sheetSpec));
        if (!(actual > 0)) continue;
        const u = num(row[COL.utilization]);
        sum += actual * (u > 0 ? u : 1);
    }
    return sum;
}

export type Solve2DResult = {
    ok: boolean;
    util?: number;
    reason?: string;
    /**
     * 缺利用率（2026-11-15 新增）：true = 这个桶有行没填「利用率」，
     * 反写没有依据 → 不产出。调用方据此给"去补哪几行"的可操作提示。
     */
    needsUtilInput?: boolean;
    /** 缺利用率的具体行号（1-based，便于对着表格定位） */
    missingUtilRows?: number[];
    /** Σ实际用量（采购单位，诊断用）*/
    actualSum?: number;
};

/**
 * 反推利用率。
 *
 * @param category 物料类别（决定净用量公式、系数默认值、口径分组）
 * @param rows     该**桶**参与排样的行（单套口径）
 * @param usage    layoutUsageOf **算成功**的排版用量（采购单位；算不出的调用方自己报原因，不传进来）
 * @param sheetSpec 板材的排版板规格（结果冻结的 costproPlateL×W），分子分母同一把尺子
 */
export function solveUtilization2D(input: {
    category: string;
    rows: readonly (readonly string[])[];
    usage: { value: number; formula?: string };
    sheetSpec?: SheetSpec;
}): Solve2DResult {
    const rows = input.rows ?? [];
    const actualSum = actualUsageSumOf(input.category, rows, input.sheetSpec);
    if (!(actualSum > 0)) {
        return { ok: false, reason: "该桶净用量为 0（尺寸缺宽/缺长或数量为 0），算不出利用率", actualSum };
    }
    const consume = num(input.usage?.value);
    if (!(consume > 0)) {
        return { ok: false, reason: "排版用量为 0（拿不到张数/长度/面积），算不出利用率", actualSum };
    }

    /*
     * ★★ 2026-11-15 新增前置校验：**任一行利用率为空 → 不产出反写结果**（用户口径）。
     *
     * 为什么必须拦（用户实测暴露的逻辑 bug）：
     *   只有核对表、利用率列全空的情况下，系统"按 1 兜底"照样反推出一个利用率，
     *   还传到变换卡、还能点「采用」—— 可用户根本不知道这个数是从哪来的、
     *   采用后该写回哪一行。反写的本质是**替用户算出一个利用率准备写回表里**，
     *   没有原始利用率就没有依据；"假设 100%"对成本估算是兜底，对反写是**编数**。
     *
     * 口径（用户 2026-11-15 明确）：**只要有空就提醒，不产出** ——
     *   不做"只用填了的行算"（那样反推出的 U′ 仍要写回整个桶，空行会被污染）。
     *
     * 返回值：`ok:false` + `needsUtilInput:true` + 缺哪些行，让调用方给出**可操作**的提示
     *   （而不是笼统的"算不出"）。
     */
    const missingUtilRows: number[] = [];
    rows.forEach((row, i) => {
        if (!(num(row[COL.utilization]) > 0)) missingUtilRows.push(i + 1);
    });
    if (missingUtilRows.length) {
        const n = missingUtilRows.length;
        const where = missingUtilRows.length <= 6 ? `第 ${missingUtilRows.join("、")} 行` : `第 ${missingUtilRows.slice(0, 6).join("、")} 行等 ${n} 行`;
        return {
            ok: false,
            reason: `核对表有 ${n} 行没填「利用率」（${where}）：反写利用率要先有原利用率作依据，请先补齐再排版`,
            actualSum,
            needsUtilInput: true,
            missingUtilRows,
        };
    }

    /*
     * ★★ 2026-11-14 改成「逐行还原」（用户确认的口径）。
     *
     * 【目标】反推出的利用率 U′ 代回实际用量公式后，Σ实际用量 必须**正好等于**排版用量：
     *     实际用量 = 净用量 ÷ 系数 ÷ U′      ← 引擎算子（operators.js:84-99）
     *     Σ实际用量 = 排版用量
     *   解这个方程：
     *     U′ = Σ(实际用量_i × U_i) ÷ 排版用量
     *   为什么是"乘回每行自己的 U_i"：actualSum 里每行已经除以过 U_i（actualUsageOf），
     *   要还原成"不含 U 的量"就得乘回去；用**该行自己的 U**，不能用平均。
     *
     * 【旧公式（照抄源项目 _chk_usage.js:121）为什么不够】
     *   旧：U′ = (Σ实际用量 × 平均利用率) ÷ 排版用量
     *   平均值 ≠ 逐行值的加权还原 —— 只有"所有行利用率完全相同"时才等价。
     *   异利用率时它满足不了上面的目标方程（实测）：
     *     净[100,100] / U[0.5,1.0] / 排版用量 250
     *       · 旧公式 → 0.90，代回 Σ(净÷0.90) = 222.2 ≠ 250  ❌ 对不上
     *       · 新公式 → 0.80，代回 Σ(净÷0.80) = 250.0 = 250  ✅ 完全对上
     *   断言见 scripts/assert-reverse-util.mjs（异利用率场景必须精确闭合）。
     *
     * 【注意】走不到这里时利用率已经全部 >0（上面有 needsUtilInput 的前置拦截），
     *   所以加权求和里不会再出现"空 → 按 1"的编数分支。
     */
    const weightedSum = actualUsageWeightedSumOf(input.category, rows, input.sheetSpec);

    const util = weightedSum / consume;
    if (!(util > 0)) return { ok: false, reason: "算不出有效利用率", actualSum };

    /* ⚠ 故意不设上限：排版比估算更省时 >100% 是正常结果（源码 :193-196 用户口径）*/
    return { ok: true, util, actualSum };
}
