/**
 * 画布列表页 —— `section.gallery`（应用的第一屏）。
 *
 * 【证据】
 *   活体：`section.gallery(1689.5×926)` 子节点 = `aside.gallery-sidebar` + `div.gallery-main`
 *   反编译 L66820-66827：根是 `i("section", { class: X(["gallery", {"asset-generator-visible": …}]) }, [...])`
 *   初始视图：`setup()` 里 `const Z = P("gallery")`（L39631 附近）
 *
 * 【过滤口径】照标的 L45217-45237（Wm 计算属性），**只在这一处算**：
 *   · trash  → 回收站那份数据
 *   · recent → 按 updatedAt 倒序取 12 个（标的 slice(0, 12)）
 *   · 选中某分组 → 只留该分组的画布（标的 me.value）
 *   · 其余   → 全部
 * 别处（侧栏计数、卡片）不再各自过滤，避免第二个口径。
 *
 * 【数据】分组与画布都来自后端（canvas_groups / canvas_documents），本页不存副本。
 */
import { V } from "@/shared/scopes";
import { GallerySidebar, type NavKey } from "./GallerySidebar";
import { GalleryMain } from "./GalleryMain";
import { NewSitePage } from "./NewSitePage";
import { McpSettingsPage } from "./McpSettingsPage";
import { AssetLibraryPage } from "./AssetLibraryPage";
import { LoginPage } from "./LoginPage";
import type { GalleryProject } from "./types";
import type { CanvasAssetGroup, CanvasGroup } from "../platform/backend";

export type GalleryViewProps = {
    version: string;
    active: NavKey;
    onNav: (key: NavKey) => void;
    projects: GalleryProject[];
    onOpenProject: (id: string) => void;
    onCreateCanvas: () => void;
    /** 复制画布 */
    onCloneProject?: (id: string) => void;
    /** 重命名画布 */
    onRenameProject?: (id: string, title: string) => void;
    /** 删除画布（= 移入回收站） */
    onDeleteProject?: (id: string) => void;
    /** 回收站里的画布（软删除，可恢复/永久删）*/
    trashProjects?: GalleryProject[];
    /** 从回收站恢复 */
    onRestoreProject?: (id: string) => void;
    /** 永久删除（不可恢复）*/
    onPurgeProject?: (id: string) => void;
    /** 正在执行动作的画布 id */
    busyProjectId?: string | null;
    /**
     * 资产库数据（后端 listCanvasAssets）。
     * ★ 由根组件拉一次后下传：侧栏计数和资产库页面用的是**同一份**，
     *   不让页面自己再 fetch 一次（同一数据两个 owner，数字迟早对不上）。
     */
    assets?: CanvasAssetGroup[];
    assetsLoading?: boolean;
    assetsError?: string;
    /** 分组列表（后端 canvas_groups） */
    groups?: CanvasGroup[];
    /** 当前选中的分组 id（标的 me.value；空 = 不过滤） */
    activeGroupId?: string;
    /** 点分组行 → 选中/取消选中 */
    onSelectGroup?: (groupId: string) => void;
    /** 新建分组（标的 fA） */
    onCreateGroup?: () => void;
    /** 重命名分组（标的 vA） */
    onRenameGroup?: (id: string, name: string) => void;
    /** 删除分组（标的 gA/z6：有画布时由侧栏弹二选一） */
    onDeleteGroup?: (id: string, mode?: "move" | "delete") => void;
    /** 批量移动画布到分组（标的 IA） */
    onMoveCanvases?: (ids: string[], groupId: string) => Promise<number>;
    /** 当前外观（唯一来源仍是 CanvasAppRoot） */
    appearance: "light" | "dark";
    /** 外观两态切换 */
    onAppearanceToggle: () => void;
};

/** 演示数据：与活体当前列表一致（基准画布 0 张、未命名画布 9 张） */
export const DEMO_PROJECTS: GalleryProject[] = [
    {
        id: "demo-1",
        title: "基准画布",
        cardCount: 0,
        ownerLabel: "我创建",
        dateLabel: "11/4 22:10",
        visibility: "private",
    },
    {
        id: "demo-2",
        title: "未命名画布",
        cardCount: 9,
        ownerLabel: "我创建",
        dateLabel: "11/4 21:09",
        visibility: "private",
        // 缩略图：从活体该画布取一次快照（原始 4.78MB），缩到 512 存到 public/ 作为演示数据
        thumbUrl: "/demo-thumb.png",
    },
];

