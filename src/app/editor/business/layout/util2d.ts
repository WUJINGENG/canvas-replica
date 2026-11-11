/**
 * layout/util2d.ts —— 二维排版的「反推利用率」（木方之后补的另一半）
 *
 * ══════════ 口径（与一维同一套，源码 materialUsage.js:187-210 / WoodPage.jsx:814）══════════
 *     利用率 = ( Σ实际用量 × 平均原利用率 ) ÷ 排版用量
 *
 *   一维的"用量"是**条**；二维的"用量"是**面积（㎡）**，所以这里统一用 m² 计：
 *     · 每行净用量 = 长 × 宽 × 数量            （cm → m²，等价源码板材 netUsage =(J*K*N)/10000）
 *     · 每行实际用量 = 净用量 ÷ 该行原利用率   （引擎 actualUsage =(T)/@boardCoeff/U 的**面积部分**）
 *     · 平均原利用率 = 【数量>0 且利用率>0】那些行的算术平均（源码 :134-137/:166 同口径）
 *     · 排版用量 = 排版**实际消耗的面积**（见 consumeAreaOf）
 *
 * ══════════ 为什么没把 @boardCoeff 抄进来 ══════════
 *   源码的 @boardCoeff = (备注v1 × 备注v2)/1e6 是"一张板的面积"，用它把净用量折成**张数**。
 *   但我们算的是"需求面积 ÷ 消耗面积"，两边都用面积 → 单张板面积在式子里**约掉**了。
 *   而消耗面积直接取自排版结果（张数×实际板面积 / 条带宽×已排长），
 *   比"备注兜底 1220×2440"更准（用户选的板子可能不是那个尺寸）。
 *
 *   ⚠ 只有当"备注里写的板"和"实际排的板"不一致时，源码与这里才会有差；
 *     而我们本来就没用备注板尺寸排版，硬抄 boardCoeff 反而会算错 —— 这点如实记在这里。
 *
 * ══════════ 与一维的一处差别 ══════════
 *   一维要除以"套数"（整根料不能拆给每套，取平均，源码 usageDiff.js:11-14）；
 *   二维的 rows 与 sheets 本来就是**同一套**口径，不需要再除套数。
 */
import { COL } from "../reviewRows";

const num = (v: unknown) => {
    const n = parseFloat(String(v ?? ""));
    return Number.isFinite(n) ? n : 0;
};

/** 尺寸拆段（与 wood1d 同一套分隔符：* × / 都算，真实数据是全角 ×）*/
function splitSize(size: string): string[] {
    return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}

/**
 * 单行净面积（mm²）= 长(cm) × 宽(cm) × 数量 × 100。
 *
 * 换算：1 cm² = 100 mm²；(J*K*N)/10000 m² = 100×J×K×N mm² —— 与源码板材 netUsage 等价。
 * 尺寸只有一段（没有宽）→ 无法算面积，返回 0（由调用方跳过，不猜）。
 */
export function rowNetAreaMm2(row: readonly string[]): number {
    const seg = splitSize(String(row[COL.size] ?? ""));
    const lenCm = num(seg[0]);
    const widCm = num(seg[1]);
    const qty = num(row[COL.qty]);
    if (!(lenCm > 0) || !(widCm > 0) || !(qty > 0)) return 0;
    return lenCm * widCm * qty * 100;
}

/** 该行的原利用率（第 8 列；空/0 → 返回 0，由调用方按"当 1"兜底）*/
export function rowUtil(row: readonly string[]): number {
    return num(row[COL.utilization]);
}

/**
 * 平均原利用率：只算【数量>0 且利用率>0】的行（源码 materialUsage.js:134-137 / :166）。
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
 * Σ实际用量（mm²）= Σ 净面积 ÷ 该行原利用率。
 *
 * 该行没填利用率（≤0）→ 按 1 处理：引擎对空利用率的兜底就是"空/0 当 1"
 * （board.js:52 `util > 0 ? util : 1`），不兜底会除零。
 */
