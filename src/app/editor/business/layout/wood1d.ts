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
 *   我们画布上只有**用料表 12 列**（核算表不进画布），所以按同一件事换个取处：
 *
 *     核算表 COL.LENGTH_CM(9)      ← 用料表「尺寸」**第 1 段**（cm）
 *     核算表 COL.QUANTITY(13)      ← 用料表「数量」列(4)
 *     核算表 WIDTH/THICKNESS_CM    ← 用料表「尺寸」**第 2/3 段**（cm，×10 → mm）
 *     核算表 COL.DESCRIPTION(16)   ← **算出来的**，不是某一列：
 *                                    源码 woodGroupKey(remark, sizePart)
 *                                    = `${备注里的原料长 mm}*${宽 mm}*${厚 mm}`
 *
 *   ⚠ 关键：真实用料表的「名称」列是 **树种 + 毛料标称**（如「落叶松2×4」），
 *     **不是**物料描述，而且它和尺寸的净料尺寸**并不相等**（2×4 vs 1.7×3.7，差加工余量）。
 *     早先版本误把「名称」当描述去解析，导致真实表每行都判「截面缺失」、一维算不出任何东西。
 *     现在严格按源码口径：截面取**尺寸**后两段，原料长取**备注**括号内数字。
 *
 *   ⚠ 分隔符必须认三种：`*`、**全角 `×`**（真实表用的就是这个）、`/`。
 *
 *   ⚠ 截面缺失（尺寸只写了一段）仍然**不兜底**，原样留 0 由 sectionMissing 提示，
 *     与源码 layout.js:78-84 同一个理由：兜底会把"描述格式不对"静默掩盖。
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
const SHEET_NAME = COL.name;              // 1  名称（只做显示：落叶松3.7×3.7）
const SHEET_SIZE = COL.size;              // 3  尺寸（长×宽×厚，cm）
const SHEET_QTY = COL.qty;                // 4  数量
const SHEET_REMARK = COL.remark;          // 7  备注 ← **原料长度在这里**，如「（2000）」
const SHEET_UTIL = COL.utilization;       // 8  利用率 ← 反推利用率的原料（原利用率）

/**
 * 尺寸串拆段（照源码 parser.js:28-37 parseSingleSize）。
 *
 * ★ 必须认三种分隔：`*`、**全角 `×`**、`/`。
 *   真实用料表用的是全角 ×（"150.5×3.7×3.7"）；只按半角 * 拆会**一段都拆不开**，
 *   于是长/宽/厚全归 0 —— 这就是「一维排版算不出任何东西」的根因之一。
 */
function splitSize(size: string): string[] {
    return safeString(size).replace(/\s/g, "").split(/[*×/]/);
}

/**
 * 备注里的原料长度（mm）—— 等价替换源码 parser.js:124-135 `parseRemarkParams(remark, '木方').v1`。
 *
 * 真实写法：「（2000）」→ 取括号内第一个数字 = 2000mm（= 200cm）。
 * 括号为空 / 没有数字 → 兜底 2000mm（源码 config `remarkDefaults.木方.v1`）。
 */
function remarkStockMm(remark: string): number {
    const raw = safeString(remark);
    const m = raw.match(/[（(]([^）)]*)[）)]/);
    const content = m ? m[1] : raw;
    const nums = content.match(/\d+(?:\.\d+)?/g);
    const v1 = nums && nums.length ? parseFloat(nums[0]) : 0;
    return v1 > 0 ? v1 : DEFAULT_STOCK_CM * 10;
}

/** 木方零件（单套件数）—— 装箱用（同长度合并）*/
export type WoodPart = { lenCm: number; qty: number };

/**
 * 一条用料表行 —— 算用量用（**不合并**）。
 *
 * ★ 为什么装箱用 parts（按长度合并）、算用量却要逐行留着：
 *   反推利用率的分子是「Σ实际用量 × 原利用率平均」，其中
 *     · Σ实际用量 要把每行各自的利用率折进去（净 ÷ 该行利用率）
 *     · 平均利用率只算「数量>0 且利用率>0」的行（源码 materialUsage.js:137）
 *   合并成"长度→件数"就把行级利用率抹平了，平均也就算错。
 */