/** 标的 slice(0, 12)：最近使用只取 12 个 */
const RECENT_LIMIT = 12;

/** 时间戳（无效值当 0，不让它冒到列表前面） */
function stamp(iso?: string): number {
    const t = Date.parse(iso ?? "");
    return Number.isNaN(t) ? 0 : t;
}

export function GalleryView({
    version,
    active,
    onNav,
    projects,
    onOpenProject,
    onCreateCanvas,
    onCloneProject,
    onRenameProject,
    onDeleteProject,
    trashProjects = [],
    onRestoreProject,
    onPurgeProject,
    busyProjectId,
    assets = [],
    assetsLoading = false,
    assetsError = "",
    groups = [],
    activeGroupId = "",
    onSelectGroup,
    onCreateGroup,
    onRenameGroup,
    onDeleteGroup,
    onMoveCanvases,
    appearance,
    onAppearanceToggle,
}: GalleryViewProps) {
    /* 标的 Wm：先按视图取集合，再按选中分组过滤 */
    let visible = projects;
    if (active === "recent") {
        visible = [...projects].sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt)).slice(0, RECENT_LIMIT);
    }
    if (activeGroupId) {
        visible = visible.filter((p) => p.groupId === activeGroupId);
    }

    return (
        <section className="gallery" {...V}>
            <GallerySidebar
                version={version}
                counts={{
                    all: projects.length,
                    /* 侧栏「资产库」后面的数字 = 所有文件夹里的文件合计 */
                    local: assets.reduce((s, g) => s + g.files.length, 0),
                    shared: 0,
                    trash: trashProjects.length,
                }}
                active={active}
                onNav={onNav}
                groups={groups}
                activeGroupId={activeGroupId}
                onSelectGroup={onSelectGroup}
                onCreateGroup={onCreateGroup}
                onRenameGroup={onRenameGroup}
                onDeleteGroup={onDeleteGroup}
            />
            {active === "shared" ? (
                <LoginPage />
            ) : active === "assets" ? (
                <AssetLibraryPage
                    assets={assets}
                    loading={assetsLoading}
                    error={assetsError}
                    /* ★ 2026-11-27 双击文件 / 「打开所在画布」：与画布卡同一个打开入口 */
                    onOpenCanvas={onOpenProject}
                />
            ) : active === "mcp" ? (
                <McpSettingsPage />
            ) : active === "newApi" ? (
                <NewSitePage onDone={() => onNav("all")} />
            ) : active === "trash" ? (
                /*
                 * 回收站视图 —— 照标的：
                 *   标题「回收站」+ 副题「移入回收站的项目可以恢复或永久删除。」
                 *   卡片同一套网格，但不给打开/复制/重命名，只给「恢复」「永久删除」。
                 */
                <GalleryMain
                    eyebrow="TRASH"
                    title="回收站"
                    subtitle="移入回收站的项目可以恢复或永久删除。"
                    projects={trashProjects}
                    mode="trash"
                    onOpenProject={() => {}}
                    onRestoreProject={onRestoreProject}
                    onPurgeProject={onPurgeProject}
                    onCreateCanvas={() => {}}
                    busyProjectId={busyProjectId}
                    appearance={appearance}
                    onAppearanceToggle={onAppearanceToggle}
                />
            ) : (
                <GalleryMain
                    eyebrow="WORKSPACE"
                    title={activeGroupId ? groups.find((g) => g.id === activeGroupId)?.name || "全部画布" : active === "recent" ? "最近使用" : "全部画布"}
                    subtitle="把素材、提示词和生成结果组织在同一个项目空间里。"
                    projects={visible}
                    onCreateCanvas={onCreateCanvas}
                    onOpenProject={onOpenProject}
                    onCloneProject={onCloneProject}
                    onRenameProject={onRenameProject}
                    onDeleteProject={onDeleteProject}
                    busyProjectId={busyProjectId}
                    /* 编辑（多选）需要分组数据与移动能力 */
                    groups={groups}
                    onMoveCanvases={onMoveCanvases}
                    appearance={appearance}
                    onAppearanceToggle={onAppearanceToggle}
                />
            )}
        </section>
    );
}
