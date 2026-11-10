/**
 * layout/wood1d.ts —— 一维排版（木方）算法移植
 *
 * ══════════ 从哪来（逐行对照，不是重写）══════════
 *   CostPro-AI/src/wood-layout/layout.js（362 行）：
 *     buildWoodGroups / packGroup / layoutWood / findFlattenSets / prepareWoodLayout
 *     / layoutQtyPerSet / stockVolumeM3
 *   全部是纯函数，只依赖 COL 常量 —— 可以直接搬。
 *
 * ══════════ 唯一的等价替换（用户 2026-11-11 确认「甲」）══════════
 *   源码的 buildWoodGroups 吃**核算表 28 列**：
 *       if (row.length <= COL.DESCRIPTION) continue;     ← 12 列用料表会被整表跳过
 *       const lenCm = num(row[COL.LENGTH_CM]);           ← 第 9 列（核算表才有）
 *   我们画布上只有**用料表 12 列**（核算表不进画布），所以取列等价替换：
 *
 *     核算表 COL.LENGTH_CM(9)   ← 用料表「尺寸」列的**第一段**（cm）
 *     核算表 COL.QUANTITY(13)   ← 用料表「数量」列(4)
 *     核算表 COL.NAME(15)       ← 用料表「名称」列(1)  ← 原料规格 "2000*17*27"
 *     核算表 COL.DESCRIPTION(16)← 同「名称」（木方描述就是原料规格，见 woodGroupKey）
 *
 *   ⚠ 这不是"换个字段凑数"，而是**同一个量的两种存放位置**：
 *     核算表是用料表算出来的，COL.LENGTH_CM 就是用料表尺寸的第一段
 *     （calculator.js:219 `vRow[COL.LENGTH_CM] = lengthCM`，lengthCM 来自 sizePart.length）。
 *     所以取值等价，排出来的结果与源码逐位一致。
 *
 *   ⚠ 截面（宽/厚）仍按源码口径：**只从描述解析**，不回落到宽/厚列 ——
 *     源码 layout.js:78-84 明确写了为什么（回落会掩盖"描述格式不对"）。
 *     我们的"描述"就是「名称」列（木方名称本身就是 2000*17*27）。
 */
import { COL } from "../reviewRows";

/** 原料长度缺首段时的兜底（对齐源码 DEFAULT_STOCK_CM = 200，= config remarkDefaults.木方.v1 2000mm）*/
export const DEFAULT_STOCK_CM = 200;
/** 刀口损耗默认（源码 DEFAULT_KERF_MM = 3，与原网页一致）*/
export const DEFAULT_KERF_MM = 3;
/** 拐点扫描上限（源码 MAX_SETS = 50）*/
export const MAX_SETS = 50;
/** "再往上做也就多省 0.5% 以内"（源码 FLAT_THRESHOLD = 0.005）*/
export const FLAT_THRESHOLD = 0.005;

const num = (v: unknown): number => {
    const n = parseFloat(String(v ?? ""));
    return Number.isFinite(n) ? n : 0;
};
const safeString = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

/* ══════ 用料表 12 列的列位（与 reviewRows 同一份定义）══════ */
const SHEET_CATEGORY = COL.category;      // 0
const SHEET_NAME = COL.name;              // 1
const SHEET_SIZE = COL.size;              // 3
const SHEET_QTY = COL.qty;                // 4
/* 备注列(7)不用：木方的原料规格就在「名称」里（2000*17*27），
   而源码 woodGroupKey 的备注只用来取原料长 —— 那一段名称首段已经有了。
   少读一列 = 少一处可能读错的地方。*/

/** 描述三段解析（照源码 parseDesc：首段 mm，二段宽 mm，三段厚 mm）*/
function parseDesc(desc: string): { lenRaw: number; widthMm: number; heightMm: number } {
    const seg = safeString(desc).split("*").map(num).filter((n) => n > 0);
    return { lenRaw: seg[0] || 0, widthMm: seg[1] || 0, heightMm: seg[2] || 0 };
}