export type WoodLine = { lenCm: number; qty: number; /** 用料表第 8 列原利用率（0 = 没填）*/ util: number };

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
    /** 逐行明细（算用量用，不合并）*/
    lines: WoodLine[];
};

/**
 * 从用料表 12 列取木方零件，按「原料规格」分组。
 * ★ GB-16 P3：入参必须**只含一维的行**（layout/bucketing 分好的木方桶，已按排除/勾选裁过）。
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
        lines: WoodLine[];
        maxLenCm: number;
    }>();

    for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;
        /*
         * ★ GB-16 P3：**不再在这里按类别筛木方** —— 哪些行走一维由分桶唯一决定
         *   （layout/bucketing：注册表的 1d 料种 + 用户给未识别料种的指定），调用方只传一维的行。
         */

        const seg = splitSize(safeString(row[SHEET_SIZE]));
        const lenCm = num(seg[0]);                     // 零件长度 = 尺寸第 1 段（cm）
        const qty = num(row[SHEET_QTY]);
        if (!(lenCm > 0) || !(qty > 0)) continue;      // 挖空行/空行不参与

        /*
         * 截面：取「尺寸」第 2/3 段（cm）× 10 → mm（源码 parseSingleSize 的 width/thickness）。
         *
         * ★ 不能用「名称」里的数字：真实数据里名称是「落叶松2×4」而尺寸是「150.5×1.7×3.7」——
         *   名称是**毛料标称**（含加工余量），尺寸才是**净料实际**，两者差约 0.3cm。
         *   源码 woodGroupKey 用的也是 sizePart（尺寸拆出来），不是名称。
         */
        const widthMm = num(seg[1]) * 10;
        const heightMm = num(seg[2]) * 10;

        /* 原料长度：「备注」括号内数字（mm），如「（2000）」→ 2000mm = 200cm */
        const stockMm = remarkStockMm(safeString(row[SHEET_REMARK]));

        /*
         * 组键 = 源码 woodGroupKey(remark, sizePart) 的产物 `${原料长mm}*${宽mm}*${厚mm}`。
         * 核算表里那列「物料描述」就是它 —— 这里算出同一个键，
         * 一维排版结果才能与源码同口径（不是另起一套分组）。
         */
        const key = `${stockMm}*${widthMm}*${heightMm}`;
        const desc = key;

        if (!map.has(key)) {
            map.set(key, {
                key, desc,
                /* 显示名用原始「名称」（落叶松3.7×3.7），用户认这个 */
                name: safeString(row[SHEET_NAME]),
                lenRaw: stockMm,
                widthMm, heightMm,
                /* 截面缺失（尺寸只写了一段）→ 界面提示，不静默兜底 */
                sectionMissing: !(widthMm > 0) || !(heightMm > 0),
                partsMap: new Map(),
                lines: [],
                maxLenCm: 0,
            });
        }
        const g = map.get(key)!;
        g.partsMap.set(lenCm, (g.partsMap.get(lenCm) || 0) + qty);
        /* 逐行留一份（带该行原利用率）—— 反推利用率要用，合并进 parts 就抹平了 */
        g.lines.push({ lenCm, qty, util: num(row[SHEET_UTIL]) });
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
            lines: g.lines,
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
    /** 原料根数（sets 套排下来的总根数）*/
    stockCount: number;
    /**
     * ★ 反推利用率（可 >1）—— 写回用料表第 8 列的那个数。
     *   = (Σ实际用量 × 平均原利用率) ÷ 单套排版用量（源码 WoodPage.jsx:814）。
     *   ⚠ 不是装箱密度！排版只回答"用掉几根料"，利用率是拿用量回表反推的。
     */
    utilization: number;
    /** 装箱密度 = 已排长度(含刀口) ÷ 总原料长度（画布显示用，不写回）*/
    fillRate: number;
    /** 单套实际用量（条）= Σ 各行(净 ÷ 该行原利用率)，源码 bomQty 同量 */
    actualQtyPerSet: number;
    /** 平均原利用率（数量>0 且利用率>0 的行的算术平均），源码 avgUtil 同量 */
    avgUtil: number;
    /** 单套排版用量（条）= 总根数 ÷ 套数 */
    layoutQtyPerSet: number;
    /** 逐根的切割方案 */
    stocks: WoodStock[];
    /** 本组零件总长度（cm，含刀口）*/
    usedLengthCm: number;
    /** 超长件计数（零件比原料长）*/
    oversizeCount: number;
};

