/**
 * 画布列表页 —— `section.gallery`（应用的第一屏）。
 *
 * 【证据】
 *   活体：`section.gallery(1689.5×926)` 子节点 = `aside.gallery-sidebar` + `div.gallery-main`
 *   反编译 L66820-66827：根是 `i("section", { class: X(["gallery", {"asset-generator-visible": …}]) }, [...])`
 *   初始视图：`setup()` 里 `const Z = P("gallery")`（L39631 附近）
 *
 * 【数据】真实应用由 store 提供；复刻先用与活体一致的演示数据（2 个项目，字段文案对齐）。
 */
import { V } from "@/shared/scopes";
import { GallerySidebar, type NavKey } from "./GallerySidebar";
import { GalleryMain } from "./GalleryMain";
import { NewSitePage } from "./NewSitePage";
import { AssetLibraryPage } from "./AssetLibraryPage";
import { LoginPage } from "./LoginPage";
import type { GalleryProject } from "./types";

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
    /** 删除画布 */
    onDeleteProject?: (id: string) => void;
    /** 回收站里的画布（软删除，可恢复/永久删）*/
    trashProjects?: GalleryProject[];
    /** 从回收站恢复 */
    onRestoreProject?: (id: string) => void;
    /** 永久删除（不可恢复）*/
    onPurgeProject?: (id: string) => void;
    /** 正在执行动作的画布 id */
    busyProjectId?: string | null;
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
    appearance,
    onAppearanceToggle,
}: GalleryViewProps) {
    return (
        <section className="gallery" {...V}>
            <GallerySidebar
                version={version}
                counts={{
                    all: projects.length,
                    local: 1,
                    shared: 0,
                    trash: trashProjects.length,
                }}
                active={active}
                onNav={onNav}
                groups={[
                    { id: "g-default", name: "默认分组", count: projects.length },
                    { id: "g-assets", name: "资产库", count: 0, showActions: true },
                ]}
            />
            {active === "shared" ? (
                <LoginPage />
            ) : active === "local" ? (
                <AssetLibraryPage />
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
                    title="全部画布"
                    subtitle="把素材、提示词和生成结果组织在同一个项目空间里。"
                    projects={projects}
                    onCreateCanvas={onCreateCanvas}
                    onOpenProject={onOpenProject}
                    onCloneProject={onCloneProject}
                    onRenameProject={onRenameProject}
                    onDeleteProject={onDeleteProject}
                    busyProjectId={busyProjectId}
                    appearance={appearance}
                    onAppearanceToggle={onAppearanceToggle}
                />
            )}
        </section>
    );
}
