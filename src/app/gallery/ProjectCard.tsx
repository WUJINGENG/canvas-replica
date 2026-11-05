/**
 * 项目卡片 —— `div.grid > article.project`。
 *
 * 【证据】活体快照 baseline/daemon-gallery.json（两态都实测到）：
 *   article.project 253.9×237.58 @328,162.09
 *     .thumb 251.9×157.43 @329,163.09
 *       空项目：.thumb-empty 34×56 > .thumb-symbol「✦」(34×34) + span「空项目」(33×15)
 *       有图：  <img> 251.9×157.43
 *       .vis-badge.private 46×17.5 @+8,+8「仅自己」
 *       .project-actions 135×28 @437.9,171.09 > 4 × button.project-icon-action 30×28
 *         标题依次：导出完整画布 / 打开项目文件夹 / 共享设置 / 移入回收站（第 4 个带 .danger）
 *     .project-body 251.9×78.15 @329,320.52
 *       strong.project-title.editable 227.9×17.5 @+12,+12
 *       .project-meta 227.9×29.65 > span「N 张卡片 · 我创建」(13.65) + span.project-date(13)
 */
import { V } from "@/shared/scopes";
import { GALLERY_ICONS } from "./galleryIcons";
import { VISIBILITY_LABEL, type GalleryProject } from "./types";

export function ProjectCard({ project, onOpen }: { project: GalleryProject; onOpen?: () => void }) {
    const actions = [
        { key: "export", title: "导出完整画布", icon: GALLERY_ICONS.EXPORT, danger: false },
        { key: "folder", title: "打开项目文件夹", icon: GALLERY_ICONS.OPEN_FOLDER, danger: false },
        { key: "share", title: "共享设置", icon: GALLERY_ICONS.SHARE_SETTINGS, danger: false },
        { key: "trash", title: "移入回收站", icon: GALLERY_ICONS.MOVE_TO_TRASH, danger: true },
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
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: a.icon }} {...V} />
                        </button>
                    ))}
                </div>
            </div>

            <div className="project-body" {...V}>
                <strong className="project-title editable" {...V}>
                    {project.title}
                </strong>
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
