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
import { parseRules, effective, tokenMap, resolveColor, rgbaText, tokenValue, type Rgba } from "./lib/cssCascade";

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

/* ══════ C 下卡片 = 标准卡面（用户 2026-11-12 三次定稿后的做法：全局一条，零特例）══════
 * 原先这里是「给 BOM 单独打补丁」的两条断言；改成全局统一后，
 * 特例必须为 0，所以这里反过来验「不再有 BOM 专属的面覆盖」。
 */
{
    const panelBlocks = [...clean.matchAll(/\.node-params\[data-v-11564ed9\]\s*\{([^}]*)\}/g)].map((x) => x[1].replace(/\s+/g, " "));
    const joined = panelBlocks.join(" ; ");
    ok("C1 全局面板规则把背景指向唯一 owner", /background:\s*var\(--canvas-card-face\)/.test(joined), panelBlocks.length);
    ok("C2 全局面板规则关掉毛玻璃", /backdrop-filter:\s*none/.test(joined));
    ok("C3 没有任何 BOM 专属的面覆盖（零特例）",
        !/\.node-params\.bom-panel\s*\{[^}]*(background|backdrop-filter)/.test(clean) &&
            !clean.includes(".bom-ftable-wrap .table-node-grid th"));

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

/* ══════ E 级联求解：算「这个元素最终生效的是哪条声明」══════
 *
 * 为什么必须这么验：上一轮我只查了「规则写了没」，结果规则被更靠后的标的规则压住
 * 而没人发现（用户实测：浅色偏黄、深色偏灰 —— 因为毛玻璃没关）。
 * 查字面不等于生效，只有把特异性 + 文件顺序算出来才知道屏幕上是什么。
 * 解析器见 scripts/lib/cssCascade.ts（正确处理 @media 嵌套 —— 早先用正则拆会把
 * 选择器和声明配错对，验出来的"生效值"是假的）。
 */
{
    const rules = parseRules(css);

    /* BOM 下卡片面板：div.node-params.bom-panel[data-v]，祖先 .canvas-app > .stage > .node.kind-panel */
    const panel = new Set(["node-params", "bom-panel", "data-v-11564ed9", "@div"]);
    const anc = new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]);
    /* BOM 上卡片本体：div.biz-panel.bom-card[data-v] */
    const card = new Set(["biz-panel", "bom-card", "data-v-11564ed9", "@div"]);
    /* 普通卡的下面板（没有 bom-panel）*/
    const other = new Set(["node-params", "data-v-11564ed9", "@div"]);

    const win = (prop: string, own: Set<string>) => effective(rules, prop, own, anc);

    /*
     * ⚠ 这里比的是**归约后的具体颜色**，不是令牌名 ——
     *   上一轮只比名字导致反复误判（var(--canvas-card-face) 与 var(--canvas-unified-node-surface)
     *   名字不同、值相同，比名字会报"不一致"）。
     */
    const LIGHT = tokenMap(rules, [":root", ".stage[data-v-11564ed9]", ".stage"]);
    const DARK = tokenMap(rules, [":root", ".theme-dark", ".stage[data-v-11564ed9]", ".stage", ".theme-dark .stage"]);

    const pBg = win("background", panel);
    const cBg = win("background", card);
    ok("E1 下卡片生效底色 = 上卡片生效底色（比归约后的 RGB）",
        rgbaText(resolveColor(pBg.val, LIGHT)) === rgbaText(resolveColor(cBg.val, LIGHT)) &&
            rgbaText(resolveColor(pBg.val, DARK)) === rgbaText(resolveColor(cBg.val, DARK)),
        { 浅面板: rgbaText(resolveColor(pBg.val, LIGHT)), 浅卡片: rgbaText(resolveColor(cBg.val, LIGHT)), 深面板: rgbaText(resolveColor(pBg.val, DARK)), 深卡片: rgbaText(resolveColor(cBg.val, DARK)) });
    ok("E2 生效底色完全不透明（α=1）",
        Math.abs((resolveColor(pBg.val, LIGHT)?.[3] ?? 0) - 1) < 0.001 && Math.abs((resolveColor(pBg.val, DARK)?.[3] ?? 0) - 1) < 0.001,
        { 浅: rgbaText(resolveColor(pBg.val, LIGHT)), 深: rgbaText(resolveColor(pBg.val, DARK)) });

    const pGlass = win("backdrop-filter", panel);
    ok("E3 毛玻璃真的被关掉", pGlass.val === "" || /none/.test(pGlass.val), pGlass);

    const pBorder = win("border", panel);
    const cBorder = win("border", card);
    ok("E4 边框与标准卡一致", pBorder.val.replace(/\s+/g, "") === cBorder.val.replace(/\s+/g, ""), { 面板: pBorder.val, 卡片: cBorder.val });

    const pShadow = win("box-shadow", panel);
    const cShadow = win("box-shadow", card);
    ok("E5 阴影与标准卡一致", pShadow.val.replace(/\s+/g, "") === cShadow.val.replace(/\s+/g, ""), { 面板: pShadow.val, 卡片: cShadow.val });

    /* 圆角同样要归约（var(--r-lg) 就是 16px，比字符串会误报）*/
    const rOf = (v: string, t: Map<string, string>) => (v.trim() === "" ? "" : v.startsWith("var(") ? tokenValue(/var\((--[\w-]+)/.exec(v)![1], t) || v : v);
    const pRadius = rOf(win("border-radius", panel).val, LIGHT);
    const cRadius = rOf(win("border-radius", card).val, LIGHT);
    ok("E6 圆角与标准卡一致（归约后）", pRadius.replace(/\s+/g, "") === cRadius.replace(/\s+/g, ""), { 面板: pRadius, 卡片: cRadius });

    /* 表头带：现在没有 BOM 特例，标的原规则基于 empty-surface，而 empty-surface 就是卡面 */
    const thWin = effective(rules, "background", new Set(["data-v-11564ed9", "@th"]), new Set([...anc, "table-node-grid"]));
    ok("E7 表头带基于同一个面（empty-surface 指向 card-face）",
        /--canvas-empty-surface|--canvas-card-face/.test(thWin.val) && /var\(--canvas-card-face\)/.test(tokenMap(rules, [":root"]).get("--canvas-empty-surface") ?? ""),
        { 规则: thWin.sel, 值: thWin.val });

    /* 所有下卡片面板统一（不再区分 BOM 与其他）*/
    const oBg = win("background", other);
    ok("E8 其他卡的下卡片与 BOM 的下卡片同面",
        rgbaText(resolveColor(oBg.val, LIGHT)) === rgbaText(resolveColor(pBg.val, LIGHT)) &&
            rgbaText(resolveColor(oBg.val, DARK)) === rgbaText(resolveColor(pBg.val, DARK)),
        { 其他: rgbaText(resolveColor(oBg.val, LIGHT)), BOM: rgbaText(resolveColor(pBg.val, LIGHT)) });
    const oGlass = win("backdrop-filter", other);
    ok("E9 其他卡的下卡片也关了毛玻璃（全局一致）", oGlass.val === "" || /none/.test(oGlass.val), oGlass.val);

    /* 标的原毛玻璃规则必须还在文件里（只是被压住，不是被我删）*/
    /* 标的原毛玻璃规则必须还在文件里（只是被压在下面，不是被我删）*/
    ok("E10 标的原毛玻璃规则未删（只被覆盖）",
        rules.some((r) => r.sel === ".node-params[data-v-11564ed9]" && /blur\(20px\)/.test(r.body)));
}