/**
 * 反算利用率：让「净用量 ÷ 利用率」正好等于排版用量。
 *   实际用量 = 净用量 ÷ 利用率   →   利用率 = 净用量 ÷ 排版用量
 *
 * 对应源码 materialUsage.js:201 solveUtilization，逐行等价（用户 2026-11-11 确认这是正解）：
 *   ★ 故意不设上限 —— 排版用量比净用量还小时，利用率 >100% 是正常结果（源码 2026-10-17 用户口径），
 *     拦了反而写不回。只拦两种算不出：净用量 ≤ 0、排版用量 ≤ 0。
 *
 * @param netQty    单套净用量（用料表那些行算出来的，见下）
 * @param targetQty 单套排版用量（排版结果给的：总根数 ÷ 套数）
 */
export function solveUtilization(netQty: number, targetQty: number): { ok: boolean; util?: number; reason?: string } {
    const net = num(netQty);
    const target = num(targetQty);
    if (!(net > 0)) return { ok: false, reason: "该规格净用量为 0，算不出利用率" };
    if (!(target > 0)) return { ok: false, reason: "排版用量必须大于 0" };
    const util = net / target;
    if (!(util > 0)) return { ok: false, reason: "算不出有效利用率" };
    return { ok: true, util };
}

/**
 * 单套**净用量**（木方口径，条）= Σ(零件长cm × 单套件数) ÷ 原料长cm。
 *
 * 对应 material-rules.json 木方 netUsage `=J{row}*N{row}/@woodLengthDiv`
 *   （J=长度cm、N=数量、@woodLengthDiv=原料长mm÷10=原料长cm，见 calculator.js:64）。
 *
 * ⚠ 它是**中间量**，不是反推利用率的分子（我上一版搞错了）。分子是「Σ实际用量 × 平均原利用率」，
 *   见 woodActualQtyPerSet。只有当该组每行利用率都相同时，两者才数值巧合相等。
 */
export function woodNetQtyPerSet(lines: readonly WoodLine[], stockCm: number): number {
    if (!(stockCm > 0)) return 0;
    return lines.reduce((s, l) => s + num(l.lenCm) * num(l.qty), 0) / stockCm;
}

/**
 * 单套**实际用量**（条）= Σ 各行(净用量 ÷ 该行原利用率)。
 *
 * 对应源码 materialUsage.js:132 `entry.bomQty += num(row[COL.ACTUAL_USAGE])`
 *   —— 那边直接读核算表的「实际用量」列；我们没有核算表，按定义式从用料表算：
 *   实际用量 = 净用量 ÷ 利用率（引擎同一条公式，见 rules actualUsage `=T{row}/U{row}`）。
 *
 * 该行没填利用率（≤0）→ 按 1 处理：引擎对空利用率的兜底口径就是"空/0 当 1"
 *   （board.js:52 `util > 0 ? util : 1`），不兜底会除零算出 Infinity 污染合计。
 */
export function woodActualQtyPerSet(lines: readonly WoodLine[], stockCm: number): number {
    if (!(stockCm > 0)) return 0;
    return lines.reduce((s, l) => {
        const net = (num(l.lenCm) * num(l.qty)) / stockCm;
        return s + net / (num(l.util) > 0 ? num(l.util) : 1);
    }, 0);
}

/**
 * **逐行还原的实际用量**（2026-11-14 新增）= Σ(每行实际用量 × 该行自己的利用率)。
 *
 * 为什么：`woodActualQtyPerSet` 已经把每行 ÷ 过自己的 U，
 * 而"反解 U′"要的是**不含 U 的量**，所以每行乘回自己的 U：
 *     U′ = Σ(实际用量_i × U_i) ÷ 排版用量
 * 代回后 Σ实际用量 精确等于排版用量。
 *
 * ⚠ 与旧写法 `woodActualQtyPerSet × 平均利用率` 的区别：
 *   只有"该组每行 U 全部相同"时两者才等价；不同时旧写法满足不了上面的等式。
 * ⚠ U 空/≤0 按 1（与 woodActualQtyPerSet 的兜底一致）。
 */
