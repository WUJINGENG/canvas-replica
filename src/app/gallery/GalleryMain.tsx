/**
 * GalleryMain.tsx — 画廊主区（`.gallery-main`）。
 *
 * 【证据】活体快照：div.gallery-main 1381×882 @308,8
 *   header.gallery-head（eyebrow + h1 + p + .gallery-head-actions）
 *   div.grid > article.project ×N
 *
 * 【编辑（多选）模式】照标的 L67087-67109 + L49904-50010：
 *   · 标的 Be.value = 编辑中；Oe.value = 选中的画布 id 集合
 *   · 编辑中时，头部的「云端画布/导入画布/编辑/新建画布」整排**换成**
 *     `.gallery-batch-toolbar`：`已选择 N` + 全选/取消全选 + 清除 + 移动到… + 完成
 *   · 「编辑」按钮只在有画布时出现（标的 ry.value.length）
 *   · 编辑中点卡片 = 勾选/取消（不打开画布）
 *   · 移动到… → 标的 `.batch-move-modal`（L77388-77435）：
 *       h2 剪切移动 N 个画布 / p.modal-note / .batch-group-field > .batch-group-picker
 *       每个分组一个按钮（folder 图标 + 名称 + N 个画布 + ✓）/ .modal-actions 取消·确认移动
 *
 * 【样式】一律用 CSS 里已有的类，不新增。
 */
import { useState } from "react";
import { V } from "@/shared/scopes";
import { GALLERY_ICONS } from "./galleryIcons";
import { GALLERY_EXTRA_ICONS } from "./galleryExtraIcons";
import { ProjectCard } from "./ProjectCard";
import type { GalleryProject } from "./types";
import type { CanvasGroup } from "../platform/backend";

export type GalleryMainProps = {
    eyebrow: string;
    title: string;
    subtitle: string;
    projects: GalleryProject[];
    onCreateCanvas: () => void;
    onOpenProject: (id: string) => void;
    /** 复制画布（后端深复制 + 身份重映射） */
    onCloneProject?: (id: string) => void;
    /** 重命名画布 */
    onRenameProject?: (id: string, title: string) => void;
    /** 删除画布（= 移入回收站） */
    onDeleteProject?: (id: string) => void;
    /**
     * 视图模式：normal = 全部画布；trash = 回收站。
     * 回收站里卡片只给「恢复项目 / 永久删除」，点卡片不打开（照标的）。
     */
    mode?: "normal" | "trash";
    /** 从回收站恢复 */
    onRestoreProject?: (id: string) => void;
    /** 永久删除（不可恢复）*/
    onPurgeProject?: (id: string) => void;
    /** 正在执行动作的画布 id（禁用该卡按钮防连点） */
    busyProjectId?: string | null;
    /** 分组（编辑模式的「移动到…」要用） */
    groups?: CanvasGroup[];
    /** 批量移动；返回真正改归属的数量（标的 moveCanvases 的 moved） */
    onMoveCanvases?: (ids: string[], groupId: string) => Promise<number>;
    /** 当前外观（唯一来源仍是 CanvasAppRoot，这里只透传） */
    appearance: "light" | "dark";
    /** 外观两态切换（浅色 ↔ 深色） */
    onAppearanceToggle: () => void;
};

