// scripts/show-cascade.ts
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
  const parts = sel.split(/[\s>+~]+/).filter(Boolean);
  const last = parts[parts.length - 1];
  const needCls = [...last.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
  if (!needCls.every((c) => own.has(c))) return false;
  const needAttrs = [...last.matchAll(/\[([\w-]+)/g)].map((x) => x[1]);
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

// scripts/show-cascade.ts
var css = readFileSync("D:/\u5E94\u7528\u76D8/CanvasReplica/src/styles/canvas-app.css", "utf8");
var rules = parseRules(css);
var anc = /* @__PURE__ */ new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]);
var panel = /* @__PURE__ */ new Set(["node-params", "bom-panel", "data-v-11564ed9", "@div"]);
var other = /* @__PURE__ */ new Set(["node-params", "data-v-11564ed9", "@div"]);
var card = /* @__PURE__ */ new Set(["biz-panel", "bom-card", "data-v-11564ed9", "@div"]);
var show = (label, own, prop) => {
  const w = effective(rules, prop, own, anc);
  console.log(`  ${label.padEnd(12)} ${prop.padEnd(15)} = ${w.val.slice(0, 62).padEnd(64)} \u2190 ${w.sel.slice(0, 46)}`);
};
console.log("\u2550\u2550\u2550\u2550 \u4E0A\u5361\u7247\uFF08biz-panel bom-card\uFF09\u2550\u2550\u2550\u2550");
["background", "border", "border-radius", "box-shadow", "backdrop-filter"].forEach((p) => show("\u4E0A\u5361\u7247", card, p));
console.log("\n\u2550\u2550\u2550\u2550 BOM \u4E0B\u5361\u7247\uFF08node-params bom-panel\uFF09\u2550\u2550\u2550\u2550");
["background", "border", "border-radius", "box-shadow", "backdrop-filter"].forEach((p) => show("\u4E0B\u5361\u7247", panel, p));
console.log("\n\u2550\u2550\u2550\u2550 \u5176\u4ED6\u5361\u7684\u4E0B\u5361\u7247\uFF08node-params\uFF0C\u65E0 bom-panel\uFF09\u2550\u2550\u2550\u2550");
["background", "backdrop-filter", "border"].forEach((p) => show("\u5176\u4ED6\u5361", other, p));
