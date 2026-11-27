/**
 * 画布应用根 —— `.canvas-app`。
 *
 * 【证据】
 *   活体 DOM：`<div class="canvas-app" data-v-11564ed9>` 是 `#app` 的唯一子元素，
 *             子节点为 `section.gallery` 与 `div.editor`（同一时刻只显示一个）
 *   反编译 L66743-66760：根渲染为 c("div", { class: X(["canvas-app", {"is-dark": …}]) })
 *   视图切换：setup() 里 `const Z = P("gallery")`（初始 gallery），
 *             点开画布后 `Z.value = "editor"`（L47806 / L47819）
 *
 * 【2026-11-07 职责变更：画布身份在这里闭环】
 *   之前 `title` 写死「基准画布」、`projects` 写死 DEMO、`onCreateCanvas` 只是 `setView("editor")`
 *   —— 新建/打开都不碰后端，等于画布是"假"的（存了刷新也没）。
 *   现在：
 *     · 列表 ← GET /canvas（失败不崩，给空列表 + 错误文案）
 *     · 打开 ← GET /canvas/:id（loadCanvas 已修好 graph 解析与 revision）
 *     · 新建 ← POST /canvas + 命名策略（canvasNaming，手动=未命名画布）
 *     · 编辑器拿真实 canvasId/title/revision/access/初始图，`key={id}` 切画布重挂载
 *   `?view=editor` 保留为**演示直达**（无 session 时用 DEMO 数据，不写后端）。
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { applyAppearance, readMode, resolveAppearance, watchSystemAppearance, writeMode, type ThemeMode } from "./platform/theme";
import { V } from "@/shared/scopes";
import { GalleryView } from "./gallery/GalleryView";
import type { GalleryProject } from "./gallery/types";
import type { NavKey } from "./gallery/GallerySidebar";
import type { CanvasAssetGroup, CanvasGroup } from "./platform/backend";
import { toGalleryProject } from "./gallery/projectAdapter";
/** 打开画布时再加载编辑器，首页不把排版/轮廓/xlsx 打进首屏模块图。 */
const EditorShell = lazy(() =>
    import("./editor/EditorShell").then((m) => ({ default: m.EditorShell })),
);
import { getBackend, type CanvasDoc } from "./platform/backend";
import { nameForNewCanvas } from "./editor/state/canvasNaming";

export type AppView = "gallery" | "editor";

/** 地址栏里的画布参数名（写/读都用这一个常量，避免两处拼错） */
const CANVAS_PARAM = "canvas";

/**
 * 把"当前打开的画布"写进地址栏（或清掉）。
 *
 * 为什么用 replaceState 而不是 pushState：
 *   点画布 → 进编辑器 不是"页面跳转"，不该产生历史记录；否则用户按浏览器返回，
 *   会退到"上一个画布"而不是回列表，与标的的交互不一致。
 */
function setUrlCanvas(canvasId: string | null): void {
    try {
        const url = new URL(window.location.href);
        if (canvasId) url.searchParams.set(CANVAS_PARAM, canvasId);
        else url.searchParams.delete(CANVAS_PARAM);
        window.history.replaceState(null, "", url.toString());
    } catch {
        /* 地址栏操作失败不影响功能（只是刷新后回列表） */
    }
}

/** 地址栏里带的画布 id（没有就空串） */
function canvasIdFromUrl(): string {
    try {
        return new URLSearchParams(window.location.search).get(CANVAS_PARAM) ?? "";
    } catch {
        return "";
    }
}

/** 演示直达（`?view=editor`）用的假画布 id —— 只在没有登录态/画布时垫场 */
const DEMO_CANVAS_ID = "demo-canvas";

