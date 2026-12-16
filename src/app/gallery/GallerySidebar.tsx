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
 *     button 270×36「本地资产库」+ small「1」/「最近使用」
 *     div.project-tree-root 270×36 > button.project-tree-toggle + button.project-tree-add「＋」(20.64)
 *     div.project-page-list 255×69 > div.project-page-row 243×31
 *        > button.project-page-select(span.project-node-name + small「2」)
 *        非默认行额外带 span.project-page-actions(button「✎」+ button.danger「×」)
 *     div.gallery-nav-label「协作」+ button「与我共享」small「0」
 *     div.gallery-nav-label「管理」+ button「回收站」small「0」
 *
 * 【2026-11-12 接真实分组】分组来自后端 canvas_groups（不再是写死两行）：
 *   · 折叠：标的 Se.value（本地状态，不持久化）
 *   · 新建：标的 fA —— 名字由调用方 prompt
 *   · 重命名/删除：默认分组不给动（标的 vA/gA 里 isDefault 直接 return）
 *   · 删除有画布的分组：标的 z6 + L77437-77476 弹窗，两个选项
 *       「移到默认分组 / 保留画布和素材，仅删除当前分组」
 *       「一起删除画布 / 画布将进入回收站，当前分组同时删除」
 *     这里照它做弹窗；样式用 CSS 已有的 .modal-mask/.modal/.modal-actions。
 */
import { useState } from "react";
import { V } from "@/shared/scopes";
import { GALLERY_ICONS, GALLERY_LOGO } from "./galleryIcons";
import { GALLERY_EXTRA_ICONS } from "./galleryExtraIcons";
import { NEW_API_ICON } from "./newApiIcon";
import { MCP_ICON } from "./mcpIcon";
import type { CanvasGroup } from "../platform/backend";

export type NavKey = "all" | "assets" | "recent" | "shared" | "trash" | "newApi" | "mcp";

export type GallerySidebarProps = {
    version: string;
    counts: { all: number; local: number; shared: number; trash: number };
    active: NavKey;
    onNav: (key: NavKey) => void;
    /** 后端分组（含默认分组） */
    groups?: CanvasGroup[];
    /** 当前选中的分组 id（标的 me.value） */
    activeGroupId?: string;
    onSelectGroup?: (groupId: string) => void;
    onCreateGroup?: () => void;
    onRenameGroup?: (id: string, name: string) => void;
    /** mode 省略 = 空分组直接删；move/delete = 有画布时用户在弹窗里选的处理方式 */
    onDeleteGroup?: (id: string, mode?: "move" | "delete") => void;
};

