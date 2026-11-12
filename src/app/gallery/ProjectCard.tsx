/**
 * 项目卡片 —— `div.grid > article.project`。
 *
 * 【证据】活体快照 baseline/daemon-gallery.json（两态都实测到）：
 *   article.project 253.9×237.58 @328,162.09
 *     .thumb 251.9×157.43 @329,163.01
 *       空项目：.thumb-empty 34×56 > .thumb-symbol「✦」(34×34) + span「空项目」(33×15)
 *       有图：  <img> 251.9×157.43
 *       .vis-badge.private 46×17.5 @+8,+8「仅自己」
 *       .project-actions 135×28 @437.9,171.09 > 4 × button.project-icon-action 30×28
 *         标题依次：导出完整画布 / 打开项目文件夹 / 共享设置 / 移入回收站（第 4 个带 .danger）
 *     .project-body 251.9×78.15 @329,320.52
 *       strong.project-title.editable 227.9×17.5 @+12,+12
 *       .project-meta 227.9×29.65 > span「N 张卡片 · 我创建」+ span.project-date
 *
 * 【2026-11-07 三个操作接上真功能（用户口径）】
 *   · 第 3 个按钮「共享设置」→ **「复制画布」**（共享功能未做，复制是真实需求；
 *     图标用标的 copy 常量原文，见 galleryExtraIcons.ts）；
 *   · 第 4 个按钮「移入回收站」→ 真删除（二次确认，防误删）；
 *   · `strong.project-title.editable` 本来标的就是"可编辑" → 双击就地改名
 *     （Enter/失焦提交，Esc 取消）。
 *   布局与类名一律不动（标的量过的尺寸），只是把按钮从装饰变成功能。
 */
import { useEffect, useRef, useState } from "react";
import { V } from "@/shared/scopes";
import { GALLERY_ICONS } from "./galleryIcons";
import { GALLERY_EXTRA_ICONS } from "./galleryExtraIcons";
import { VISIBILITY_LABEL, type GalleryProject } from "./types";
/* 取附件字节的唯一入口（<img> 直连 /uploads 带不了 token）—— 与图片卡、历史面板同一个 */
import { attachmentPreviewUrl } from "../editor/business/upload";

/**
 * 卡片封面 = 该画布的**产品主图**。
 *
 * 为什么不直接用 p.thumbUrl：后端给的是附件**相对路径**（要 Authorization 才能取字节），
 * 不是公开 URL。所以这里用 attachmentPreviewUrl 换成 blob URL（与图片卡完全同一套）。
 * 没有主图 / 取不到 → 渲染标的的 `.thumb-empty`（✦ + 「空项目」），这是标的原样，不是占位发明。
 */
function useProjectCover(project: GalleryProject): { url: string; loading: boolean; failed: boolean } {
    /* 已经给成可直接用的 URL（data:/blob:/http）就原样用 */
    const direct = project.thumbUrl || "";
    const isDirect = /^(data:|blob:|https?:)/i.test(direct);
    const [url, setUrl] = useState(isDirect ? direct : "");
    const [loading, setLoading] = useState(!isDirect && !!project.thumbPath);
    const [failed, setFailed] = useState(false);

    const path = project.thumbPath || "";
    useEffect(() => {
        if (isDirect || !path) {
            setLoading(false);
            return;
        }
        let alive = true;
        let made = "";
        setLoading(true);
        setFailed(false);
        attachmentPreviewUrl(path, "image/png")
            .then((u) => {
                if (!alive) {
                    URL.revokeObjectURL(u);
                    return;
                }
                made = u;
                setUrl(u);
                setLoading(false);
            })
            .catch(() => {
                if (!alive) return;
                setFailed(true);
                setLoading(false);
            });
        return () => {
            alive = false;
            if (made) URL.revokeObjectURL(made);
        };
    }, [isDirect, path]);

    return { url: direct && isDirect ? direct : url, loading, failed };
}

export type ProjectCardProps = {
    project: GalleryProject;
    onOpen?: () => void;
    /** 复制画布（后端深复制 + 身份重映射；数据一字不变） */
    onClone?: () => void;
    /** 重命名（就地编辑提交时调；空名/同名不提交） */
    onRename?: (title: string) => void;
    /** 删除画布（调用方负责确认框） */
    onDelete?: () => void;
    /** 该卡正在执行动作（复制/删除中）→ 禁用按钮防连点 */
    busy?: boolean;
    /**
     * 卡片处于回收站里（对齐标的回收站视图）。差异逐条照标的：
     *   - 加 project-trash 类
     *   - 缩略图上显示「已删除 时间」
     *   - 按钮只剩两个：恢复项目 / 永久删除
     *   - 点卡片不打开、标题不可编辑
     */
    trash?: boolean;
    /** 从回收站恢复（trash 模式专用）*/
    onRestore?: () => void;
    /** 永久删除（trash 模式专用，不可恢复）*/
    onPurge?: () => void;
    /**
     * 编辑（多选）模式中的这张卡（标的 Be.value）：
     * 左上出现圆形勾选圈，点卡片 = 勾选/取消，不再打开画布。
     */
    selecting?: boolean;
    /** 已被选中（标的 Oe.value.has(id)） */
    selected?: boolean;
    /** 勾选/取消（标的 W6） */
    onToggleSelect?: () => void;
};

