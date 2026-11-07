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
import { useCallback, useEffect, useState } from "react";
import { applyAppearance, readMode, resolveAppearance, watchSystemAppearance, writeMode, type ThemeMode } from "./platform/theme";
import { V } from "@/shared/scopes";
import { GalleryView } from "./gallery/GalleryView";
import type { GalleryProject } from "./gallery/types";
import type { NavKey } from "./gallery/GallerySidebar";
import { toGalleryProject } from "./gallery/projectAdapter";
import { EditorShell } from "./editor/EditorShell";
import { getBackend, type CanvasDoc } from "./platform/backend";
import { nameForNewCanvas } from "./editor/state/canvasNaming";

export type AppView = "gallery" | "editor";

/** 演示直达（`?view=editor`）用的假画布 id —— 只在没有登录态/画布时垫场 */
const DEMO_CANVAS_ID = "demo-canvas";

export function CanvasAppRoot() {
    /** 标的 Z.value：初始 "gallery"（L39631 附近 `const Z = P("gallery")`） */
    /** 初始视图：默认 gallery（与标的 Z.value 一致）；`?view=editor` 仅供验收/调试直达 */
    const [view, setView] = useState<AppView>(() =>
        new URLSearchParams(window.location.search).get("view") === "editor" ? "editor" : "gallery",
    );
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

    /** 打开画布（标的：点项目卡 → 加载文档 → Z.value="editor"） */
    const openProject = useCallback(async (id: string) => {
        setBusy(true);
        try {
            const doc = await getBackend().loadCanvas(id);
            setSession(doc);
            setError(null);
            setView("editor");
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

    /** 删除画布（二次确认在调用处，防误删） */
    const deleteProject = useCallback(
        async (id: string) => {
            if (busyProjectId) return;
            const target = projects.find((p) => p.id === id);
            const name = target?.title ?? "这张画布";
            if (!window.confirm(`删除画布「${name}」？\n删除后不可恢复。`)) return;
            setBusyProjectId(id);
            try {
                await getBackend().deleteCanvas(id);
                await refreshProjects();
                setError(null);
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusyProjectId(null);
            }
        },
        [busyProjectId, projects, refreshProjects],
    );

    /** 返回画廊（标的 `Ny` L48560–L48590：关 Agent、清临时态、Z.value="gallery"），并刷新列表 */
    const backToGallery = useCallback(() => {
        setAgentOpen(false);
        setView("gallery");
        setSession(null);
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
                    onNav={setNav}
                    projects={projects}
                    onOpenProject={(id) => void openProject(id)}
                    onCreateCanvas={() => void createCanvas()}
                    onCloneProject={(id) => void cloneProject(id)}
                    onRenameProject={(id, title) => void renameProject(id, title)}
                    onDeleteProject={(id) => void deleteProject(id)}
                    busyProjectId={busyProjectId}
                    appearance={appearance}
                    onAppearanceToggle={() => setMode(appearance === "dark" ? "light" : "dark")}
                />
            ) : session ? (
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
                />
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