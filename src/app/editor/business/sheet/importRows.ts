/**
 * importRows.ts —— 用料表「导入行」的**唯一实现**（纯函数 + 一个后端接口调用）。
 *
 * 两个入口、**同一个语义**（用户口径 2026-11-07）：
 *   ① 上传表格文件（xlsx / xls / csv / txt / tsv）→ 后端转 TSV → 解析成行；
 *   ② 直接粘贴表格文本 → 同一套解析。
 *   产出一律是**人工行**（无 origin）—— 不受连体同步影响，也不会被核对表覆盖。
 *
 * 为什么"文件 → 文本"放后端：前端没有 xlsx 解析依赖（项目规则：不新增依赖、复用已有能力），
 * 后端 `parseSheetFile` 已在用同一套 xlsx（routes/api-v2.js L68）。
 * 而"文本 → 行"（12 列补空/截断、发号）是**列语义**，只能在前端这一处 —— 所以拆成两段。
 *
 * 为什么它和「评审报告直连用料表」是同一个入口：
 *   评审报告本身就是 xlsx，`parseSheetFile` 只做"任意表格 → TSV"，天然能吃。
 *   用户把评审报告直接传到用料表 = 跳过"图片识别 / DXF 解析 / 核对表"这些中间环节，
 *   数据以人工行进入用料表，直接往下游（排版/核算）流动。
 */
import { getBackend } from "../../../platform/backend";
import { REVIEW_COLUMNS, type ReviewRow } from "../reviewRows";
import { ridOfUserRow } from "../../nodes/table/tableModel";

/**
 * 表格文本 → 行（TSV：制表符分列、换行分行）。
 *
 * 规则（照抄源项目 parseTemplateText）：
 *   · 列数不足 12 补空；超出 12 丢弃多余列（表就 12 列，不猜更多）
 *   · 每行发一个新 rid（人工行，**无 origin** —— 导入的数据不来自某张核对表）
 *   · 结尾的空行去掉（Excel 复制常带）
 *
 * @param existingRids 已有行 id（保证新发的号不撞）
 */
export function parseTableText(text: string, existingRids: Iterable<string> = []): ReviewRow[] {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
    if (lines.length === 0) return [];
    const used = new Set(existingRids);
    return lines.map((line) => {
        const cells = line.split("\t");
        const c = new Array<string>(REVIEW_COLUMNS.length).fill("");
        for (let i = 0; i < REVIEW_COLUMNS.length; i += 1) c[i] = String(cells[i] ?? "").trim();
        const rid = ridOfUserRow(used);
        used.add(rid);
        return { rid, c };
    });
}

/**
 * 上传一个表格文件 → 行（走"后端转文本 + 前端解析"两段）。
 * 支持 xlsx / xls / csv / txt / tsv（后端按扩展名分流，见 parseSheetFile）。
 *
 * @returns 解析出的行（人工行，无 origin）；文件里没内容时是空数组
 */
export async function importRowsFromFile(file: File, existingRids: Iterable<string> = []): Promise<ReviewRow[]> {
    const text = await getBackend().parseSheetFile(file);
    return parseTableText(text, existingRids);
}