export function GalleryMain({
    title,
    eyebrow,
    subtitle,
    projects,
    onCreateCanvas,
    onOpenProject,
    onCloneProject,
    onRenameProject,
    onDeleteProject,
    mode = "normal",
    onRestoreProject,
    onPurgeProject,
    busyProjectId,
    groups = [],
    onMoveCanvases,
    appearance,
    onAppearanceToggle,
}: GalleryMainProps) {
    /** 标的 Be.value：编辑（多选）模式 */
    const [editing, setEditing] = useState(false);
    /** 标的 Oe.value：选中的画布 id 集合 */
    const [selected, setSelected] = useState<Set<string>>(new Set());
    /** 标的 Ye.value / ot.value / nt.value：移动弹窗开、目标分组、进行中 */
    const [moveOpen, setMoveOpen] = useState(false);
    const [moveTarget, setMoveTarget] = useState("");
    const [moving, setMoving] = useState(false);

    /**
     * 标的 ry.value 会过滤「不是我的」画布；我们的 GalleryProject 没有 mine 字段
     * （复刻版目前所有画布都是自己创建的，ownerLabel 只是显示文案），
     * 所以这里直接用当前列表 —— 不为了对齐而造一个恒为 true 的假字段。
     */
    const selectable = projects;
    const allSelected = selectable.length > 0 && selectable.every((p) => selected.has(p.id));

    /** 标的 q6：退出编辑要清掉选择（不留半个状态） */
    const exitEdit = () => {
        setEditing(false);
        setSelected(new Set());
        setMoveOpen(false);
    };

    /** 标的 wA：全选 ↔ 取消全选 */
    const toggleAll = () => {
        setSelected(allSelected ? new Set() : new Set(selectable.map((p) => p.id)));
    };

    /**
     * 标的 kA：打开移动弹窗，并预选目标分组。
     * 预选规则照原文：优先默认分组（若有选中画布不在其中）→ 否则第一个"有人不在其中"的组 → 否则第一个组。
     */
    const openMove = () => {
        if (selected.size === 0) return;
        const ids = [...selected];
        const inGroup = (g: CanvasGroup) => projects.filter((p) => ids.includes(p.id)).some((p) => (p.groupId || "") !== g.id);
        const def = groups.find((g) => g.isDefault);
        const target = (def && inGroup(def) && def) || groups.find((g) => inGroup(g)) || groups[0];
        setMoveTarget(target?.id || "");
        setMoveOpen(true);
    };

    /** 标的 IA：执行移动 → 清选择、退出编辑 */
    const doMove = async () => {
        if (!moveTarget || selected.size === 0 || moving) return;
        setMoving(true);
        try {
            await onMoveCanvases?.([...selected], moveTarget);
            setSelected(new Set());
            setMoveOpen(false);
            setEditing(false);
        } finally {
            setMoving(false);
        }
    };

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
                    {editing ? (
                        /*
                         * 编辑中的整排按钮 —— 照标的 L67088-67108（替换掉正常的那四个）：
                         *   span > b{数量} + small「已选择」
                         *   button 全选/取消全选 · button 清除(disabled) · button.move 移动到…(disabled) · button.done 完成
                         */
                        <div className="gallery-batch-toolbar" {...V}>
                            <span {...V}>
                                <b {...V}>{selected.size}</b>
                                <small {...V}>已选择</small>
                            </span>
                            <button type="button" onClick={toggleAll} {...V}>
                                {allSelected ? "取消全选" : "全选"}
                            </button>
                            <button type="button" disabled={selected.size === 0} onClick={() => setSelected(new Set())} {...V}>
                                清除
                            </button>
                            <button type="button" className="move" disabled={selected.size === 0} onClick={openMove} {...V}>
                                移动到…
                            </button>
                            <button type="button" className="done" onClick={exitEdit} {...V}>
                                完成
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* 外观切换：占据原「云端画布」的位置；样式走现有 .ghost，不新造 */}
                            <button
                                type="button"
                                className="ghost"
                                onClick={onAppearanceToggle}
                                title={`切换到${appearance === "light" ? "深色" : "浅色"}`}
                                {...V}
                            >
                                <span dangerouslySetInnerHTML={{ __html: appearance === "light" ? GALLERY_ICONS.SUN : GALLERY_ICONS.MOON }} {...V} />
                                {appearance === "light" ? "浅色" : "深色"}
                            </button>
                            <button type="button" className="ghost" title="导入完整画布包" {...V}>
                                <span dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.IMPORT_CANVAS }} {...V} />
                                导入画布
                            </button>
                            {/* 标的 L67134：有画布才出现「编辑」；点它进入多选 */}
                            {projects.length > 0 ? (
                                <button type="button" className="ghost gallery-edit-trigger" onClick={() => setEditing(true)} {...V}>
                                    <span dangerouslySetInnerHTML={{ __html: GALLERY_ICONS.EDIT }} {...V} />
                                    编辑
                                </button>
                            ) : null}
                            <button type="button" className="primary" onClick={onCreateCanvas} {...V}>
                                ＋ 新建画布
                            </button>
                        </>
                    )}
                </div>
            </header>

            <div className="grid" {...V}>
                {projects.map((p) => (
                    <ProjectCard
                        key={p.id}
                        project={p}
                        trash={mode === "trash"}
                        /* 编辑模式：卡片左上出现勾选圈，点卡片 = 勾选（标的 Be.value 分支） */
                        selecting={editing && mode !== "trash"}
                        selected={selected.has(p.id)}
                        onToggleSelect={() => {
                            const next = new Set(selected);
                            if (next.has(p.id)) next.delete(p.id);
                            else next.add(p.id);
                            setSelected(next);
                        }}
                        onOpen={() => onOpenProject(p.id)}
                        onClone={onCloneProject ? () => onCloneProject(p.id) : undefined}
                        onRename={onRenameProject ? (title) => onRenameProject(p.id, title) : undefined}
                        onDelete={onDeleteProject ? () => onDeleteProject(p.id) : undefined}
                        onRestore={onRestoreProject ? () => onRestoreProject(p.id) : undefined}
                        onPurge={onPurgeProject ? () => onPurgeProject(p.id) : undefined}
                        busy={busyProjectId === p.id}
                    />
                ))}
            </div>

            {/*
             * 「移动到…」弹窗 —— 照标的 L77388-77435：
             *   div.modal.batch-move-modal[role=dialog][aria-labelledby=batch-move-title]
             *     h2  剪切移动 N 个画布
             *     p.modal-note 画布及其专属素材目录会一起移动到目标分组。
             *     div.batch-group-field > span「目标分组」 + div.batch-group-picker
             *       button(.on) > i(folder 图标) + b(名称) + small(N 个画布) + em(✓)
             *     div.modal-actions > button.ghost 取消 · button.primary 确认移动/移动中…
             */}
            {moveOpen ? (
                <div
                    className="modal-mask"
                    role="presentation"
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !moving) setMoveOpen(false);
                    }}
                    {...V}
                >
                    <div className="modal batch-move-modal" role="dialog" aria-modal="true" aria-labelledby="batch-move-title" {...V}>
                        <h2 id="batch-move-title" {...V}>{`剪切移动 ${selected.size} 个画布`}</h2>
                        <p className="modal-note" {...V}>画布及其专属素材目录会一起移动到目标分组。</p>
                        <div className="batch-group-field" {...V}>
                            <span {...V}>目标分组</span>
                            <div className="batch-group-picker" {...V}>
                                {groups.map((g) => (
                                    <button
                                        key={g.id}
                                        type="button"
                                        className={moveTarget === g.id ? "on" : ""}
                                        disabled={moving}
                                        onClick={() => setMoveTarget(g.id)}
                                        {...V}
                                    >
                                        <i dangerouslySetInnerHTML={{ __html: GALLERY_EXTRA_ICONS.FOLDER }} {...V} />
                                        <b {...V}>{g.name}</b>
                                        <small {...V}>{`${g.canvasCount} 个画布`}</small>
                                        <em {...V}>{moveTarget === g.id ? "✓" : ""}</em>
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="modal-actions" {...V}>
                            <button type="button" className="ghost" disabled={moving} onClick={() => setMoveOpen(false)} {...V}>
                                取消
                            </button>
                            <button type="button" className="primary" disabled={moving || !moveTarget} onClick={() => void doMove()} {...V}>
                                {moving ? "移动中…" : "确认移动"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
