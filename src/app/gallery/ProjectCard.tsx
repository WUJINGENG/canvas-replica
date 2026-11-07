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
};

export function ProjectCard({ project, onOpen, onClone, onRename, onDelete, busy }: ProjectCardProps) {
    /** 标题就地编辑态 */
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(project.title);
    const inputRef = useRef<HTMLInputElement | null>(null);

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

    const actions = [
        { key: "export", title: "导出完整画布", icon: GALLERY_ICONS.EXPORT, danger: false, onClick: undefined as (() => void) | undefined, disabled: true },
        { key: "folder", title: "打开项目文件夹", icon: GALLERY_ICONS.OPEN_FOLDER, danger: false, onClick: undefined, disabled: true },
        // 「共享设置」→ 「复制画布」（用户口径 2026-11-07）
        { key: "clone", title: "复制画布", icon: GALLERY_EXTRA_ICONS.COPY, danger: false, onClick: onClone, disabled: !onClone },
        { key: "trash", title: "移入回收站", icon: GALLERY_ICONS.MOVE_TO_TRASH, danger: true, onClick: onDelete, disabled: !onDelete },
    ];

    return (
        <article className="project" {...V}>
            <div className="thumb" onClick={onOpen} {...V}>
                {project.thumbUrl ? (
                    <img src={project.thumbUrl} alt="" draggable={false} {...V} />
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
                <div className="project-actions" {...V}>
                    {actions.map((a) => (
                        <button
                            key={a.key}
                            type="button"
                            className={["project-icon-action", a.danger ? "danger" : ""].filter(Boolean).join(" ")}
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
                        className="project-title editable"
                        title="双击重命名"
                        onDoubleClick={(e) => {
                            e.stopPropagation();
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