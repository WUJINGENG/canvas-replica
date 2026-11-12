/**
 * 把「表格元素自己生效的底色」解析成真实 RGB。
 * 之前只比面板，没算表格自己画了什么 —— 用户看的是表格区域。
 */
import { readFileSync } from "node:fs";
import { parseRules, effective } from "./lib/cssCascade";

const css = readFileSync("D:/应用盘/CanvasReplica/src/styles/canvas-app.css", "utf8");
const rules = parseRules(css);

/* ── 令牌表：:root 与 .theme-dark ── */
function tokens(scopeSel: string): Map<string, string> {
    const map = new Map();
    for (const r of rules) {
        if (r.sel.replace(/\s+/g, "") !== scopeSel) continue;
        for (const d of r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) map.set(d[1], d[2].trim());
    }
    return map;
}
const LIGHT = tokens(":root");
const DARK = new Map([...LIGHT, ...tokens(".theme-dark")]);
/* .stage 上还有覆盖令牌 */
const STAGE = new Map([...LIGHT, ...tokens(".stage[data-v-11564ed9]")]);
const STAGE_DARK = new Map([...STAGE, ...tokens(".theme-dark .stage"), ...tokens(".theme-dark")]);

function resolve(name: string, t: Map<string, string>, depth = 0): string {
    const v = t.get(name);
    if (!v) return "";
    if (depth > 6) return v;
    const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v);
    if (m) return resolve(m[1], t, depth + 1) || m[2] || "";
    return v;
}

/* ── 把 CSS 颜色算成 rgb ── */
function toRgb(str: string): [number, number, number, number] | null {
    const s = str.trim();
    let m = /^#([0-9a-f]{3,8})$/i.exec(s);
    if (m) {
        let h = m[1];
        if (h.length === 3) h = h.split("").map((c) => c + c).join("");
        if (h.length === 6) h += "ff";
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
    }
    m = /^rgba?\(([^)]+)\)$/i.exec(s);
    if (m) {
        const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
        return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    return null;
}

/** 解析 background 值（支持 var / color-mix / 裸色），返回可算的部分 */
function parseBg(value: string, t: Map<string, string>): { rgb?: [number, number, number, number]; note: string } {
    let v = value.trim();
    /* var(--x) */
    const vm = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v);
    if (vm) {
        const got = resolve(vm[1], t);
        const rgb = toRgb(got);
        return rgb ? { rgb, note: `${vm[1]} → ${got}` } : { note: `${vm[1]} → ${got || "(未定义)"}${vm[2] ? " ｜回退 " + vm[2] : ""}` };
    }
    /* color-mix(in srgb, A p%, B) */
    const cm = /^color-mix\(in srgb\s*,\s*(.+?)\s*,\s*(.+?)\)$/i.exec(v);
    if (cm) {
        const part = (x: string) => {
            const mm = /^(.*?)\s+([\d.]+)%$/.exec(x.trim());
            const name = mm ? mm[1].trim() : x.trim();
            const pct = mm ? Number(mm[2]) / 100 : 0.5;
            const r = parseBg(name, t);
            return { r, pct };
        };
        const A = part(cm[1]);
        const B = part(cm[2]);
        if (A.r.rgb && B.r.rgb) {
            const a = A.pct, b = 1 - a;
            const mix = [0, 1, 2].map((i) => A.r.rgb![i] * a + B.r.rgb![i] * b) as [number, number, number];
            const alpha = A.r.rgb![3] * a + B.r.rgb![3] * b;
            return { rgb: [mix[0], mix[1], mix[2], alpha], note: `color-mix(${cm[1]} , ${cm[2]})` };
        }
        return { note: `color-mix 含未定义：${A.r.note} ｜ ${B.r.note}` };
    }
    const rgb = toRgb(v);
    return rgb ? { rgb, note: v } : { note: v };
}

/* ── 三个元素：上卡片 / 下卡片面板 / 表格本体 / 表格单元格 / 表头 ── */
const anc = new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section", "@table", "@tbody", "@tr", "@td", "@th"]);
const TARGETS: Array<[string, Set<string>, string[]]> = [
    ["上卡片本体", new Set(["biz-panel", "bom-card", "data-v-11564ed9", "@div"]), ["background"]],
    ["下卡片面板", new Set(["node-params", "bom-panel", "data-v-11564ed9", "@div"]), ["background", "backdrop-filter"]],
    ["面板内容体", new Set(["bom-panel-body", "data-v-11564ed9", "@div"]), ["background"]],
    ["表格外壳", new Set(["bom-ftable-wrap", "data-v-11564ed9", "@div"]), ["background"]],
    ["网格容器", new Set(["table-node-grid", "scrollable", "review-table-editor", "data-v-11564ed9", "@div"]), ["background"]],
    ["table 元素", new Set(["review-table", "data-v-11564ed9", "@table"]), ["background"]],
    ["单元格 td", new Set(["review-cell", "data-v-11564ed9", "@td"]), ["background"]],
    ["表头 th", new Set(["review-col-head", "data-v-11564ed9", "@th"]), ["background"]],
];

for (const [mode, tmap] of [["浅色", STAGE], ["深色", STAGE_DARK]] as Array<[string, Map<string, string>]>) {
    console.log(`\n════════ ${mode}模式 ════════`);
    for (const [name, own, props] of TARGETS) {
        const line: string[] = [];
        for (const p of props) {
            /* 祖先链要含该元素自己的容器类（表头要能命中 .bom-ftable-wrap 那条）*/
            const w = effective(rules, p, own, new Set([...anc, ...own]));
            if (!w.val) continue;
            if (p === "backdrop-filter") { line.push(`${p}=${w.val} ← 【${w.sel}】`); continue; }
            const r = parseBg(w.val, tmap);
            line.push(`${p}: ${r.rgb ? `rgb(${r.rgb.slice(0, 3).map((x) => Math.round(x)).join(",")}) α${r.rgb[3].toFixed(2)}` : r.note} ← 【${w.sel.slice(0, 52)}】`);
        }
        console.log(`  ${name.padEnd(7)} ${line.join("  ｜  ") || "（没画底 = 透出父层）"}`);
    }
}
