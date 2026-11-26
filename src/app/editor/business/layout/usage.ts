/**
 * 排版 · 用量折算（**唯一实现**，照源项目 WoodPage.jsx:234-525）
 *
 * ══════════ 源项目原话（L240-241）══════════
 *   「这是**唯一**的卷材/板材折算实现：groupUsage 的类别分支只在文案上更具体，
 *     算出来的数必须与这里一致（两处不一致 = 迟早有一个入口给出不同的数）」
 *   → 所以三口径收在这一个纯函数里，UI 只许调它，不许另算。
 *
 * ══════════ 三条口径（用户口径 2026-10-17/18 定稿）══════════
 *   口径由**物料种类**（materialRules.materialKindOf，与分子 actualUsageOf 同一把尺子）决定，
 *   所以分子分母的采购单位按构造就一致：
 *   ① 头层牛皮（SF）：只算**排了件的皮**，逐张相加
 *        满皮张   = 整张皮真实面积(m²，sheetAreaMm2) × 10.76 ÷ [825 ÷ (版本数 × 10)]
 *        没排满   = 零件面积(m²，partAreaMm2) × 10.76 ÷ [825 ÷ (版本数 × 10)] ÷ (填充密度 ÷ 100)
 *        ★ 2026-11-24 用户定稿：没排满 = NestFab **实际出板顺序**的最后一张；只排一张也算最后一张。
 *          "哪张是最后一张"只认 metrics.lastSheetOf（与标题同一个判据），判不出就报原因。
 *   ② 人造革 / 布类 / 辅布（米）：排版长度本身就是用量，**宽幅不参与**
 *        卷材模式：stripUsedMm（后端 strip_width 原值）
 *        板材模式：(张数−1) × 板长 + 末张实排（末张余料不计入，与利用率口径一致）
 *        ÷1000 只是毫米换米（源项目特别强调不是除宽幅）
 *   ③ 板材 / 海绵（张）：板材模式下 (张数−1) 整张 + 末张实排 ÷ 板长
 *   三条最后都 ÷ 生产套数（sets，默认 1）。
 *
 * ══════════ 算不出就明说（2026-11-24 用户定稿，删掉"落回口径③"）══════════
 *   修前：牛皮缺轮廓 / 革布缺长度时**悄悄落回口径③**，算出"张"或"米"，
 *   分子却是 SF —— KS1315 实测反推出 31.35（SF ÷ 张），再被变换卡当非法值静默丢掉。
 *   现在：每条口径缺什么就返回 `{ ok:false, reason }`，由变换卡原样显示，**绝不换算法**。
 *
 * ══════════ 常数出处 ══════════
 *   10.76 = m² → SF（平方英尺）换算
 *   825、10 = 牛皮标准当量公式的固定常数（WoodPage.jsx:447 原话「825、10 = 固定常数」）
 *   革布类别 = materialKindOf 的 fabric（人造革|布类|辅布，WoodPage.jsx:117 同一份清单）
 */
import type { NestingMode, NestingPlateMeta } from "./types";
import { materialKindOf, type MaterialKind } from "./materialRules";
import { lastSheetOf, plateHasParts, sheetNoOf } from "./metrics";

export { plateHasParts };

/** 牛皮当量固定常数（WoodPage.jsx:447）*/
const HIDE_BASE = 825;
const HIDE_VERSION_SCALE = 10;
/** m² → SF（平方英尺）*/
const M2_TO_SF = 10.76;

export type UsageInput = {
    /** 物料类别（显示用；没给 kind 时按注册表口径定料种）*/
    category: string;
    /**
     * ★ GB-16 P3 料种（决定走哪条口径）。未识别料种由用户在排版卡指定（D10）→ 调用方用
     *   materialRules.resolveKindOf 解析后传入；缺省 = 注册表口径 materialKindOf(category)。
     */
    kind?: MaterialKind;
    mode: NestingMode;
    /**
     * 条带已用长度（mm）= 后端 `strip_width` **原值**
     * （源项目 useSolver.ts:21 `usedLengthMm = solution.strip_width` 同口径）
     */
    stripUsedMm: number;
    /** 板长（mm）= 用户输入的 Sheet length */
    plateL: number;
    /** 用板张数（后端 sheets 口径）*/
    sheets: number;
    /** 逐板元数据（含 usedMm / fillDensity / partAreaMm2 / isLast / nestOrder；来自 normalizeOutcome 的 costproPlates）*/
    plates: NestingPlateMeta[];
    /**
     * 牛皮专用：版本数（备注括号如 (95) 的平均，usageRidIndex.js:104）。
     * 由调用方解析备注传入；拿不到传 0 → 明确报「算不出」（不猜、不换口径）。
     */
    hideVersion?: number;
    /** 生产套数（默认 1 = 不折算）*/
    sets?: number;
};

/** 排版用量的采购单位（与 materialRules 的 actualUsage 单位一一对应）*/
export type UsageUnit = "张" | "米" | "SF";

/**
 * 排版用量：要么带单位的数，要么明确的"算不出 + 原因"（2026-11-24，删掉静默落回）。
 *   formula = 走的哪条口径 + 关键数字（诊断行，照源项目 formula 字段的做法）
 */
export type UsageResult =
    | { ok: true; value: number; unit: UsageUnit; formula: string }
    | { ok: false; reason: string };

const fail = (reason: string): UsageResult => ({ ok: false, reason });

/** 板材模式的"(张数−1) 整张 + 末张实排"里要的两个数；拿不到返回原因 */
function sheetsSpan(input: UsageInput): { n: number; L: number; lastUsed: number } | string {
    const L = Number(input.plateL) || 0;
    if (!(L > 0)) return "结果里没有板长（costproPlateL），是旧结果，请重排";
    const n = Number(input.sheets) || input.plates.length || 0;
    if (!(n > 0)) return "结果里没有用板张数，请重排";
    const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
    return { n, L, lastUsed };
}

