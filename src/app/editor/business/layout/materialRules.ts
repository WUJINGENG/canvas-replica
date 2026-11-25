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

/* ══════════ 备注默认值 ══════════
 * engine.cjs 有两处来源，都要抄齐（只抄一处会算出 0）：
 *   ① 全局 `remarkDefaults`（@6901）—— 按 remarkDefaultsKey 查
 *   ② materials[] 里的**内联** `remarkDefaults`（如 海绵/乳胶/记忆棉 = v1:1500）
 *   夹板的 key 指向「封板」（1920/920），照引擎抄，不自己改。 */
const REMARK_DEFAULTS: Record<string, { v1?: number; v2?: number }> = {
    环保板材: { v1: 1220, v2: 2440 },
    封板: { v1: 1920, v2: 920 },
    夹板: { v1: 1920, v2: 920 },
    木方: { v1: 2000 },
    头层牛皮: { v1: 95 },
    人造革: { v1: 1.4 },
    布类: { v1: 1.42 },
    辅布: { v1: 1.55 },
    卷棉: { v1: 2.16 },
    包装纸: { v1: 2.16 },
    丝棉: { v1: 2.16 },
    /* ② 内联默认值（materials[] 块内，不是全局表）*/
    海绵: { v1: 1500 },
    乳胶: { v1: 1500 },
    记忆棉: { v1: 1500 },
};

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

/**
 * 备注参数解析（源项目 parseRemarkParams：括号里的数字依次为 v1、v2，缺则取类别默认）。
 * ⚠ 系数就是从这里来的 —— 备注写 `(1920*920)` 和写 `(1220*2440)` 算出的用量完全不同。
 */
export function parseRemarkParams(remark: string, category: string): { v1: number; v2: number; text: string } {
    const text = parenthesisContent(remark);
    const nums = text.match(/\d+(\.\d+)?/g) ?? [];
    const d = REMARK_DEFAULTS[String(category ?? "").trim()] ?? {};
    const v1 = nums.length > 0 ? parseFloat(nums[0] ?? "") : 0;
    const v2 = nums.length > 1 ? parseFloat(nums[1] ?? "") : 0;
    return { v1: v1 || d.v1 || 0, v2: v2 || d.v2 || 0, text };
}

/*
 * ★ 2026-11-24：**删掉了 placeholdersOf（系数表）**。
 *
 * 它算的是 boardCoeff / spongeDivisor / leatherCoeff / fabricCoeff / woodLengthDiv ——
 * 那五个系数的唯一 owner 是后端引擎（computePlaceholders，material-rules.json 配送）。
 * 它原来只被已删除的 netUsageOf / actualUsageOf 使用；现在前端不再算用量，它就没有调用方了。
 * 留着就是"能跑但没用"的多余结构 —— 本项目原则：多余就删。
 */

export type MaterialKind = "board" | "sponge" | "leather" | "fabric" | "wood" | "generic";

/** 类别 → 口径（源项目 materials[] 的 actualUsage 公式分组）*/
export function materialKindOf(category: string): MaterialKind {
    const c = String(category ?? "").trim();
    if (/板材|封板|夹板/.test(c)) return "board";
    if (/海绵|乳胶|记忆棉/.test(c)) return "sponge";
    if (/头层牛皮/.test(c)) return "leather";
    if (/人造革|布类|辅布/.test(c)) return "fabric";
    if (c === "木方") return "wood";
    return "generic";
}

/**
 * 二维排样**能排**的料种白名单（2026-11-14）。
 *
 * 背景（用户实测）："连上排样数据后，用料表/核对表的数据全传过来了，
 *   但有些数据根本不用排样、或者根本排不了样。"
 *
 * 判据来源：二维排样处理的是**面上的料**（按面积算张数）——
 *   board 板材 / sponge 海绵 / leather 头层牛皮 / fabric 人造革·布类。
 *   · wood（木方）→ 走**一维**（按长度算条数），二维排它没意义
 *   · generic（五金件：螺丝 / 打孔枪钉 / 拉手 / 脚 …）→ **哪个都不进**，
 *     它压根没有"在一张板上排"的语义
 *
 * ★为什么写成白名单而不是"跳 wood、跳 generic"的枚举：
 *   枚举是黑名单，将来新增料种默认漏进二维；白名单是"不认识的默认不排"——
 *   对排样来说误排代价远大于漏排（误排会把它算成板材用量，账就错了）。
 */
export function isNestable2D(kind: MaterialKind): boolean {
    return kind === "board" || kind === "sponge" || kind === "leather" || kind === "fabric";
}

/** 是否需要**任何**排样（二维或一维）；generic = 不用排（五金/杂项）*/
export function isNestableAny(kind: MaterialKind): boolean {
    return isNestable2D(kind) || kind === "wood";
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
    return String(ph.text ?? "").trim();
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