export function CanvasAppRoot() {
    /** 标的 Z.value：初始 "gallery"（L39631 附近 `const Z = P("gallery")`） */
    /** 初始视图：默认 gallery（与标的 Z.value 一致）；`?view=editor` 仅供验收/调试直达 */
    const [view, setView] = useState<AppView>(() => {
        return new URLSearchParams(window.location.search).get("view") === "editor" ? "editor" : "gallery";
    });
    /**
     * 外观：platform 层负责"读偏好/系统偏好/写根元素"，本组件只持有状态并派生 is-dark。
     * mode = system/light/dark；resolved = light/dark（system 时跟系统）。
     */
    const [mode, setMode] = useState<ThemeMode>(() => readMode());
    const appearance = resolveAppearance(mode);
    useEffect(() => {
        applyAppearance(appearance);
        writeMode(mode);
        return watchSystemAppearance(() => {
            if (mode === "system") applyAppearance(resolveAppearance(mode));
        });
    }, [mode, appearance]);

    /** 画廊列表（来自后端；失败给空列表，不崩） */
    const [projects, setProjects] = useState<GalleryProject[]>([]);
    /**
     * 回收站（软删除的画布）—— 对齐源项目：删除只是移入回收站，可恢复。
     * 单独一份数据，与主列表互不混杂（源项目 L45218：trash 视图直接读 x.trash）。
     */
    const [trashProjects, setTrashProjects] = useState<GalleryProject[]>([]);
    /** 当前打开的画布文档（null = 没在编辑任何画布，演示直达除外） */
    const [session, setSession] = useState<CanvasDoc | null>(null);
    /** 打开/新建进行中（禁用按钮，防连点建出两张） */
    const [busy, setBusy] = useState(false);
    /** 最近一次失败原因（画廊顶部提示） */
    const [error, setError] = useState<string | null>(null);
    /** 正在执行动作（复制/删除/改名）的画布 id —— 用于禁用该卡按钮，防连点 */
    const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
    /** 标的 Yo.value：Agent 侧栏开合 */
    const [agentOpen, setAgentOpen] = useState(false);
    /** 标的 J.value：侧栏当前导航项 */
    const [nav, setNav] = useState<NavKey>("all");
    /** 标的 me.value：当前选中的分组 id（空 = 不按分组过滤，看全部画布） */
    const [activeGroupId, setActiveGroupId] = useState("");
    /** 画布分组（后端 canvas_groups；默认分组永远存在、不可改名不可删） */
    const [groups, setGroups] = useState<CanvasGroup[]>([]);
    /**
     * 资产库文件清单（按画布分组的文件夹）。
     *
     * ★ 由根组件拉一次，同时供两处用：
     *   · 侧栏「资产库」后面的计数
     *   · 资产库页面的内容
     * 不在页面里再 fetch 一次 —— 同一份数据两个 owner 迟早数字对不上。
     */
    const [assets, setAssets] = useState<CanvasAssetGroup[]>([]);
    const [assetsLoading, setAssetsLoading] = useState(true);
    const [assetsError, setAssetsError] = useState("");

    const refreshAssets = useCallback(async () => {
        setAssetsLoading(true);
        setAssetsError("");
        try {
            setAssets(await getBackend().listCanvasAssets());
        } catch (e) {
            setAssets([]);
            setAssetsError(e instanceof Error ? e.message : String(e));
        } finally {
            setAssetsLoading(false);
        }
    }, []);

    /**
     * 从画布编辑器里点「资产库」按钮 → 回首页并打开资产库。
     * 用户口径：工具条那个按钮和侧栏「资产库」是**同一个入口**。
     */
    const openAssetLibrary = useCallback(() => {
        setAgentOpen(false);
        setView("gallery");
        setSession(null);
        setUrlCanvas(null);
        setActiveGroupId("");
        setNav("assets");
        void refreshAssets();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshAssets]);

    /** 拉列表（唯一实现：打开返回、新建返回、回到首页都调它） */
    const refreshProjects = useCallback(async () => {
        try {
            const list = await getBackend().listProjects();
            setProjects(list.map(toGalleryProject));
            setError(null);
        } catch (e) {
            setProjects([]);
            setError(e instanceof Error ? e.message : String(e));
        }
    }, []);

    useEffect(() => {
        void refreshProjects();
    }, [refreshProjects]);

    /**
     * 启动恢复（只跑一次）：地址栏带 ?canvas=<id> 且本地有登录态 → 自动打开那张画布。
     *
     * 为什么必须放在这里：view 的初值只能靠 URL 判断（useState 里读不到 token/session），
     * 所以先按 URL 判定视图、再用会话恢复数据 —— 两件事分开，读的是同一份真实凭据。
     *
     * 失败处理：画布已被删/无权限 → 清掉 URL 参数，安静停在列表（不弹错、不卡住）。
     * StrictMode 会双跑 effect：用 ref 挡住第二次（否则会重复 loadCanvas）。
     */
    const restoredRef = useRef(false);
    useEffect(() => {
        if (restoredRef.current) return;
        restoredRef.current = true;
        const id = canvasIdFromUrl();
        if (!id) return;
        if (id === DEMO_CANVAS_ID) return; // 演示画布不走后端
        void (async () => {
            try {
                const doc = await getBackend().loadCanvas(id);
                setSession(doc);
                setError(null);
                setView("editor");
            } catch {
                setUrlCanvas(null); // 恢复失败：清参数，停在列表
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /** 打开画布（标的：点项目卡 → 加载文档 → Z.value="editor"） */
    const openProject = useCallback(async (id: string) => {
        setBusy(true);
        try {
            const doc = await getBackend().loadCanvas(id);
            setSession(doc);
            setError(null);
            setView("editor");
            // 把画布身份写进地址栏 → 刷新后还能回到这张画布（否则必回列表）
            setUrlCanvas(doc.id || id);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }, []);

    /**
     * 新建画布（手动入口，用户口径 A）：直接建「未命名画布」秒进，名字事后在顶栏改。
     * 命名策略唯一实现 = canvasNaming.nameForNewCanvas（会话入口将来传 source:"session"）。
     */
    const createCanvas = useCallback(async () => {
        if (busy) return;
        setBusy(true);
        try {
            const title = nameForNewCanvas("manual", {}, projects.map((p) => p.title));
            const doc = await getBackend().createCanvas({ title });
            setSession(doc);
            setError(null);
            setView("editor");
            setUrlCanvas(doc.id);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }, [busy, projects]);

    /**
     * 复制画布：**必须走后端 clone**（后端做深复制 + 身份重映射：
     * 节点 id / 行 rid / origin / 连线端点 / groupId 全换新，数据一字不变）。
     * 前端自己 load 再 save 一份会成为第二份实现 —— 不许。
     */
    const cloneProject = useCallback(
        async (id: string) => {
            if (busyProjectId) return;
            setBusyProjectId(id);
            try {
                await getBackend().cloneCanvas(id);
                await refreshProjects();
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusyProjectId(null);
            }
        },
        [busyProjectId, refreshProjects],
    );

    /** 重命名画布（后端保存强制要 graph+revision，故 backend.renameCanvas 内部读一次再存回） */
    const renameProject = useCallback(
        async (id: string, title: string) => {
            if (busyProjectId) return;
            setBusyProjectId(id);
            try {
                await getBackend().renameCanvas(id, title);
                await refreshProjects();
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusyProjectId(null);
            }
        },
        [busyProjectId, refreshProjects],
    );

    /**
     * 删除画布 = **移入回收站**（对齐源项目 L48591-48599 的确认框与语义）。
     *
     * 源项目原文：
     *   title: "移入回收站"
     *   body:  确定将「标题」移入回收站？之后仍可恢复。
     *   okLabel: "移入回收站"
     * 所以确认文案必须说"可恢复"—— 之前那句「删除后不可恢复」是错的（后端已是软删）。
     */
    const deleteProject = useCallback(
        async (id: string) => {
            if (busyProjectId) return;
            const target = projects.find((p) => p.id === id);
            const name = target?.title ?? "这张画布";
            if (!window.confirm(`确定将「${name}」移入回收站？之后仍可恢复。`)) return;
            setBusyProjectId(id);
            try {
                await getBackend().deleteCanvas(id);
                await Promise.all([refreshProjects(), refreshTrash()]);
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusyProjectId(null);
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [busyProjectId, projects, refreshProjects],
    );

    /**
     * 拉回收站列表。
     * 源项目有缓存节流（trashFetchedAt + 时间窗内不重拉，L9028-9035）；
     * 我们这里由调用方决定何时刷新（删除/恢复/永久删除之后各拉一次）——
     * 列表很小（最多 200 条），多拉一次比"删完看不到变化"体验更划算。
     */
    const refreshTrash = useCallback(async () => {
        try {
            const rows = await getBackend().listTrash();
            setTrashProjects(rows.map(toGalleryProject));
        } catch {
            /* 拉不到就当空，不打断主流程 */
            setTrashProjects([]);
        }
    }, []);

    /** 从回收站恢复（源项目 L9179 restore）*/
    const restoreTrashProject = useCallback(
        async (id: string) => {
            if (busyProjectId) return;
            setBusyProjectId(id);
            try {
                await getBackend().restoreCanvas(id);
                await Promise.all([refreshProjects(), refreshTrash()]);
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusyProjectId(null);
            }
        },
        [busyProjectId, refreshProjects, refreshTrash],
    );

    /** 永久删除（源项目 L9185 purge）—— 这一步不可恢复，必须二次确认 */
    const purgeTrashProject = useCallback(
        async (id: string) => {
            if (busyProjectId) return;
            const target = trashProjects.find((p) => p.id === id);
            const name = target?.title ?? "这张画布";
            if (!window.confirm(`永久删除「${name}」？\n这一步不可恢复，画布和它的附件都会被删掉。`)) return;
            setBusyProjectId(id);
            try {
                await getBackend().purgeCanvas(id);
                await refreshTrash();
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusyProjectId(null);
            }
        },
        [busyProjectId, trashProjects, refreshTrash],
    );

    /** 首次加载顺便拉一次回收站（侧栏要显示真实计数）*/
    useEffect(() => {
        void refreshTrash();
    }, [refreshTrash]);

    /**
     * 拉分组列表。
     * 与 refreshProjects 同一时机（进首页、增删改之后）—— 分组计数由后端算，
     * 前端不自己数画布，避免两处口径（见后端 listCanvasGroups）。
     */
    const refreshGroups = useCallback(async () => {
        try {
            setGroups(await getBackend().listGroups());
        } catch {
            /* 拉不到就清空显示，不打断主流程（错误由列表那边统一报） */
            setGroups([]);
        }
    }, []);

    /** 新建分组（标的 fA：prompt 拿名字 → 建 → 选中新分组） */
    const createGroup = useCallback(async () => {
        const name = window.prompt("新建分组\n例如：沙发、软床");
        const t = (name ?? "").trim();
        if (!t) return;
        try {
            const g = await getBackend().createGroup(t);
            await Promise.all([refreshGroups(), refreshProjects()]);
            setActiveGroupId(g.id);
            setNav("all");
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }, [refreshGroups, refreshProjects]);

    /** 重命名分组（标的 vA：默认分组直接 return，不给改） */
    const renameGroup = useCallback(
        async (id: string, current: string) => {
            if (groups.find((x) => x.id === id)?.isDefault) return;
            const name = window.prompt("重命名分组", current);
            const t = (name ?? "").trim();
            if (!t || t === current) return;
            try {
                await getBackend().renameGroup(id, t);
                await refreshGroups();
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            }
        },
        [groups, refreshGroups],
    );

    /**
     * 删除分组（标的 gA + z6）。
     * mode 由调用方（侧栏的对话框）决定：
     *   · 分组里有画布 → "move" = 画布移到默认分组；"delete" = 画布一起进回收站
     *   · 空分组 → 不传 mode，后端直接删
     * 默认分组由后端拒绝（400），这里不重复判（口径唯一）。
     */
    const deleteGroup = useCallback(
        async (id: string, mode?: "move" | "delete") => {
            try {
                await getBackend().deleteGroup(id, mode);
                if (activeGroupId === id) setActiveGroupId("");
                await Promise.all([refreshGroups(), refreshProjects(), refreshTrash()]);
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            }
        },
        [activeGroupId, refreshGroups, refreshProjects, refreshTrash],
    );

    /** 批量移动画布到分组（标的 IA：移动后清选择、退出编辑，并回报 moved） */
    const moveCanvases = useCallback(
        async (ids: string[], groupId: string) => {
            try {
                const { moved } = await getBackend().moveCanvases(ids, groupId);
                await Promise.all([refreshGroups(), refreshProjects()]);
                setError(null);
                return moved;
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
                return 0;
            }
        },
        [refreshGroups, refreshProjects],
    );

    useEffect(() => {
        void refreshGroups();
        void refreshAssets();
    }, [refreshGroups, refreshAssets]);

    /** 返回画廊（标的 `Ny` L48560–L48590：关 Agent、清临时态、Z.value="gallery"），并刷新列表 */
    const backToGallery = useCallback(() => {
        setAgentOpen(false);
        setView("gallery");
        setSession(null);
        setUrlCanvas(null); // 地址栏也要回列表，否则刷新又跳回画布
        void refreshProjects();
        // 演示直达的 ?view=editor 参数去掉，刷新后仍停在首页
        if (new URLSearchParams(window.location.search).get("view") === "editor") {
            const url = new URL(window.location.href);
            url.searchParams.delete("view");
            window.history.replaceState(null, "", url.toString());
        }
    }, [refreshProjects]);

    return (
        <div className={["canvas-app", appearance === "dark" ? "is-dark" : ""].filter(Boolean).join(" ")} {...V}>
            {view === "gallery" ? (
                <GalleryView
                    version="1.0.351"
                    active={nav}
                    onNav={(k) => {
                        /*
                         * 标的 Yd(view, groupId=null)：切导航项同时清掉分组过滤。
                         * 不清的话，点了「全部画布」却还停在某个分组里（第二个口径）。
                         */
                        setActiveGroupId("");
                        setNav(k);
                    }}
                    projects={projects}
                    onOpenProject={(id) => void openProject(id)}
                    onCreateCanvas={() => void createCanvas()}
                    onCloneProject={(id) => void cloneProject(id)}
                    onRenameProject={(id, title) => void renameProject(id, title)}
                    onDeleteProject={(id) => void deleteProject(id)}
                    trashProjects={trashProjects}
                    onRestoreProject={(id) => void restoreTrashProject(id)}
                    onPurgeProject={(id) => void purgeTrashProject(id)}
                    busyProjectId={busyProjectId}
                    assets={assets}
                    assetsLoading={assetsLoading}
                    assetsError={assetsError}
                    groups={groups}
                    activeGroupId={activeGroupId}
                    onSelectGroup={(id) => {
                        /* 标的 Yd("mine", id)：选分组同时把视图切回画布列表 */
                        setActiveGroupId(id);
                        setNav("all");
                    }}
                    onCreateGroup={() => void createGroup()}
                    onRenameGroup={(id, name) => void renameGroup(id, name)}
                    onDeleteGroup={(id, mode) => void deleteGroup(id, mode)}
                    onMoveCanvases={moveCanvases}
                    appearance={appearance}
                    onAppearanceToggle={() => setMode(appearance === "dark" ? "light" : "dark")}
                />
            ) : (
                <Suspense fallback={<div className="gallery-busy-veil" role="status" aria-label="正在打开画布" {...V} />}>
                    {session ? (
                        <EditorShell
                            /** key = 画布 id：切画布强制重挂载，文档状态不会串（不靠 effect 同步） */
                            key={session.id}
                            canvasId={session.id}
                            title={session.title}
                            revision={session.revision ?? 0}
                            access={session.access}
                            modelNumber={session.modelNumber}
                            supplier={session.supplier}
                            meta={session.meta}
                            initialGraph={session.data}
                            agentOpen={agentOpen}
                            onAgentToggle={() => setAgentOpen((v) => !v)}
                            appearanceMode={appearance}
                            onAppearanceToggle={() => setMode(appearance === "dark" ? "light" : "dark")}
                            onBack={backToGallery}
                            /* 历史面板点画布 → 真的切过去（openProject 已经会 loadCanvas + 更新地址栏）*/
                            onOpenCanvas={(id) => void openProject(id)}
                            onOpenAssetLibrary={openAssetLibrary}
                        />
                    ) : (
                        /**
                         * 演示直达（?view=editor 且没有会话）：用 DEMO 数据垫场，不写后端。
                         * 保留它是因为复刻项目的验收脚本大量依赖 `?view=editor` 直接进画布。
                         */
                        <EditorShell
                            key={DEMO_CANVAS_ID}
                            canvasId={DEMO_CANVAS_ID}
                            title="演示画布"
                            revision={0}
                            access="read"
                            agentOpen={agentOpen}
                            onAgentToggle={() => setAgentOpen((v) => !v)}
                            appearanceMode={appearance}
                            onAppearanceToggle={() => setMode(appearance === "dark" ? "light" : "dark")}
                            onBack={backToGallery}
                            /* 历史面板点画布 → 真的切过去（openProject 已经会 loadCanvas + 更新地址栏）*/
                            onOpenCanvas={(id) => void openProject(id)}
                            onOpenAssetLibrary={openAssetLibrary}
                        />
                    )}
                </Suspense>
            )}
            {/* 失败提示：不弹窗、不阻塞，画布区顶部一条（后端不可达时用户能知道原因） */}
            {error && view === "gallery" ? (
                <div className="gallery-error-bar" role="alert" {...V}>
                    {error}
                </div>
            ) : null}
            {busy ? <div className="gallery-busy-veil" aria-hidden {...V} /> : null}
        </div>
    );
}