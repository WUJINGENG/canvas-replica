/**
 * fingerprint.ts — 图片/内容的**轻量指纹**（从旧项目 utils/pendingItems.js 取用需要的部分）
 *
 * 为什么需要它（旧项目实测口径）：
 *   同一张图重新进轮廓页时，如果按文件名/序号判断"是不是同一张"，会误判
 *   （同一批图重跑 vs 换成另一批图，看起来一样但语义相反）。
 *   所以按**图片内容签名**判断 —— 图没变就复用已有轮廓，一个点都不动（手工改过的也保留）。
 *
 * 为什么只搬这 3 个函数（不是整份 pendingItems.js）：
 *   pendingItems 剩下的是旧项目的"待办批次/合并/草稿"流程，我们的架构里没有那套
 *   （画布节点就是唯一真相）。只取指纹相关的纯函数，避免把死代码搬进来。
 */

/** 字符串签名：短串原样；长串取头/中/尾各 64 字符（避免整张大图 dataURL 参与比较） */
export const textSig = (value: unknown): string => {
    if (typeof value !== "string" || value.length === 0) return "";
    const length = value.length;
    if (length <= 192) return `${length}|${value}`;
    const mid = (length >> 1) - 32;
    return `${length}|${value.slice(0, 64)}|${value.slice(mid, mid + 64)}|${value.slice(-64)}`;
};

/** 图片签名（dataURL / 路径字符串） */
export const imageSig = (value: unknown): string => textSig(value);

/** 一项的"来源指纹"：图片 / 原始文本 / 行内容任一发生变化 → 指纹不同 */
export function itemFingerprint(item: { image?: unknown; rawText?: unknown; rows?: unknown } | null | undefined): string {
    if (!item) return "";
    const image = typeof item.image === "string" ? item.image : "";
    const sig = imageSig(image);
    if (sig) {
        const rows = Array.isArray(item.rows) ? item.rows : [];
        const rowText = rows.map((row) => (Array.isArray(row) ? row.join("\u0001") : "")).join("\u0002");
        return `i|${sig}|${rows.length}~${textSig(rowText)}~${textSig(item.rawText)}`;
    }
    return `t|${textSig(item.rawText)}`;
}
