/**
 * 提示词里的「@引用」语法 —— **唯一 owner**（不要在别处再写一份正则）。
 *
 * 【源码依据】反编译 app-deobfuscated.js（行号口径 = UTF-8 按 \n 切分，下标 0 = 第 1 行）
 *   EO   L9675  kind → 中文名 {image:图片, video:视频, audio:音频, file:文件}
 *   rl   L9681  序号 → `@图[${n}]`（写入 prompt 的内部占位文本）
 *   hh   L9684  扫出文本里所有 `@图[n]` / `@图n`，并做 1..n 越界过滤
 *   J0   L9723  用回调逐个替换引用 token，重建字符串
 *   n3   L9738  判断文本里是否有第 a 号引用
 *   RO   L9757  把引用换成人类可读的 `@图片1`（按 kind 分别计数），并智能补空格
 *   NO   L9741  光标前是不是正在打 `@`（返回 {start, end, query}）
 *   k7   L60409  把 `@图N` 换成 `@素材名`
 *   E1   L60418  k7(params.prompt, inputs)
 *
 * 为什么单独成文件：正文输入框（PromptRichEditor）、@ 弹窗插入（dc/Nb/Rb）、
 *   拼给模型的完整提示词（RO/N1）、上游取文本（E1/kr）四处都要用同一套规则；
 *   分散写会让「@图3 到底指哪个素材」在不同地方给出不同答案。
 */

/** 源码 EO L9675：kind → 中文名（用于 @图片1 / @视频2 这种人类可读引用） */
export const REFERENCE_KIND_NAME: Record<string, string> = {
    image: "图片",
    video: "视频",
    audio: "音频",
    file: "文件",
};

/** 源码 rl(n) L9681 */
export function referenceToken(index: number): string {
    return `@图[${index}]`;
}

/** 一条引用出现的位置（源码 hh 的返回项） */
export type ReferenceHit = { start: number; end: number; index: number };

/**
 * 源码 hh(text, inputCount) L9684–L9722（整块等价移植）。
 * 支持两种写法：`@图[3]` 与 `@图3`；序号必须在 1..inputCount 内，否则忽略。
 */
export function referenceHits(text: unknown, inputCount: number): ReferenceHit[] {
    const source = String(text || "");
    const hits: ReferenceHit[] = [];
    const pattern = /@图(?:\[(\d+)\]|(\d+))/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source))) {
        const bracket = match[1];
        const bare = match[2];
        if (bracket) {
            const index = Number(bracket);
            if (index >= 1 && index <= inputCount) {
                hits.push({ start: match.index, end: match.index + match[0].length, index });
            }
            continue;
        }
        if (!bare) continue;
        // `@图123` 可能只有前几位是有效序号：从长到短试，取最长的有效值（源码同法）
        let accepted = "";
        for (let take = 1; take <= bare.length; take += 1) {
            const value = Number(bare.slice(0, take));
            if (value >= 1 && value <= inputCount) accepted = bare.slice(0, take);
        }
        if (accepted) {
            hits.push({ start: match.index, end: match.index + 2 + accepted.length, index: Number(accepted) });
        }
    }
    return hits;
}

/** 源码 J0(text, inputCount, replace) L9723 */
export function replaceReferences(text: unknown, inputCount: number, replace: (index: number, hit: ReferenceHit) => string): string {
    const source = String(text || "");
    const hits = referenceHits(source, inputCount);
    if (!hits.length) return source;
    let out = "";
    let cursor = 0;
    for (const hit of hits) {
        out += source.slice(cursor, hit.start);
        out += replace(hit.index, hit);
        cursor = hit.end;
    }
    return out + source.slice(cursor);
}

/** 源码 n3(text, index, inputCount) L9738 */
export function hasReference(text: unknown, index: number, inputCount: number): boolean {
    return referenceHits(text, inputCount).some((hit) => hit.index === index);
}

/** 源码 RO(prompt, inputs, r = inputs) L9757 —— 引用换成 `@图片1` 这种可读文本，并在粘连处补空格 */
export function readableReferences(prompt: unknown, inputs: Array<{ nodeId: string; kind?: string }>, pool = inputs): string {
    return replaceReferences(prompt, inputs.length, (index, hit) => {
        const item = inputs[index - 1];
        if (!item) return referenceToken(index);
        const kind = item.kind || "file";
        let position = pool.filter((other) => (other.kind || "file") === kind).findIndex((other) => other.nodeId === item.nodeId);
        if (position < 0) {
            position = inputs.filter((other) => (other.kind || "file") === kind).findIndex((other) => other.nodeId === item.nodeId);
        }
        const token = position >= 0 ? `@${REFERENCE_KIND_NAME[kind] || REFERENCE_KIND_NAME.file}${position + 1}` : referenceToken(index);
        const next = String(prompt || "").slice(hit.end, hit.end + 1);
        // 源码 L9770：下一个字符不是空白/标点时才补空格
        if (next && !/[\s，。！？、；：,.!?;:)}\]】]/.test(next)) return `${token} `;
        return token;
    });
}

/** 源码 k7(prompt, inputs) L60409 —— `@图N` 换成 `@素材名` */
export function expandReferencesToNames(prompt: unknown, inputs: Array<{ nodeId: string; name?: string; kind?: string }>, nameOf: (item: { nodeId: string; name?: string; kind?: string }) => string): string {
    return replaceReferences(prompt, inputs.length, (index) => {
        const item = inputs[index - 1];
        if (item) return `@${nameOf(item)}`;
        return referenceToken(index);
    });
}

/** 源码 E1(t) L60418 —— 本卡提示词 + 引用展开 */
export function ownPromptText(prompt: unknown, inputs: Array<{ nodeId: string; name?: string; kind?: string }>, nameOf: (item: { nodeId: string; name?: string; kind?: string }) => string): string {
    return expandReferencesToNames(prompt, inputs, nameOf);
}

/** 源码 NO(text, caret, inputCount) L9741 —— 光标前是否正在输入 `@xx` */
export type MentionTrigger = { start: number; end: number; query: string };

export function mentionAtCaret(text: unknown, caret: number, inputCount: number): MentionTrigger | null {
    const source = String(text || "");
    const before = source.slice(0, caret);
    const matched = before.match(/@([^\s@]*)$/);
    if (!matched) return null;
    const start = before.lastIndexOf("@");
    // 源码 L9748：如果这个 @ 已经是一个 `@图[n]` 引用 token 的开头，就不算在打 @
    if (referenceHits(before, inputCount).some((hit) => hit.start === start)) return null;
    return { start, end: caret, query: matched[1] || "" };
}