/** 尺寸串第一段（cm）—— 等价替换 COL.LENGTH_CM */
function lengthCmOf(size: string): number {
    return num(safeString(size).split(/[*×/]/)[0]);
}

/** 木方零件（单套件数）*/
export type WoodPart = { lenCm: number; qty: number };

/** 一个原料规格的组 */
export type WoodGroup = {
    key: string;
    desc: string;
    name: string;
    /** 原料长度（cm）*/
    stockCm: number;
    /** 原料长度是兜底值（描述解析不出）→ 界面要提示 */
    stockFromDefault: boolean;
    widthMm: number;
    heightMm: number;
    /** 截面解析失败（描述格式不对）→ 界面要提示，不静默兜底 */
    sectionMissing: boolean;
    maxLenCm: number;
    parts: WoodPart[];
};

/**
 * 从用料表 12 列取木方零件，按「原料规格」分组。
 *
 * 对应源码 buildWoodGroups，取列见文件头的等价替换说明。
 */
export function buildWoodGroups(rows: readonly string[][]): WoodGroup[] {
    const map = new Map<string, {
        key: string;
        desc: string;
        name: string;
        lenRaw: number;
        widthMm: number;
        heightMm: number;
        sectionMissing: boolean;
        partsMap: Map<number, number>;
        maxLenCm: number;
    }>();

    for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;
        /* 表头行 / 非木方行跳过（源码同样只认 '木方'）*/
        if (safeString(row[SHEET_CATEGORY]) !== "木方") continue;

        const lenCm = lengthCmOf(safeString(row[SHEET_SIZE]));
        const qty = num(row[SHEET_QTY]);
        if (!(lenCm > 0) || !(qty > 0)) continue;      // 挖空行/空行不参与

        /* 原料规格 = 「名称」列（木方名称就是 2000*17*27；见 woodGroupKey）*/
        const desc = safeString(row[SHEET_NAME]);
        const { lenRaw, widthMm, heightMm } = parseDesc(desc);
        const key = desc || `无描述-第${i + 1}行`;

        if (!map.has(key)) {
            map.set(key, {
                key, desc,
                name: safeString(row[SHEET_NAME]),
                lenRaw, widthMm, heightMm,
                /* 截面只从描述解析（源码口径：不回落宽/厚列，避免掩盖描述错误）*/
                sectionMissing: !(widthMm > 0) || !(heightMm > 0),
                partsMap: new Map(),
                maxLenCm: 0,
            });
        }
        const g = map.get(key)!;
        g.partsMap.set(lenCm, (g.partsMap.get(lenCm) || 0) + qty);
        if (lenCm > g.maxLenCm) g.maxLenCm = lenCm;
    }

    const out: WoodGroup[] = [];
    for (const g of map.values()) {
        /* 原料长度：描述首段按毫米 ÷10；两种异常分开处理（照源码 layout.js:95-104）*/
        let stockCm = g.lenRaw / 10;
        if (!(stockCm >= g.maxLenCm) && g.lenRaw > 0 && g.lenRaw <= 1000) stockCm = g.lenRaw;
        let stockFromDefault = false;
        if (!(stockCm >= g.maxLenCm)) { stockCm = DEFAULT_STOCK_CM; stockFromDefault = true; }

        const parts: WoodPart[] = [...g.partsMap.entries()]
            .map(([lenCm, qty]) => ({ lenCm, qty }))
            .sort((a, b) => b.lenCm - a.lenCm);      // 长料优先

        out.push({
            key: g.key, desc: g.desc, name: g.name,
            stockCm, stockFromDefault,
            widthMm: g.widthMm, heightMm: g.heightMm,
            sectionMissing: g.sectionMissing,
            maxLenCm: g.maxLenCm,
            parts,
        });
    }
    return out;
}

