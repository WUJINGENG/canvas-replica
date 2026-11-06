/**
 * 核对表 12 列定义 —— **逐字照抄** CanvasStudio/src/lib/review-rows.ts L48-63。
 *
 * 【为什么要锁死列顺序】
 *   源项目注释原文：
 *   「识别/解析/DXF 解析、核对表渲染、子部件规则**都按同一套列读写单元格**。
 *     之前列定义散在两处（核对表数组 + 老项目 AUTO_FILL_HEADERS）且两边顺序不同，
 *     改一列定义要同步改两处 → 接收成本高、易漏。
 *     现在列定义只有一处，**下游标的一律按 key 派生**（子部件规则按**表头关键字**定位列，
 *     顺序不同也能正确；所有读写单元格必须唯一跟这一套 COL 对。」
 *
 *   「**工艺必须放最后一列** —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改，
 *     老项目也是这三个）」
 *
 * 【列顺序（不可改）】
 *   0 类别 | 1 名称 | 2 子部件名称 | 3 尺寸 | 4 数量 | 5 包板 | 6 等份
 *   7 备注 | 8 利用现 | 9 单价 | 10 拆分 | 11 工艺(最后一列)
 *
 * 【AI 只识别 6 列】—— recognized:true 的 6 列由模型输出，其余 6 列系统补空。
 */

/** 一列的定义 */
export type ReviewColumn = {
    /** 键名（下游一律按它派生，不按序号） */
    key: string;
    /** 中文表头 */
    zh: string;
    /** 是否由 AI 识别填充 */
    recognized: boolean;
};

export const BUSINESS_REVIEW_COLUMNS: readonly ReviewColumn[] = [
    { key: "category", zh: "类别", recognized: true },
    { key: "name", zh: "名称", recognized: true },
    { key: "subPart", zh: "子部件名称", recognized: true },
    { key: "size", zh: "尺寸", recognized: true },
    { key: "qty", zh: "数量", recognized: true },
    { key: "board", zh: "包板", recognized: false },
    { key: "portions", zh: "等份", recognized: false },
    { key: "remark", zh: "备注", recognized: false },
    { key: "utilization", zh: "利用率", recognized: false },
    { key: "unitPrice", zh: "单价", recognized: false },
    { key: "split", zh: "拆分", recognized: false },
    // 工艺必须放最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改）
    { key: "process", zh: "工艺", recognized: true },
] as const;

export type ReviewColumnKey = (typeof BUSINESS_REVIEW_COLUMNS)[number]["key"];

/** 列总数 */
export const REVIEW_COLUMN_COUNT = BUSINESS_REVIEW_COLUMNS.length;

/** 行下标映射（改列顺序会自动跟着编号，不手写 0/1/2/3） */
export const COL = Object.fromEntries(BUSINESS_REVIEW_COLUMNS.map((column, index) => [column.key, index])) as Record<ReviewColumnKey, number>;

/** 中文表头数组 */
export const REVIEW_HEADERS: string[] = BUSINESS_REVIEW_COLUMNS.map((column) => column.zh);

/** AI 只识别这 6 列，其余 6 列由系统补空 */
export const FIELD_ORDER: ReviewColumnKey[] = BUSINESS_REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);
