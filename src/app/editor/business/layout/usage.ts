/**
 * 排版 · 用量折算（**唯一实现**，照源项目 WoodPage.jsx:234-525）
 *
 * ══════════ 源项目原话（L240-241）══════════
 *   「这是**唯一**的卷材/板材折算实现：groupUsage 的类别分支只在文案上更具体，
 *     算出来的数必须与这里一致（两处不一致 = 迟早有一个入口给出不同的数）」
 *   → 所以三口径收在这一个纯函数里，UI 只许调它，不许另算。
 *
 * ══════════ 三条口径（用户口径 2026-10-17/18 定稿）══════════
 *   ① 头层牛皮（SF）：逐张相加
 *        满皮张   = 皮面积(m²) × 10.76 ÷ [825 ÷ (版本数 × 10)]
 *        余料张   = 同上，但分母再 ÷ (填充密度 ÷ 100)
 *        ⚠ "哪张打折"看 isLast（官方位次最后一张；拿不到官方编号时 = 入参最后一张）
 *        ⚠ 数据不齐（没导轮廓 / 张数对不上 / 版本数拿不到）→ **落回口径③，不猜**
 *   ② 人造革 / 布类 / 辅布（米）：排版长度本身就是用量，**宽幅不参与**
 *        卷材模式：stripUsedMm（后端 strip_width 原值）
 *        板材模式：(张数−1) × 板长 + 末张实排（末张余料不计入，与利用率口径一致）
 *        ÷1000 只是毫米换米（源项目特别强调不是除宽幅）
 *   ③ 其余（环保板材/封板/海绵/乳胶/记忆棉，张）：
 *        (张数−1) 整张 + 末张实排 ÷ 板长
 *   三条最后都 ÷ 生产套数（sets，默认 1）。
 *
 * ══════════ 常数出处 ══════════
 *   10.76 = m² → SF（平方英尺）换算
 *   825、10 = 牛皮标准当量公式的固定常数（WoodPage.jsx:447 原话「825、10 = 固定常数」）
 *   STRIP_LENGTH_CATEGORIES = ['人造革','布类','辅布']（WoodPage.jsx:117 逐字）
 */
import type { NestingMode, NestingPlateMeta } from "./types";

/** 按"排版长度（米）"计量的类别（与排版方式无关，用户口径 2026-10-18）*/
export const STRIP_LENGTH_CATEGORIES = ["人造革", "布类", "辅布"];

/** 牛皮当量固定常数（WoodPage.jsx:447）*/
const HIDE_BASE = 825;
const HIDE_VERSION_SCALE = 10;
/** m² → SF（平方英尺）*/
const M2_TO_SF = 10.76;

export type UsageInput = {
    /** 物料类别（决定走哪条口径）*/
    category: string;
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
    /** 逐板元数据（含 usedMm / fillDensity / isLast；来自 normalizeOutcome 的 costproPlates）*/
    plates: NestingPlateMeta[];
    /**
     * 牛皮专用：每张皮的**轮廓真实面积**（m²，鞋带公式，不是外接框）。
     * 顺序必须与 plates 一一对应（用户 2026-10-17 确认）。缺 → 落回口径③。
     */
    containersAreaM2?: number[];
    /**
     * 牛皮专用：版本数（备注括号如 (95) 的平均，usageRidIndex.js:104）。
     * 由调用方解析备注传入；拿不到传 0 → 落回口径③（源项目「不猜」规则）。
     */
    hideVersion?: number;
    /** 生产套数（默认 1 = 不折算）*/
    sets?: number;
};

export type UsageResult = {
    /** 排版用量（口径③=张；②=米；①=SF）。0 = 数据不足算不出 */
    value: number;
    /** 走的哪条口径 + 关键数字（诊断行，照源项目 formula 字段的做法）*/
    formula: string;
};

/** 通用口径③（= 源项目 actualUsageOf，WoodPage.jsx:242-268）*/
function genericUsage(input: UsageInput): UsageResult | null {
    if (input.mode === "strip") {
        /* 卷材：排版长度本身就是用量（米）；宽幅不参与 */
        const used = Number(input.stripUsedMm) || 0;
        if (!(used > 0)) return null;
        return {
            value: used / 1000,
            formula: `卷材排版长度 ${Math.round(used)} mm → ${(used / 1000).toFixed(3)} 米（÷1000 是毫米换米，不是宽幅；宽幅不参与）`,
        };
    }
    /* 固定板材：(n−1) 整张 + 末张实排 ÷ 板长 */
    const L = Number(input.plateL) || 0;
    if (!(L > 0)) return null;
    const n = Number(input.sheets) || input.plates.length || 0;
    if (n <= 0) return null;
    const last = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
    return {
        value: n - 1 + last / L,
        formula: `${n} 张 = 前 ${Math.max(0, n - 1)} 张整张 + 末张实排 ${Math.round(last)} mm ÷ 板长 ${Math.round(L)} mm`,
    };
}