/** ① 头层牛皮：满皮按整张面积、没排满（最后一张）按 零件面积 ÷ 填充密度 → SF */
function hideUsage(input: UsageInput): UsageResult {
    if (input.mode !== "sheets") return fail("头层牛皮要按皮张（板材模式）排版才能算 SF 用量，这份结果是卷材模式");
    const version = Number(input.hideVersion) || 0;
    if (!(version > 0)) return fail("备注里拿不到牛皮版本数（如 (95)）");
    const used = input.plates.filter(plateHasParts);
    if (!used.length) return fail("结果里没有排了件的皮（缺逐张数据 costproPlates），请重排");
    const last = lastSheetOf(input.plates);
    if (!last.ok) return fail(last.reason);
    const lastPlate = input.plates[last.pos];
    const noArea = used.filter((p) => p !== lastPlate && !(Number(p.sheetAreaMm2) > 0));
    if (noArea.length) {
        return fail(`第 ${noArea.map((p) => sheetNoOf(p)).join("、")} 张皮缺真实面积（sheetAreaMm2），是旧结果，请重排`);
    }
    const lastFill = Number(lastPlate.fillDensity) || 0;
    const lastPartM2 = (Number(lastPlate.partAreaMm2) || 0) / 1e6;
    if (!(lastFill > 0) || !(lastPartM2 > 0)) {
        return fail(`最后一张（第 ${sheetNoOf(lastPlate)} 张）缺零件面积或填充密度，请重排`);
    }
    const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
    let sum = 0;
    /* 算式按显示编号（实际出板顺序）列出，与画布从左到右一致 */
    const parts = [...used].sort((a, b) => sheetNoOf(a) - sheetNoOf(b)).map((p) => {
        if (p === lastPlate) {
            sum += (lastPartM2 * M2_TO_SF) / full / (lastFill / 100);
            return `#${sheetNoOf(p)} 零件${lastPartM2.toFixed(3)}m²÷密度${lastFill.toFixed(1)}%（没排满·最后一张）`;
        }
        const areaM2 = Number(p.sheetAreaMm2) / 1e6;
        sum += (areaM2 * M2_TO_SF) / full;
        return `#${sheetNoOf(p)} 整张${areaM2.toFixed(3)}m²（满皮）`;
    });
    const skipped = input.plates.length - used.length;
    return {
        ok: true,
        value: sum,
        unit: "SF",
        formula:
            `牛皮逐张（满皮=整张面积，没排满=零件面积÷填充密度）：版本数 ${version}｜满皮当量 ${full.toFixed(4)}｜${parts.join(" ")}` +
            (skipped > 0 ? `｜另有 ${skipped} 张皮没排件，不计` : ""),
    };
}

/** ② 革布：排版长度 → 米 */
function stripLengthUsage(input: UsageInput): UsageResult {
    if (input.mode === "strip") {
        const usedMm = Number(input.stripUsedMm) || 0;
        if (!(usedMm > 0)) return fail("卷材结果里没有排版长度（strip_width），请重排");
        return {
            ok: true,
            value: usedMm / 1000,
            unit: "米",
            formula: `${input.category} 卷材排版长度 ${Math.round(usedMm)} mm → ${(usedMm / 1000).toFixed(3)} 米（÷1000 是毫米换米，不是宽幅；宽幅不参与）`,
        };
    }
    const span = sheetsSpan(input);
    if (typeof span === "string") return fail(span);
    const usedMm = (span.n - 1) * span.L + span.lastUsed;
    if (!(usedMm > 0)) return fail("板材模式结果里排版长度为 0，请重排");
    return {
        ok: true,
        value: usedMm / 1000,
        unit: "米",
        formula:
            `${input.category} 固定板材 ${span.n} 张 × 板长 ${Math.round(span.L)} mm（末张实排 ${Math.round(span.lastUsed)} mm）` +
            ` = ${Math.round(usedMm)} mm → ${(usedMm / 1000).toFixed(3)} 米（÷1000 是毫米换米，不是宽幅；宽幅不参与）`,
    };
}

/** ③ 板材 / 海绵：张（= 源项目 actualUsageOf，WoodPage.jsx:242-268）*/
function sheetCountUsage(input: UsageInput): UsageResult {
    if (input.mode === "strip") {
        return fail(`按卷材模式排的结果用量单位是米，和「${input.category}」的采购单位「张」对不上，不能反推；请按板材模式重排`);
    }
    const span = sheetsSpan(input);
    if (typeof span === "string") return fail(span);
    return {
        ok: true,
        value: span.n - 1 + span.lastUsed / span.L,
        unit: "张",
        formula: `${span.n} 张 = 前 ${Math.max(0, span.n - 1)} 张整张 + 末张实排 ${Math.round(span.lastUsed)} mm ÷ 板长 ${Math.round(span.L)} mm`,
    };
}

/** 排版用量（三口径唯一入口）*/
export function layoutUsageOf(input: UsageInput): UsageResult {
    const n = Number(input.sets) > 0 ? Number(input.sets) : 1;
    const kind = input.kind ?? materialKindOf(input.category);
    const u =
        kind === "leather"
            ? hideUsage(input)
            : kind === "fabric"
              ? stripLengthUsage(input)
              : kind === "board" || kind === "sponge"
                ? sheetCountUsage(input)
                : fail(`「${input.category}」不是二维排版物料，没有排版用量口径`);
    if (!u.ok) return u;
    if (!(u.value > 0)) return fail("排版用量算出来是 0，请检查结果");
    return { ...u, value: u.value / n, formula: `${u.formula}｜÷ 套数 ${n}` };
}