export function GallerySidebar({
    version,
    counts,
    active,
    onNav,
    groups = [],
    activeGroupId = "",
    onSelectGroup,
    onCreateGroup,
    onRenameGroup,
    onDeleteGroup,
}: GallerySidebarProps) {
    /** 标的 Se.value：分组树展开与否（本地 UI 状态，不进后端） */
    const [treeOpen, setTreeOpen] = useState(true);
    /** 待删除的分组（非空时弹二选一，照标的 Xe.value） */
    const [pendingDelete, setPendingDelete] = useState<CanvasGroup | null>(null);

    const item = (key: NavKey, icon: string, label: string, count?: number) => (
        <button
            key={key}
            type="button"
            className={active === key && !activeGroupId ? "on" : ""}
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

    /** 点删除：空分组直接删（标的 gA 的 confirm 分支），有画布走弹窗 */
    const askDelete = (g: CanvasGroup) => {
        if (g.isDefault) return;
        if (g.canvasCount > 0) {
            setPendingDelete(g);
            return;
        }
        if (window.confirm(`确定删除「${g.name}」吗？`)) onDeleteGroup?.(g.id);
    };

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

                {/* 主导航项：图标来自活体 innerHTML 原文。
                    「在线资产库」按用户要求已移除（2026-11）；剩余项由 .gallery-nav 的 gap 自动闭合，不留空位。 */}
                {(
                    [
                        ["all", GALLERY_ICONS.ALL_CANVASES, "全部画布", counts.all],
                        /* 这一项就是资产库入口（用户 2026-11-12：侧栏与画布工具条进同一个页面）*/
                        ["assets", GALLERY_ICONS.LOCAL_ASSETS, "资产库", counts.local],
                        ["recent", GALLERY_ICONS.RECENT, "最近使用", undefined],
                    ] as const
                ).map(([key, icon, label, count]) =>
                    item(key as NavKey, icon, label, count as number | undefined),
                )}

                <div className="project-tree-root" {...V}>
                    {/* 折叠开关：标的 Se.value，aria-expanded 跟着变（活体就是这个属性驱动箭头朝向） */}
                    <button
                        type="button"
                        className="project-tree-toggle"
                        aria-expanded={treeOpen}
                        onClick={() => setTreeOpen((v) => !v)}
                        {...V}
                    >
                        <span
                            className={["tree-chevron", treeOpen ? "expanded" : ""].filter(Boolean).join(" ")}
                            dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.TREE_CHEVRON }}
                            {...V}
                        />
                        <span className="nav-item-main" {...V}>
                            <i dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.MY_GROUPS }} {...V} />
                            <b {...V}>我的分组</b>
                        </span>
                    </button>
                    <button
                        type="button"
                        className="project-tree-add"
                        title="新建分组"
                        aria-label="新建分组"
                        onClick={onCreateGroup}
                        {...V}
                    >
                        ＋
                    </button>
                </div>

                {treeOpen ? (
                    <div className="project-page-list" {...V}>
                        {groups.length === 0 ? (
                            /* 标的 L66978：一个分组都没有时给这句提示 */
                            <p {...V}>点击＋创建分组</p>
                        ) : (
                            groups.map((g) => (
                                <div
                                    className={["project-page-row", activeGroupId === g.id ? "on" : ""].filter(Boolean).join(" ")}
                                    key={g.id}
                                    role="treeitem"
                                    aria-selected={activeGroupId === g.id}
                                    {...V}
                                >
                                    <button
                                        type="button"
                                        className="project-page-select"
                                        onClick={() => onSelectGroup?.(g.id)}
                                        {...V}
                                    >
                                        {/* 分组行的文件夹图标 = 标的 folder 常量（GALLERY_EXTRA_ICONS.FOLDER） */}
                                        <span className="project-node-name" {...V}>
                                            <i dangerouslySetInnerHTML={{ __html: GALLERY_EXTRA_ICONS.FOLDER }} {...V} />
                                            {g.name}
                                        </span>
                                        <small {...V}>{g.canvasCount}</small>
                                    </button>
                                    {/* 标的 L66959：默认分组不给改名/删除，所以不出现这两个按钮 */}
                                    {!g.isDefault ? (
                                        <span className="project-page-actions" {...V}>
                                            <button
                                                type="button"
                                                title="重命名分组"
                                                aria-label="重命名分组"
                                                onClick={() => onRenameGroup?.(g.id, g.name)}
                                                {...V}
                                            >
                                                ✎
                                            </button>
                                            <button
                                                type="button"
                                                className="danger"
                                                title="删除分组"
                                                aria-label="删除分组"
                                                onClick={() => askDelete(g)}
                                                {...V}
                                            >
                                                ×
                                            </button>
                                        </span>
                                    ) : null}
                                </div>
                            ))
                        )}
                    </div>
                ) : null}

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
                <button
                    type="button"
                    className={active === "mcp" ? "on" : ""}
                    onClick={() => onNav("mcp")}
                    {...V}
                >
                    <span className="nav-item-main" {...V}>
                        <i dangerouslySetInnerHTML={{ __html: MCP_ICON }} {...V} />
                        <b {...V}>MCP</b>
                    </span>
                </button>

                <div className="gallery-nav-label" {...V}>
                    管理
                </div>
                {item("trash", GALLERY_ICONS.TRASH, "回收站", counts.trash)}

                {/* 登录：放在最下面；分组标题与按钮都叫「登录」，图标沿用原来的「三人」 */}
                <div className="gallery-nav-label" {...V}>
                    登录
                </div>
                {item("shared", GALLERY_ICONS.SHARED_WITH_ME, "登录", counts.shared)}
            </nav>

            {/*
             * 删除非空分组的二选一弹窗 —— 照标的 L77437-77476 的结构：
             *   h2  删除分组「X」
             *   p.modal-note  该分组中有 N 个画布。请选择如何处理这些画布：
             *   div.delete-group-options
             *     button        移到默认分组 / 保留画布和素材，仅删除当前分组
             *     button.danger 一起删除画布 / 画布将进入回收站，当前分组同时删除
             *   div.modal-actions > button.ghost 取消
             * 类名一律用 CSS 里已有样式的（标的还有个 delete-group-modal 修饰类，
             * 但它的规则不在这份产物里，加了就是空类，故不用）。
             */}
            {pendingDelete ? (
                <div
                    className="modal-mask"
                    role="presentation"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setPendingDelete(null);
                    }}
                    {...V}
                >
                    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-group-title" {...V}>
                        <h2 id="delete-group-title" {...V}>{`删除分组“${pendingDelete.name}”`}</h2>
                        <p className="modal-note" {...V}>{`该分组中有 ${pendingDelete.canvasCount} 个画布。请选择如何处理这些画布：`}</p>
                        <div className="delete-group-options" {...V}>
                            <button
                                type="button"
                                onClick={() => {
                                    const g = pendingDelete;
                                    setPendingDelete(null);
                                    onDeleteGroup?.(g.id, "move");
                                }}
                                {...V}
                            >
                                <strong {...V}>移到默认分组</strong>
                                <small {...V}>保留画布和素材，仅删除当前分组</small>
                            </button>
                            <button
                                type="button"
                                className="danger"
                                onClick={() => {
                                    const g = pendingDelete;
                                    setPendingDelete(null);
                                    onDeleteGroup?.(g.id, "delete");
                                }}
                                {...V}
                            >
                                <strong {...V}>一起删除画布</strong>
                                <small {...V}>画布将进入回收站，当前分组同时删除</small>
                            </button>
                        </div>
                        <div className="modal-actions" {...V}>
                            <button type="button" className="ghost" onClick={() => setPendingDelete(null)} {...V}>
                                取消
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </aside>
    );
}
