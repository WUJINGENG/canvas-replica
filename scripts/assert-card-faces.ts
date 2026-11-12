/**
 * assert-card-faces.ts —— 「所有卡面是不是真的同一个颜色」的唯一验收。
 *
 * 用户 2026-11-12 定稿：
 *   · 毛玻璃不要
 *   · 浅色要干净（纯白）
 *   · 深色要带点蓝
 *   · 每张卡都一致（含每张卡的下卡片面板）
 *
 * ★ 为什么比"令牌名"不够：`var(--canvas-card-face)` 与 `var(--canvas-unified-node-surface)`
 *   名字不同但值相同 —— 上一轮我就是只比名字才反复误判。这里一律归约到具体 RGBA。
 */
import { readFileSync } from "node:fs";
import { parseRules, effective, tokenMap, resolveColor, rgbaText, type Rgba } from "./lib/cssCascade";

let pass = 0;
let fail = 0;
const ok = (label: string, cond: boolean, extra?: unknown) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${label}${extra !== undefined ? `  ${JSON.stringify(extra)}` : ""}`);
};

const css = readFileSync("src/styles/canvas-app.css", "utf8");
const rules = parseRules(css);

/* 令牌作用域链：卡片都在 .stage 里 */
const LIGHT = tokenMap(rules, [":root", ".stage[data-v-11564ed9]", ".stage"]);
const DARK = tokenMap(rules, [":root", ".theme-dark", ".stage[data-v-11564ed9]", ".stage", ".theme-dark .stage"]);

const ANCESTORS = new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]);

/** 一个面：元素自己的类 + 元素名 */
type Face = { name: string; own: Set<string> };
const mk = (name: string, classes: string[], el = "div"): Face => ({
    name,
    own: new Set([...classes, "data-v-11564ed9", `@${el}`, ...classes.map((c) => c)]),
});

const FACES: Face[] = [
    mk("业务卡（变换/排版/核对…）", ["biz-panel"]),
    mk("图片节点卡", ["image-node"]),
    mk("表格节点卡", ["table-node"]),
    mk("LLM 节点卡", ["llm-node"]),
    mk("拼贴节点卡", ["mosaic-node"]),
    mk("对比节点卡", ["image-compare-node"]),
    mk("空节点占位", ["node-empty"]),
    mk("MJ 卡正文", ["midjourney-card-body"]),
    mk("BOM 下卡片", ["node-params", "bom-panel"], "section"),
    mk("其他卡的下卡片", ["node-params"], "section"),
    mk("生成卡的下卡片", ["node-params", "np-inputs"], "section"),
];

/** 取某个面在指定主题下真正生效的底色 */
function faceColor(f: Face, map: Map<string, string>): { c: Rgba | null; raw: string; sel: string } {
    const w = effective(rules, "background", f.own, ANCESTORS);
    return { c: resolveColor(w.val, map), raw: w.val, sel: w.sel };
}

/* ══════ A 同一个主题下，所有面必须算出同一个 RGBA ══════ */
for (const [label, map, expect] of [
    ["浅色", LIGHT, [255, 255, 255, 1]],
    ["深色", DARK, [34, 36, 42, 1]],
] as Array<[string, Map<string, string>, number[]]>) {
    const got = FACES.map((f) => ({ f, ...faceColor(f, map) }));
    const bad = got.filter((g) => !g.c);
    ok(`A1 ${label}：每个面都能算出具体色`, bad.length === 0, bad.map((b) => b.f.name));

    const uniq = new Set(got.map((g) => rgbaText(g.c)));
    ok(`A2 ${label}：${FACES.length} 个面全部同一个色`, uniq.size === 1, [...uniq]);

    const first = got[0]?.c;
    const same = !!first && first.every((v, i) => Math.abs(v - expect[i]) < 0.51);
    ok(`A3 ${label}：就是规定的那个色（应 ${rgbaText(expect as Rgba)}）`, same, { 实际: rgbaText(first ?? null) });

    ok(`A4 ${label}：全部不透明 α=1（不再透出背后网格）`,
        got.every((g) => g.c && Math.abs(g.c[3] - 1) < 0.001),
        got.filter((g) => g.c && Math.abs(g.c[3] - 1) >= 0.001).map((g) => `${g.f.name}=${rgbaText(g.c)}`));
}

/* ══════ B 浅色纯白 / 深色带蓝（审美要求要能验）══════ */
{
    const light = resolveColor("var(--canvas-card-face)", LIGHT)!;
    const dark = resolveColor("var(--canvas-card-face)", DARK)!;
    ok("B1 浅色卡面是纯白（不发黄）", light[0] === 255 && light[1] === 255 && light[2] === 255, rgbaText(light));
    ok("B2 深色卡面蓝比红高至少 6（带点蓝）", dark[2] - dark[0] >= 6, { 蓝减红: dark[2] - dark[0], 值: rgbaText(dark) });
    /* 三个通道等差递增（r<g<b）才算"偏冷"，不是灰 */
    ok("B3 深色确实是冷调（r ≤ g ≤ b 且 b > r）", dark[0] <= dark[1] && dark[1] <= dark[2] && dark[2] > dark[0], rgbaText(dark));
}

/* ══════ C 毛玻璃：卡片与下卡片面板都不要 ══════ */
{
    const panels = FACES.filter((f) => f.own.has("node-params"));
    for (const p of panels) {
        const w = effective(rules, "backdrop-filter", p.own, ANCESTORS);
        ok(`C1 ${p.name} 没有毛玻璃`, w.val === "" || /none/.test(w.val), w.val);
    }
    const cards = FACES.filter((f) => !f.own.has("node-params"));
    const cardBlur = cards.filter((f) => {
        const w = effective(rules, "backdrop-filter", f.own, ANCESTORS);
        return /blur/.test(w.val);
    });
    ok("C2 所有卡片本体都没有毛玻璃", cardBlur.length === 0, cardBlur.map((c) => c.name));
}

/* ══════ D 一处 owner + 零特例 ══════ */
{
    const decls = (clean: string) => clean.match(/--canvas-card-face\s*:\s*[^;]+/g) || [];
    const cleanCss = css.replace(/\/\*[\s\S]*?\*\//g, "");
    ok("D1 卡面颜色只有 2 处定义（浅 + 深）", decls(cleanCss).length === 2, decls(cleanCss));
    ok("D2 没有任何 BOM 专属的面特例", !/\.node-params\.bom-panel\s*\{[^}]*(background|backdrop-filter)/.test(cleanCss));
    ok("D3 没有 BOM 表头带的单独覆盖", !cleanCss.includes(".bom-ftable-wrap .table-node-grid th"));
    /* 表头带：基于 empty-surface，而 empty-surface 就是卡面 → 同面 */
    const th = effective(rules, "background", new Set(["data-v-11564ed9", "@th"]), new Set([...ANCESTORS, "table-node-grid"]));
    const thColor = resolveColor(th.val, LIGHT)!;
    ok("D4 表头带仍基于同一个面（只是深一档）",
        /--canvas-empty-surface|--canvas-card-face/.test(th.val) && thColor[0] < 255, { 规则: th.sel, 值: th.val, 色: rgbaText(thColor) });
    const face = resolveColor("var(--canvas-card-face)", LIGHT)!;
    ok("D5 表头带比卡面深（是「一档」而不是另一个色相）",
        thColor[0] > 240 && Math.abs(thColor[0] - thColor[2]) < 3 && Math.abs(face[0] - face[2]) < 3,
        { 表头: rgbaText(thColor), 卡面: rgbaText(face) });
}

/* ══════ E 没被缺分号吞掉（历史坑，防再犯）══════ */
{
    const postcss = (await import("postcss")).default;
    const ast = postcss.parse(css, { from: "canvas-app.css" });
    const swallowed: string[] = [];
    ast.walkDecls((d: any) => {
        if (!d.prop.startsWith("--")) return;
        if (/--[\w-]+\s*:/.test(d.value)) swallowed.push(`${d.prop} = ${String(d.value).slice(0, 70)}`);
    });
    ok("E1 全文件没有令牌被缺分号吞掉", swallowed.length === 0, swallowed.slice(0, 3));

    const has = (scope: string, prop: string) => {
        let v = false;
        ast.walkRules((r: any) => {
            if (r.selector.replace(/\s+/g, "") !== scope) return;
            r.walkDecls(prop, () => { v = true; });
        });
        return v;
    };
    ok("E2 :root 真的声明了 --canvas-card-face", has(":root", "--canvas-card-face"));
    ok("E3 .theme-dark 真的声明了 --canvas-card-face", has(".theme-dark", "--canvas-card-face"));
}

console.log(`\n[卡面一致性] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