export function woodActualWeightedQtyPerSet(lines: readonly WoodLine[], stockCm: number): number {
    if (!(stockCm > 0)) return 0;
    return lines.reduce((s, l) => {
        const net = (num(l.lenCm) * num(l.qty)) / stockCm;
        const u = num(l.util) > 0 ? num(l.util) : 1;
        return s + (net / u) * u; // = net；写成这个形状是为了让"还原"的意图显式可见
    }, 0);
}

/**
 * **平均原利用率**：该组【数量>0 且利用率>0】各行利用率的算术平均。
 *
 * 逐字对应源码 materialUsage.js:134-137 + :166：
 *   `if (q > 0 && u > 0) { utilSum += u; utilCount += 1 }` … `avgUtil: utilSum / utilCount`
 * 注释里写明这是用户 2026-10-11 定稿的口径："来源于已经进入过 BOM 预览的用料表按键汇总
 * 所有行平均值，而且数量不能为 0 的" —— 即**直接读用料表第 8 列**，我们同源。
 *
 * ⚠ 是算术平均，不是按用量加权 —— 别"顺手优化"成加权，那会偏离源码行为。
 */
export function woodAvgUtil(lines: readonly WoodLine[]): number {
    let sum = 0;
    let n = 0;
    for (const l of lines) {
        const q = num(l.qty);
        const u = num(l.util);
        if (q > 0 && u > 0) { sum += u; n += 1; }
    }
    return n > 0 ? sum / n : 0;
}

/**
 * 跑一维排版：按套数装箱算根数，并**反推利用率**。
 *
 * ★ 反推公式（源码 WoodPage.jsx:814，注释 L811 明确"不再用 netQty"）：
 *     利用率 = ( Σ实际用量 × 平均原利用率 ) ÷ 排版用量
 *   排版只回答"这活用掉几根料"；利用率是拿用量回去和用料表那些行比出来的。
 */
