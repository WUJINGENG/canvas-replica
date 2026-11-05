/**
 * 主题能力（platform 层）—— 与框架无关的浏览器能力，不属于画布逻辑。
 *
 * 事实依据（反编译 L7378-7410）：画布只观察根元素主题状态。
 * 我们独立成产品后：这里提供"读系统偏好 / 持久化 / 写根元素 / 监听变化"，
 * 具体 UI（开关放哪）由调用方决定，本模块不涉及任何布局或外壳概念。
 */
export type Appearance = "light" | "dark";
export type ThemeMode = "system" | "light" | "dark";
import { readStore, writeStore } from "./storage";
const KEY = "ccs-os:appearance";

export function systemPrefersDark(): boolean {
    try { return !!window.matchMedia?.("(prefers-color-scheme: dark)").matches; } catch { return false; }
}

export function readMode(): ThemeMode {
    try {
        // 优先级：URL 参数 > 本地保存 > 跟随系统
        // （之前把 localStorage 放前面，导致 ?theme=light 被旧偏好覆盖，页面一直深色）
        const q = new URLSearchParams(window.location.search).get("theme");
        if (q === "light" || q === "dark") return q;
        const v = readStore(KEY);
        if (v === "light" || v === "dark" || v === "system") return v;
    } catch { /* ignore */ }
    return "system";
}

export function writeMode(mode: ThemeMode): void {
    writeStore(KEY, mode);
}

export function resolveAppearance(mode: ThemeMode): Appearance {
    if (mode === "light" || mode === "dark") return mode;
    return systemPrefersDark() ? "dark" : "light";
}

/** 写根元素：变量类 + 原生控件配色（两者必须一致） */
export function applyAppearance(appearance: Appearance): void {
    const el = document.documentElement;
    el.classList.toggle("theme-dark", appearance === "dark");
    el.dataset.theme = appearance;
    el.style.colorScheme = appearance === "dark" ? "dark" : "light";
}

/** 系统偏好变化监听（mode=system 时才有意义） */
export function watchSystemAppearance(cb: () => void): () => void {
    try {
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        mq.addEventListener("change", cb);
        return () => mq.removeEventListener("change", cb);
    } catch { return () => {}; }
}