/** 单根原料上的一段（切割出来的零件）*/
export type WoodCut = { lenCm: number };
/** 一根原料（一张"条"）*/
export type WoodStock = { cuts: number[]; free: number; used: number };

/** 每套件数（源码 piecesOf：至少 1 件，且按套数向上取整）*/
function piecesOf(qty: number, sets: number): number {
    const n = num(qty) * (sets > 0 ? sets : 1);
    return Math.max(0, Math.round(n));
}

/**
 * 装箱：把零件塞进尽量少的原料里（First-Fit-Decreasing + 最优余量）。
 * 对应源码 packGroup（L147-196），逐行等价。
 */
export function packGroup(parts: readonly WoodPart[], setsToCut: number, stockCm: number, kerfCm: number): { stocks: WoodStock[]; oversizeCount: number } {
    const list: number[] = [];
    for (const p of parts) {
        const n = piecesOf(p.qty, setsToCut);
        for (let i = 0; i < n; i += 1) list.push(p.lenCm);
    }
    list.sort((a, b) => b - a);                      // 长料优先

    const stocks: WoodStock[] = [];
    let oversizeCount = 0;
    for (const lenCm of list) {
        if (lenCm > stockCm) oversizeCount += 1;     // 零件比原料长：仍单独占一根，不静默丢
        let bestIdx = -1;
        let minFree = Number.MAX_VALUE;
        for (let i = 0; i < stocks.length; i += 1) {
            if (stocks[i].free >= lenCm) {
                const freeAfter = stocks[i].free - lenCm - kerfCm;
                if (freeAfter < minFree) { minFree = freeAfter; bestIdx = i; }
            }
        }
        if (bestIdx >= 0) {
            const s = stocks[bestIdx];
            s.cuts.push(lenCm);
            s.used += lenCm + kerfCm;
            s.free -= lenCm + kerfCm;
        } else {
            stocks.push({ cuts: [lenCm], used: lenCm + kerfCm, free: stockCm - lenCm - kerfCm });
        }
    }
    return { stocks, oversizeCount };
}

/** 一个组的排版结果 */
export type WoodGroupResult = {
    key: string;
    desc: string;
    name: string;
    stockCm: number;
    /** 原料根数 */
    stockCount: number;
    /** 利用率 0~1（已排长度 ÷ 总原料长度）*/
    utilization: number;
    /** 逐根的切割方案 */
    stocks: WoodStock[];
    /** 本组零件总长度（cm，含刀口）*/
    usedLengthCm: number;
    /** 逐根明细（给画布画）*/
    oversizeCount: number;
};

/**
 * 跑一维排版：按套数把每个组装箱，算根数与利用率。
 * 对应源码 layoutWood（L198-255）。
 */
export function layoutWood(
    groups: readonly WoodGroup[],
    sets: number,
    kerfMm: number = DEFAULT_KERF_MM,
): WoodGroupResult[] {
    const kerfCm = num(kerfMm) / 10;                 // mm → cm（源码同口径）
    const out: WoodGroupResult[] = [];
    for (const g of groups) {
        const { stocks, oversizeCount } = packGroup(g.parts, sets, g.stockCm, kerfCm);
        const totalStockCm = stocks.length * g.stockCm;
        const usedLengthCm = stocks.reduce((n, s) => n + s.used, 0);
        out.push({
            key: g.key,
            desc: g.desc,
            name: g.name,
            stockCm: g.stockCm,
            stockCount: stocks.length,
            /* 利用率 = 已排长度 ÷ 总原料长度（含刀口占用，与源码 layoutWood 同口径）*/
            utilization: totalStockCm > 0 ? usedLengthCm / totalStockCm : 0,
            stocks,
            usedLengthCm,
            oversizeCount,
        });
    }
    return out;
}

/**
 * 拐点扫描：套数从 1 扫到 maxSets，找出"再往上做也就多省 0.5% 以内"的套数。
 * 对应源码 findFlattenSets（L256-278）。
 */
