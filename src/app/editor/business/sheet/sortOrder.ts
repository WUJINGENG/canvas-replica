/**
 * sortOrder.ts —— 智能排序的**固定顺序配置**（代码常量，不是数据库配置）。
 *
 * 来源：源项目 `lib/sheet/sort-order.ts`（77 行，逐条读全后原样照抄，顺序不能调）。
 * 源项目口径：排序顺序是固定逻辑，不建表；与旧项目 `CostPro-AI/src/config/sortConfig.json` 逐条对齐。
 *
 * ⚠ 唯一会变的数据是「类别 → 所属系统」—— 那个在数据库 `category_systems` 表里（用户可维护），
 *   由调用方查出来传给 sortSheetRows，**不写在这里**。
 */

/**
 * 段 1 的强制类别顺序（名单里的类别按这个先后排）。
 * 来源：旧项目 sortConfig.json → categoryOrder（16 项，顺序原样照抄）。
 */
export const CATEGORY_ORDER: readonly string[] = [
    "环保板材",
    "封板",
    "木方",
    "海绵",
    "充包绵",
    "充包棉",
    "填充绵",
    "头层牛皮",
    "人造革",
    "布类",
    "辅布",
    "车工丝棉",
    "车工海绵",
    "扪工丝棉",
    "车工纺布",
    "车工酷布",
];

/**
 * 段 1 的名单类别（只有这些类别走"强制顺序"；不在名单里的算杂项，保持原序）。
 * 来源：旧项目 sortConfig.json → sortableCategories（15 项）。
 * ⚠ 与 CATEGORY_ORDER 不完全一致（旧项目就是这样，照抄不改）。
 */
export const SORTABLE_CATEGORIES: readonly string[] = [
    "环保板材",
    "封板",
    "木方",
    "海绵",
    "充包棉",
    "充包绵",
    "头层牛皮",
    "人造革",
    "布类",
    "辅布",
    "车工丝棉",
    "扪工丝棉",
    "车工纺布",
    "车工酷布",
    "车工海绵",
];

/**
 * 段 1 里"子部件优先"的类别：同类别内先按子部件聚团，再按名称。
 * 其余名单类别反过来：先按名称，再按子部件。
 * 来源：旧项目 sortConfig.json → subPartFirstCategories（3 项：板材 / 木方 / 海绵）。
 */
export const SUB_PART_FIRST_CATEGORIES: readonly string[] = ["环保板材", "木方", "海绵"];

/**
 * 段 3 的系统顺序（有系统归属的类别排在最后，按这个顺序）。
 * 来源：旧项目 sortConfig.json → systemOrder（6 项）。
 */
export const SYSTEM_ORDER: readonly string[] = ["辅料系统", "配件系统", "包装系统", "人工费用", "费用", "利润"];

/**
 * 子部件关键词聚团（同一团内的子部件排一起）。
 * 来源：旧项目 sortConfig.json → subPartGroups（坐 / 屏 / 扶手 三团）。
 * 判定规则：子部件文本**包含**关键词即命中；关键词按此顺序取首个命中的团。
 */
export const SUB_PART_GROUPS: readonly { label: string; keywords: readonly string[] }[] = [
    { label: "坐", keywords: ["坐", "座"] },
    { label: "屏", keywords: ["拼", "屏", "并", "靠", "枕"] },
    { label: "扶手", keywords: ["扶手", "手扶"] },
];