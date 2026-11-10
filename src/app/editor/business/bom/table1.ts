/**
 * bom/table1.ts —— 用料表行 → 核算引擎输入表（**唯一组装点**，纯函数）
 *
 * ══════════ 为什么需要这个文件 ══════════
 *   引擎（CostPro-Backend-V2/src/services/calculationService.js:79 runCostingCore）
 *   吃的是**二维数组**：第 0 行必须是表头，之后每行是 11~12 个值。
 *   我们画布上存的是**行卡片**（`{ rid, c: string[12], box?, origin? }`）。
 *   这层只做"形状转换"，**不做任何筛选、不算账、不改值** ——
 *   否则"哪些行参与核算"就有两个答案（引擎 :70 已有唯一判据：类别非空 && 名称非空 && 数量>0）。
 *
 * ══════════ 表头必须逐字一致（引擎会硬校验）══════════
 *   calculationService.js:40-46：
 *     expectedHeaders = ['类别','名称','子部件名称','尺寸','数量','包板','等份','备注','利用率','单价','拆分']
 *     if (expectedHeaders.some((h,i) => normalizeHeader(headers[i]) !== h)) throw 'Excel文件表头格式不正确'
 *   ⚠ 它**只比对下标 0..10**，所以我们的第 12 列「工艺」不影响校验，
 *     引擎的 readMaterialSheetRow 也只读 row[0..10] → 工艺列被自然忽略
 *     （工艺的真实用途是「拆分」的只读映射来源，见 subPartRules.js:88-95）。
 */
import { REVIEW_HEADERS, type ReviewRow } from "../reviewRows";

/** 引擎要求的最少列数（不足这个数的行会被引擎跳过，见 :106）*/
const ENGINE_MIN_COLUMNS = 10;

/**
 * 行卡片 → 引擎输入表（第 0 行 = 表头）。
 *
 * · 每行补齐到 12 格（缺的补空串）—— 不补的话 `row.length < 10` 会被引擎**静默跳过**，
 *   那是"少了一行但没有任何提示"的最难查的一类错。
 * · 值一律转成字符串：引擎用 parseFloat/safeString 读，字符串是它的原生口径
 *   （用料表本来就是文本表格，保持原样最不容易引入 0.1+0.2 这种浮点噪声）。
 * · **不筛选行**：锁定与否都送（用户 2026-11-10 口径），由引擎自己判哪些行算数。
 */
export function table1Of(rows: readonly ReviewRow[]): string[][] {
    const width = REVIEW_HEADERS.length;
    const body = rows.map((row) => {
        const cells = row.c ?? [];
        const out = new Array<string>(width);
        for (let i = 0; i < width; i += 1) {
            const v = cells[i];
            out[i] = v == null ? "" : String(v);
        }
        return out;
    });
    return [REVIEW_HEADERS.slice(), ...body];
}

/**
 * 引擎报错里的 rowIndex → 我们的行卡片。
 *
 * 口径（calculationService.js:104 + :113）：
 *   `for (let i = 1; i < table1Data.length; i++)` 里 `errors.push({ rowIndex: i + 1, ... })`
 *   → rowIndex = 数组下标 + 1（就是"Excel 里的行号"，表头占第 1 行）。
 *   所以数据行序号（0 基，等于 rows 里的下标）= rowIndex - 2。
 *
 * 源项目要靠「类别+名称+尺寸」字符串匹配回行（wood-layout/usageRidIndex.js），
 * 我们不需要：table1Of 是按 rows 顺序组装的，**位置本身就是可靠映射**。
 *
 * @returns 命中的行卡片；越界/非法 rowIndex 返回 null（不猜）
 */
export function rowOfEngineRowIndex(rows: readonly ReviewRow[], rowIndex: number): ReviewRow | null {
    const idx = Math.trunc(Number(rowIndex)) - 2;
    if (!Number.isFinite(idx) || idx < 0 || idx >= rows.length) return null;
    return rows[idx];
}

/** 某一行会不会真的被引擎核算（用来在 UI 上提前说明"这行不算数"）*/
export function rowIsProcessable(row: ReviewRow): boolean {
    const cells = row.c ?? [];
    const category = String(cells[0] ?? "").trim();
    const name = String(cells[1] ?? "").trim();
    const qty = parseFloat(String(cells[4] ?? "")) || 0;
    return Boolean(category) && Boolean(name) && qty > 0;
}

/** 供断言与调试：这行会不会被引擎的"列数不足"规则丢掉 */
export function rowWouldBeDroppedByColumnRule(row: ReviewRow): boolean {
    return (row.c ?? []).length < ENGINE_MIN_COLUMNS;
}
