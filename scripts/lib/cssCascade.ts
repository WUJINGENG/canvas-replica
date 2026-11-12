/**
 * 正确的 CSS 解析：处理 @media 嵌套，产出「规则 + 所属媒体条件 + 深度」。
 * 目的：算出某个元素在某属性上**最终生效**哪条声明（查字面不等于生效）。
 */
import { readFileSync } from "node:fs";

export type Rule = {
    sel: string;
    body: string;
    /**  enclosing @media / @supports 链（空 = 无条件） */
    at: string;
    pos: number;
    spec: number;
};

export function parseRules(css: string): Rule[] {
    const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const out: Rule[] = [];
    const stack: string[] = []; // 当前的 at 规则链
    let buf = "";
    let bodyStart = -1;
    for (let i = 0; i < src.length; i += 1) {
        const ch = src[i];
        if (ch === "{") {
            const head = buf.trim();
            buf = "";
            if (head.startsWith("@")) {
                stack.push(head);
                bodyStart = -1;
            } else {
                const bodyEnd = matchingBrace(src, i);
                const body = src.slice(i + 1, bodyEnd);
                for (const one of head.split(",").map((s) => s.trim())) {
                    if (!one) continue;
                    out.push({
                        sel: one.replace(/\s+/g, " "),
                        body: body.replace(/\s+/g, " ").trim(),
                        at: stack.join(" "),
                        pos: i,
                        spec: specificity(one),
                    });
                }
                // 记录后跳过整块
                i = bodyEnd;
                if (stack.length) buf = "";
            }
            continue;
        }
        if (ch === "}") {
            stack.pop();
            buf = "";
            continue;
        }
        buf += ch;
    }
    return out;
}

function matchingBrace(s: string, open: number): number {
    let d = 0;
    for (let i = open; i < s.length; i += 1) {
        if (s[i] === "{") d += 1;
        else if (s[i] === "}") {
            d -= 1;
            if (!d) return i;
        }
    }
    return s.length - 1;
}

