/**
 * layout/materialRules.ts —— 材料规则层（**照后端引擎逐条搬运**）
 *
 * 权威来源：`CostPro-Backend-V2/dist-engine/engine.cjs`
 *   · `remarkDefaults` 表（@6901）—— 各类别的备注默认参数
 *   · `computePlaceholders`（@135621）—— 系数换算
 *   · `materials[]`（71 个类别）—— 每类的 netUsage / actualUsage 公式
 *   · `COL_MAP`（@66451）—— 列字母 ↔ 字段
 *
 * ══════════ 为什么必须有这一层 ══════════
 *   用户 2026-11-11：「净用量到实际用量不是单纯的加个利用率就能算出来的」。
 *   实际用量 = 净用量 ÷ **系数** ÷ 利用率，系数按材料不同、且**从备注括号里解析**：
 *     板材  boardCoeff   = (v1||1220)×(v2||2440)/1e6   一张板面积 ㎡
 *     海绵  spongeDivisor= 2000×(v1||1500)/1e6         一块海绵面积 ㎡
 *     牛皮  leatherCoeff = 825/((v1||95)×10)           标准当量
 *     革布  fabricCoeff  = (v1||1.4)−0.01              门幅系数
 *     木方  woodLengthDiv= (v1||2000)/10               原料长度 dm
 *   少了这一层，"利用率反推"必然算错 —— 这正是先前一维/二维都对不上的原因之一。
 *
 * ══════════ 单位（关键，别混）══════════
 *   netUsage 是**面积/长度/件数**；actualUsage 是**采购单位**：
 *     板材 → 张 ｜ 海绵 → 件 ｜ 牛皮 → SF(平方英尺) ｜ 革布 → 米 ｜ 木方 → 条
 *   反推利用率时，分子（实际用量）与分母（排版用量，见 layout/usage.ts）必须同单位。
 */
import { COL } from "../reviewRows";

/* ══════════ ★ GB-16 P3 料种注册表（唯一一处）══════════
 *
 * 以前三处各写一套：materialKindOf（正则）、REMARK_DEFAULTS（备注默认值）、isNestable2D（白名单），
 * 不在正则里的类别一律算 generic → 「超纤皮」这类新料被当成五金**悄悄跳过**。
 * 现在一张表写明每个料种：认哪些类别、怎么排、备注默认规格、默认旋转；
 * 不在表里的类别 = **unknown**（未识别料种）：单独成桶、标红、由用户在排版卡上指定一次（D10）。
 *
 * 类别清单照后端 material-rules.json `materials[].category`（2026-11-26 读 PC 上
 *   CostPro-Backend-V2/src/engine/config/material-rules.json，共 83 类）：
 *   板材/海绵/牛皮/革布/木方五类之外的全部是「已知、不排样」（五金、辅料、工费、包装…）。
 */

export type MaterialKind = "board" | "sponge" | "leather" | "fabric" | "wood" | "generic" | "unknown";

/**
 * 排法（容器形态）：
 *   sheet = 定尺板（板材 1220×2440、海绵 2000×1500）
 *   roll  = 卷材（革布按门幅排成一条，用量 = 长度）
 *   hide  = 皮张（不规则容器，只有皮料桶用导入的皮张轮廓）
 *   1d    = 一维（木方按长度切）
 *   none  = 不排（五金/辅料/工费…）
 */
export type NestMethod = "sheet" | "roll" | "hide" | "1d" | "none";

type MaterialEntry = {
    kind: MaterialKind;
    /** 界面名 */
    label: string;
    method: NestMethod;
    /** 认哪些类别（类别列原文包含其中之一即命中，与旧正则同口径）*/
    match: readonly string[];
    /** 备注括号里没写数字时的默认 v1/v2（engine.cjs remarkDefaults，照抄）*/
    remarkDefaults?: { v1?: number; v2?: number };
    /** 默认旋转（按桶参数的料种默认值；用户可按桶改）*/
    rotations?: "free" | "quarter" | "half" | "none";
};

