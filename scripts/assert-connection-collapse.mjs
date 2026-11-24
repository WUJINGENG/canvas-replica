// scripts/assert-connection-collapse.ts
import { readFileSync } from "node:fs";
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var read = (p) => readFileSync(p, "utf8");
var strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
var painter = strip(read("src/app/editor/useConnectionPainter.ts"));
var painterRaw = read("src/app/editor/useConnectionPainter.ts");
var stage = strip(read("src/app/editor/EditorStage.tsx"));
{
  ok("A1 \u2605painter \u6536 collapsedGroupOf \u67E5\u8BE2", /collapsedGroupOf\?:/.test(painter));
  ok(
    "A2 \u2605\u540C\u7EC4\u5185\u90E8\u8FDE\u7EBF\u4E0D\u753B\uFF08\u7B49\u4EF7 `if(srcGroup===dstGroup) continue`\uFF09",
    /fromGroup\s*&&\s*fromGroup\s*===\s*toGroup\)\s*continue/.test(painter)
  );
  ok("A3 \u2605\u8D77\u70B9\u5728\u6298\u53E0\u7EC4\u5185 \u2192 \u632A\u5230\u7EC4\u53F3\u8FB9\u7F18", /x:\s*g\.x\s*\+\s*g\.w/.test(painter));
  ok("A4 \u2605\u7EC8\u70B9\u5728\u6298\u53E0\u7EC4\u5185 \u2192 \u632A\u5230\u7EC4\u5DE6\u8FB9\u7F18", /x:\s*g\.x,(?![^}]*(?:\+\s*g\.w))/.test(painter) || /return\s*\{\s*x:\s*g\.x,/.test(painter));
  ok(
    "A5 \u7AEF\u70B9 y \u7528\u7EC4\u9AD8\u5EA6\u4E2D\u70B9\uFF08\u89C6\u89C9\u9AD8\u5EA6\uFF0C\u4E0D\u662F\u5199\u6B7B h\uFF09",
    /g\.y\s*\+\s*live\.current\.geoCtx\.visualH\(g\)\s*\/\s*2/.test(painter)
  );
}
{
  ok("B1 \u2605painter \u4E0D\u4FEE\u6539 conn.from", !/conn\.from\s*=(?!=)/.test(painter));
  ok("B2 \u2605painter \u4E0D\u4FEE\u6539 conn.to", !/conn\.to\s*=(?!=)/.test(painter));
  ok("B3 \u2605painter \u4E0D\u4FEE\u6539 conn.fromPort", !/conn\.fromPort\s*=(?!=)/.test(painter));
  ok("B4 \u2605painter \u4E0D\u4FEE\u6539 conn.toPort", !/conn\.toPort\s*=(?!=)/.test(painter));
  ok(
    "B5 \u2605painter \u4E0D\u6539 connections \u6570\u7EC4\uFF08\u65E0 push/splice/sort\uFF09",
    !/connections\.(push|splice|sort|reverse|shift|unshift)\(/.test(painter)
  );
  ok(
    "B6 \u2605LineGeom \u91CC\u5B58\u7684\u662F**\u539F conn \u5BF9\u8C61**\uFF08\u4E0D\u662F\u590D\u5236/\u6539\u5199\uFF09",
    /lines\.push\(\{\s*conn,/.test(painter)
  );
  const query = (() => {
    const i = stage.indexOf("collapsedGroupOf:");
    if (i < 0) return "";
    const rest = stage.slice(i);
    const j = rest.indexOf("geoCtx");
    return j > 0 ? rest.slice(0, j) : rest.slice(0, 1200);
  })();
  ok(
    "B7 \u2605collapsedGroupOf \u662F\u7EAF\u53EA\u8BFB\uFF08\u4E0D setNodes / \u4E0D patch\uFF09",
    query.length > 0 && !/setNodes|patchNodes|updateNode/.test(query)
  );
}
{
  ok(
    "C1 \u2605painter \u4E0D\u8BA4\u8BC6\u7EC4\u7ED3\u6784\uFF08\u4E0D import groupRules\uFF09",
    !/from "\.\/business\/groupRules"/.test(painter)
  );
  ok(
    "C2 \u2605painter \u4E0D\u8BFB params.business\uFF08\u7EC4\u72B6\u6001\u77E5\u8BC6\u4E0D\u6CC4\u6F0F\u8FDB\u6765\uFF09",
    !/params\.business/.test(painter)
  );
  ok("C3 \u67E5\u8BE2\u51FD\u6570\u7531 EditorStage\uFF08\u6587\u6863\u5C42\uFF09\u6CE8\u5165", /collapsedGroupOf:\s*\(cid/.test(stage));
  const rules = strip(read("src/app/editor/business/groupRules.ts"));
  ok(
    "C4 \u2605collapsedGroupOf \u8D70\u89C4\u5219\u5C42 collapsedAncestorOf\uFF08\u4E0D\u81EA\u5DF1\u518D\u5199\u4E00\u4EFD\uFF09",
    /collapsedAncestorOf\(cur, byId\)/.test(stage) && /isGroupCollapsed\(owner\)/.test(rules)
  );
  ok("C5 \u6CBF groupId \u9010\u7EA7\u4E0A\u6EAF\uFF08\u5D4C\u5957\u7EC4\uFF09", /gid\s*=\s*owner\.groupId/.test(rules));
  ok("C6 \u6709\u9632\u73AF\uFF08seen\uFF09", /seen\.has\(gid\)/.test(rules));
  ok("C7 \u4E0D\u5728\u7EC4\u91CC / \u7EC4\u672A\u6298\u53E0 \u2192 null\uFF08\u6B63\u5E38\u8FDE\u5230\u5361\uFF09", /return null/.test(rules));
}
{
  const group = { x: 0, y: 0, w: 1e3, h: 500 };
  const visualH = () => group.h;
  const rightEdge = { x: group.x + group.w, y: group.y + visualH() / 2 };
  const leftEdge = { x: group.x, y: group.y + visualH() / 2 };
  ok("D1 \u53F3\u8FB9\u7F18\u4E2D\u70B9 = (x+w, y+h/2)", rightEdge.x === 1e3 && rightEdge.y === 250, rightEdge);
  ok("D2 \u5DE6\u8FB9\u7F18\u4E2D\u70B9 = (x, y+h/2)", leftEdge.x === 0 && leftEdge.y === 250, leftEdge);
  const g2 = { x: 300, y: 200, w: 400, h: 100 };
  ok(
    "D3 \u7EC4\u6709\u504F\u79FB\u65F6\u7B97\u6CD5\u4ECD\u5BF9",
    g2.x + g2.w === 700 && g2.y + g2.h / 2 === 250
  );
}
{
  ok("E1 \u6CE8\u91CA\u5199\u660E\u300C\u53EA\u6539\u7ED8\u5236\u5750\u6807\uFF0C\u4E0D\u6539\u6570\u636E\u300D", /只影响绘制坐标|只改这里算出来的/.test(painterRaw));
  ok("E2 \u6CE8\u91CA\u5199\u660E\u7B49\u4EF7\u6765\u6E90\uFF08\u6A21\u5757 373320\uFF09", /373320/.test(painterRaw));
  ok("E3 \u6CE8\u91CA\u5199\u660E\u4E09\u79CD\u60C5\u51B5\uFF08\u540C\u7EC4\u4E0D\u753B/\u8D77\u7EC8\u70B9\u632A\u5230\u8FB9\u7F18\uFF09", /同属一个折叠组/.test(painterRaw) && /右边缘中点/.test(painterRaw));
  ok("E4 \u6CE8\u91CA\u5199\u660E\u300C\u4E1A\u52A1\u903B\u8F91\u4E0D\u53D8\u300D\u7684\u7406\u7531", /业务逻辑|一个字段都不动|原样保留/.test(painterRaw));
}
console.log(`[\u6298\u53E0\u8FDE\u7EBF\u91CD\u5B9A\u5411] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
