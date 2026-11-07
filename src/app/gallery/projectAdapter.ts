/**
 * projectAdapter.ts — 后端画布摘要 → 画廊卡片形状的**唯一适配**。
 *
 * 两边形状不同是事实（不是笔误）：
 *   · 后端 GET /canvas 返回：{ id, title, model_number, supplier, meta, revision, created_at, updated_at }
 *     经 platform/backend 归一成 { id, name, mine, updatedAt }
 *   · 画廊卡片要：{ id, title, cardCount, ownerLabel, dateLabel, visibility, thumbUrl? }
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
 * `cardCount` 固定 0 的理由：列表接口（listCanvases）只查元数据、不查 graph，
 * 拿不到节点数。**不猜**（乱显示"9 张"比显示 0 更误导）；要真实数量得让列表
 * 接口返回 node_count，届时改这一处即可。
 */
export function toGalleryProject(p: Project): GalleryProject {
    return {
        id: p.id,
        title: p.name || "未命名画布",
        cardCount: 0,
        ownerLabel: p.mine ? "我创建" : "共享给我",
        dateLabel: formatListDate(p.updatedAt),
        // 后端暂无可见性字段：未共享即私有（与标的默认一致）
        visibility: "private",
    };
}