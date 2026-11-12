// scripts/assert-card-faces.ts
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
function tokenMap(rules2, scopes) {
  const map = /* @__PURE__ */ new Map();
  for (const scope of scopes) {
    for (const r of rules2) {
      if (r.sel.replace(/\s+/g, "") !== scope) continue;
      for (const d of r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) map.set(d[1], d[2].trim());
    }
  }
  return map;
}
function tokenValue(name, map, depth = 0) {
  const v = map.get(name);
  if (v === void 0) return "";
  const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v.trim());
  if (!m || depth > 8) return v.trim();
  return tokenValue(m[1], map, depth + 1) || (m[2] ? m[2].trim() : "");
}
function toRgba(raw) {
  const s = raw.trim().toLowerCase();
  if (s === "transparent") return [0, 0, 0, 0];
  if (s === "white") return [255, 255, 255, 1];
  if (s === "black") return [0, 0, 0, 1];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    if (h.length === 6) h += "ff";
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
  }
  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (p.length < 3) return null;
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return null;
}
function resolveColor(value, map) {
  const v = value.trim();
  const vm = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(v);
  if (vm) {
    const got = tokenValue(vm[1], map) || vm[2] || "";
    return got ? resolveColor(got, map) : null;
  }
  const cm = /^color-mix\(in srgb\s*,(.+)\)$/i.exec(v);
  if (cm) {
    const parts = cm[1].split(",").map((x) => x.trim());
    const side = (x) => {
      const m2 = /^(.*?)[\s]+([\d.]+)%$/.exec(x);
      const raw = m2 ? m2[1].trim() : x;
      const pct = m2 ? Number(m2[2]) / 100 : 0.5;
      return { c: resolveColor(raw, map), p: pct };
    };
    const A = side(parts[0] ?? "");
    const B = side(parts[1] ?? "");
    if (!A.c || !B.c) return null;
    const a = A.p, b = 1 - a;
    return [A.c[0] * a + B.c[0] * b, A.c[1] * a + B.c[1] * b, A.c[2] * a + B.c[2] * b, A.c[3] * a + B.c[3] * b];
  }
  return toRgba(v);
}
function rgbaText(c) {
  if (!c) return "(\u7B97\u4E0D\u51FA)";
  return `rgb(${c.slice(0, 3).map((x) => Math.round(x)).join(",")}) \u03B1${c[3].toFixed(2)}`;
}

