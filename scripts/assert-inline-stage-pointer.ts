/**
 * assert-inline-stage-pointer.ts —— 卡片下方面板里的「内嵌排版画布」必须收得到指针事件。
 *
 * 回归对象（2026-11-26）：排版卡内嵌画布点零件不选中、拖不动、框选/平移全失效，只有滚轮缩放能用。
 * 根因：DropPanel 在面板根上用**原生** stopPropagation 截停 pointerdown/move/up，
 *   而 React 18+ 把指针事件委托在 root 容器 → LayoutStage 的 React onPointerDown/Move/Up 永远收不到；
 *   滚轮是 stageCamera 绑在 SVG 上的原生监听，所以只有它活着。
 *
 * 这里钉两件事：
 *   A 舞台让位：从面板/排版画布里按下，事件边界判定「指针归元素自己」，舞台不拖卡、不框选；
 *     卡片正文本身仍归舞台（不能一刀切让位）。
 *   B 不许再用原生截停去「挡舞台」：src 里任何非 window/document 元素上的原生
 *     pointerdown/pointermove/pointerup 监听，处理函数都不能 stopPropagation。
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isPointerOwnedTarget, POINTER_OWNERS, WHEEL_OWNERS } from "@/app/editor/interaction/eventBoundary";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail: unknown = "") {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
}

/* ── 最小元素模型：只支持本测试用到的选择器（标签 / .类 / 复合类 / [属性] / 后代 "a b"）── */
type FakeEl = { tag: string; cls: string[]; attrs: Record<string, string>; parent: FakeEl | null; closest(sel: string): FakeEl | null };
function matchSimple(el: FakeEl, simple: string): boolean {
    const attr = /^\[([\w-]+)(?:='([^']*)')?\]$/.exec(simple);
    if (attr) return attr[2] === undefined ? attr[1] in el.attrs : el.attrs[attr[1]] === attr[2];
    const m = /^([a-z][\w-]*)?((?:\.[\w-]+)*)(\[[^\]]+\])?$/i.exec(simple);
    if (!m) return false;
    if (m[1] && m[1].toLowerCase() !== el.tag) return false;
    const need = (m[2] || "").split(".").filter(Boolean);
    if (!need.every((c) => el.cls.includes(c))) return false;
    return m[3] ? matchSimple(el, m[3]) : true;
}
function matches(el: FakeEl, sel: string): boolean {
    const parts = sel.trim().split(/\s+/);
    if (!matchSimple(el, parts[parts.length - 1])) return false;
    let cur = el.parent;
    for (let i = parts.length - 2; i >= 0; i--) {
        while (cur && !matchSimple(cur, parts[i])) cur = cur.parent;
        if (!cur) return false;
        cur = cur.parent;
    }
    return true;
}
function el(tag: string, cls: string, parent: FakeEl | null, attrs: Record<string, string> = {}): FakeEl {
    const node: FakeEl = {
        tag,
        cls: cls.split(/\s+/).filter(Boolean),
        attrs,
        parent,
        closest(sel: string) {
            const alts = sel.split(",");
            for (let cur: FakeEl | null = node; cur; cur = cur.parent) if (alts.some((a) => matches(cur!, a))) return cur;
            return null;
        },
    };
    return node;
}

/* 默认态：面板就地渲染在卡片 DOM 内（layoutNode → DropPanel → LayoutStage） */
const stage = el("div", "stage", null);
const card = el("div", "node", stage, { "data-card-id": "n1" });
const cardBody = el("div", "node-body", card);
const anchor = el("div", "generation-params-anchor", card);
const panel = el("section", "node-params", anchor);
const panelPad = el("div", "layout-params", panel);
const layoutStage = el("div", "layout-stage", panel);
const svg = el("svg", "layout-stage-svg", layoutStage);
const part = el("path", "", el("g", "", svg, { "data-placement-key": "r1-0-0", "data-rid": "r1" }));
/* 展开态：portal 到 .stage，不在卡片里 */
const anchorX = el("div", "generation-params-anchor expanded", stage);
const backdrop = el("div", "fullscreen-composer-backdrop", anchorX);
const svgX = el("svg", "layout-stage-svg", el("div", "layout-stage", el("section", "node-params expanded", anchorX)));

ok("A1 内嵌画布的零件上按下 → 舞台让位（不拖卡）", isPointerOwnedTarget(part as unknown as EventTarget));
ok("A2 内嵌画布空白处按下 → 舞台让位（框选归画布）", isPointerOwnedTarget(svg as unknown as EventTarget));
ok("A3 面板非画布区域按下 → 舞台让位（不把卡片拖走）", isPointerOwnedTarget(panelPad as unknown as EventTarget));
ok("A4 展开态画布 → 舞台让位", isPointerOwnedTarget(svgX as unknown as EventTarget));
ok("A5 展开态遮罩 → 舞台让位（否则 preventDefault 吞掉关闭 click）", isPointerOwnedTarget(backdrop as unknown as EventTarget));
ok("A6 卡片正文仍归舞台（可拖卡）", !isPointerOwnedTarget(cardBody as unknown as EventTarget));
ok("A7 空目标不让位", !isPointerOwnedTarget(null));
ok("A8 面板外壳在滚轮名单里（面板内滚轮不缩放外层画布）", (WHEEL_OWNERS as readonly string[]).includes(".generation-params-anchor"));
ok("A9 面板外壳与排版画布都在指针名单里", [".generation-params-anchor", ".layout-stage"].every((s) => (POINTER_OWNERS as readonly string[]).includes(s)));

/* ── B：src 里不许用原生 stopPropagation 截停指针事件（会掐断 React 委托）── */
function walk(dir: string, out: string[]) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p, out);
        else if (/\.(ts|tsx)$/.test(name)) out.push(p);
    }
    return out;
}
const offenders: string[] = [];
for (const file of walk("src", [])) {
    const text = readFileSync(file, "utf8");
    const re = /([\w.]+)\.addEventListener\(\s*["'](pointerdown|pointermove|pointerup)["']\s*,\s*([\w.]+)/g;
    for (let m = re.exec(text); m; m = re.exec(text)) {
        const [, receiver, type, handler] = m;
        if (/^(window|document)$/.test(receiver)) continue;
        const def = new RegExp(`(?:const|let|function)\\s+${handler.split(".").pop()}\\b[^\\n]*\\n?[^\\n]*stopPropagation\\(`).exec(text);
        if (def) offenders.push(`${file}: ${receiver}.addEventListener("${type}", ${handler})`);
    }
}
ok("B1 没有元素级原生 pointer 监听做 stopPropagation", offenders.length === 0, offenders);

console.log(`assert-inline-stage-pointer: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);