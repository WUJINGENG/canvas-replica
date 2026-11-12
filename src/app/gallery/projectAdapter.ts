/**
 * projectAdapter.ts — 后端画布摘要 → 画廊卡片形状的**唯一适配**。
 *
 * 两边形状不同是事实（不是笔误）：
 *   · 后端 GET /canvas 返回：{ id, title, ..., card_count, thumbnail_path }
 *     经 platform/backend 归一成 { id, name, mine, updatedAt, cardCount, thumbnailPath }
 *   · 画廊卡片要：{ id, title, cardCount, ownerLabel, dateLabel, visibility, thumbUrl? }
 *
 * ★ thumbUrl（2026-11-12 接通）：卡片封面 = 该画布的**产品主图**。
 *   之前这里漏了 p.thumbnailPath，导致 thumbUrl 永远空、卡片一直显示"空项目"，
 *   即使画布有产品主图也不出图 —— 断链就在这里，不是卡片组件的问题。
 * 只在这里转换一次；别在组件里各拼一遍。
 */
import type { Project } from "../platform/backend";
import type { GalleryProject } from "./types";

/** ISO 时间 → 画廊文案「11/4 22:10」（与标的活体列表一致） */
function formatListDate(iso?: string): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${month}/${day} ${hh}:${mm}`;
}

/**
 * 后端摘要 → 画廊卡片。
 *
 * `cardCount` 的真实来源（2026-11-08 接通）：
 *   列表接口 listCanvases 现在返回 `card_count`（后端只算数量、**仍不返回 graph**），
 *   经 platform/backend 归一成 `Project.cardCount`，这里直接透传。
 *   拿不到（旧后端 / 缺字段）→ 0，仍不猜。
 */
export function toGalleryProject(p: Project): GalleryProject {
    return {
        id: p.id,
        title: p.name || "未命名画布",
        cardCount: Number(p.cardCount) || 0,
        ownerLabel: p.mine ? "我创建" : "共享给我",
        dateLabel: formatListDate(p.updatedAt),
        // 后端暂无可见性字段：未共享即私有（与标的默认一致）
        visibility: "private",
        /*
         * 封面：后端给的**产品主图附件路径**（不是可直接用的 URL）。
         * 组件里要带 token 取字节（attachmentPreviewUrl），所以这里透传路径，
         * 由卡片自己换成 blob URL —— 与图片卡同一个取图口。
         */
        thumbPath: p.thumbnailPath || "",
        /* 排序/过滤用的原始值（dateLabel 只给人看，不参与计算）*/
        updatedAt: p.updatedAt,
        groupId: p.groupId || "",
    };
}