/** 排版用量（三口径唯一入口）*/
export function layoutUsageOf(input: UsageInput): UsageResult {
    const n = Number(input.sets) > 0 ? Number(input.sets) : 1;

    /* ── 口径①：头层牛皮（只在板材模式；WoodPage.jsx:438 同款条件）── */
    if (input.category === "头层牛皮" && input.mode === "sheets") {
        const plates = input.plates;
        const areas = input.containersAreaM2;
        const version = Number(input.hideVersion) || 0;
        /* 数据不齐 → 落回③（张数对不上 / 没导轮廓 / 版本数拿不到；源项目「不猜」规则）*/
        if (plates.length && areas && areas.length === plates.length && version > 0) {
            const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
            let sum = 0;
            let ok = true;
            const flags: boolean[] = [];
            plates.forEach((p, i) => {
                const areaM2 = Number(areas[i]) || 0;
                if (!(areaM2 > 0)) {
                    ok = false;
                    return;
                }
                /* isLast 兜底：源项目对旧数据用"入参最后一张"（WoodPage.jsx:469）*/
                const last = typeof p.isLast === "boolean" ? p.isLast : i === plates.length - 1;
                const fill = Number(p.fillDensity) || 0;
                const denom = last && fill > 0 ? full / (fill / 100) : full;
                sum += (areaM2 * M2_TO_SF) / denom;
                flags[i] = last && fill > 0;
            });
            if (ok && sum > 0) {
                return {
                    value: sum / n,
                    formula:
                        `牛皮逐张：版本数 ${version}｜满皮当量 ${full.toFixed(4)}｜` +
                        plates
                            .map(
                                (p, i) =>
                                    `#${i + 1} ${(Number(areas[i]) || 0).toFixed(3)}m²` +
                                    `${flags[i] ? `×密度${Number(p.fillDensity).toFixed(1)}%（官方最后一张）` : "（满皮）"}`,
                            )
                            .join(" "),
                };
            }
        }
        /* 不齐 → 继续往下落回通用口径（不猜、不报错，与源项目一致）*/
    }

    /* ── 口径②：人造革/布类/辅布 → 排版长度（米），与排版方式无关 ── */
    if (STRIP_LENGTH_CATEGORIES.includes(input.category)) {
        let usedMm = 0;
        let how = "";
        if (input.mode === "strip") {
            usedMm = Number(input.stripUsedMm) || 0;
            how = "卷材排版长度";
        } else {
            const L = Number(input.plateL) || 0;
            const sheetN = Number(input.sheets) || input.plates.length || 0;
            if (L > 0 && sheetN > 0) {
                /* 总长 = (张数−1)×板长 + 末张实排（末张余料不计入，与利用率口径一致）*/
                const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
                usedMm = (sheetN - 1) * L + lastUsed;
                how = `固定板材 ${sheetN} 张 × 板长 ${Math.round(L)} mm（末张实排 ${Math.round(lastUsed)} mm）`;
            }
        }
        if (usedMm > 0) {
            return {
                value: usedMm / 1000 / n,
                formula: `${input.category} 排版长度 ${Math.round(usedMm)} mm → ${(usedMm / 1000).toFixed(3)} 米（${how}；÷1000 是毫米换米，不是宽幅；宽幅不参与）`,
            };
        }
        /* 明细缺失 → 落回通用口径（源项目 L493：不猜）*/
    }

    /* ── 口径③：通用（= actualUsageOf）── */
    const u = genericUsage(input);
    if (!u || !(u.value > 0)) return { value: 0, formula: "" };
    /* 通用口径③本身按"套"算的话要 ÷ 套数；
       源项目对③也统一 ÷ n（WoodPage.jsx:524 `u.value / n`）*/
    return { value: u.value / n, formula: `${u.formula}｜÷ 套数 ${n}` };
}
