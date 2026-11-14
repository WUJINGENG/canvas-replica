/**
 * assert-hooks-order.mjs —— hooks 顺序静态检查（2026-11-14）
 *
 * 【为什么必须有这份】
 *   LayoutStage 白屏的根因：空态早退 `if (!plan && !loose) { return <空态/> }`
 *   写在 8 个 hooks **之前** → 有数据跑 16 个 hooks、没数据只跑 8 个
 *   → React 抛 `Rendered fewer hooks than expected` → **整页白屏**。
 *
 *   而当时用的外部检查器（工具仓库 s1199）对它报「✅ 全部在首个顶层 return 之前」——
 *   它只认函数体直接层的 return，**不认 `if (...) { return }` 这种带花括号的早退**。
 *   检查器给假绿，比没有检查器更危险。本脚本就是为了补这个洞。
 *
 * 【判据 = React 官方硬规则】
 *   一个组件每次渲染，hooks 的数量和顺序必须完全一致。
 *   违规形态：**组件级 return 出现在最后一个 hook 之前**。
 *
 * 【怎么区分"组件级 return"和"内层函数的 return"】
 *   给每个 `{` 标类型：fn（函数体）/ ctrl（if else for while switch try catch do）/ obj（对象与JSX表达式）。
 *   遇到 return 时看**栈里 fn 的个数**：
 *     · === 1 → 只嵌着组件函数体自己 → 这是组件级 return（要管）
 *     · > 1   → 中间还隔着一层函数（useMemo 回调、事件处理、map 回调）→ 别人的 return（不管）
 *   于是 `useMemo(() => { if (x) return null; ... })` 不会被误判，
 *   而 `if (!plan) { return <空态/> }` 会被抓到。
 *
 * 【怎么找到函数体的 `{`（第一版栽过的坑）】
 *   `export function ContourPreview({ frames, activeId }: Props) {`
 *   里第一个 `{` 是**参数解构**的，不是函数体！第一版用 indexOf("{") 直接取，
 *   边界算错，把同文件其它组件的 hooks 记到本组件名下，报出 9 条误报。
 *   正确判据：参数解构的 `{` 一定在 `(` 内部（圆括号深度 > 0），
 *   函数体的 `{` 一定在参数表 `)` 之后（深度 === 0）→ 按圆括号深度取第一个 depth===0 的 `{`。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src");

const COMPONENT_RE = /^(?:export\s+)?(?:default\s+)?function\s+([A-Z]\w*)|^(?:export\s+)?const\s+([A-Z]\w*)\s*(?::[^=]*)?=\s*(?:function\s*)?(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/;

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) walk(p, out);
        else if (name.endsWith(".tsx")) out.push(p);
    }
    return out;
}

/** 判断 `{` 属于谁：看它前面最近的非空白文本 */
function braceKind(before) {
    const s = before.replace(/\s+$/, "");
    if (!s) return "obj";
    if (/\b(if|for|while|switch|catch|finally|do)\s*\([^)]*\)$/.test(s)) return "ctrl";
    if (/\b(if|for|while|switch|catch|finally|do)$/.test(s)) return "ctrl";
    if (/\belse$/.test(s)) return "ctrl";
    if (/=>\s*$/.test(s)) return "fn";
    if (/\bfunction$/.test(s)) return "fn";
    // 方法/具名函数声明的收尾：`)` 且不是控制语句的括号（上面已排除）
    if (/\)$/.test(s)) return "fn";
    return "obj";
}

/**
 * 扫描一个函数组件，返回 { hooks, returns }（行号从 1 开始）。
 * 找不到组件或函数体就返回 null。
 */