// scripts/assert-card-faces.ts
var pass = 0;
var fail = 0;
var ok = (label, cond, extra) => {
  if (cond) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${label}${extra !== void 0 ? `  ${JSON.stringify(extra)}` : ""}`);
};
var css = readFileSync("src/styles/canvas-app.css", "utf8");
var rules = parseRules(css);
var LIGHT = tokenMap(rules, [":root", ".stage[data-v-11564ed9]", ".stage"]);
var DARK = tokenMap(rules, [":root", ".theme-dark", ".stage[data-v-11564ed9]", ".stage", ".theme-dark .stage"]);
var ANCESTORS = /* @__PURE__ */ new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]);
var mk = (name, classes, el = "div") => ({
  name,
  own: /* @__PURE__ */ new Set([...classes, "data-v-11564ed9", `@${el}`, ...classes.map((c) => c)])
});
var FACES = [
  mk("\u4E1A\u52A1\u5361\uFF08\u53D8\u6362/\u6392\u7248/\u6838\u5BF9\u2026\uFF09", ["biz-panel"]),
  mk("\u56FE\u7247\u8282\u70B9\u5361", ["image-node"]),
  mk("\u8868\u683C\u8282\u70B9\u5361", ["table-node"]),
  mk("LLM \u8282\u70B9\u5361", ["llm-node"]),
  mk("\u62FC\u8D34\u8282\u70B9\u5361", ["mosaic-node"]),
  mk("\u5BF9\u6BD4\u8282\u70B9\u5361", ["image-compare-node"]),
  mk("\u7A7A\u8282\u70B9\u5360\u4F4D", ["node-empty"]),
  mk("MJ \u5361\u6B63\u6587", ["midjourney-card-body"]),
  mk("BOM \u4E0B\u5361\u7247", ["node-params", "bom-panel"], "section"),
  mk("\u5176\u4ED6\u5361\u7684\u4E0B\u5361\u7247", ["node-params"], "section"),
  mk("\u751F\u6210\u5361\u7684\u4E0B\u5361\u7247", ["node-params", "np-inputs"], "section")
];
function faceColor(f, map) {
  const w = effective(rules, "background", f.own, ANCESTORS);
  return { c: resolveColor(w.val, map), raw: w.val, sel: w.sel };
}
for (const [label, map, expect] of [
  ["\u6D45\u8272", LIGHT, [255, 255, 255, 1]],
  ["\u6DF1\u8272", DARK, [34, 36, 42, 1]]
]) {
  const got = FACES.map((f) => ({ f, ...faceColor(f, map) }));
  const bad = got.filter((g) => !g.c);
  ok(`A1 ${label}\uFF1A\u6BCF\u4E2A\u9762\u90FD\u80FD\u7B97\u51FA\u5177\u4F53\u8272`, bad.length === 0, bad.map((b) => b.f.name));
  const uniq = new Set(got.map((g) => rgbaText(g.c)));
  ok(`A2 ${label}\uFF1A${FACES.length} \u4E2A\u9762\u5168\u90E8\u540C\u4E00\u4E2A\u8272`, uniq.size === 1, [...uniq]);
  const first = got[0]?.c;
  const same = !!first && first.every((v, i) => Math.abs(v - expect[i]) < 0.51);
  ok(`A3 ${label}\uFF1A\u5C31\u662F\u89C4\u5B9A\u7684\u90A3\u4E2A\u8272\uFF08\u5E94 ${rgbaText(expect)}\uFF09`, same, { \u5B9E\u9645: rgbaText(first ?? null) });
  ok(
    `A4 ${label}\uFF1A\u5168\u90E8\u4E0D\u900F\u660E \u03B1=1\uFF08\u4E0D\u518D\u900F\u51FA\u80CC\u540E\u7F51\u683C\uFF09`,
    got.every((g) => g.c && Math.abs(g.c[3] - 1) < 1e-3),
    got.filter((g) => g.c && Math.abs(g.c[3] - 1) >= 1e-3).map((g) => `${g.f.name}=${rgbaText(g.c)}`)
  );
}
{
  const light = resolveColor("var(--canvas-card-face)", LIGHT);
  const dark = resolveColor("var(--canvas-card-face)", DARK);
  ok("B1 \u6D45\u8272\u5361\u9762\u662F\u7EAF\u767D\uFF08\u4E0D\u53D1\u9EC4\uFF09", light[0] === 255 && light[1] === 255 && light[2] === 255, rgbaText(light));
  ok("B2 \u6DF1\u8272\u5361\u9762\u84DD\u6BD4\u7EA2\u9AD8\u81F3\u5C11 6\uFF08\u5E26\u70B9\u84DD\uFF09", dark[2] - dark[0] >= 6, { \u84DD\u51CF\u7EA2: dark[2] - dark[0], \u503C: rgbaText(dark) });
  ok("B3 \u6DF1\u8272\u786E\u5B9E\u662F\u51B7\u8C03\uFF08r \u2264 g \u2264 b \u4E14 b > r\uFF09", dark[0] <= dark[1] && dark[1] <= dark[2] && dark[2] > dark[0], rgbaText(dark));
}
{
  const panels = FACES.filter((f) => f.own.has("node-params"));
  for (const p of panels) {
    const w = effective(rules, "backdrop-filter", p.own, ANCESTORS);
    ok(`C1 ${p.name} \u6CA1\u6709\u6BDB\u73BB\u7483`, w.val === "" || /none/.test(w.val), w.val);
  }
  const cards = FACES.filter((f) => !f.own.has("node-params"));
  const cardBlur = cards.filter((f) => {
    const w = effective(rules, "backdrop-filter", f.own, ANCESTORS);
    return /blur/.test(w.val);
  });
  ok("C2 \u6240\u6709\u5361\u7247\u672C\u4F53\u90FD\u6CA1\u6709\u6BDB\u73BB\u7483", cardBlur.length === 0, cardBlur.map((c) => c.name));
}
{
  const decls = (clean) => clean.match(/--canvas-card-face\s*:\s*[^;]+/g) || [];
  const cleanCss = css.replace(/\/\*[\s\S]*?\*\//g, "");
  ok("D1 \u5361\u9762\u989C\u8272\u53EA\u6709 2 \u5904\u5B9A\u4E49\uFF08\u6D45 + \u6DF1\uFF09", decls(cleanCss).length === 2, decls(cleanCss));
  ok("D2 \u6CA1\u6709\u4EFB\u4F55 BOM \u4E13\u5C5E\u7684\u9762\u7279\u4F8B", !/\.node-params\.bom-panel\s*\{[^}]*(background|backdrop-filter)/.test(cleanCss));
  ok("D3 \u6CA1\u6709 BOM \u8868\u5934\u5E26\u7684\u5355\u72EC\u8986\u76D6", !cleanCss.includes(".bom-ftable-wrap .table-node-grid th"));
  const th = effective(rules, "background", /* @__PURE__ */ new Set(["data-v-11564ed9", "@th"]), /* @__PURE__ */ new Set([...ANCESTORS, "table-node-grid"]));
  const thColor = resolveColor(th.val, LIGHT);
  ok(
    "D4 \u8868\u5934\u5E26\u4ECD\u57FA\u4E8E\u540C\u4E00\u4E2A\u9762\uFF08\u53EA\u662F\u6DF1\u4E00\u6863\uFF09",
    /--canvas-empty-surface|--canvas-card-face/.test(th.val) && thColor[0] < 255,
    { \u89C4\u5219: th.sel, \u503C: th.val, \u8272: rgbaText(thColor) }
  );
  const face = resolveColor("var(--canvas-card-face)", LIGHT);
  ok(
    "D5 \u8868\u5934\u5E26\u6BD4\u5361\u9762\u6DF1\uFF08\u662F\u300C\u4E00\u6863\u300D\u800C\u4E0D\u662F\u53E6\u4E00\u4E2A\u8272\u76F8\uFF09",
    thColor[0] > 240 && Math.abs(thColor[0] - thColor[2]) < 3 && Math.abs(face[0] - face[2]) < 3,
    { \u8868\u5934: rgbaText(thColor), \u5361\u9762: rgbaText(face) }
  );
}
{
  const postcss = (await import("postcss")).default;
  const ast = postcss.parse(css, { from: "canvas-app.css" });
  const swallowed = [];
  ast.walkDecls((d) => {
    if (!d.prop.startsWith("--")) return;
    if (/--[\w-]+\s*:/.test(d.value)) swallowed.push(`${d.prop} = ${String(d.value).slice(0, 70)}`);
  });
  ok("E1 \u5168\u6587\u4EF6\u6CA1\u6709\u4EE4\u724C\u88AB\u7F3A\u5206\u53F7\u541E\u6389", swallowed.length === 0, swallowed.slice(0, 3));
  const has = (scope, prop) => {
    let v = false;
    ast.walkRules((r) => {
      if (r.selector.replace(/\s+/g, "") !== scope) return;
      r.walkDecls(prop, () => {
        v = true;
      });
    });
    return v;
  };
  ok("E2 :root \u771F\u7684\u58F0\u660E\u4E86 --canvas-card-face", has(":root", "--canvas-card-face"));
  ok("E3 .theme-dark \u771F\u7684\u58F0\u660E\u4E86 --canvas-card-face", has(".theme-dark", "--canvas-card-face"));
}
console.log(`
[\u5361\u9762\u4E00\u81F4\u6027] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