/* ══════ F 卡面不透明 + 令牌声明真的存在（postcss 真解析器）══════
 *
 * 这一节存在的原因是我被骗过一次：用正则查「文件里有没有这行文字」会过，
 * 但浏览器根本不认它是一条声明 —— 因为 :root / .theme-dark 尾巴上**少了分号**，
 * 自定义属性的值可以是几乎任何文本，于是追加在后面的新令牌被整段吞进上一个属性里。
 * 只有真解析器能看出区别。
 */
{
    const postcss = (await import("postcss")).default;
    const ast = postcss.parse(css, { from: "canvas-app.css" });

    const declOf = (selWant: string, prop: string): string | null => {
        let val: string | null = null;
        ast.walkRules((rule) => {
            if (rule.selector.replace(/\s+/g, "") !== selWant) return;
            rule.walkDecls(prop, (d) => { val = d.value.trim(); });
        });
        return val;
    };

    ok("F1 :root 真的声明了 --canvas-card-face", declOf(":root", "--canvas-card-face") !== null, declOf(":root", "--canvas-card-face"));
    ok("F2 .theme-dark 真的声明了 --canvas-card-face", declOf(".theme-dark", "--canvas-card-face") !== null, declOf(".theme-dark", "--canvas-card-face"));
    ok("F3 卡面是不透明实色（六位 hex，不带 alpha）",
        /^#[0-9a-f]{6}$/i.test(declOf(":root", "--canvas-card-face") || "") &&
            /^#[0-9a-f]{6}$/i.test(declOf(".theme-dark", "--canvas-card-face") || ""),
        [declOf(":root", "--canvas-card-face"), declOf(".theme-dark", "--canvas-card-face")]);
    ok("F4 两个 surface 令牌都指向同一个 owner",
        /var\(--canvas-card-face\)/.test(declOf(":root", "--canvas-unified-node-surface") || "") &&
            /var\(--canvas-card-face\)/.test(declOf(":root", "--canvas-empty-surface") || "") &&
            /var\(--canvas-card-face\)/.test(declOf(".theme-dark", "--canvas-unified-node-surface") || ""));

    /* 缺分号的指纹：某个自定义属性的值里又出现了「--某属性:」 */
    const swallowed: string[] = [];
    ast.walkDecls((d) => {
        if (!d.prop.startsWith("--")) return;
        if (/--[\w-]+\s*:/.test(d.value)) swallowed.push(`${d.prop} = ${d.value.slice(0, 80)}`);
    });
    ok("F5 没有任何令牌被缺分号吞掉（全文件扫）", swallowed.length === 0, swallowed.slice(0, 3));

    /* 颜色只写一处：除 owner 外不应再有硬编码的卡面色 */
    const faceHex = (clean.match(/--canvas-card-face\s*:\s*#[0-9a-f]{6}/gi) || []).length;
    ok("F6 卡面颜色只有两处定义（浅 + 深），别处不重复写死", faceHex === 2, faceHex);

    /* 生效值：alpha 必须是 1（不透明才是"根治"，半透明永远取决于背后是什么）*/
    const lightFace = declOf(":root", "--canvas-card-face") || "";
    const darkFace = declOf(".theme-dark", "--canvas-card-face") || "";
    ok("F7 生效卡面无 alpha 通道（不会透网格）",
        lightFace.length === 7 && darkFace.length === 7, { lightFace, darkFace });
}


console.log(`\n[BOM 底色与令牌] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);