const ENTRIES: readonly MaterialEntry[] = [
    /* 板材：定尺板 90° 转（板有长宽方向，常规开料只转 90°）*/
    { kind: "board", label: "板材", method: "sheet", match: ["板材", "封板", "夹板"], remarkDefaults: { v1: 1220, v2: 2440 }, rotations: "quarter" },
    /* 海绵：2000×v1 的块 */
    { kind: "sponge", label: "海绵", method: "sheet", match: ["海绵", "乳胶", "记忆棉"], remarkDefaults: { v1: 1500 }, rotations: "quarter" },
    /* 牛皮：皮张（不规则），自由旋转 —— 正反件也靠旋转控制（用户 2026-11-26）*/
    { kind: "leather", label: "牛皮", method: "hide", match: ["头层牛皮"], remarkDefaults: { v1: 95 }, rotations: "free" },
    /* 革布：卷材按门幅（v1 米）排，0/180°（顺毛/纹路）*/
    { kind: "fabric", label: "革布", method: "roll", match: ["人造革", "布类", "辅布"], remarkDefaults: { v1: 1.4 }, rotations: "half" },
    { kind: "wood", label: "木方", method: "1d", match: ["木方"], remarkDefaults: { v1: 2000 } },
];

/** 已知、不排样的类别（后端 materials[] 里除上面五类外的全部）*/
const GENERIC_CATEGORIES: ReadonlySet<string> = new Set([
    "记号笔", "车缝线", "商标", "车缝辅料", "拉链头", "耗材", "钉架枪钉", "打底枪钉", "扪工枪钉", "胶水",
    "弹簧", "弹簧配料", "打底辅料", "盖钉条", "底布", "螺丝", "脚", "功能件", "连接扣", "棉袋", "编织袋",
    "气泡袋", "无尘袋", "内袋", "平口箱", "搭口箱", "一页箱", "天地箱", "纸板", "护板", "护角", "包装辅料",
    "车工丝棉", "车工纺布", "车工酷布", "扪工丝棉", "开弯料", "开直料", "钉架", "开绵", "贴绵", "裁真皮",
    "裁辅料", "裁工", "车工", "车辅料", "扪工", "包装", "充包", "分摊费用", "固定费用", "护条", "利润",
    "卷绵", "卷棉", "填充绵", "棉毡", "床网", "包装纸", "丝绵", "丝棉", "裁剪", "车缝", "锁边", "床垫打底", "打底",
    "扣布", "围边", "充包棉", "费用", "运输费", "报价系统", "车工海绵", "剪绵", "车内袋",
    /* 前端历史上按五金跳过、用户数据里见过的写法 */
    "打孔枪钉", "拉手", "五金", "五金件",
    /* 真实核对表（KS1075/1076/1077/1271 每张都有）：外购白胚、人工工序 —— 不是料，不排样 */
    "白胚", "其他人工",
]);

/** 不排样类别里带备注默认值的（照 engine.cjs 全局 remarkDefaults；只影响物料描述，不影响排法）*/
const GENERIC_REMARK_DEFAULTS: Record<string, { v1?: number; v2?: number }> = {
    卷棉: { v1: 2.16 }, 卷绵: { v1: 2.16 }, 包装纸: { v1: 2.16 }, 丝棉: { v1: 2.16 }, 丝绵: { v1: 2.16 },
};

/** 夹板的备注默认值照引擎指向「封板」（1920×920），不自己改 —— 类别级例外 */
const CATEGORY_REMARK_DEFAULTS: Record<string, { v1?: number; v2?: number }> = {
    封板: { v1: 1920, v2: 920 },
    夹板: { v1: 1920, v2: 920 },
    人造革: { v1: 1.4 },
    布类: { v1: 1.42 },
    辅布: { v1: 1.55 },
};

const entryOfKind = (kind: MaterialKind): MaterialEntry | undefined => ENTRIES.find((e) => e.kind === kind);