export function actualAreaMm2(rows: readonly (readonly string[])[]): number {
    let sum = 0;
    for (const r of rows) {
        const net = rowNetAreaMm2(r);
        if (!(net > 0)) continue;
        const u = rowUtil(r);
        sum += net / (u > 0 ? u : 1);
    }
    return sum;
}

/**
 * 反推利用率 = (Σ实际用量 × 平均原利用率) ÷ 排版消耗面积。
 *
 * @param rows           参与该类别排样的行（单套口径）
 * @param consumeAreaMm2 排版实际消耗的面积（mm²，见 consumeAreaOf）
 */
export function solveUtilization2D(
    rows: readonly (readonly string[])[],
    consumeAreaMm2: number,
): { ok: boolean; util?: number; reason?: string } {
    const consume = num(consumeAreaMm2);
    const actual = actualAreaMm2(rows);
    const avg = avgUtilOf(rows);
    if (!(actual > 0)) return { ok: false, reason: "该类别净用量为 0（尺寸缺宽或数量为 0），算不出利用率" };
    if (!(avg > 0)) return { ok: false, reason: "该类别没有有效原利用率（利用率列全空），算不出" };
    if (!(consume > 0)) return { ok: false, reason: "排版消耗面积为 0，算不出利用率" };
    const util = (actual * avg) / consume;
    if (!(util > 0)) return { ok: false, reason: "算不出有效利用率" };
    /* ⚠ 故意不设上限：排版比估算更省时 >100% 是正常结果（源码 :193-196 用户口径）*/
    return { ok: true, util };
}

/** 排版结果里"这个类别消耗了多少面积"要用到的字段（结构子集，避免依赖整个 Result 类型）*/
export type ConsumeSource = {
    sheets?: number;
    stripWidth?: number;
    costproPlateL?: number;
    costproPlateW?: number;
    /** 后端给的板尺寸（有的结果只有这个）*/
    plateL?: number;
    plateW?: number;
};

/**
 * 排版**消耗面积**（mm²）—— 二维"排版用量"的落点。
 *
 * 两种排版模式（见 BusinessLayoutResult.mode）：
 *   · sheets 固定板材：张数 × 板长 × 板宽
 *   · strip  条带：已排总长 × 材料宽
 *
 * ⚠ 板材模式下**不能**拿 stripWidth 当"已排总长"：place.ts:359 写明
 *   「stripWidth = 后端条带总长（条带模式）；**板材模式下它是单板宽**」。
 *   拿它乘材料宽 = 只算了一张板的面积，不是总消耗 → 利用率会虚高。
 *   所以板材模式缺板尺寸时，优先用调用方给的**排版参数板尺寸**兜底（fallbackPlate），
 *   而不是退回条带口径。
 *
 * @param materialWidthMm 材料宽（条带模式的分母）
 * @param fallbackPlate   排版参数里的板尺寸（板材模式缺 result 字段时兜底）
 */
export function consumeAreaOf(
    result: ConsumeSource | null | undefined,
    materialWidthMm: number,
    fallbackPlate?: { lengthMm?: number; widthMm?: number },
): number {
    if (!result) return 0;
    const sheets = num(result.sheets);

    /* ① 板材模式：张数 × 板面积（缺板尺寸就用参数里的板尺寸兜底）*/
    if (sheets > 0) {
        const plateL = num(result.costproPlateL) || num(result.plateL) || num(fallbackPlate?.lengthMm);
        const plateW = num(result.costproPlateW) || num(result.plateW) || num(fallbackPlate?.widthMm) || num(materialWidthMm);
        if (plateL > 0 && plateW > 0) return sheets * plateL * plateW;
        /* 板材模式但连板尺寸都不知道 → 不给面积（宁可不产出，也不拿单板宽冒充总长）*/
        return 0;
    }

    /* ② 条带模式：已排总长 × 材料宽 */
    const stripW = num(result.stripWidth);
    const wid = num(materialWidthMm) || num(result.plateW) || num(fallbackPlate?.widthMm);
    if (stripW > 0 && wid > 0) return stripW * wid;
    return 0;
}
