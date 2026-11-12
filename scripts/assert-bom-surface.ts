/**
 * assert-bom-surface.ts —— BOM 卡片底色统一 + 语义色令牌化。
 *
 * 用户 2026-11-12 的三点决定：
 *   ① 下卡片统一成标准卡面（不要一张卡上叠三个不同的面）
 *   ② 删掉 .bom-card 里那四行从来没生效的外壳（被 .biz-panel 更高特异性压住）
 *   ③ 唯一的硬编码 #52992e 换成 var(--good)
 *
 * ⚠ 同时必须守住：标的自己的表格规则**一个字都不能改** ——
 *   我们只在 BOM 作用域里覆盖，标的原规则要仍是原样。
 */
import { readFileSync, existsSync } from "node:fs";
import { readdirSync } from "node:fs";
import { join } from "node:path";

let pass = 0;
let fail = 0;
const ok = (label: string, cond: boolean, extra?: unknown) => {
    if (cond) {
        pass += 1;
        return;
    }
    fail += 1;
    console.log(`  ✗ ${label}${extra !== undefined ? `  ${JSON.stringify(extra)}` : ""}`);
};

const css = readFileSync("src/styles/canvas-app.css", "utf8");
const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");

function bodyOf(selExact: string): string {
    /* 压缩过的 CSS 里选择器与 { 之间可能没有空格，所以两种写法都试 */
    for (const needle of [selExact, selExact.replace(/ \{$/, "{")]) {
        const b = bodyOfLoose(needle);
        if (b) return b;
    }
    return "";
}

/** 宽松取块：返回该选择器所有块的拼接（同名规则可能分散多处）*/
function bodyOfLoose(needle: string): string {
    const out: string[] = [];
    let p = 0;
    while (true) {
        const i = clean.indexOf(needle, p);
        if (i < 0) break;
        /* 排除「我的 BOM 覆盖规则」里的子串命中：要求选择器起始位置合法 */
        const prev = clean[i - 1];
        if (prev && /[\w-]/.test(prev)) { p = i + 1; continue; }
        const open = clean.indexOf("{", i);
        let d = 0;
        for (let k = open; k < clean.length; k += 1) {
            if (clean[k] === "{") d += 1;
            else if (clean[k] === "}") { d -= 1; if (!d) { out.push(clean.slice(open + 1, k).replace(/\s+/g, " ")); break; } }
        }
        p = i + needle.length;
    }
    return out.join(" ; ");
}

/** 取「以某选择器**开头**」的块（用于区分 .a.b { 与 .x .a.b {）*/
function bodyStartingWith(prefix: string): string {
    const out: string[] = [];
    const re = new RegExp(`(^|[};])\\s*${prefix.replace(/[.\\[\]{}()*+?^$|]/g, "\\$&")}[^{]*\\{`, "g");
    let m;
    while ((m = re.exec(clean))) {
        const open = m.index + m[0].length;
        let d = 1;
        for (let k = open; k < clean.length && d > 0; k += 1) {
            if (clean[k] === "{") d += 1;
            else if (clean[k] === "}") d -= 1;
            if (d === 0) { out.push(clean.slice(open, k).replace(/\s+/g, " ")); break; }
        }
    }
    return out.join(" ; ");
}

/* ══════ A 硬编码清零 + 语义色成一套 ══════ */
{
    ok("A1 声明里不再有 #52992e（注释文字里可以提）", !/color:\s*#52992e/i.test(clean));
    const good = (clean.match(/var\(--good\)/g) || []).length;
    ok("A2 已核对三处改用 var(--good)", good >= 3, good);
    ok("A3 那句假出处已撤（不再拿它当依据）", !css.includes("同值语义，用我们令牌表达"));
    ok("A4 承认这是我们的功能（注释写明标的没有）", /标的里既没有这个常量名/.test(css));
    ok("A5 --good 与 --danger 同套用法（菜单 on/danger 成对）",
        /color: var\(--good\)/.test(bodyOf(".review-row-menu button.on")) &&
            /color: var\(--danger\)/.test(bodyOf(".review-row-menu button.danger")));
}

/* ══════ B .bom-card 死外壳已删，卡片外观回到标准 ══════ */
{
    const bom = bodyOf(".bom-card {");
    ok("B1 .bom-card 不再写 border", !/border:/.test(bom), bom.slice(0, 90));
    ok("B2 .bom-card 不再写 border-radius", !/border-radius:/.test(bom));
    ok("B3 .bom-card 不再写 background", !/background:/.test(bom));
    ok("B4 .bom-card 不再写 box-shadow", !/box-shadow:/.test(bom));
    ok("B5 内部网格变量与排版保留（用户口径：内部不参与统一）",
        /--bom-gap/.test(bom) && /display: grid/.test(bom) && /padding:/.test(bom));
    ok("B6 标准卡基准仍在（.biz-panel 提供外壳）",
        /border: 1px solid var\(--line\)/.test(bodyOf(".biz-panel[data-v-11564ed9]")) &&
            /background: var\(--canvas-unified-node-surface\)/.test(bodyOf(".biz-panel[data-v-11564ed9]")));
    ok("B7 BOM 卡确实带 biz-panel 类（外壳由它给）",
        /biz-panel \$\{className\}/.test(readFileSync("src/app/editor/business/panel/BizPanelShell.tsx", "utf8")) &&
            /className="bom-card"/.test(readFileSync("src/app/editor/business/bom/BomNode.tsx", "utf8")));
}

/* ══════ C 下卡片底色统一（做法照标的先例，且只在 BOM 作用域）══════ */
{
    /* 同名选择器可能有多块（一条管网格布局、一条管底色），所以看「是否存在某块」而不是取第一块 */
    const npBlocks = bodyStartingWith(".node-params.bom-panel");
    ok("C1 下卡片面板改用标准卡面", /background: ?var\(--canvas-unified-node-surface\)/.test(npBlocks), npBlocks.slice(0, 90));
    const thBlocks = bodyStartingWith(".bom-ftable-wrap .table-node-grid th");
    ok("C2 BOM 表头带基于同一个面算", /color-mix\(in srgb, ?var\(--ink\) 4\.5%, ?var\(--canvas-unified-node-surface\)\)/.test(thBlocks), thBlocks.slice(0, 110));
    ok("C3 覆盖只作用于 BOM 下卡片（选择器带 bom 前缀）", thBlocks.length > 0 && clean.includes(".bom-ftable-wrap .table-node-grid th"));

    /* 关键：标的原规则不能被顺手改掉 ——
       bodyStartingWith 只取「以该选择器开头」的块，所以我那条 .bom-ftable-wrap 前缀的覆盖不算 */
    const origTh = bodyStartingWith(".table-node-grid th[data-v-11564ed9]");
    ok("C4 标的原表头规则一字未改（仍基于 empty-surface）",
        origTh.includes("--canvas-empty-surface") && !origTh.includes("--canvas-unified-node-surface"),
        origTh.slice(0, 110));
    const npBase = bodyStartingWith(".node-params[data-v-11564ed9]");
    ok("C5 没把全局 .node-params 的面改掉（其他卡保持标的原样）",
        npBase.includes("var(--canvas-composer-surface)"), npBase.slice(0, 120));
}

/* ══════ D 表格族与标的仍零差异（防"顺手改坏"）══════ */
{
    const TDIR = "D:/wuxianhuabu/canvas-decompiled/03-样式与入口/css";
    if (existsSync(TDIR)) {
        const target = readdirSync(TDIR).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(TDIR, f), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
        /* 两边都要去掉作用域属性 + 空白 + 大小写，否则拿标的不带空格、我们带空格比，永远判不过 */
        const norm = (s: string) => s.replace(/\[data-v-[0-9a-f]+\]/g, "").replace(/\s+/g, "").toLowerCase();
        const mineNorm = norm(clean);

        /* 标的原规则（去掉作用域标记后）必须能在我们这里原样找到 */
        const tTh = target.match(/\.table-node-grid th\[[^\]]*\]\{[^}]*\}/);
        ok("D1 标的 th 规则在我们文件中仍存在", !!tTh);
        if (tTh) {
            const found = [...clean.matchAll(/\.table-node-grid th(?:\[[^\]]*\])?\{[^}]*\}/g)].some((x) => norm(x[0]) === norm(tTh[0]));
            ok("D2 我们的 th 规则与标的逐字一致（未被改动）", found, tTh[0].replace(/\s+/g, " ").slice(0, 100));
        }
        const tGrid = target.match(/\.table-node-grid\[[^\]]*\]\{[^}]*\}/);
        ok("D3 表格外壳仍与标的一致", !tGrid || mineNorm.includes(norm(tGrid[0])), tGrid ? tGrid[0].replace(/\s+/g, " ").slice(0, 90) : "(无)");
    } else {
        ok("D0 标的 CSS 目录存在", false, TDIR);
    }
}

console.log(`\n[BOM 底色与令牌] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
