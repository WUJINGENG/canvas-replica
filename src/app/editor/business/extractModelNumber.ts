/**
 * 从用户文字里提取型号 —— **逐字照抄** CanvasStudio/src/lib/agent/extract-model-number.ts。
 *
 * 【源项目自己的说明】（原文照录）
 *   「**照抄原项目**：CostPro-AI/src/utils/aiTools.js:10-17（正则逐字保留，只加类型标注和注释）
 *     为什么必须照抄：型号是画布级唯一语义（核对表 / 用料表 / 核算 / BOM 都读它），
 *     正则一歪，型号要么提不出来、要么提错，后面整条链跟着错。」
 *
 * 【规则（顺序即优先级）】
 *   ① 显式「型号:XXX」——支持中文产品名（如 型号：众昇沙发），**原样返回，不转大写**
 *   ② 裸型号「字母 1-6 位 + 数字 2 位以上」（KS1267 / KS1311），**转大写**
 *   ③ 都没有 → 空串（要不要拦由调用方决定，本函数不猜）
 */
export function extractModelNumber(text: string): string {
    const t = String(text || "");
    // ① 显式标签：「型号」后可跟冒号/空白/等号，然后取 1~20 位（首字符中英文数字，后续允许 -_. ）
    const m1 = t.match(/型号[:：\s=]*([\u4e00-\u9fa5A-Za-z0-9][\u4e00-\u9fa5A-Za-z0-9\-_.]{0,19})/);
    if (m1) return m1[1];
    // ② 裸型号：1~6 个字母打头 + 至少 2 位数字，可带 -_. 分段
    const m2 = t.match(/\b([A-Za-z]{1,6}\d{2,}(?:[-_.][A-Za-z0-9]{1,})*)\b/);
    if (m2) return m2[1].toUpperCase();
    return "";
}