export function layoutWood(
    groups: readonly WoodGroup[],
    sets: number,
    kerfMm: number = DEFAULT_KERF_MM,
): WoodGroupResult[] {
    const kerfCm = num(kerfMm) / 10;                 // mm → cm（源码同口径）
    const nSets = num(sets) > 0 ? num(sets) : 1;
    const out: WoodGroupResult[] = [];
    for (const g of groups) {
        const { stocks, oversizeCount } = packGroup(g.parts, nSets, g.stockCm, kerfCm);
        const totalStockCm = stocks.length * g.stockCm;
        const usedLengthCm = stocks.reduce((n, s) => n + s.used, 0);
        /* 单套排版用量：总根数 ÷ 套数（整根不能拆给每套，取平均，源码 usageDiff.js:11-14 同口径）*/
        const layoutQtyPerSet = stocks.length / nSets;
        /*
         * ★★ 2026-11-14 改成「逐行还原」（用户确认；与二维 util2d.ts 同一口径）。
         *
         * 目标：反解出的利用率 U′ 代回「实际用量 = 净用量 ÷ U′」后，
         *   Σ实际用量 必须**正好等于**排版用量。
         * 解方程得：U′ = Σ(实际用量_i × U_i) ÷ 排版用量
         *
         * 旧写法是 `actualQtyPerSet * 平均利用率`（照抄源项目 WoodPage.jsx:814）——
         *   只有"该组每行利用率完全相同"时才等价；不同时满足不了目标等式
         *   （实测：净[100,100] U[0.5,1.0] 排版250 → 旧 0.90 代回 222.2≠250，新 0.80 代回 250 ✅）。
         * 这里是 woodActualWeightedQtyPerSet（逐行乘自己的 U 再求和），
         * 与 woodActualQtyPerSet 的关系：只有各行 U 相同时两者才差一个常数因子。
         */
        const actualQtyPerSet = woodActualQtyPerSet(g.lines, g.stockCm);
        const weightedQtyPerSet = woodActualWeightedQtyPerSet(g.lines, g.stockCm);
        const avgUtil = woodAvgUtil(g.lines);
        const solved = solveUtilization(weightedQtyPerSet, layoutQtyPerSet);
        out.push({
            key: g.key,
            desc: g.desc,
            name: g.name,
            stockCm: g.stockCm,
            stockCount: stocks.length,
            utilization: solved.ok ? solved.util! : 0,
            fillRate: totalStockCm > 0 ? usedLengthCm / totalStockCm : 0,
            actualQtyPerSet,
            avgUtil,
            layoutQtyPerSet,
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

/* ══════════════════════════════════════════════════════════════════════
 * 一维排版方案 → 画布数据（单位统一 mm，因为画布坐标就是 mm）
 * ──────────────────────────────────────────────────────────────────────
 * 对应源码 layout.js:329-359 `buildOneDPlan`，字段逐个对齐：
 *   { kerfMm, sets, sectionMissingCount,
 *     groups: [{ key, name, wMm, hMm, stockMm, count, utilization,
 *                stocks: [{ cuts: [{ lenMm, name }], wasteMm }] }] }
 *
 * ★ 为什么画布数据要单独一份（不直接把 cm 结构丢给画布）：
 *   画布是世界坐标（mm），算法内部是 cm；在边界处转一次、只转一次，
 *   画布侧不再做任何单位换算 —— 少一处换算 = 少一处算错的机会。
 *
 * ★ cuts 的 name 用「长度(cm)」当身份（照源码注释 L326-328）：
 *   一维的"零件"就是一段长度，同长度的件在 packGroup 里本来就合并计数，
 *   画布按它取色 → 同一零件跨料条同色。
 * ══════════════════════════════════════════════════════════════════════ */
export type OneDCut = { lenMm: number; /** 身份 = 长度(cm) 字符串，画布按它取色 */ name: string };
export type OneDStock = { cuts: OneDCut[]; wasteMm: number };
export type OneDGroup = {
    key: string;
    name: string;
    /** 截面宽/高（mm）*/
    wMm: number;
    hMm: number;
    /** 原料长度（mm）*/
    stockMm: number;
    /** 根数 */
    count: number;
    /** 利用率 0~1 */
    utilization: number;
    stocks: OneDStock[];
};
export type OneDPlan = {
    kerfMm: number;
    sets: number;
    /** 描述解析不出截面的组数（画布汇总提示用；漏传会让提示永远不显示）*/
    sectionMissingCount: number;
    /**
     * 异常明细（截面缺失 / 原料长兜底），界面逐条显示。
     * 源码只传了 sectionMissingCount（一个数）；我们要在卡片里列出**哪一条**有问题，
     * 所以把 prepareWoodLayout 的 issues 原样带出来 —— 明细仍然只有一个来源。
     */
    issues: { key: string; reason: string }[];
    groups: OneDGroup[];
};

/** cm → mm，保留 2 位（照源码 cm2mm）*/
function cm2mm(cm: number): number {
    return Math.round(num(cm) * 10 * 100) / 100;
}

/**
 * 一维排版 → 画布方案。
 *
 * @param rows   用料表 12 列
 * @param opts.sets 生产套数；不传 / <=0 → 用拐点建议值（源码同口径）
 */
export function buildOneDPlan(
    rows: readonly string[][],
    opts: { kerfMm?: number; sets?: number | null } = {},
): OneDPlan {
    const kerfMm = num(opts.kerfMm) > 0 ? num(opts.kerfMm) : DEFAULT_KERF_MM;
    const prepared = prepareWoodLayout(rows, kerfMm);
    const useSets = num(opts.sets) > 0 ? num(opts.sets) : prepared.autoSets;
    if (!prepared.groups.length) {
        return { kerfMm, sets: useSets, sectionMissingCount: 0, issues: prepared.issues, groups: [] };
    }
    const res = layoutWood(prepared.groups, useSets, kerfMm);
    const byKey = new Map(prepared.groups.map((g) => [g.key, g]));
    return {
        kerfMm,
        sets: useSets,
        sectionMissingCount: prepared.groups.filter((g) => g.sectionMissing).length,
        issues: prepared.issues,
        groups: res.map((r) => {
            const g = byKey.get(r.key);
            return {
                key: r.key,
                name: g?.name || r.name || r.key,
                wMm: num(g?.widthMm),
                hMm: num(g?.heightMm),
                stockMm: cm2mm(r.stockCm),
                count: r.stockCount,
                utilization: Number(r.utilization) || 0,
                stocks: r.stocks.map((s) => ({
                    cuts: s.cuts.map((lenCm) => ({ lenMm: cm2mm(lenCm), name: String(num(lenCm)) })),
                    /* free 是剩余可用长度（cm），×10 → 余料 mm */
                    wasteMm: cm2mm(s.free),
                })),
            };
        }),
    };
}