/** 特异性 (id, class/attr/pseudo-class, element) 合成一个可比较整数 */
export function specificity(sel: string): number {
    const ids = (sel.match(/#[\w-]+/g) || []).length;
    const cls = (sel.match(/\.[\w-]+/g) || []).length;
    const attr = (sel.match(/\[[^\]]+\]/g) || []).length;
    const pseudo = (sel.match(/::?[\w-]+/g) || []).length - (sel.match(/::[\w-]+/g) || []).length;
    const el = (sel.match(/(^|[\s>+~])([a-z][a-z0-9-]*)/gi) || []).length;
    return ids * 10000 + (cls + attr + pseudo) * 100 + el;
}

/**
 * 选择器命中某元素吗（own = 该元素自己的类/属性，anc = 祖先类集合）。
 * 只处理本工程实际会出现的形式：末尾复合 + 可选祖先/父级复合。
 *
 * ⚠ 伪类/伪元素规则（:hover、::-webkit-scrollbar…）一律不参与基础态求解：
 *   它们要么依赖交互状态，要么根本不带类名 —— 带不了类名的话会被误判成
 *   "匹配一切元素"，把无关声明（比如滚动条颜色）当成卡片底色（真踩过这个坑）。
 */
export function matches(sel: string, own: Set<string>, anc: Set<string>): boolean {
    if (sel.includes(":")) return false;
    const parts = sel.split(/[\s>+~]+/).filter(Boolean);
    const last = parts[parts.length - 1];
    /* 末尾复合里声明的类必须全在 own 上 */
    const needCls = [...last.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
    if (!needCls.every((c) => own.has(c))) return false;
    /*
     * 末尾既没有类也没有属性、只有裸元素名（如 `th`、`table td`）：
     * 这种选择器要按**元素名**判，绝不能因为"没有类要检查"就算命中。
     */
    const needAttrs = [...last.matchAll(/\[([\w-]+)/g)].map((x) => x[1]);
    if (!needCls.length && !needAttrs.length) return false;
    if (!needAttrs.every((a) => own.has(a))) return false;
    /* 末尾的裸元素名（如 th、div）：own 里以 "@元素名" 记 */
    const elName = /^([a-z][\w-]*)/i.exec(last)?.[1];
    if (elName && !own.has(`@${elName}`)) return false;
    /* 祖先部分 */
    for (const a of parts.slice(0, -1)) {
        const ac = [...a.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
        const aEl = /^([a-z][\w-]*)/i.exec(a)?.[1];
        if (aEl && !anc.has(`@${aEl}`)) return false;
        if (ac.length && !ac.every((c) => anc.has(c))) return false;
    }
    return true;
}

/** 该元素某属性最终生效的声明 */
export function effective(rules: Rule[], prop: string, own: Set<string>, anc: Set<string>): { val: string; sel: string; at: string } {
    let best: { spec: number; pos: number; val: string; sel: string; at: string } | null = null;
    const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`);
    for (const r of rules) {
        if (!matches(r.sel, own, anc)) continue;
        const m = re.exec(r.body);
        if (!m) continue;
        const val = m[1].trim();
        if (!best || r.spec > best.spec || (r.spec === best.spec && r.pos > best.pos)) {
            best = { spec: r.spec, pos: r.pos, val, sel: r.sel, at: r.at };
        }
    }
    return best ? { val: best.val, sel: best.sel, at: best.at } : { val: "", sel: "", at: "" };
}

export const read = (p: string) => readFileSync(p, "utf8");

/* ══════════ 令牌取值 + 颜色归约（唯一实现，给断言与测量脚本共用）══════════
 *
 * 为什么要放在这里：上一轮我只比"令牌名是否相同"就下结论，结果
 * `var(--canvas-card-face)` 和 `var(--canvas-unified-node-surface)` 名字不同、
 * 值却相同 —— 比名字会误报。必须归约到具体 RGB + α 才算回答了"颜色一不一样"。
 */

/** 按作用域链合并令牌（后面的覆盖前面的），如 [":root", ".theme-dark", ".stage"] */
export function tokenMap(rules: Rule[], scopes: string[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const scope of scopes) {
        for (const r of rules) {
            if (r.sel.replace(/\s+/g, "") !== scope) continue;
            for (const d of r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) map.set(d[1], d[2].trim());
        }
    }
    return map;
}

/** 顺着 var() 链取到最终字面值 */
export function tokenValue(name: string, map: Map<string, string>, depth = 0): string {
    const v = map.get(name);
    if (v === undefined) return "";
    const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v.trim());
    if (!m || depth > 8) return v.trim();
    return tokenValue(m[1], map, depth + 1) || (m[2] ? m[2].trim() : "");
}

export type Rgba = [number, number, number, number];

/** 具体颜色：十六进制 / rgb(a) / 关键字 */
export function toRgba(raw: string): Rgba | null {
    const s = raw.trim().toLowerCase();
    if (s === "transparent") return [0, 0, 0, 0];
    if (s === "white") return [255, 255, 255, 1];
    if (s === "black") return [0, 0, 0, 1];
    let m = /^#([0-9a-f]{3,8})$/.exec(s);
    if (m) {
        let h = m[1];
        if (h.length === 3) h = h.split("").map((c) => c + c).join("");
        if (h.length === 6) h += "ff";
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
    }
    m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) {
        const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        if (p.length < 3) return null;
        return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    return null;
}

/** 把一条 background/color 值归约成具体 RGBA（支持 var 链与 color-mix）*/
export function resolveColor(value: string, map: Map<string, string>): Rgba | null {
    const v = value.trim();
    const vm = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v);
    if (vm) {
        const got = tokenValue(vm[1], map) || vm[2] || "";
        return got ? resolveColor(got, map) : null;
    }
    const cm = /^color-mix\(in srgb\s*,(.+)\)$/i.exec(v);
    if (cm) {
        const parts = cm[1].split(",").map((x) => x.trim());
        const side = (x: string) => {
            const m2 = /^(.*?)[\s]+([\d.]+)%$/.exec(x);
            const raw = m2 ? m2[1].trim() : x;
            const pct = m2 ? Number(m2[2]) / 100 : 0.5;
            return { c: resolveColor(raw, map), p: pct };
        };
        const A = side(parts[0] ?? "");
        const B = side(parts[1] ?? "");
        if (!A.c || !B.c) return null;
        const a = A.p, b = 1 - a;
        return [A.c[0] * a + B.c[0] * b, A.c[1] * a + B.c[1] * b, A.c[2] * a + B.c[2] * b, A.c[3] * a + B.c[3] * b];
    }
    return toRgba(v);
}

/** RGBA → 便于比较/展示的字符串 */
export function rgbaText(c: Rgba | null): string {
    if (!c) return "(算不出)";
    return `rgb(${c.slice(0, 3).map((x) => Math.round(x)).join(",")}) α${c[3].toFixed(2)}`;
}
