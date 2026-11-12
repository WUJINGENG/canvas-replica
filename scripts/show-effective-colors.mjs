// scripts/show-effective-colors.ts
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
function matches(sel, own, anc2) {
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
    if (aEl && !anc2.has(`@${aEl}`)) return false;
    if (ac.length && !ac.every((c) => anc2.has(c))) return false;
  }
  return true;
}
function effective(rules2, prop, own, anc2) {
  let best = null;
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`);
  for (const r of rules2) {
    if (!matches(r.sel, own, anc2)) continue;
    const m = re.exec(r.body);
    if (!m) continue;
    const val = m[1].trim();
    if (!best || r.spec > best.spec || r.spec === best.spec && r.pos > best.pos) {
      best = { spec: r.spec, pos: r.pos, val, sel: r.sel, at: r.at };
    }
  }
  return best ? { val: best.val, sel: best.sel, at: best.at } : { val: "", sel: "", at: "" };
}

// scripts/show-effective-colors.ts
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
var LIGHT = tokens(":root");
var DARK = new Map([...LIGHT, ...tokens(".theme-dark")]);
var STAGE = new Map([...LIGHT, ...tokens(".stage[data-v-11564ed9]")]);
var STAGE_DARK = new Map([...STAGE, ...tokens(".theme-dark .stage"), ...tokens(".theme-dark")]);
function resolve(name, t, depth = 0) {
  const v = t.get(name);
  if (!v) return "";
  if (depth > 6) return v;
  const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v);
  if (m) return resolve(m[1], t, depth + 1) || m[2] || "";
  return v;
}
function toRgb(str) {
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
function parseBg(value, t) {
  let v = value.trim();
  const vm = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v);
  if (vm) {
    const got = resolve(vm[1], t);
    const rgb2 = toRgb(got);
    return rgb2 ? { rgb: rgb2, note: `${vm[1]} \u2192 ${got}` } : { note: `${vm[1]} \u2192 ${got || "(\u672A\u5B9A\u4E49)"}${vm[2] ? " \uFF5C\u56DE\u9000 " + vm[2] : ""}` };
  }
  const cm = /^color-mix\(in srgb\s*,\s*(.+?)\s*,\s*(.+?)\)$/i.exec(v);
  if (cm) {
    const part = (x) => {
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
      const mix = [0, 1, 2].map((i) => A.r.rgb[i] * a + B.r.rgb[i] * b);
      const alpha = A.r.rgb[3] * a + B.r.rgb[3] * b;
      return { rgb: [mix[0], mix[1], mix[2], alpha], note: `color-mix(${cm[1]} , ${cm[2]})` };
    }
    return { note: `color-mix \u542B\u672A\u5B9A\u4E49\uFF1A${A.r.note} \uFF5C ${B.r.note}` };
  }
  const rgb = toRgb(v);
  return rgb ? { rgb, note: v } : { note: v };
}
var anc = /* @__PURE__ */ new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section", "@table", "@tbody", "@tr", "@td", "@th"]);
var TARGETS = [
  ["\u4E0A\u5361\u7247\u672C\u4F53", /* @__PURE__ */ new Set(["biz-panel", "bom-card", "data-v-11564ed9", "@div"]), ["background"]],
  ["\u4E0B\u5361\u7247\u9762\u677F", /* @__PURE__ */ new Set(["node-params", "bom-panel", "data-v-11564ed9", "@div"]), ["background", "backdrop-filter"]],
  ["\u9762\u677F\u5185\u5BB9\u4F53", /* @__PURE__ */ new Set(["bom-panel-body", "data-v-11564ed9", "@div"]), ["background"]],
  ["\u8868\u683C\u5916\u58F3", /* @__PURE__ */ new Set(["bom-ftable-wrap", "data-v-11564ed9", "@div"]), ["background"]],
  ["\u7F51\u683C\u5BB9\u5668", /* @__PURE__ */ new Set(["table-node-grid", "scrollable", "review-table-editor", "data-v-11564ed9", "@div"]), ["background"]],
  ["table \u5143\u7D20", /* @__PURE__ */ new Set(["review-table", "data-v-11564ed9", "@table"]), ["background"]],
  ["\u5355\u5143\u683C td", /* @__PURE__ */ new Set(["review-cell", "data-v-11564ed9", "@td"]), ["background"]],
  ["\u8868\u5934 th", /* @__PURE__ */ new Set(["review-col-head", "data-v-11564ed9", "@th"]), ["background"]]
];
for (const [mode, tmap] of [["\u6D45\u8272", STAGE], ["\u6DF1\u8272", STAGE_DARK]]) {
  console.log(`
\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550 ${mode}\u6A21\u5F0F \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550`);
  for (const [name, own, props] of TARGETS) {
    const line = [];
    for (const p of props) {
      const w = effective(rules, p, own, /* @__PURE__ */ new Set([...anc, ...own]));
      if (!w.val) continue;
      if (p === "backdrop-filter") {
        line.push(`${p}=${w.val} \u2190 \u3010${w.sel}\u3011`);
        continue;
      }
      const r = parseBg(w.val, tmap);
      line.push(`${p}: ${r.rgb ? `rgb(${r.rgb.slice(0, 3).map((x) => Math.round(x)).join(",")}) \u03B1${r.rgb[3].toFixed(2)}` : r.note} \u2190 \u3010${w.sel.slice(0, 52)}\u3011`);
    }
    console.log(`  ${name.padEnd(7)} ${line.join("  \uFF5C  ") || "\uFF08\u6CA1\u753B\u5E95 = \u900F\u51FA\u7236\u5C42\uFF09"}`);
  }
}
