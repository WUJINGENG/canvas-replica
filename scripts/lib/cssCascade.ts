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