/** 用户能给「未识别料种」指定的料种（D10）*/
export const ASSIGNABLE_KINDS: ReadonlyArray<{ kind: MaterialKind; label: string }> = [
    ...ENTRIES.map((e) => ({ kind: e.kind, label: e.label })),
    { kind: "generic", label: "不排样（五金/辅料）" },
];

export function materialLabelOf(kind: MaterialKind): string {
    if (kind === "generic") return "不排样";
    if (kind === "unknown") return "未识别料种";
    return entryOfKind(kind)?.label ?? kind;
}

/** 料种 → 排法 */
export function nestMethodOf(kind: MaterialKind): NestMethod {
    return entryOfKind(kind)?.method ?? "none";
}

/** 料种默认旋转（没有 = 交给全局默认）*/
export function defaultRotationOf(kind: MaterialKind): MaterialEntry["rotations"] {
    return entryOfKind(kind)?.rotations;
}

/**
 * 类别 → 料种（**注册表口径**，不含用户指定）。
 * 物料描述与桶键只用这个口径 —— 用户给未识别料种指定料种后，桶身份不变（行勾选、结果键都不漂）。
 */
export function materialKindOf(category: string): MaterialKind {
    const c = String(category ?? "").trim();
    if (!c) return "unknown";
    for (const e of ENTRIES) if (e.match.some((m) => (m === "木方" ? c === m : c.includes(m)))) return e.kind;
    return GENERIC_CATEGORIES.has(c) ? "generic" : "unknown";
}

/**
 * ★ GB-16 P3 实际排法用的料种 = 注册表口径；未识别的看用户指定（D10，存在排版卡 business.layout.materialKinds）。
 *   只有 unknown 才认用户指定：已知料种不许被改口径（否则同一类别在不同卡上算法不同）。
 */
export function resolveKindOf(category: string, assigned?: Readonly<Record<string, MaterialKind>>): MaterialKind {
    const base = materialKindOf(category);
    if (base !== "unknown") return base;
    const pick = assigned?.[String(category ?? "").trim() || "未分类"];
    return pick && pick !== "unknown" ? pick : "unknown";
}

const num = (v: unknown): number => {
    const n = parseFloat(String(v ?? ""));
    return Number.isFinite(n) ? n : 0;
};

/** 括号内容（源项目 extractParenthesisContent：取最外层括号里的文本）*/
export function parenthesisContent(remark: string): string {
    const s = String(remark ?? "");
    const m = s.match(/[（(]([^（）()]*)[）)]/);
    return m ? m[1] : "";
}

/** 一个类别（按料种）的备注默认值：类别级例外 → 料种级 → 不排样类别的 → 无 */
function remarkDefaultsOf(category: string, kind: MaterialKind): { v1?: number; v2?: number } {
    const c = String(category ?? "").trim();
    return CATEGORY_REMARK_DEFAULTS[c] ?? entryOfKind(kind)?.remarkDefaults ?? GENERIC_REMARK_DEFAULTS[c] ?? {};
}

/**
 * 备注参数解析（源项目 parseRemarkParams：括号里的数字依次为 v1、v2，缺则取默认）。
 * ⚠ 系数就是从这里来的 —— 备注写 `(1920*920)` 和写 `(1220*2440)` 算出的用量完全不同。
 *
 * @param kind ★ GB-16 P3 默认值按哪个料种取（缺省 = 注册表口径）。
 *   给未识别料种指定了料种后，默认值跟着指定的料种走（不然「超纤皮」指定成牛皮后版数是 0）。
 * @returns fromDefault —— v1/v2 有没有用到默认值（界面要说「规格用了默认 95 版（备注里没写）」）
 */
export function parseRemarkParams(
    remark: string,
    category: string,
    kind: MaterialKind = materialKindOf(category),
): { v1: number; v2: number; text: string; fromDefault: boolean } {
    const text = parenthesisContent(remark);
    const nums = text.match(/\d+(\.\d+)?/g) ?? [];
    const d = remarkDefaultsOf(category, kind);
    const v1 = nums.length > 0 ? parseFloat(nums[0] ?? "") : 0;
    const v2 = nums.length > 1 ? parseFloat(nums[1] ?? "") : 0;
    const fromDefault = (!v1 && !!d.v1) || (!v2 && !!d.v2);
    return { v1: v1 || d.v1 || 0, v2: v2 || d.v2 || 0, text, fromDefault };
}

