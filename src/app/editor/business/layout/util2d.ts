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
): { ok: boolean; util?: number; reason?: string; avgFallback?: boolean } {
    const consume = num(consumeAreaMm2);
    const actual = actualAreaMm2(rows);
    const avgRaw = avgUtilOf(rows);
    if (!(actual > 0)) return { ok: false, reason: "该类别净用量为 0（尺寸缺宽或数量为 0），算不出利用率" };
    if (!(consume > 0)) return { ok: false, reason: "排版消耗面积为 0，算不出利用率" };

    /*
     * ★ 原利用率取不到时**按 1（不加权）**，不因此丢掉整类结果（2026-11-11 修）。
     *
     * 为什么：二维的行来自**核对表**（AI 识别的行），利用率列常常是空的；
     *   而一维的行来自用料表，那列有值 —— 这正是"一维有结果、二维没结果"的直接原因。
     * 源码里"空利用率当 1"是已有的兜底口径（board.js:52 `util > 0 ? util : 1`），
     *   所以这里延续同一个兜底：不加权时公式退化为「需求面积 ÷ 消耗面积」，
     *   仍是有意义的面积利用率，不是编出来的数。
     */
    const avgFallback = !(avgRaw > 0);
    const avg = avgFallback ? 1 : avgRaw;

    const util = (actual * avg) / consume;
    if (!(util > 0)) return { ok: false, reason: "算不出有效利用率" };
    /* ⚠ 故意不设上限：排版比估算更省时 >100% 是正常结果（源码 :193-196 用户口径）*/
    return { ok: true, util, ...(avgFallback ? { avgFallback } : {}) };
}

/** 单张板的元数据子集（字段同名于 NestingPlateMeta，避免依赖整个类型）*/
export type PlateLike = {
    index?: number;
    name?: string;
    /** 该板已排长度（mm，画布可视口径）*/
    usedMm?: number;
    /** 官方 Nest Length（mm，板内零件沿 X 的最大占用）*/
    nestLengthMm?: number;
    /** 该板利用率（**百分数**，零件面积 ÷ 板面积）*/
    utilization?: number;
    /** 填充密度（**百分数**，零件面积 ÷ 已用区域）*/
    fillDensity?: number;
    /** 该板面积（mm²；不规则皮 = 轮廓真实面积）*/
    sheetAreaMm2?: number;
    /** 该板零件面积（mm²）*/
    partAreaMm2?: number;
    /** 是否官方最后一张*/
    isLast?: boolean;
};

export type ConsumeSource = {
    mode?: "strip" | "sheets";
    /** 逐板元数据（有它才能按"最后一张只算已用部分"算）*/
    plates?: readonly PlateLike[];
    /** 画几个板框（plates 缺失时的兜底张数）*/
    costproSheets?: number;
    sheets?: number;
    /** 条带总长；⚠ 板材模式下它是单板宽，不能当总长用 */
    stripWidth?: number;
    costproPlateL?: number;
    costproPlateW?: number;
    plateL?: number;
    plateW?: number;
};

/** 多边形面积（mm²，鞋带公式；容器轮廓用）*/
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

/**
 * 排版**实际消耗的面积**（mm²）—— 二维"排版用量"。
 *
 * ══════════ 用户 2026-11-11 定稿口径（原话整理）══════════
 *   全部按**面积**算（不按张数），且**最后一张只算已用部分**：
 *
 *   · 固定板材：
 *       排满的板 = 板长 × 板宽（如 2.44×1.22 = 2.9768 ㎡）
 *                  「不管它实际利用率多少，排满就按排满算」
 *       最后一张 = 已排长度 × 板宽
 *   · 不规则（牛皮 / 容器）：
 *       排满的容器 = 整个容器面积
 *       最后一张   = 该张百分比 × 整个容器面积
 *   · 人造革 / 辅布 / 布类（条带）：
 *       已排长度 × 板材宽
 *
 *   这就是"两个利用率"的落点：**满板用整面积、末张用百分比折**，
 *   不能把每张都按整板面积算（那会把最后一张的空余也算成消耗，利用率被低估）。
 *
 * @param plateW    板材宽（мм；板材/条带模式的分母，也作兜底）
 * @param plateL    板材长（mm）
 * @param containerAreas 容器轮廓面积数组（不规则模式；有它才走容器口径）
 */
export function layoutUsedAreaOf(
    result: ConsumeSource | null | undefined,
    opts: { plateL?: number; plateW?: number; containerAreas?: readonly number[] },
): number {
    if (!result) return 0;
    const plateL = num(result.costproPlateL) || num(result.plateL) || num(opts.plateL);
    const plateW = num(result.costproPlateW) || num(result.plateW) || num(opts.plateW);
    const containers = opts.containerAreas ?? [];
    const irregular = containers.length > 0;

    /* ① 有逐板数据 → 按"满板整面积 + 末张已用部分"累加 */
    const plates = result.plates ?? [];
    if (plates.length) {
        let sum = 0;
        for (let i = 0; i < plates.length; i += 1) {
            const p = plates[i];
            /* 末张判据：元数据标了 isLast 就用它，否则用"最后一元素" */
            const isLast = p.isLast === true || i === plates.length - 1;

            if (!isLast) {
                /* 满板：整块面积（不规则优先用它自己的轮廓面积）*/
                const full =
                    num(p.sheetAreaMm2) ||
                    (irregular ? num(containers[i]) : 0) ||
                    (plateL > 0 && plateW > 0 ? plateL * plateW : 0);
                sum += full;
                continue;
            }

            /* 末张：只算已用部分 */
            if (irregular) {
                /* 不规则：该张百分比 × 整个容器面积 */
                const area = num(p.sheetAreaMm2) || num(containers[i]);
                const pct = num(p.utilization); /* 百分数 */
                if (area > 0 && pct > 0) { sum += (pct / 100) * area; continue; }
                /* 没有百分比 → 退"已排长度×宽"，再退整块（不猜空值）*/
                if (num(p.usedMm) > 0 && plateW > 0) { sum += num(p.usedMm) * plateW; continue; }
                sum += area;
                continue;
            }

            /* 板材 / 条带末张：已排长度 × 板宽 */
            const usedLen = num(p.usedMm) || num(p.nestLengthMm);
            if (usedLen > 0 && plateW > 0) { sum += usedLen * plateW; continue; }
            /* 没有已排长度 → 退该张面积，再退整板 */
            sum += num(p.sheetAreaMm2) || (plateL > 0 && plateW > 0 ? plateL * plateW : 0);
        }
        return sum;
    }

    /* ② 没有逐板数据 → 只能按条带口径（已排总长 × 材料宽）*/
    const stripW = num(result.stripWidth);
    const wid = plateW;
    if (stripW > 0 && wid > 0) return stripW * wid;

    /* ③ 最后兜底：张数 × 板面积（唯一没有逐板信息的场景）*/
    const sheets = num(result.sheets) || num(result.costproSheets);
    if (sheets > 0 && plateL > 0 && plateW > 0) return sheets * plateL * plateW;
    return 0;
}
