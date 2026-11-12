/**
 * gallery 数据类型 —— 对应活体 DOM 里 `article.project` 的字段。
 *
 * 【证据】活体 `.project` 卡片结构（baseline/daemon-gallery.json）：
 *   .thumb（空项目时是 .thumb-empty > .thumb-symbol "✦" + 文案「空项目」；有图时是 <img>）
 *   .vis-badge.private「仅自己」
 *   .project-actions 四个按钮：导出完整画布 / 打开项目文件夹 / 共享设置 / 移入回收站
 *   .project-body > .project-title.editable + .project-meta（「N 张卡片 · 我创建」+ .project-date）
 *
 * 【数据来源】真实应用里来自 store（云端/本地画布列表）；复刻阶段先用演示数据，
 *   字段与展示文案完全对齐活体。
 */
export type ProjectVisibility = "private" | "public" | "restricted";

export type GalleryProject = {
    id: string;
    title: string;
    /** 卡片数量（活体文案「N 张卡片」） */
    cardCount: number;
    /** 归属文案（活体「我创建」） */
    ownerLabel: string;
    /** 日期文案（活体「11/4 22:10」） */
    dateLabel: string;
    visibility: ProjectVisibility;
    /** 缩略图地址；为空表示空项目（渲染 .thumb-empty） */
    thumbUrl?: string;
    /** 产品主图附件路径（要带 token 取字节；空 = 没主图）*/
    thumbPath?: string;
    /**
     * 原始更新时间（ISO）。
     * 「最近使用」按它排序（标的 L45228-45232：updatedAt 倒序取 12 个）——
     * 不能用 dateLabel（那是给人看的文本，拿来排序是第二个口径）。
     */
    updatedAt?: string;
    /** 所属分组 id（侧栏「我的分组」过滤用；空 = 未归类）*/
    groupId?: string;
};

/** 可见范围徽标文案（活体实测 private → 「仅自己」） */
export const VISIBILITY_LABEL: Record<ProjectVisibility, string> = {
    private: "仅自己",
    public: "所有人",
    restricted: "特定人",
};
