// sub-part-rules.d.ts —— 给 business/dxf/sub-part-rules.js 补类型
// 子部件规则（照抄原项目 CostPro-AI/src/utils/subPartRules.js：只补空、不清空）；
// 字段含义见 sub-part-rules.js 内注释。

/**
 * 按表头关键字补子部件相关列。
 * @param row    12 列行（按 COL 下标写入）
 * @param headers 中文表头数组
 * @returns 补好的行；没补则返回原行
 */
export declare function applySubPartRules(row: string[], headers: string[]): string[];

/** 从「工艺」列拆出拆分相关词 */
export declare function splitWordsFromProcess(text: string): string[];

/** 拆分值规整 */
export declare function normalizeSplitValue(v: unknown): string;
