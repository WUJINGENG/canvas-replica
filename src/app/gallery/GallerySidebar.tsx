/**
 * 左侧栏 —— `section.gallery > aside.gallery-sidebar`。
 *
 * 【证据】活体快照 baseline/daemon-gallery.json：
 *   aside.gallery-sidebar 292×910 @8,8
 *   header.gallery-side-head 264×59 @22,63
 *     span.gallery-side-icon-wrap 38×38 > img.gallery-side-icon（39.52，data:image/svg 的 logo）
 *     span > strong「无限画布」(56×18.5) + small「v1.0.351」(56×14)
 *   nav.gallery-nav 270×433 @19,136
 *     div.gallery-nav-label「画布」270×29
 *     button.on 270×36 > span.nav-item-main(i>svg 16×16, b「全部画布」) + small「2」
 *     button 270×36「本地资产库」+ small「1」/「在线资产库」/「最近使用」
 *     div.project-tree-root 270×36 > button.project-tree-toggle + button.project-tree-add「＋」(20.64)
 *     div.project-page-list 255×69 > div.project-page-row 243×31
 *        > button.project-page-select(span.project-node-name + small「2」)
 *        第二条 row 额外带 span.project-page-actions(button「✎」+ button.danger「×」)
 *     div.gallery-nav-label「协作」+ button「与我共享」small「0」
 *     div.gallery-nav-label「管理」+ button「回收站」small「0」
 *
 * 【未定位】第二行才带 .project-page-actions（推测是 hover/编辑态），此处按活体现状渲染。
 */
import { V } from "@/shared/scopes";
import { GALLERY_ICONS, GALLERY_LOGO } from "./galleryIcons";
import { NEW_API_ICON } from "./newApiIcon";

export type NavKey = "all" | "local" | "online" | "recent" | "shared" | "trash" | "newApi";

export type GallerySidebarProps = {
    version: string;
    counts: { all: number; local: number; online?: number; shared: number; trash: number };
    active: NavKey;
    onNav: (key: NavKey) => void;
    /** showActions：该行是否显示重命名/删除按钮（活体只有部分行显示，属数据状态，不靠下标猜） */
    groups: Array<{ id: string; name: string; count: number; showActions?: boolean }>;
};

export function GallerySidebar({ version, counts, active, onNav, groups }: GallerySidebarProps) {
    const item = (key: NavKey, icon: string, label: string, count?: number) => (
        <button
            key={key}
            type="button"
            className={active === key ? "on" : ""}
            onClick={() => onNav(key)}
            {...V}
        >
            <span className="nav-item-main" {...V}>
                <i dangerouslySetInnerHTML={{ __html: icon }} {...V} />
                <b {...V}>{label}</b>
            </span>
            {count !== undefined ? <small {...V}>{count}</small> : null}
        </button>
    );

    return (
        <aside className="gallery-sidebar" {...V}>
            <header className="gallery-side-head" {...V}>
                <span className="gallery-side-icon-wrap" {...V}>
                    <img className="gallery-side-icon" src={GALLERY_LOGO} alt="" {...V} />
                </span>
                <span {...V}>
                    <strong {...V}>无限画布</strong>
                    <small {...V}>v{version}</small>
                </span>
            </header>

            <nav className="gallery-nav" {...V}>
                <div className="gallery-nav-label" {...V}>
                    画布
                </div>

                {/* 四个主导航项：图标来自活体 innerHTML 原文 */}
                {(
                    [
                        ["all", GALLERY_ICONS.ALL_CANVASES, "全部画布", counts.all],
                        ["local", GALLERY_ICONS.LOCAL_ASSETS, "本地资产库", counts.local],
                        ["online", GALLERY_ICONS.ONLINE_ASSETS, "在线资产库", undefined],
                        ["recent", GALLERY_ICONS.RECENT, "最近使用", undefined],
                    ] as const
                ).map(([key, icon, label, count]) =>
                    item(key as NavKey, icon, label, count as number | undefined),
                )}

                <div className="project-tree-root" {...V}>
                    <button type="button" className="project-tree-toggle" {...V}>
                        <span
                            className="tree-chevron expanded"
                            dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.TREE_CHEVRON }}
                            {...V}
                        />
                        <span className="nav-item-main" {...V}>
                            <i dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.MY_GROUPS }} {...V} />
                            <b {...V}>我的分组</b>
                        </span>
                    </button>
                    <button type="button" className="project-tree-add" title="新建分组" {...V}>
                        ＋
                    </button>
                </div>

                <div className="project-page-list" {...V}>
                    {groups.map((g) => (
                        <div className="project-page-row" key={g.id} {...V}>
                            <button
                                type="button"
                                className="project-page-select"
                                onClick={() => onNav("all")}
                                {...V}
                            >
                                <span className="project-node-name" {...V}>
                                    {g.name}
                                </span>
                                <small {...V}>{g.count}</small>
                            </button>
                            {/* 是否显示操作按钮由数据决定（活体实测：只有资产库那一行带 ✎/×） */}
                            {g.showActions ? (
                                <span className="project-page-actions" {...V}>
                                    <button type="button" title="重命名分组" {...V}>
                                        ✎
                                    </button>
                                    <button type="button" className="danger" title="删除分组" {...V}>
                                        ×
                                    </button>
                                </span>
                            ) : null}
                        </div>
                    ))}
                </div>

                <div className="gallery-nav-label" {...V}>
                    协作
                </div>
                {item("shared", GALLERY_ICONS.SHARED_WITH_ME, "与我共享", counts.shared)}

                {/* 设置：与「画布」「协作」「管理」同级的灰标题 */}
                <div className="gallery-nav-label" {...V}>
                    设置
                </div>
                {/* 新建 API：与「回收站」同级的普通按钮，样式走同一套 .gallery-nav button */}
                <button
                    type="button"
                    className={active === "newApi" ? "on" : ""}
                    onClick={() => onNav("newApi")}
                    {...V}
                >
                    <span className="nav-item-main" {...V}>
                        <i dangerouslySetInnerHTML={{ __html: NEW_API_ICON }} {...V} />
                        <b {...V}>新建 API</b>
                    </span>
                </button>

                {/* 管理：放在最下面（用户要求） */}
                <div className="gallery-nav-label" {...V}>
                    管理
                </div>
                {item("trash", GALLERY_ICONS.TRASH, "回收站", counts.trash)}
            </nav>
        </aside>
    );
}
