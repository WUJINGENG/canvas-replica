/**
 * 把所有「卡片/面板类」元素的生效底色都算出来，回答：现在统一了吗？哪些还没统一？
 * 用真解析器 + 级联求解 + 令牌/color-mix 归约到具体 RGB+α，不看字面。
 */
import { readFileSync } from "node:fs";
import { parseRules, effective } from "./lib/cssCascade";

const css = readFileSync("D:/应用盘/CanvasReplica/src/styles/canvas-app.css", "utf8");
const rules = parseRules(css);

function tokens(scopeSel: string): Map<string, string> {
    const map = new Map();
    for (const r of rules) {
        if (r.sel.replace(/\s+/g, "") !== scopeSel) continue;
        for (const d of r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) map.set(d[1], d[2].trim());
    }
    return map;
}
const LIGHT_ROOT = tokens(":root");
const DARK_ROOT = new Map([...LIGHT_ROOT, ...tokens(".theme-dark")]);
const STAGE_L = new Map([...LIGHT_ROOT, ...tokens(".stage[data-v-11564ed9]"), ...tokens(".stage")]);
const STAGE_D = new Map([...DARK_ROOT, ...tokens(".stage[data-v-11564ed9]"), ...tokens(".stage"), ...tokens(".theme-dark .stage")]);

function resolveVal(v: string, t: Map<string, string>, depth = 0): string {
    const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v.trim());
    if (!m || depth > 8) return v.trim();
    return resolveVal(t.get(m[1]) ?? m[2] ?? "", t, depth + 1);
}
function toRgb(s: string): [number, number, number, number] | null {
    const k = s.trim().toLowerCase();
    /* 关键字也要能算，否则 color-mix(… , transparent) 解析不出来（上一版就卡在这）*/
    if (k === "transparent") return [0, 0, 0, 0];
    if (k === "white") return [255, 255, 255, 1];
    if (k === "black") return [0, 0, 0, 1];
    let m = /^#([0-9a-f]{3,8})$/i.exec(s.trim());
    if (m) {
        let h = m[1];
        if (h.length === 3) h = h.split("").map((c) => c + c).join("");
        if (h.length === 6) h += "ff";
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
    }
    m = /^rgba?\(([^)]+)\)$/i.exec(s.trim());
    if (m) {
        const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    return null;
}
function mix(s: string, t: Map<string, string>): [number, number, number, number] | null {
    const inner = /^color-mix\(in srgb\s*,(.+)\)$/is.exec(s.trim());
    if (!inner) return toRgb(resolveVal(s, t));
    const parts = inner[1].split(",").map((x) => x.trim());
    const take = (x: string) => { const m = /^(.*?)[\s]+([\d.]+)%$/.exec(x.trim()); return { c: mix(m ? m[1].trim() : x, t), p: m ? Number(m[2]) / 100 : NaN }; };
    const A = take(parts[0]);
    const B = take(parts[1]);
    if (!A.c || !B.c || Number.isNaN(A.p)) return null;
    const a = A.p, b = 1 - a;
    return [A.c[0] * a + B.c[0] * b, A.c[1] * a + B.c[1] * b, A.c[2] * a + B.c[2] * b, A.c[3] * a + B.c[3] * b];
}

const CARDS: Array<[string, string, Set<string>]> = [
    ["业务卡（变换/排版/核对…）", ".biz-panel", new Set(["biz-panel", "data-v-11564ed9", "@div"])],
    ["图片节点卡", ".image-node", new Set(["image-node", "data-v-11564ed9", "@div"])],
    ["表格节点卡", ".table-node", new Set(["table-node", "data-v-11564ed9", "@div"])],
    ["LLM 节点卡", ".llm-node", new Set(["llm-node", "data-v-11564ed9", "@div"])],
    ["拼贴节点卡", ".mosaic-node", new Set(["mosaic-node", "data-v-11564ed9", "@div"])],
    ["音色节点卡", ".tone-node", new Set(["tone-node", "data-v-d0306df9", "@div"])],
    ["对比节点卡", ".image-compare-node", new Set(["image-compare-node", "data-v-11564ed9", "@div"])],
    ["空节点占位", ".node-empty", new Set(["node-empty", "data-v-11564ed9", "@div"])],
    ["MJ 卡正文", ".midjourney-card-body", new Set(["midjourney-card-body", "data-v-11564ed9", "@div"])],
    ["BOM 下卡片", ".node-params.bom-panel", new Set(["node-params", "bom-panel", "data-v-11564ed9", "@section"])],
    ["其他卡的下卡片", ".node-params", new Set(["node-params", "data-v-11564ed9", "@section"])],
    ["变换卡正文", ".transform-card-body", new Set(["transform-card-body", "data-v-11564ed9", "@div"])],
];

for (const [label, t] of [["浅色", STAGE_L], ["深色", STAGE_D]] as Array<[string, Map<string, string>]>) {
    console.log(`\n════════════ ${label}模式 ════════════`);
    const seen = new Map<string, string[]>();
    for (const [name, sel, own] of CARDS) {
        const w = effective(rules, "background", own, new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]));
        const raw = w.val || "(无声明)";
        const c = mix(raw, t);
        const txt = c ? `rgb(${c.slice(0, 3).map((x) => Math.round(x)).join(",")}) α${c[3].toFixed(2)}` : raw.slice(0, 46);
        console.log(`  ${name.padEnd(14)} ${txt.padEnd(26)} ← ${w.sel.slice(0, 34)}`);
        if (!seen.has(txt)) seen.set(txt, []);
        seen.get(txt)!.push(name);
    }
    console.log("\n  ── 分组结果 ──");
    [...seen.entries()].forEach(([c, names]) => console.log(`   ${c.padEnd(26)} ${names.join("、")}`));
}
