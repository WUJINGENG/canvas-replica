/**
 * material-rules.ts — 「材料清单 → 核对表行」匹配与补全的唯一实现（纯函数，无 React / 无请求）。
 *
 * 规则逐字抄自源项目 `lib/review/material-rules.ts`
 * （其源头是老项目 CostPro-AI `aiAutoFill.js` 已实测有效的部分）。
 *
 * 老项目血泪教训（源项目注释：2026-10-30 事故"用户不能手动改了，会强制补全"）：
 *   同一件事有三份实现（识别后批量 / 用料表页 / 核对面板），口径互相矛盾 ——
 *   一份只补空、一份强制覆盖、一份无条件覆盖还会把价目表空值当空字符串写回去（抹掉用户备注）。
 *   所以本文件把"怎么补"只写一次，任何入口都必须调它，不许在组件里另写 if。
 *
 * 三条铁律（函数内部保证，调用方不用记）：
 *   ① 手改过的列（protectedCols）一个字都不动 —— 不覆盖、也不清空
 *   ② 未要求 overwrite 时只补空，非空不写
 *   ③ 规则里该字段为空 → 保留原值，绝不把空字符串写回去（补是"补"，不是"清"）
 *
 * 补哪几列（与 12 列表头对应）：子部件名称 · 备注 · 利用率 · 单价
 *   类别 / 名称 是查表的键（匹配输入），不是补全目标。
 */
import { COL, type ReviewRow } from "../reviewRows";
import type { MaterialRule } from "../../../platform/backend";

/** 材料规则类型的唯一 owner = 平台层（后端数据形状）；本纯函数层只引用不重定义 */
export type { MaterialRule };

/**
 * 补全目标列 —— 从列定义派生，不写数字（源项目 2026-11-02 口径：
 *   之前写死 {subPart:2, remarks:7, utilization:8, unitPrice:9}，
 *   列顺序一调（工艺放最后）就全错位）。源头只有一个：reviewRows.ts 的列定义。
 */
export const FILL_COLS = {
    subPart: COL.subPart,
    remarks: COL.remark,
    utilization: COL.utilization,
    unitPrice: COL.unitPrice,
} as const;

/** 查表键列（改这两列要触发补全）：同样从列定义派生 */
export const KEY_COLS = { category: COL.category, name: COL.name } as const;

/** 归一化：转小写 + 去掉所有空白（含全角空格）—— 与老项目 normMat 同口径 */
const normalize = (value: unknown) => String(value ?? "").toLowerCase().replace(/[\s\u3000]/g, "");

const eitherContains = (a: string, b: string) => a.includes(b) || b.includes(a);

/** 精确匹配：类别 + 名称归一化后完全相等（编辑单元格时用，避免"改一个字就乱补"） */
export function matchExact(category: string, name: string, rules: readonly MaterialRule[]): MaterialRule | null {
    if (!Array.isArray(rules) || rules.length === 0) return null;
    const c = normalize(category);
    const n = normalize(name);
    if (!c || !n) return null;
    return rules.find((rule) => normalize(rule.category) === c && normalize(rule.name) === n) || null;
}

/**
 * 模糊匹配：类别 + 名称都要命中（相等 3 分，双向包含 2 分），返回得分最高的规则。
 * 用在"识别结果刚回来"的场景 —— 模型写的类别/名称可能与字典略有出入。
 */
export function matchFuzzy(category: string, name: string, rules: readonly MaterialRule[]): MaterialRule | null {
    if (!Array.isArray(rules) || rules.length === 0) return null;
    const c = normalize(category);
    const n = normalize(name);
    if (!c || !n) return null;
    let best: { rule: MaterialRule; score: number } | null = null;
    for (const rule of rules) {
        const rc = normalize(rule.category);
        const rn = normalize(rule.name);
        if (!rc || !rn) continue;
        const scoreOf = (left: string, right: string) => (left === right ? 3 : eitherContains(left, right) ? 2 : 0);
        const categoryScore = scoreOf(c, rc);
        if (!categoryScore) continue;
        const nameScore = scoreOf(n, rn);
        if (!nameScore) continue;
        const score = categoryScore + nameScore;
        if (!best || score > best.score) best = { rule, score };
    }
    return best?.rule ?? null;
}

/**
 * 用一条规则补一行（返回新行，绝不改入参）。
 *
 * @param row        标准 12 列行
 * @param rule       命中的规则（为空 → 原样返回）
 * @param protectedCols 手改过的列 → 绝不写
 * @param overwrite  true = 未受保护列按规则刷新；false（默认）= 只补空
 */
export function fillRow(
    row: ReviewRow,
    rule: MaterialRule | null,
    options: { protectedCols?: readonly number[]; overwrite?: boolean } = {},
): ReviewRow {
    if (!rule) return row;
    const cells = Array.isArray(row?.c) ? [...row.c] : null;
    if (!cells) return row;
    const protect = new Set((options.protectedCols ?? []).map(Number));
    const overwrite = Boolean(options.overwrite);
    const put = (index: number, value: unknown) => {
        if (index < 0 || index >= cells.length) return;
        if (protect.has(index)) return; // ① 手改列不动
        const text = String(value ?? "").trim();
        if (!text) return; // ③ 规则没值 → 不清空
        if (!overwrite && String(cells[index] ?? "").trim() !== "") return; // ② 只补空
        cells[index] = text;
    };
    put(FILL_COLS.subPart, rule.subPart);
    put(FILL_COLS.remarks, rule.remarks);
    put(FILL_COLS.utilization, rule.utilization);
    put(FILL_COLS.unitPrice, rule.unitPrice);
    return { ...row, c: cells };
}

/**
 * 批量补：识别结果落画布前调用（老项目 applyMaterialRules 的等价物）。
 * 用模糊匹配（模型输出可能与字典写法不同）；识别场景没有"手改"概念，不传 protectedCols。
 * 每行最多补一次，不会因为多条规则命中而互相覆盖。
 */
export function applyRules(rows: ReviewRow[], rules: readonly MaterialRule[]): ReviewRow[] {
    if (!Array.isArray(rows) || !rows.length || !rules.length) return rows;
    return rows.map((row) => {
        const rule = matchFuzzy(String(row?.c?.[KEY_COLS.category] ?? ""), String(row?.c?.[KEY_COLS.name] ?? ""), rules);
        return rule ? fillRow(row, rule) : row;
    });
}

/**
 * 编辑单元格后的补全入口（核对表 commitCell 调这一个函数）。
 *
 * 只有改了类别/名称才触发补全，其余列照常写入。
 * 保护"用户手改过的列"，且本次改的那一列本身也是手改，同样受保护（不覆盖用户刚打的字）。
 */
export function fillAfterCellEdit(
    row: ReviewRow,
    col: number,
    rules: readonly MaterialRule[],
    touchedColumns: readonly number[] = [],
): ReviewRow {
    if (col !== KEY_COLS.category && col !== KEY_COLS.name) return row;
    const rule = matchExact(String(row?.c?.[KEY_COLS.category] ?? ""), String(row?.c?.[KEY_COLS.name] ?? ""), rules);
    if (!rule) return row;
    return fillRow(row, rule, { protectedCols: [...touchedColumns, col] });
}