function analyze(text, compName) {
    const lines = text.split(/\r?\n/);
    let start = -1;
    for (let i = 0; i < lines.length; i += 1) {
        const m = lines[i].match(COMPONENT_RE);
        if (!m) continue;
        if ((m[1] ?? m[2]) !== compName) continue;
        start = i;
        break;
    }
    if (start < 0) return null;

    // 组件定义可能跨行（参数写在多行），从定义行往后找 depth===0 的 `{`
    let offset = 0;
    for (let i = 0; i < start; i += 1) offset += lines[i].length + 1;
    const rest = text.slice(offset);

    let depth = 0;
    let bodyOpen = -1;
    for (let i = 0; i < rest.length; i += 1) {
        const c = rest[i];
        if (c === "(") depth += 1;
        else if (c === ")") depth -= 1;
        else if (c === "{" && depth === 0) {
            bodyOpen = i;
            break;
        }
    }
    if (bodyOpen < 0) return null;

    const hooks = [];
    const returns = [];
    const stack = []; // { kind, line }
    let fnCount = 0;
    /**
     * ★行号必须从**函数体那一行**起算。
     *   第一版写 `let line = start + 1`（组件定义行），但我是从 bodyOpen 才开始扫的 ——
     *   参数解构跨多行时（`function X({ a, b }: Props) {` 写成一坨），
     *   定义行和函数体行差十几行，报出来的行号就全偏到参数列表上去了
     *   （实测：ContourPreview 明明没问题，却报"第 91 行有 return"，那是参数名）。
     */
    let line = start + 1 + (rest.slice(0, bodyOpen).match(/\n/g) ?? []).length;
    let prev = "";

    const skipQuoted = (s, j) => {
        const q = s[j];
        let k = j + 1;
        while (k < s.length) {
            if (s[k] === "\\") {
                k += 2;
                continue;
            }
            if (s[k] === q) return k;
            k += 1;
        }
        return k;
    };

    for (let i = bodyOpen; i < rest.length; i += 1) {
        const ch = rest[i];
        if (ch === "\n") {
            line += 1;
            prev = "";
            continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
            i = skipQuoted(rest, i);
            prev += "S";
            continue;
        }
        if (ch === "/" && rest[i + 1] === "/") {
            while (i < rest.length && rest[i] !== "\n") i += 1;
            continue;
        }
        if (ch === "/" && rest[i + 1] === "*") {
            i += 2;
            while (i < rest.length && !(rest[i] === "*" && rest[i + 1] === "/")) {
                if (rest[i] === "\n") line += 1;
                i += 1;
            }
            i += 1;
            continue;
        }
        if (/\s/.test(ch)) continue;

        if (ch === "{") {
            const kind = stack.length === 0 ? "fn" : braceKind(prev);
            stack.push({ kind, line });
            if (kind === "fn") fnCount += 1;
            prev = "";
            continue;
        }
        if (ch === "}") {
            const top = stack.pop();
            if (!top) break; // 组件函数体结束
            if (top.kind === "fn") fnCount -= 1;
            prev = "}";
            continue;
        }
        if (/[A-Za-z_$]/.test(ch)) {
            let j = i;
            while (j < rest.length && /[\w$]/.test(rest[j])) j += 1;
            const word = rest.slice(i, j);
            const dotted = prev.endsWith("."); // 排除 obj.useMemo 之类（本项目不该有，防误判）
            /**
             * ★必须是**调用**才算 hook：`use` + 大写字母 + 紧跟 `(`。
             *   第一版只判 `/^use[A-Z]/`，于是 JSX 里的属性名、变量名全被当成 hook ——
             *   例如 `<FrameView usePen={pen} />` 里的 `usePen` 会算一个 hook，
             *   导致 ContourPreview 明明一个 hook 都没有，却被报"8 个 hooks、早退在 hooks 前"。
             *   判据收紧后：没调 hook 的组件直接跳过（它本来就没有顺序问题）。
             */
            let after = j;
            while (after < rest.length && /\s/.test(rest[after])) after += 1;
            const isCall = rest[after] === "(";
            if (fnCount === 1 && !dotted) {
                if (/^use[A-Z]/.test(word) && isCall) hooks.push({ line, name: word });
                if (word === "return") returns.push({ line, ctrl: stack.some((s) => s.kind === "ctrl") });
            }
            prev = (prev + word).slice(-60);
            i = j - 1;
            continue;
        }
        prev = (prev + ch).slice(-60);
    }
    return { hooks, returns };
}

const files = walk(SRC);
const problems = [];
let checkedCount = 0;

for (const f of files) {
    const text = readFileSync(f, "utf8");
    if (!/\buse[A-Z]/.test(text)) continue;
    const names = new Set();
    for (const m of text.matchAll(new RegExp(COMPONENT_RE.source, "gm"))) names.add(m[1] ?? m[2]);
    for (const n of names) {
        const r = analyze(text, n);
        if (!r || !r.hooks.length) continue; // 不用 hooks 的组件没有本问题
        checkedCount += 1;
        const lastHook = Math.max(...r.hooks.map((h) => h.line));
        for (const x of r.returns) {
            if (x.line < lastHook) {
                problems.push({ file: relative(ROOT, f), name: n, line: x.line, lastHook, hooks: r.hooks.length, ctrl: x.ctrl });
            }
        }
    }
}

console.log(`\n[hooks 顺序] 已检查函数组件 ${checkedCount} 个`);
if (!problems.length) {
    console.log("[hooks 顺序] ✅ 未发现「早退写在 hooks 之前」的组件");
} else {
    for (const p of problems) {
        console.log(
            `  ❌ ${p.file} 「${p.name}」第 ${p.line} 行有 return，但最后一个 hook 在第 ${p.lastHook} 行` +
                `（本组件共 ${p.hooks} 个 hooks）${p.ctrl ? " ← 在 if/else 块里，正是外部 s1199 漏报的那种带花括号早退" : ""}`,
        );
    }
    console.log(
        "\n  为什么是 bug：React 要求一个组件每次渲染 hooks 的数量和顺序完全一致。\n" +
            "  早退在 hooks 之前 → hooks 数量随数据有无变化 → 抛 `Rendered fewer hooks than expected` → 整页白屏。\n" +
            "  正确修法：把早退移到**所有 hooks 之后**（空态照旧显示，只是不能少跑 hooks）。",
    );
}
if (process.argv.includes("--soft")) process.exit(0);
process.exit(problems.length ? 1 : 0);
