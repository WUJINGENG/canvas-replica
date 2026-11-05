/**
 * 画布应用的 scoped 组件表（1.0.351+10351-d32f7a1c）。
 *
 * 【证据】反编译产物 `canvas-decompiled/13-画布应用反编译/entry.js` 里 23 处
 *   `const <wrapper> = ni(<inner>, [["__scopeId","data-v-<scope>"]])`
 * 每个 scope 在应用 CSS `DpuTZ_H6.css` 里的规则命中数一并记下（权重参考）。
 *
 * 【用法】组件根元素输出 `{...v(scope)}`；Vue 的 scoped 属性本质就是普通 HTML 属性。
 */

/** 主组件 scope —— `.canvas-app` / `.editor` / `.topbar` / `.stage` 等 180 个元素都用它 */
export const MAIN_SCOPE = "11564ed9";

export type ScopeEntry = {
    /** 反编译代码里的 wrapper 变量名（可回溯） */
    wrapper: string;
    /** 反编译代码里的组件选项变量名 */
    inner: string;
    /** 该 scope 在应用 CSS 里的规则命中数 */
    cssHits: number;
};

/**
 * 23 个组件。`main` 已确认为画布应用根组件（L39615 起，`setup()` 内 `P("gallery")` 等）。
 * 其余 22 个是子组件，等复刻到对应界面时再启用，**不预先挂 scope**（避免自造）。
 */
export const SCOPES: Record<string, ScopeEntry> = {
    main: { wrapper: "bP", inner: "Sbe", cssHits: 3396 },
    "a18ec37f": { wrapper: "Yw", inner: "yW", cssHits: 695 },
    "925294b3": { wrapper: "YV", inner: "ZV", cssHits: 236 },
    "a25d9e74": { wrapper: "BZ", inner: "FZ", cssHits: 203 },
    "67f2499d": { wrapper: "$B", inner: "MB", cssHits: 199 },
    "8fd592a9": { wrapper: "NS", inner: "sF", cssHits: 118 },
    "a60e4cf9": { wrapper: "v3", inner: "XY", cssHits: 82 },
    "31b0a27d": { wrapper: "qW", inner: "zW", cssHits: 51 },
    "440471c5": { wrapper: "ND", inner: "ED", cssHits: 51 },
    cbfebcd1: { wrapper: "pj", inner: "cj", cssHits: 43 },
    dae99cf9: { wrapper: "kY", inner: "wY", cssHits: 36 },
    "6746b0ab": { wrapper: "eY", inner: "QZ", cssHits: 29 },
    b40123bc: { wrapper: "vO", inner: "fO", cssHits: 27 },
    d0306df9: { wrapper: "SX", inner: "$X", cssHits: 26 },
    "73cc7971": { wrapper: "AG", inner: "_G", cssHits: 22 },
    "318af3a4": { wrapper: "$J", inner: "MJ", cssHits: 17 },
    "0752ce9a": { wrapper: "zM", inner: "zH", cssHits: 16 },
    a7bafb1c: { wrapper: "ZM", inner: "FD", cssHits: 10 },
    "488d44ce": { wrapper: "_3", inner: "AJ", cssHits: 8 },
    c2f8c719: { wrapper: "L3", inner: "QJ", cssHits: 8 },
    e945195d: { wrapper: "OX", inner: "DX", cssHits: 8 },
    "7ca2ea45": { wrapper: "HJ", inner: "RJ", cssHits: 7 },
    c8cfa5ee: { wrapper: "_t", inner: "pU", cssHits: 2 },
};

/** 生成 scoped 属性对象：`v("main")` → `{ "data-v-11564ed9": "" }` */
export function v(scopeKey: keyof typeof SCOPES): Record<string, string> {
    const entry = SCOPES[scopeKey];
    const id = scopeKey === "main" ? MAIN_SCOPE : scopeKey;
    if (!entry) throw new Error(`未知 scope: ${String(scopeKey)}`);
    return { [`data-v-${id}`]: "" };
}

/** 主组件 scope 的属性（最常用，单独导出） */
export const V = { "data-v-11564ed9": "" } as const;

/** CSS 变量对象 → React style（TS 不认识 `--xxx` 键） */
export function cssVars(vars: Record<string, string>): React.CSSProperties {
    return vars as unknown as React.CSSProperties;
}
