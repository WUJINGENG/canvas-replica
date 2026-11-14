/**
 * assert-hooks-order.mjs —— hooks 顺序检查（用 TypeScript 真 AST，2026-11-14 重写）
 *
 * 【要抓的问题】React 硬规则：一个组件每次渲染，hooks 的数量和顺序必须完全一致。
 *   违规形态 = **组件级 return 出现在最后一个 hook 之前**（数据有无会改变 hooks 数量）。
 *   真实事故：LayoutStage 的空态 `if (!plan && !loose) { return <空态/> }` 写在 8 个 hooks
 *   之前 → 断线时 hooks 从 16 掉到 8 → `Rendered fewer hooks than expected` → 整页白屏。
 *
 * 【为什么重写】
 *   第一版是手写字符扫描器（自己配括号、自己跳字符串）。它连续出错：
 *     ① 把参数解构的 `{` 当函数体 ② 行号偏移 ③ 把 `usePen` 这类标识符当 hook
 *     ④ 嵌套模板字符串（ContourPreview.tsx:134 那种 `` `a${b ? `c` : ""}` ``）打乱配对，
 *        于是把**下一个组件 FrameView 的 hooks** 记到 ContourPreview 名下，报了个不存在的违规。
 *   教训：**语法问题必须用语法器解**。项目本来就依赖 typescript（tsc 在跑），
 *   直接用它解析 AST，JSX 里的箭头函数、模板字符串、类型注解全都天然处理，零猜测。
 *
 * 【判据（AST 版，可靠）】
 *   遍历组件函数体：
 *     · 遇到**嵌套函数**（箭头函数 / 函数表达式 / 方法）→ **不下钻**
 *       → useMemo/useEffect 回调里的 return、事件处理函数里的 return 都不算组件级 ✓
 *     · 遇到 CallExpression 且名字形如 useXxx → 记一个 hook
 *     · 遇到 ReturnStatement → 记一个组件级 return
 *   违规 = 存在 return 的行号 < 最后一个 hook 的行号。
 */
import { readdirSync, statSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src");

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) walk(p, out);
        else if (name.endsWith(".tsx")) out.push(p);
    }
    return out;
}

const isComponentName = (n) => /^[A-Z]/.test(n);

/** 函数名（声明式 / const 箭头式）*/
function componentNameOf(node) {
    if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) {
        return node.name ? node.name.text : null;
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && isComponentName(node.name.text)) {
        return node.name.text;
    }
    return null;
}

/** 表达式是不是 hook 调用 */
function hookNameOfCall(node) {
    if (!ts.isCallExpression(node)) return null;
    const callee = node.expression;
    let name = null;
    if (ts.isIdentifier(callee)) name = callee.text;
    else if (ts.isPropertyAccessExpression(callee)) name = callee.name.text; // obj.useXxx 也算调用形态
    if (!name || !/^use[A-Z]/.test(name)) return null;
    return name;
}

/**
 * 在组件函数体内收集 hooks 与 returns。
 * 关键：**不进入嵌套函数**（那层的 return 属于别人）。
 */
function collect(sf, body) {
    const hooks = [];
    const returns = [];
    const lineOf = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;

    const visit = (node) => {
        // 嵌套函数边界：箭头函数 / 函数表达式 / 方法声明 → 不下钻
        if (node !== body && (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isClassDeclaration(node))) {
            return;
        }
        const h = hookNameOfCall(node);
        if (h) {
            hooks.push({ line: lineOf(node.getStart(sf)), name: h });
            return; // hook 回调里的东西属于回调，不属组件体
        }
        if (ts.isReturnStatement(node)) {
            returns.push({ line: lineOf(node.getStart(sf)) });
        }
        ts.forEachChild(node, visit);
    };
    visit(body);
    return { hooks, returns };
}

const problems = [];
let checked = 0;

for (const file of walk(SRC)) {
    const text = readFileSync(file, "utf8");
    if (!/\buse[A-Z]/.test(text)) continue;
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

    const decls = [];
    for (const stmt of sf.statements) {
        const list = ts.isExportDeclaration(stmt) ? null : null;
        void list;
        if (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) {
            const n = componentNameOf(stmt);
            if (n && !ts.isClassDeclaration(stmt)) decls.push({ name: n, node: stmt });
        }
        if (ts.isVariableStatement(stmt)) {
            for (const d of stmt.declarationList.declarations) {
                const n = componentNameOf(d);
                if (n && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
                    decls.push({ name: n, node: d.initializer });
                }
            }
        }
    }

    for (const { name, node } of decls) {
        const body = node.body;
        if (!body || !ts.isBlock(body)) continue; // 简写箭头/非块体不管
        const { hooks, returns } = collect(sf, body);
        if (!hooks.length) continue; // 不调 hook 的组件没有本问题
        checked += 1;
        const lastHook = Math.max(...hooks.map((h) => h.line));
        for (const r of returns) {
            if (r.line < lastHook) {
                problems.push({ file: relative(ROOT, file), name, line: r.line, lastHook, hookCount: hooks.length });
            }
        }
    }
}

console.log(`\n[hooks 顺序] 已检查调用 hook 的函数组件 ${checked} 个`);
if (!problems.length) {
    console.log("[hooks 顺序] ✅ 未发现「早退写在 hooks 之前」的组件");
} else {
    for (const p of problems) {
        console.log(
            `  ❌ ${p.file} 「${p.name}」第 ${p.line} 行 return，但最后一个 hook 在第 ${p.lastHook} 行（本组件 ${p.hookCount} 个 hooks）`,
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