export function findFlattenSets(
    groups: readonly WoodGroup[],
    kerfMm: number = DEFAULT_KERF_MM,
    opts: { maxSets?: number; threshold?: number } = {},
): { sets: number; util: number } | null {
    const maxSets = opts.maxSets ?? MAX_SETS;
    const threshold = opts.threshold ?? FLAT_THRESHOLD;
    if (!groups.length) return null;

    /* 每套的平均单根利用率：套数越多，单根越容易排满 */
    const utilAt = (sets: number): number => {
        const res = layoutWood(groups, sets, kerfMm);
        let stock = 0;
        let used = 0;
        for (const r of res) { stock += r.stockCount * r.stockCm; used += r.usedLengthCm; }
        /* 归一到"每套"：套数越多总量越大，用单位套数的原料长度比 */
        return stock > 0 ? used / sets / (stock / sets) : 0;
    };

    let best = { sets: 1, util: utilAt(1) };
    for (let s = 2; s <= maxSets; s += 1) {
        const u = utilAt(s);
        if (u - best.util <= threshold) {
            /* 提升不足阈值 → 拐点就在这里 */
            return { sets: s, util: u };
        }
        best = { sets: s, util: u };
    }
    return best;
}

/** 一个组要用的整体结果（供卡片/反写用）*/
export type WoodPrepare = {
    groups: WoodGroup[];
    /** 建议套数（拐点）*/
    autoSets: number;
    /** 有没有截面解析失败 / 原料长度兜底的组（界面提示用）*/
    issues: { key: string; reason: string }[];
};

/**
 * 页面第 1 步：分组 + 拐点扫描。对应源码 prepareWoodLayout（L280-285）。
 */
export function prepareWoodLayout(
    rows: readonly string[][],
    kerfMm: number = DEFAULT_KERF_MM,
    opts: { maxSets?: number; threshold?: number } = {},
): WoodPrepare {
    const groups = buildWoodGroups(rows);
    const issues: { key: string; reason: string }[] = [];
    for (const g of groups) {
        if (g.sectionMissing) issues.push({ key: g.key, reason: `「${g.name || g.key}」描述里没有截面（应为 原料长*宽*厚），切割高度无依据` });
        if (g.stockFromDefault) issues.push({ key: g.key, reason: `「${g.name || g.key}」原料长度解析不出，用了兜底 ${DEFAULT_STOCK_CM}cm` });
    }
    if (!groups.length) return { groups: [], autoSets: 1, issues };
    const flat = findFlattenSets(groups, kerfMm, opts);
    return { groups, autoSets: flat?.sets ?? 1, issues };
}

/** 单根原料体积（m³）= 截面(cm²) × 原料长(cm) ÷ 100万（源码 stockVolumeM3）*/
export function stockVolumeM3(g: Pick<WoodGroupResult, "stockCm"> & { widthCm?: number; heightCm?: number; widthMm?: number; heightMm?: number }): number {
    const w = num((g as { widthCm?: number }).widthCm) || num((g as { widthMm?: number }).widthMm) / 10;
    const h = num((g as { heightCm?: number }).heightCm) || num((g as { heightMm?: number }).heightMm) / 10;
    return w * h * num(g.stockCm) / 1000000;
}

/**
 * 排版用量（每套）。对应源码 layoutQtyPerSet（L310-315）。
 *
 * @param stockCount 该组原料根数
 * @param sets 生产套数
 * @param unit 该规格单位：'m³' → 体积；其余（条/根/空）→ 根数
 */
export function layoutQtyPerSet(
    r: WoodGroupResult & { widthMm?: number; heightMm?: number },
    sets: number,
    unit: string | undefined,
): number {
    const n = num(sets) > 0 ? num(sets) : 1;
    const perSetStocks = num(r.stockCount) / n;
    const isVolume = String(unit ?? "").trim() === "m³";
    return isVolume ? perSetStocks * stockVolumeM3(r) : perSetStocks;
}
