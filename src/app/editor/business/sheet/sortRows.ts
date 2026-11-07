/**
 * sortRows.ts —— 用料表「智能排序」（**唯一实现**，纯函数，不碰 React）。
 *
 * 来源：源项目 `lib/sheet/sheet-actions.ts` 的 `sortSheetRows`（103 行逐条读全后改写），
 * 三段式逻辑与旧项目 `CostPro-AI/src/utils/smartSort.js:168` 一致 —— **顺序规则一字不改**。
 *
 * 三段式：
 *   段 1 = 名单类别（SORTABLE_CATEGORIES 里有）→ 按 CATEGORY_ORDER 排；
 *          段内两种路径：
 *            · 子部件优先类别（板材/木方/海绵）：类别 → 子部件(聚团) → 名称 → 原序
 *            · 其余名单类别：                  类别 → 名称 → 子部件(聚团) → 原序
 *   段 2 = 真正的杂项（既不在名单、也查不到所属系统）→ **保持原来的先后**（不重排）
 *   段 3 = 有系统归属的类别 → 按 SYSTEM_ORDER 排，同系统内**保持原序**；查不到系统的排最后
 *
 * 空行（类别和名称都空）永远排最后 —— 显式保证：空行不参与段位竞争，
 * 否则空类别可能被当成"有系统"而插到前面去（源项目注释点过）。
 *
 * ★ 只换顺序、不改内容：行的身份是 rid，排序不影响连体同步 / 锁定 / 回写（它们全靠 rid）。
 *   所以本函数返回的是**重排后的同一个行对象数组**（不复制行、不改 c）。
 */
import type { ReviewRow } from "../reviewRows";
import { COL } from "../reviewRows";
import {
    CATEGORY_ORDER,
    SORTABLE_CATEGORIES,
    SUB_PART_FIRST_CATEGORIES,
    SUB_PART_GROUPS,
    SYSTEM_ORDER,
} from "./sortOrder";

/** 类别 → 所属系统（来自后端 category_systems 表，由调用方查出传入） */
export type CategorySystemMap = ReadonlyMap<string, string>;

/**
 * 智能排序。
 *
 * @param rows           要排的行
 * @param categorySystem 类别 → 系统名（不传则段 3 全部视为"查不到系统"，排最后）
 * @returns 新的行数组（不修改传入数组；无行/单行时原样返回副本）
 */
export function sortSheetRows(rows: readonly ReviewRow[], categorySystem: CategorySystemMap = new Map()): ReviewRow[] {
    if (rows.length <= 1) return [...rows];

    /** 中文排序器：numeric 让「侧板2」排在「侧板10」前面（源项目同款） */
    const collator = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });
    const norm = (value: unknown) => String(value ?? "").trim();

    // 四张固定权重表（常量 → Map，避免每行重复查数组）
    const categoryRank = new Map(CATEGORY_ORDER.map((name, index) => [norm(name), index]));
    const systemRank = new Map(SYSTEM_ORDER.map((name, index) => [norm(name), index]));
    const sortableSet = new Set(SORTABLE_CATEGORIES.map(norm));
    const subPartFirstSet = new Set(SUB_PART_FIRST_CATEGORIES.map(norm));
    /** 子部件关键词 → 聚团权重（关键词按 SUB_PART_GROUPS 顺序，命中越靠前权重越小） */
    const subPartGroupRank = new Map<string, number>();
    SUB_PART_GROUPS.forEach((group, index) => {
        for (const keyword of group.keywords) subPartGroupRank.set(norm(keyword), index);
    });
    const SYSTEM_MAX = systemRank.size;

    /** 行的类别 → 系统顺序权重（查不到 = 排段 3 末尾） */
    const systemRankOf = (category: string) => {
        const name = norm(category);
        if (!name) return SYSTEM_MAX;
        // ① 类别本身就叫系统名（"辅料系统"这种）
        const direct = systemRank.get(name);
        if (direct !== undefined) return direct;
        // ② 查配置表得到所属系统
        const system = categorySystem.get(name);
        const viaConfig = system ? systemRank.get(norm(system)) : undefined;
        return viaConfig === undefined ? SYSTEM_MAX : viaConfig;
    };

    /** 子部件聚团权重：命中 SUB_PART_GROUPS 的关键词 → 组序号；没命中 = 最大值 */
    const subPartRankOf = (subPart: string) => {
        const text = norm(subPart);
        if (!text) return Number.MAX_SAFE_INTEGER;
        for (const [keyword, rank] of subPartGroupRank) {
            if (text.includes(keyword)) return rank;
        }
        return Number.MAX_SAFE_INTEGER;
    };

    const indexed = rows.map((row, index) => {
        const category = norm(row.c[COL.category]);
        const name = norm(row.c[COL.name]);
        const subPart = norm(row.c[COL.subPart]);
        const sysRank = systemRankOf(category);
        return {
            row,
            index,
            /** 段位：0 = 名单类别；1 = 真正杂项；2 = 有系统归属 */
            segment: sortableSet.has(category) ? 0 : sysRank !== SYSTEM_MAX ? 2 : 1,
            categoryRank: categoryRank.get(category) ?? 999,
            systemRank: sysRank,
            subPartFirst: subPartFirstSet.has(category),
            name,
            nameEmpty: !name,
            subPartRank: subPartRankOf(subPart),
            subPart,
            emptyRow: !category && !name,
        };
    });

    type Item = (typeof indexed)[number];

    /** 名称比较：空名永远最后；相等返回 0（走后续比较） */
    const compareName = (a: Item, b: Item) => {
        if (a.nameEmpty !== b.nameEmpty) return a.nameEmpty ? 1 : -1;
        if (a.nameEmpty) return 0;
        return collator.compare(a.name, b.name);
    };

    indexed.sort((a, b) => {
        // 空行永远最后（不参与段位竞争）
        if (a.emptyRow !== b.emptyRow) return a.emptyRow ? 1 : -1;
        if (a.emptyRow && b.emptyRow) return a.index - b.index;

        // ① 段位：名单类别 → 杂项 → 有系统归属
        if (a.segment !== b.segment) return a.segment - b.segment;

        // ② 段 2（杂项）：保持原来的先后，不重排
        if (a.segment === 1) return a.index - b.index;

        // ③ 段 3（有系统归属）：一级 = 系统顺序；二级 = 保持原序
        if (a.segment === 2) {
            if (a.systemRank !== b.systemRank) return a.systemRank - b.systemRank;
            return a.index - b.index;
        }

        // ④ 段 1（名单类别）：先按强制类别顺序
        if (a.categoryRank !== b.categoryRank) return a.categoryRank - b.categoryRank;
        // 同类别内：子部件优先 vs 名称优先（旧项目口径）
        if (a.subPartFirst && b.subPartFirst) {
            if (a.subPartRank !== b.subPartRank) return a.subPartRank - b.subPartRank;
            const byName = compareName(a, b);
            if (byName !== 0) return byName;
            return a.subPart === b.subPart ? a.index - b.index : collator.compare(a.subPart, b.subPart);
        }
        const byName = compareName(a, b);
        if (byName !== 0) return byName;
        if (a.subPartRank !== b.subPartRank) return a.subPartRank - b.subPartRank;
        return a.index - b.index;
    });

    return indexed.map((item) => item.row);
}