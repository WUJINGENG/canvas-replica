/**
 * canvasNaming.ts — 新建画布「叫什么名字」的**唯一实现**（纯函数，无 React / 无请求）
 *
 * 【为什么要单独一层（用户口径 2026-11-07）】
 *   · 手动入口：直接建「未命名画布」秒进画布，名字事后在顶栏改（Figma / 源项目习惯）；
 *   · 会话入口：从对话/上传发起时**自动命名**，不该也丢一堆"未命名"。
 *   两个入口若各写一段命名逻辑，迟早不一致（这就是本项目反复踩的"第二 owner"）。
 *   所以：**入口只区分来源（source），名字一律由这里按策略产出**。
 *
 * 【扩展方式】加新入口（从模板建、从分享包导入…）时：
 *   ① 在 CanvasCreateSource 加一个枚举值；
 *   ② 在 nameForNewCanvas 加一条分支。
 *   别在调用点写 string 拼接。
 */

/** 新建画布的来源 —— 决定命名策略 */
export type CanvasCreateSource =
    /** 手动：画廊「＋ 新建画布」 */
    | "manual"
    /** 会话：从对话/上传发起（自动命名） */
    | "session";

/**
 * 命名素材（按优先级取用；缺就往下掉）。
 * 都取不到时兜底「未命名画布」——**任何情况下都不会起空名字**。
 */
export type CanvasNameHint = {
    /** 画布型号（最可靠：用户认的是型号，例如 18MM-507890461106） */
    modelNumber?: string;
    /** 上传文件名（去掉扩展名后使用） */
    fileName?: string;
    /** 会话首条消息（截断使用） */
    sessionTitle?: string;
};

/** 手动新建的默认名前缀 */
export const UNTITLED = "未命名画布";

/** 会话名截断长度（太长的首条消息当名字会撑破卡片） */
const SESSION_TITLE_MAX = 20;

/** 去掉文件扩展名（"a.b.dxf" → "a.b"；"nodot" → "nodot"） */
function stripExtension(name: string): string {
    const trimmed = name.trim();
    const dot = trimmed.lastIndexOf(".");
    // 点在最前面（.gitignore）或没有点 → 原样
    return dot > 0 ? trimmed.slice(0, dot) : trimmed;
}

/** 压掉多余空白与首尾空白 */
function tidy(text: string): string {
    return text.replace(/[\s\u3000]+/g, " ").trim();
}

/**
 * 同名去重：已有「未命名画布」→ 返回「未命名画布 2」；已有 2 → 3。
 * 只对**完全同名的基名**生效（不碰用户自己起的名字）。
 */
function withUniqueSuffix(base: string, existing: readonly string[]): string {
    const taken = new Set(existing.map((t) => tidy(t)));
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base} ${n}`)) n += 1;
    return `${base} ${n}`;
}

/**
 * 给新建画布起名（唯一入口）。
 *
 * @param source   来源：manual 用默认名；session 按 hint 自动命名
 * @param hint     命名素材（仅 session 用）
 * @param existing 当前已有画布标题（用于同名去重；不传则不去重）
 */
export function nameForNewCanvas(
    source: CanvasCreateSource,
    hint: CanvasNameHint = {},
    existing: readonly string[] = [],
): string {
    if (source === "manual") {
        return withUniqueSuffix(UNTITLED, existing);
    }
    // session：型号 > 文件名 > 会话标题 > 兜底
    const model = tidy(hint.modelNumber ?? "");
    if (model) return withUniqueSuffix(model, existing);

    const file = tidy(stripExtension(hint.fileName ?? ""));
    if (file) return withUniqueSuffix(file, existing);

    const session = tidy(hint.sessionTitle ?? "").slice(0, SESSION_TITLE_MAX);
    if (session) return withUniqueSuffix(session, existing);

    return withUniqueSuffix(UNTITLED, existing);
}