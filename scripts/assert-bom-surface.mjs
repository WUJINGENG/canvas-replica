// scripts/assert-bom-surface.ts
import { readFileSync, existsSync } from "node:fs";
import { readdirSync } from "node:fs";
import { join } from "node:path";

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
function effective(rules, prop, own, anc) {
  let best = null;
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`);
  for (const r of rules) {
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

// scripts/assert-bom-surface.ts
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
var clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
function bodyOf(selExact) {
  for (const needle of [selExact, selExact.replace(/ \{$/, "{")]) {
    const b = bodyOfLoose(needle);
    if (b) return b;
  }
  return "";
}
function bodyOfLoose(needle) {
  const out = [];
  let p = 0;
  while (true) {
    const i = clean.indexOf(needle, p);
    if (i < 0) break;
    const prev = clean[i - 1];
    if (prev && /[\w-]/.test(prev)) {
      p = i + 1;
      continue;
    }
    const open = clean.indexOf("{", i);
    let d = 0;
    for (let k = open; k < clean.length; k += 1) {
      if (clean[k] === "{") d += 1;
      else if (clean[k] === "}") {
        d -= 1;
        if (!d) {
          out.push(clean.slice(open + 1, k).replace(/\s+/g, " "));
          break;
        }
      }
    }
    p = i + needle.length;
  }
  return out.join(" ; ");
}
function bodyStartingWith(prefix) {
  const out = [];
  const re = new RegExp(`(^|[};])\\s*${prefix.replace(/[.\\[\]{}()*+?^$|]/g, "\\$&")}[^{]*\\{`, "g");
  let m;
  while (m = re.exec(clean)) {
    const open = m.index + m[0].length;
    let d = 1;
    for (let k = open; k < clean.length && d > 0; k += 1) {
      if (clean[k] === "{") d += 1;
      else if (clean[k] === "}") d -= 1;
      if (d === 0) {
        out.push(clean.slice(open, k).replace(/\s+/g, " "));
        break;
      }
    }
  }
  return out.join(" ; ");
}
{
  ok("A1 \u58F0\u660E\u91CC\u4E0D\u518D\u6709 #52992e\uFF08\u6CE8\u91CA\u6587\u5B57\u91CC\u53EF\u4EE5\u63D0\uFF09", !/color:\s*#52992e/i.test(clean));
  const good = (clean.match(/var\(--good\)/g) || []).length;
  ok("A2 \u5DF2\u6838\u5BF9\u4E09\u5904\u6539\u7528 var(--good)", good >= 3, good);
  ok("A3 \u90A3\u53E5\u5047\u51FA\u5904\u5DF2\u64A4\uFF08\u4E0D\u518D\u62FF\u5B83\u5F53\u4F9D\u636E\uFF09", !css.includes("\u540C\u503C\u8BED\u4E49\uFF0C\u7528\u6211\u4EEC\u4EE4\u724C\u8868\u8FBE"));
  ok("A4 \u627F\u8BA4\u8FD9\u662F\u6211\u4EEC\u7684\u529F\u80FD\uFF08\u6CE8\u91CA\u5199\u660E\u6807\u7684\u6CA1\u6709\uFF09", /标的里既没有这个常量名/.test(css));
  ok(
    "A5 --good \u4E0E --danger \u540C\u5957\u7528\u6CD5\uFF08\u83DC\u5355 on/danger \u6210\u5BF9\uFF09",
    /color: var\(--good\)/.test(bodyOf(".review-row-menu button.on")) && /color: var\(--danger\)/.test(bodyOf(".review-row-menu button.danger"))
  );
}
{
  const bom = bodyOf(".bom-card {");
  ok("B1 .bom-card \u4E0D\u518D\u5199 border", !/border:/.test(bom), bom.slice(0, 90));
  ok("B2 .bom-card \u4E0D\u518D\u5199 border-radius", !/border-radius:/.test(bom));
  ok("B3 .bom-card \u4E0D\u518D\u5199 background", !/background:/.test(bom));
  ok("B4 .bom-card \u4E0D\u518D\u5199 box-shadow", !/box-shadow:/.test(bom));
  ok(
    "B5 \u5185\u90E8\u7F51\u683C\u53D8\u91CF\u4E0E\u6392\u7248\u4FDD\u7559\uFF08\u7528\u6237\u53E3\u5F84\uFF1A\u5185\u90E8\u4E0D\u53C2\u4E0E\u7EDF\u4E00\uFF09",
    /--bom-gap/.test(bom) && /display: grid/.test(bom) && /padding:/.test(bom)
  );
  ok(
    "B6 \u6807\u51C6\u5361\u57FA\u51C6\u4ECD\u5728\uFF08.biz-panel \u63D0\u4F9B\u5916\u58F3\uFF09",
    /border: 1px solid var\(--line\)/.test(bodyOf(".biz-panel[data-v-11564ed9]")) && /background: var\(--canvas-unified-node-surface\)/.test(bodyOf(".biz-panel[data-v-11564ed9]"))
  );
  ok(
    "B7 BOM \u5361\u786E\u5B9E\u5E26 biz-panel \u7C7B\uFF08\u5916\u58F3\u7531\u5B83\u7ED9\uFF09",
    /biz-panel \$\{className\}/.test(readFileSync("src/app/editor/business/panel/BizPanelShell.tsx", "utf8")) && /className="bom-card"/.test(readFileSync("src/app/editor/business/bom/BomNode.tsx", "utf8"))
  );
}
{
  const npBlocks = bodyStartingWith(".node-params.bom-panel");
  ok("C1 \u4E0B\u5361\u7247\u9762\u677F\u6539\u7528\u6807\u51C6\u5361\u9762", /background: ?var\(--canvas-unified-node-surface\)/.test(npBlocks), npBlocks.slice(0, 90));
  const thBlocks = bodyStartingWith(".bom-ftable-wrap .table-node-grid th");
  ok("C2 BOM \u8868\u5934\u5E26\u57FA\u4E8E\u540C\u4E00\u4E2A\u9762\u7B97", /color-mix\(in srgb, ?var\(--ink\) 4\.5%, ?var\(--canvas-unified-node-surface\)\)/.test(thBlocks), thBlocks.slice(0, 110));
  ok("C3 \u8986\u76D6\u53EA\u4F5C\u7528\u4E8E BOM \u4E0B\u5361\u7247\uFF08\u9009\u62E9\u5668\u5E26 bom \u524D\u7F00\uFF09", thBlocks.length > 0 && clean.includes(".bom-ftable-wrap .table-node-grid th"));
  const origTh = bodyStartingWith(".table-node-grid th[data-v-11564ed9]");
  ok(
    "C4 \u6807\u7684\u539F\u8868\u5934\u89C4\u5219\u4E00\u5B57\u672A\u6539\uFF08\u4ECD\u57FA\u4E8E empty-surface\uFF09",
    origTh.includes("--canvas-empty-surface") && !origTh.includes("--canvas-unified-node-surface"),
    origTh.slice(0, 110)
  );
  const npBase = bodyStartingWith(".node-params[data-v-11564ed9]");
  ok(
    "C5 \u6CA1\u628A\u5168\u5C40 .node-params \u7684\u9762\u6539\u6389\uFF08\u5176\u4ED6\u5361\u4FDD\u6301\u6807\u7684\u539F\u6837\uFF09",
    npBase.includes("var(--canvas-composer-surface)"),
    npBase.slice(0, 120)
  );
}
{
  const TDIR = "D:/wuxianhuabu/canvas-decompiled/03-\u6837\u5F0F\u4E0E\u5165\u53E3/css";
  if (existsSync(TDIR)) {
    const target = readdirSync(TDIR).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(TDIR, f), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    const norm = (s) => s.replace(/\[data-v-[0-9a-f]+\]/g, "").replace(/\s+/g, "").toLowerCase();
    const mineNorm = norm(clean);
    const tTh = target.match(/\.table-node-grid th\[[^\]]*\]\{[^}]*\}/);
    ok("D1 \u6807\u7684 th \u89C4\u5219\u5728\u6211\u4EEC\u6587\u4EF6\u4E2D\u4ECD\u5B58\u5728", !!tTh);
    if (tTh) {
      const found = [...clean.matchAll(/\.table-node-grid th(?:\[[^\]]*\])?\{[^}]*\}/g)].some((x) => norm(x[0]) === norm(tTh[0]));
      ok("D2 \u6211\u4EEC\u7684 th \u89C4\u5219\u4E0E\u6807\u7684\u9010\u5B57\u4E00\u81F4\uFF08\u672A\u88AB\u6539\u52A8\uFF09", found, tTh[0].replace(/\s+/g, " ").slice(0, 100));
    }
    const tGrid = target.match(/\.table-node-grid\[[^\]]*\]\{[^}]*\}/);
    ok("D3 \u8868\u683C\u5916\u58F3\u4ECD\u4E0E\u6807\u7684\u4E00\u81F4", !tGrid || mineNorm.includes(norm(tGrid[0])), tGrid ? tGrid[0].replace(/\s+/g, " ").slice(0, 90) : "(\u65E0)");
  } else {
    ok("D0 \u6807\u7684 CSS \u76EE\u5F55\u5B58\u5728", false, TDIR);
  }
}
{
  const rules = parseRules(css);
  const panel = /* @__PURE__ */ new Set(["node-params", "bom-panel", "data-v-11564ed9", "@div"]);
  const anc = /* @__PURE__ */ new Set(["canvas-app", "stage", "node", "kind-panel", "@div", "@section"]);
  const card = /* @__PURE__ */ new Set(["biz-panel", "bom-card", "data-v-11564ed9", "@div"]);
  const other = /* @__PURE__ */ new Set(["node-params", "data-v-11564ed9", "@div"]);
  const win = (prop, own) => effective(rules, prop, own, anc);
  const pBg = win("background", panel);
  const cBg = win("background", card);
  ok("E1 \u4E0B\u5361\u7247\u751F\u6548\u5E95\u8272 = \u4E0A\u5361\u7247\u751F\u6548\u5E95\u8272", pBg.val === cBg.val && pBg.val.length > 0, { \u9762\u677F: `${pBg.val} \u2190 ${pBg.sel}`, \u5361\u7247: `${cBg.val} \u2190 ${cBg.sel}` });
  ok("E2 \u751F\u6548\u5E95\u8272\u5C31\u662F\u6807\u51C6\u5361\u9762\u4EE4\u724C", /--canvas-unified-node-surface/.test(pBg.val), pBg);
  const pGlass = win("backdrop-filter", panel);
  ok("E3 \u6BDB\u73BB\u7483\u771F\u7684\u88AB\u5173\u6389\uFF08\u504F\u9EC4/\u504F\u7070\u7684\u6765\u6E90\uFF09", /none/.test(pGlass.val), pGlass);
  const pBorder = win("border", panel);
  const cBorder = win("border", card);
  ok("E4 \u8FB9\u6846\u4E0E\u6807\u51C6\u5361\u4E00\u81F4", pBorder.val.replace(/\s+/g, "") === cBorder.val.replace(/\s+/g, ""), { \u9762\u677F: pBorder.val, \u5361\u7247: cBorder.val });
  const pShadow = win("box-shadow", panel);
  const cShadow = win("box-shadow", card);
  ok("E5 \u9634\u5F71\u4E0E\u6807\u51C6\u5361\u4E00\u81F4", pShadow.val.replace(/\s+/g, "") === cShadow.val.replace(/\s+/g, ""), { \u9762\u677F: pShadow.val, \u5361\u7247: cShadow.val });
  const pRadius = win("border-radius", panel);
  const cRadius = win("border-radius", card);
  ok("E6 \u5706\u89D2\u4E0E\u6807\u51C6\u5361\u4E00\u81F4", pRadius.val.replace(/\s+/g, "") === cRadius.val.replace(/\s+/g, ""), { \u9762\u677F: pRadius.val, \u5361\u7247: cRadius.val });
  const thOwn = /* @__PURE__ */ new Set(["data-v-11564ed9", "@th"]);
  const thAnc = /* @__PURE__ */ new Set([...anc, "table-node-grid", "bom-ftable-wrap"]);
  const thWin = effective(rules, "background", thOwn, thAnc);
  ok("E7 BOM \u8868\u5934\u5E26\u57FA\u4E8E\u6807\u51C6\u5361\u9762\u7B97", /--canvas-unified-node-surface/.test(thWin.val), thWin);
  const oBg = win("background", other);
  const oGlass = win("backdrop-filter", other);
  ok("E8 \u522B\u7684\u5361\u4E0B\u9762\u677F\u4ECD\u662F\u6807\u7684\u7684 composer", /--canvas-composer-surface/.test(oBg.val), oBg);
  ok("E9 \u522B\u7684\u5361\u4E0B\u9762\u677F\u6BDB\u73BB\u7483\u4ECD\u5728\uFF08\u6211\u6CA1\u5168\u5C40\u5173\uFF09", /blur/.test(oGlass.val), oGlass);
  ok(
    "E10 \u6807\u7684\u539F\u6BDB\u73BB\u7483\u89C4\u5219\u672A\u5220\uFF08\u53EA\u88AB\u8986\u76D6\uFF09",
    rules.some((r) => r.sel === ".node-params[data-v-11564ed9]" && /blur\(20px\)/.test(r.body))
  );
}
{
  const postcss = (await import("postcss")).default;
  const ast = postcss.parse(css, { from: "canvas-app.css" });
  const declOf = (selWant, prop) => {
    let val = null;
    ast.walkRules((rule) => {
      if (rule.selector.replace(/\s+/g, "") !== selWant) return;
      rule.walkDecls(prop, (d) => {
        val = d.value.trim();
      });
    });
    return val;
  };
  ok("F1 :root \u771F\u7684\u58F0\u660E\u4E86 --canvas-card-face", declOf(":root", "--canvas-card-face") !== null, declOf(":root", "--canvas-card-face"));
  ok("F2 .theme-dark \u771F\u7684\u58F0\u660E\u4E86 --canvas-card-face", declOf(".theme-dark", "--canvas-card-face") !== null, declOf(".theme-dark", "--canvas-card-face"));
  ok(
    "F3 \u5361\u9762\u662F\u4E0D\u900F\u660E\u5B9E\u8272\uFF08\u516D\u4F4D hex\uFF0C\u4E0D\u5E26 alpha\uFF09",
    /^#[0-9a-f]{6}$/i.test(declOf(":root", "--canvas-card-face") || "") && /^#[0-9a-f]{6}$/i.test(declOf(".theme-dark", "--canvas-card-face") || ""),
    [declOf(":root", "--canvas-card-face"), declOf(".theme-dark", "--canvas-card-face")]
  );
  ok(
    "F4 \u4E24\u4E2A surface \u4EE4\u724C\u90FD\u6307\u5411\u540C\u4E00\u4E2A owner",
    /var\(--canvas-card-face\)/.test(declOf(":root", "--canvas-unified-node-surface") || "") && /var\(--canvas-card-face\)/.test(declOf(":root", "--canvas-empty-surface") || "") && /var\(--canvas-card-face\)/.test(declOf(".theme-dark", "--canvas-unified-node-surface") || "")
  );
  const swallowed = [];
  ast.walkDecls((d) => {
    if (!d.prop.startsWith("--")) return;
    if (/--[\w-]+\s*:/.test(d.value)) swallowed.push(`${d.prop} = ${d.value.slice(0, 80)}`);
  });
  ok("F5 \u6CA1\u6709\u4EFB\u4F55\u4EE4\u724C\u88AB\u7F3A\u5206\u53F7\u541E\u6389\uFF08\u5168\u6587\u4EF6\u626B\uFF09", swallowed.length === 0, swallowed.slice(0, 3));
  const faceHex = (clean.match(/--canvas-card-face\s*:\s*#[0-9a-f]{6}/gi) || []).length;
  ok("F6 \u5361\u9762\u989C\u8272\u53EA\u6709\u4E24\u5904\u5B9A\u4E49\uFF08\u6D45 + \u6DF1\uFF09\uFF0C\u522B\u5904\u4E0D\u91CD\u590D\u5199\u6B7B", faceHex === 2, faceHex);
  const lightFace = declOf(":root", "--canvas-card-face") || "";
  const darkFace = declOf(".theme-dark", "--canvas-card-face") || "";
  ok(
    "F7 \u751F\u6548\u5361\u9762\u65E0 alpha \u901A\u9053\uFF08\u4E0D\u4F1A\u900F\u7F51\u683C\uFF09",
    lightFace.length === 7 && darkFace.length === 7,
    { lightFace, darkFace }
  );
}
console.log(`
[BOM \u5E95\u8272\u4E0E\u4EE4\u724C] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