export function ProjectCard({
    project,
    onOpen,
    onClone,
    onRename,
    onDelete,
    busy,
    trash = false,
    onRestore,
    onPurge,
    selecting = false,
    selected = false,
    onToggleSelect,
}: ProjectCardProps) {
    /** 标题就地编辑态 */
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(project.title);
    const inputRef = useRef<HTMLInputElement | null>(null);
    /** 封面（产品主图）：走 attachmentPreviewUrl 取字节 */
    const cover = useProjectCover(project);

    useEffect(() => {
        if (!editing) return;
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        el.select();
    }, [editing]);

    const commitRename = () => {
        const next = draft.trim();
        setEditing(false);
        if (!next || next === project.title) {
            setDraft(project.title);
            return;
        }
        onRename?.(next);
    };

    /** 按钮组（照标的两个分支）：正常态 4 个；回收站态只有「恢复项目」「永久删除」*/
    const actions = trash
        ? [
              { key: "restore", title: "恢复项目", icon: GALLERY_EXTRA_ICONS.RESTORE, danger: false, restore: true, onClick: onRestore, disabled: !onRestore },
              { key: "purge", title: "永久删除", icon: GALLERY_ICONS.MOVE_TO_TRASH, danger: true, restore: false, onClick: onPurge, disabled: !onPurge },
          ]
        : [
              { key: "export", title: "导出完整画布", icon: GALLERY_ICONS.EXPORT, danger: false, restore: false, onClick: undefined as (() => void) | undefined, disabled: true },
              { key: "folder", title: "打开项目文件夹", icon: GALLERY_ICONS.OPEN_FOLDER, danger: false, restore: false, onClick: undefined, disabled: true },
              // 「共享设置」→ 「复制画布」（用户口径 2026-11-07）
              { key: "clone", title: "复制画布", icon: GALLERY_EXTRA_ICONS.COPY, danger: false, restore: false, onClick: onClone, disabled: !onClone },
              { key: "trash", title: "移入回收站", icon: GALLERY_ICONS.MOVE_TO_TRASH, danger: true, restore: false, onClick: onDelete, disabled: !onDelete },
          ];

    return (
        <article
            className={[
                "project",
                trash ? "project-trash" : "",
                /* 标的 L67172-67173：选中加 project-selected，编辑中加 project-selecting */
                selecting && selected ? "project-selected" : "",
                selecting ? "project-selecting" : "",
            ]
                .filter(Boolean)
                .join(" ")}
            {...V}
        >
            {/*
             * 缩略图点击（标的 L67178）：
             *   回收站 → 什么都不做；编辑模式 → 勾选/取消；正常 → 打开画布。
             */}
            <div
                className="thumb"
                onClick={trash ? undefined : selecting ? onToggleSelect : onOpen}
                {...V}
            >
                {/* 编辑模式的勾选圈（标的 L67183-67199：.gallery-select-toggle，选中加 .selected 并显示 ✓）*/}
                {selecting ? (
                    <button
                        type="button"
                        className={["gallery-select-toggle", selected ? "selected" : ""].filter(Boolean).join(" ")}
                        aria-label={selected ? `取消选择${project.title}` : `选择${project.title}`}
                        aria-pressed={selected}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggleSelect?.();
                        }}
                        {...V}
                    >
                        {selected ? "✓" : ""}
                    </button>
                ) : null}
                {/*
                 * 有产品主图 → <img>（标的「有图」分支）；没有 → 标的原样的 .thumb-empty（✦ + 空项目）。
                 * 取图中先不闪空态（loading），取失败才落空态，避免"有主图却显示空项目"。
                 */}
                {cover.url ? (
                    <img src={cover.url} alt="" draggable={false} {...V} />
                ) : cover.loading ? (
                    <div className="thumb-empty" {...V} />
                ) : (
                    <div className="thumb-empty" {...V}>
                        <span className="thumb-symbol" {...V}>
                            ✦
                        </span>
                        <span {...V}>空项目</span>
                    </div>
                )}
                <span className={`vis-badge ${project.visibility}`} {...V}>
                    {VISIBILITY_LABEL[project.visibility]}
                </span>
                {/* 回收站里显示删除时间（标的原样：已删除 + 时间）*/}
                {trash ? <span className="project-deleted-at" {...V}>{project.dateLabel ? "已删除 " + project.dateLabel : "已删除"}</span> : null}
                <div className="project-actions" {...V}>
                    {actions.map((a) => (
                        <button
                            key={a.key}
                            type="button"
                            className={["project-icon-action", a.danger ? "danger" : "", a.restore ? "restore" : ""].filter(Boolean).join(" ")}
                            title={a.title}
                            aria-label={a.title}
                            disabled={a.disabled || busy}
                            /** 按钮在 thumb 内（thumb 有 onClick=打开），必须拦住冒泡，否则点按钮会打开画布 */
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                a.onClick?.();
                            }}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: a.icon }} {...V} />
                        </button>
                    ))}
                </div>
            </div>

            <div className="project-body" {...V}>
                {editing ? (
                    /* 编辑态用标的自己的 .project-title-edit input 结构（28px / accent 边框），
                       不自造类名 —— 样式源码里已有 */
                    <span className="project-title-edit" {...V}>
                        <input
                            ref={inputRef}
                            aria-label="画布名称"
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onBlur={commitRename}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    commitRename();
                                } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    setDraft(project.title);
                                    setEditing(false);
                                }
                            }}
                            {...V}
                        />
                    </span>
                ) : (
                    <strong
                        className={trash ? "project-title" : "project-title editable"}
                        title={trash ? project.title : "双击重命名"}
                        onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (trash) return;
                            setDraft(project.title);
                            setEditing(true);
                        }}
                        {...V}
                    >
                        {project.title}
                    </strong>
                )}
                <div className="project-meta" {...V}>
                    <span {...V}>
                        {project.cardCount} 张卡片 · {project.ownerLabel}
                    </span>
                    <span className="project-date" {...V}>
                        {project.dateLabel}
                    </span>
                </div>
            </div>
        </article>
    );
}