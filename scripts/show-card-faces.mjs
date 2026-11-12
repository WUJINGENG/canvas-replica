// scripts/show-card-faces.ts
import { readFileSync } from "node:fs";

// scripts/lib/cssCascade.ts
function parseRules(css2) {
  const src = css2.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [];
  const stack = [];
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
            spec: specificity(one)
          });
        }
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
function matchingBrace(s, open) {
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
function specificity(sel) {
  const ids = (sel.match(/#[\w-]+/g) || []).length;
  const cls = (sel.match(/\.[\w-]+/g) || []).length;
  const attr = (sel.match(/\[[^\]]+\]/g) || []).length;
  const pseudo = (sel.match(/::?[\w-]+/g) || []).length - (sel.match(/::[\w-]+/g) || []).length;
  const el = (sel.match(/(^|[\s>+~])([a-z][a-z0-9-]*)/gi) || []).length;
  return ids * 1e4 + (cls + attr + pseudo) * 100 + el;
}
function matches(sel, own, anc) {
  if (sel.includes(":")) return false;
  const parts = sel.split(/[\s>+~]+/).filter(Boolean);
  const last = parts[parts.length - 1];
  const needCls = [...last.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
  if (!needCls.every((c) => own.has(c))) return false;
  const needAttrs = [...last.matchAll(/\[([\w-]+)/g)].map((x) => x[1]);
  if (!needCls.length && !needAttrs.length) return false;
  if (!needAttrs.every((a) => own.has(a))) return false;
  const elName = /^([a-z][\w-]*)/i.exec(last)?.[1];
  if (elName && !own.has(`@${elName}`)) return false;
  for (const a of parts.slice(0, -1)) {
    const ac = [...a.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
    const aEl = /^([a-z][\w-]*)/i.exec(a)?.[1];
    if (aEl && !anc.has(`@${aEl}`)) return false;
    if (ac.length && !ac.every((c) => anc.has(c))) return false;
  }
  return true;
}
function effective(rules2, prop, own, anc) {
  let best = null;
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`);
  for (const r of rules2) {
    if (!matches(r.sel, own, anc)) continue;
    const m = re.exec(r.body);
    if (!m) continue;
    const val = m[1].trim();
    if (!best || r.spec > best.spec || r.spec === best.spec && r.pos > best.pos) {
      best = { spec: r.spec, pos: r.pos, val, sel: r.sel, at: r.at };
    }
  }
  return best ? { val: best.val, sel: best.sel, at: best.at } : { val: "", sel: "", at: "" };
}

// scripts/show-card-faces.ts
var css = readFileSync("D:/\u5E94\u7528\u76D8/CanvasReplica/src/styles/canvas-app.css", "utf8");
var rules = parseRules(css);
function tokens(scopeSel) {
  const map = /* @__PURE__ */ new Map();
  for (const r of rules) {
    if (r.sel.replace(/\s+/g, "") !== scopeSel) continue;
    for (const d of r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) map.set(d[1], d[2].trim());
  }
  return map;
}
var LIGHT_ROOT = tokens(":root");
var DARK_ROOT = new Map([...LIGHT_ROOT, ...tokens(".theme-dark")]);
var STAGE_L = new Map([...LIGHT_ROOT, ...tokens(".stage[data-v-11564ed9]"), ...tokens(".stage")]);
var STAGE_D = new Map([...DARK_ROOT, ...tokens(".stage[data-v-11564ed9]"), ...tokens(".stage"), ...tokens(".theme-dark .stage")]);
function resolveVal(v, t, depth = 0) {
  const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v.trim());
  if (!m || depth > 8) return v.trim();
  return resolveVal(t.get(m[1]) ?? m[2] ?? "", t, depth + 1);
}
function toRgb(s) {
  const k = s.trim().toLowerCase();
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
function mix(s, t) {
  const inner = /^color-mix\(in srgb\s*,(.+)\)$/is.exec(s.trim());
  if (!inner) return toRgb(resolveVal(s, t));
  const parts = inner[1].split(",").map((x) => x.trim());
  const take = (x) => {
    const m = /^(.*?)[\s]+([\d.]+)%$/.exec(x.trim());
    return { c: mix(m ? m[1].trim() : x, t), p: m ? Number(m[2]) / 100 : NaN };
  };
  const A = take(parts[0]);
  const B = take(parts[1]);
  if (!A.c || !B.c || Number.isNaN(A.p)) return null;
  const a = A.p, b = 1 - a;
  return [A.c[0] * a + B.c[0] * b, A.c[1] * a + B.c[1] * b, A.c[2] * a + B.c[2] * b, A.c[3] * a + B.c[3] * b];
}
var CARDS = [
  ["\u4E1A\u52A1\u5361\uFF08\u53D8\u6362/\u6392\u7248/\u6838\u5BF9\u2026\uFF09", ".biz-panel", /* @__PURE__ */ new Set(["biz-panel", "data-v-11564ed9", "@div"])],
  ["\u56FE\u7247\u8282\u70B9\u5361", ".image-node", /* @__PURE__ */ new Set(["image-node", "data-v-11564ed9", "@div"])],
  ["\u8868\u683C\u8282\u70B9\u5361", ".table-node", /* @__PURE__ */ new Set(["table-node", "data-v-11564ed9", "@div"])],
  ["LLM \u8282\u70B9\u5361", ".llm-node", /* @__PURE__ */ new Set(["llm-node", "data-v-11564ed9", "@div"])],
  ["\u62FC\u8D34\u8282\u70B9\u5361", ".mosaic-node", /* @__PURE__ */ new Set(["mosaic-node", "data-v-11564ed9", "@div"])],
  ["\u97F3\u8272\u8282\u70B9\u5361", ".tone-node", /* @__PURE__ */ new Set(["tone-node", "data-v-d0306df9", "@div"])],
  ["\u5BF9\u6BD4\u8282\u70B9\u5361", ".image-compare-node", /* @__PURE__ */ new Set(["image-compare-node", "data-v-11564ed9", "@div"])],
  ["\u7A7A\u8282\u70B9\u5360\u4F4D", ".node-empty", /* @__PURE__ */ new Set(["node-empty", "data-v-11564ed9", "@div"])],
  ["MJ \u5361\u6B63\u6587", ".midjourney-card-body", /* @__PURE__ */ new Set(["midjourney-card-body", "data-v-11564ed9", "@div"])],
  ["BOM \u4E0B\u5361\u7247", ".node-params.bom-panel", /* @__PURE__ */ new Set(["node-params", "bom-panel", "data-v-11564ed9", "@section"])],
  ["\u5176\u4ED6\u5361\u7684\u4E0B\u5361\u7247", ".node-params", /* @__PURE__ */ new Set(["node-params", "data-v-11564ed9", "@section"])],
  ["\u53D8\u6362\u5361\u6B63\u6587", ".transform-card-body", /* @__PURE__ */ new Set(["transform-card-body", "data-v-11564ed9", "@div"])]
];
for (const [label, t] of [["\u6D45\u8272", STAGE_L], ["\u6DF1\u8272", STAGE_D]]) {
  console.log(`
\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550 ${label}\u6A21\u5F0F \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550`);
  const seen = /* @__PURE__ */ new Map();
  for (const [name, sel, own] of CARDS) {
    const w = effective(rules, "background", own, /* @__PURE__ */ new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]));
    const raw = w.val || "(\u65E0\u58F0\u660E)";
    const c = mix(raw, t);
    const txt = c ? `rgb(${c.slice(0, 3).map((x) => Math.round(x)).join(",")}) \u03B1${c[3].toFixed(2)}` : raw.slice(0, 46);
    console.log(`  ${name.padEnd(14)} ${txt.padEnd(26)} \u2190 ${w.sel.slice(0, 34)}`);
    if (!seen.has(txt)) seen.set(txt, []);
    seen.get(txt).push(name);
  }
  console.log("\n  \u2500\u2500 \u5206\u7EC4\u7ED3\u679C \u2500\u2500");
  [...seen.entries()].forEach(([c, names]) => console.log(`   ${c.padEnd(26)} ${names.join("\u3001")}`));
}