/*
 * ★ 2026-11-24：**删掉了 placeholdersOf（系数表）**。
 *
 * 它算的是 boardCoeff / spongeDivisor / leatherCoeff / fabricCoeff / woodLengthDiv ——
 * 那五个系数的唯一 owner 是后端引擎（computePlaceholders，material-rules.json 配送）。
 * 它原来只被已删除的 netUsageOf / actualUsageOf 使用；现在前端不再算用量，它就没有调用方了。
 * 留着就是"能跑但没用"的多余结构 —— 本项目原则：多余就删。
 */

/** 二维排样**能排**的料种（排法是定尺板 / 卷材 / 皮张）—— 由注册表的 method 决定，不另写白名单 */
export function isNestable2D(kind: MaterialKind): boolean {
    const m = nestMethodOf(kind);
    return m === "sheet" || m === "roll" || m === "hide";
}

/**
 * ★ GB-16 P3 一个桶的**规格**（排版参数的料种默认值从这里来；与物料描述同源，同桶必然相同）。
 *   sheet → 板/块的长宽 mm；roll → 门幅 mm；hide → 版数；1d → 原料长 mm。
 *   fromDefault = 备注里没写、用了默认值（界面标注，不静默）。
 */
export type BucketSpec =
    | { method: "sheet"; widthMm: number; lengthMm: number; fromDefault: boolean }
    | { method: "roll"; widthMm: number; fromDefault: boolean }
    | { method: "hide"; version: number; fromDefault: boolean }
    | { method: "1d"; stockMm: number; fromDefault: boolean }
    | { method: "none" };

export function bucketSpecOf(kind: MaterialKind, ph: { v1: number; v2: number; fromDefault: boolean }): BucketSpec {
    const method = nestMethodOf(kind);
    const fromDefault = ph.fromDefault;
    if (method === "sheet") {
        /* 板材 = v1×v2（备注写 1220*2440）；海绵 = 2000×v1（与物料描述 `2000*v1*厚` 同口径）*/
        return kind === "sponge"
            ? { method, widthMm: ph.v1, lengthMm: 2000, fromDefault }
            : { method, widthMm: Math.min(ph.v1, ph.v2), lengthMm: Math.max(ph.v1, ph.v2), fromDefault };
    }
    if (method === "roll") return { method, widthMm: Math.round(ph.v1 * 1000), fromDefault }; // 门幅 v1 米
    if (method === "hide") return { method, version: ph.v1, fromDefault };
    if (method === "1d") return { method, stockMm: ph.v1, fromDefault };
    return { method: "none" };
}

/** 规格说明一句话（桶条 / 参数区显示）*/
export function bucketSpecText(spec: BucketSpec): string {
    const tail = "fromDefault" in spec && spec.fromDefault ? "（备注里没写，用了默认值）" : "";
    if (spec.method === "sheet") return `规格 ${spec.lengthMm}×${spec.widthMm}${tail}`;
    if (spec.method === "roll") return `门幅 ${spec.widthMm}mm${tail}`;
    if (spec.method === "hide") return `${spec.version} 版${tail}`;
    if (spec.method === "1d") return `原料长 ${spec.stockMm}mm${tail}`;
    return "";
}

/**
 * 物料描述（源项目 descriptionRule，消费处 @140803）。
 *
 *   board  → `${v1}*${v2}*${名称里的数字(厚度)}`     ← 板材类（环保板材/封板/夹板）
 *   sponge → `2000*${v1}*${厚度×10}`
 *   wood   → `${v1}*${宽×10}*${厚×10}`
 *   其余   → 备注原文里解析出的描述（remark / remarkRaw）
 *
 * 用户 2026-11-11 定：**分桶键 = 类别 + 名称 + 物料描述**（描述就是这里产出的东西）。
 */
