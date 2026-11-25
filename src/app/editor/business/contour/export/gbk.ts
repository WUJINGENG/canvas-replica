/**
 * contour/export/gbk.ts —— 文本 → GBK 字节（**无依赖**，逐字搬源项目 contourforge/lib/dxfWrite.ts 的编码段）
 *
 * 为什么要 GBK（源项目口径，2026-09 用户确认）：
 *   DXF 写成 R12（AC1009）+ `$DWGCODEPAGE ANSI_936`，中文必须是 GBK 字节，
 *   否则 CAD / ET 打开就是乱码（源项目"导出后名称乱码"的根因）。
 *
 * ⚠ 浏览器只有 TextDecoder('gbk')（解码），没有 GBK 编码器：
 *   首次遇到非 ASCII 时把 GBK 双字节空间逐对解码一次，建"字符 → 字节"反查表并缓存。
 *   查不到的字符写 '?' —— 宁可少一个字，也不写出坏字节让整个文件打不开。
 */

const REPLACEMENT = "\uFFFD";
let gbkMap: Map<string, [number, number]> | null = null;

/** 建表（懒加载 + 缓存；环境不支持 gbk 时返回空表 → 中文退化为 '?'）*/
function getGbkMap(): Map<string, [number, number]> {
    if (gbkMap) return gbkMap;
    const map = new Map<string, [number, number]>();
    try {
        const dec = new TextDecoder("gbk", { fatal: false });
        const buf = new Uint8Array(2);
        for (let hi = 0x81; hi <= 0xfe; hi++) {
            for (let lo = 0x40; lo <= 0xfe; lo++) {
                if (lo === 0x7f) continue; // GBK 未定义尾字节
                buf[0] = hi;
                buf[1] = lo;
                const ch = dec.decode(buf);
                // 合法对：解出恰好一个非替换字符，且没登记过（同字取小编码，保持稳定）
                if (ch.length === 1 && ch !== REPLACEMENT && !map.has(ch)) map.set(ch, [hi, lo]);
            }
        }
    } catch {
        // 环境不支持 gbk → 保持空表
    }
    gbkMap = map;
    return map;
}

/** 文本 → GBK 字节（可打印 ASCII 原样；中文查表；查不到写 '?'）—— 源项目 encodeGbk 逐字 */
export function encodeGbk(text: string): number[] {
    const s = String(text ?? "");
    const out: number[] = [];
    const needMap = /[^\x00-\x7F]/.test(s);
    const map = needMap ? getGbkMap() : null;
    for (const ch of s) {
        const code = ch.codePointAt(0) ?? 0;
        if (code >= 0x20 && code <= 0x7e) {
            out.push(code);
            continue;
        }
        if (ch === "\n") {
            out.push(0x0a);
            continue;
        }
        const pair = map?.get(ch);
        if (pair) {
            out.push(pair[0], pair[1]);
            continue;
        }
        out.push(0x3f); // '?' 兜底
    }
    return out;
}

/**
 * 一段文本里**写不进 GBK** 的字符（会被写成 '?'）。
 * 新增（源项目没有）：只用于导出完成提示"有 n 个字写成了 ?"，不影响字节。
 */
export function gbkMissingChars(text: string): string[] {
    const s = String(text ?? "");
    if (!/[^\x00-\x7F]/.test(s)) return [];
    const map = getGbkMap();
    const miss: string[] = [];
    for (const ch of s) {
        const code = ch.codePointAt(0) ?? 0;
        if ((code >= 0x20 && code <= 0x7e) || ch === "\n") continue;
        if (!map.has(ch)) miss.push(ch);
    }
    return miss;
}
