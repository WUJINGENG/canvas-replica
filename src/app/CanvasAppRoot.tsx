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
 * 【当前阶段】按目标顺序：`.gallery`（第一屏，已完成）+ `.editor`（静态结构已完成），
 *   两者挂在 `.canvas-app` 下用 view 状态切换（等价于标的 Z.value）。
 */
import { useEffect, useState } from "react";
import { applyAppearance, readMode, resolveAppearance, watchSystemAppearance, writeMode, type ThemeMode } from "./platform/theme";
import { V } from "@/shared/scopes";
import { GalleryView, DEMO_PROJECTS } from "./gallery/GalleryView";
import type { NavKey } from "./gallery/GallerySidebar";
import { EditorShell } from "./editor/EditorShell";

export type AppView = "gallery" | "editor";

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
    }, [mode, appearance]);    /** 标的 C.value?.title */
    const [title, setTitle] = useState("基准画布");
    /** 标的 Yo.value：Agent 侧栏开合 */
    const [agentOpen, setAgentOpen] = useState(false);
    /** 标的 J.value：侧栏当前导航项 */
    const [nav, setNav] = useState<NavKey>("all");

    return (
        <>
        <button
            type="button"
            onClick={() => setMode(mode === "system" ? "light" : mode === "light" ? "dark" : "system")}
            title="外观：跟随系统 → 浅色 → 深色（点击循环）"
            style={{
                position: "fixed", left: 12, bottom: 12, zIndex: 9999,
                padding: "6px 12px", borderRadius: 999, cursor: "pointer",
                fontSize: 12,
                border: "1px solid var(--line)",
                background: "var(--control)",
                color: "var(--ink)",
                backdropFilter: "blur(6px)",
            }}
        >
            外观：{mode === "system" ? "跟随系统" : mode === "light" ? "浅色" : "深色"}
        </button>
        <div
            className={["canvas-app", appearance === "dark" ? "is-dark" : ""].filter(Boolean).join(" ")}
            {...V}
        >
            {view === "gallery" ? (
                <GalleryView
                    version="1.0.351"
                    active={nav}
                    onNav={setNav}
                    projects={DEMO_PROJECTS}
                    onOpenProject={(id) => {
                        const p = DEMO_PROJECTS.find((x) => x.id === id);
                        if (p) setTitle(p.title);
                        setView("editor");
                    }}
                    onCreateCanvas={() => setView("editor")}
                />
            ) : (
                <EditorShell
                    title={title}
                    agentOpen={agentOpen}
                    onAgentToggle={() => setAgentOpen((v) => !v)}
                    /**
                     * 源码 `Ny()` L48560–L48590：关 Agent（Yo=false）、清选中与临时态、`Z.value = "gallery"`，
                     * 之后再拉一次项目列表。复刻版没有列表接口，所以只做「关面板 + 回首页」两步。
                     */
                    onBack={() => {
                        setAgentOpen(false);
                        setView("gallery");
                        // 复刻版自有的便利：去掉 ?view=editor 这个验收参数，刷新后仍停在首页
                        if (new URLSearchParams(window.location.search).get("view") === "editor") {
                            const url = new URL(window.location.href);
                            url.searchParams.delete("view");
                            window.history.replaceState(null, "", url.toString());
                        }
                    }}
                />
            )}
        </div>
        </>
    );
}
