/**
 * 主区 —— `section.gallery > div.gallery-main`。
 *
 * 【证据】活体快照 baseline/daemon-gallery.json：
 *   div.gallery-main 1389.5×926 @300,0
 *   header.gallery-head 1389.5×140.09
 *     div > div.gallery-title-row 276×48 @330,58
 *             > div > span.gallery-eyebrow「WORKSPACE」(86.2×13.5) + h1「全部画布」(86.2×29.5)
 *           + p.gallery-sub「把素材、提示词和生成结果组织在同一个项目空间里。」(276×16.09 @330,110)
 *     div.gallery-head-actions 372.58×34 @1286.92,92.09
 *       button.ghost「云端画布」(90×34) / button.ghost「导入画布」(90×34)
 *       / button.ghost.gallery-edit-trigger「编辑」(68×34) / button.primary「＋ 新建画布」(100.58×34)
 *       三个 ghost 按钮内都有 span 16×16 图标（活体 innerHTML 原文）
 *   div.grid 1389.5×293.58 @300,140.09（卡片 253.9 宽，间距实测 16）
 */
import { V } from "@/shared/scopes";
import { GALLERY_ICONS } from "./galleryIcons";
import { ProjectCard } from "./ProjectCard";
import type { GalleryProject } from "./types";

export type GalleryMainProps = {
    title: string;
    eyebrow: string;
    subtitle: string;
    projects: GalleryProject[];
    onCreateCanvas: () => void;
    onOpenProject: (id: string) => void;
};

export function GalleryMain({ title, eyebrow, subtitle, projects, onCreateCanvas, onOpenProject }: GalleryMainProps) {
    return (
        <div className="gallery-main" {...V}>
            <header className="gallery-head" {...V}>
                <div {...V}>
                    <div className="gallery-title-row" {...V}>
                        <div {...V}>
                            <span className="gallery-eyebrow" {...V}>
                                {eyebrow}
                            </span>
                            <h1 {...V}>{title}</h1>
                        </div>
                    </div>
                    <p className="gallery-sub" {...V}>
                        {subtitle}
                    </p>
                </div>

                <div className="gallery-head-actions" {...V}>
                    <button type="button" className="ghost" title="查看这个账号的云端画布" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.CLOUD_CANVASES }} {...V} />
                        云端画布
                    </button>
                    <button type="button" className="ghost" title="导入完整画布包" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.IMPORT_CANVAS }} {...V} />
                        导入画布
                    </button>
                    <button type="button" className="ghost gallery-edit-trigger" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.EDIT }} {...V} />
                        编辑
                    </button>
                    <button type="button" className="primary" onClick={onCreateCanvas} {...V}>
                        ＋ 新建画布
                    </button>
                </div>
            </header>

            <div className="grid" {...V}>
                {projects.map((p) => (
                    <ProjectCard key={p.id} project={p} onOpen={() => onOpenProject(p.id)} />
                ))}
            </div>
        </div>
    );
}