/**
 * 尺寸拆段 —— **仅供物料描述用**（取宽/厚，不参与任何用量计算）。
 *
 * ⚠ 2026-11-24：这里曾经有一个功能相同的 splitSize 也服务 netUsageOf。
 *   netUsageOf 已删除（净用量改由后端引擎算，见 layout/client.fetchUsageLedger 与 layout/usageLedger.ts），
 *   但 materialDescOf 仍然需要「按 * × / 拆段取第 2、3 段」来拼物料描述。
 *   保留一份最小实现；**它不解析「空」段** —— 描述只认外形尺寸，挖空不该影响物料身份。
 */
function splitSize(size: string): string[] {
    return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}

export function materialDescOf(
    kind: MaterialKind,
    row: readonly string[],
    ph: { v1: number; v2: number; text: string },
): string {
    const seg = splitSize(String(row[COL.size] ?? ""));
    const widCm = num(seg[1]);
    const thickCm = num(seg[2]);
    if (kind === "board") {
        /*
         * 厚度取自名称 —— 口径**照后端 parser.extractNumberFromName**（parser.js:91-104），
         * 两段顺序一个字都不许改：
         *   ① 先找「数字 + mm/毫米/厘」，**取最后一个**
         *      （板厚通常写在名称末尾，如 `E0中纤板-9MM`；「厘」后面不能跟「米」，
         *        否则 `1.2厘米` 会被当成 1.2 毫米）
         *   ② 名称里没有厚度单位，才退回「第一个数字」（旧行为，保持兼容）
         *
         * ⚠ 我原来只实现了 ②，于是 `E1夹板-4MM双像` 取到的是 **E1 的「1」**而不是 4
         *   → 物料描述变成 `2400*1220*1`（用户实测指出）。
         *   厚度进桶键，所以这个错会让"同一种料"被分到不同桶、描述也显示错。
         */
        const nameStr = String(row[COL.name] ?? "");
        const withUnit = [...nameStr.matchAll(/(\d+(?:\.\d+)?)\s*(?:mm|毫米|厘(?!米))/gi)];
        /*
         * 数值口径与后端**完全一致**：取不到就是 0（不是空串）。
         *   原来前端无数字时返回 ""，被下面的 filter 抹掉 → 描述只剩两段
         *   `2400*1220`，而后端算出 0 → 两边对不上、桶键也会跟后端/别处不一致。
         */
        const thick = withUnit.length
            ? parseFloat(withUnit[withUnit.length - 1][1] ?? "0") || 0
            : parseFloat(nameStr.match(/\d+(\.\d+)?/)?.[0] ?? "") || 0;
        return [ph.v1, ph.v2, thick].filter((x) => String(x ?? "") !== "").join("*");
    }
    if (kind === "sponge") return `2000*${ph.v1}*${thickCm * 10}`;
    if (kind === "wood") return `${ph.v1}*${widthOrZero(widCm) * 10}*${thickCm * 10}`;
    /*
     * ★ GB-16 P3 兜底不再分桶：备注没写括号时以前描述是空串，而版数/门幅悄悄用了默认值 →
     *   同一种皮分成「…|95」「…|」两个桶。现在描述也取兜底后的 v1（与用量用的同一个值）。
     */
    const text = String(ph.text ?? "").trim();
    return text || (ph.v1 > 0 ? String(ph.v1) : "");
}

function widthOrZero(w: number): number {
    return Number.isFinite(w) ? w : 0;
}

/**
 * 分桶键（用户 2026-11-11 定稿）：**类别 + 名称 + 物料描述**。
 *
 * 为什么不是只用类别：同一类别下不同名称/不同物料描述的料是**不同的桶**，
 * 混在一起排会把不同规格的零件当成同一种料，排出来的张数和利用率都不对。
 */
export function bucketKeyOf(category: string, name: string, desc: string): string {
    return [category, name, desc].map((x) => String(x ?? "").trim()).join("|");
}
