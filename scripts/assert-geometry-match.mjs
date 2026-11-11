// scripts/assert-geometry-match.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${n}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var eq = (n, a, b) => ok(`${n}\uFF08\u671F\u671B ${JSON.stringify(b)}\uFF0C\u5B9E\u9645 ${JSON.stringify(a)}\uFF09`, JSON.stringify(a) === JSON.stringify(b));
var makeMatcher = (geoByRid, geoByName) => (rid, partName) => geoByRid.get(rid) ?? (partName ? geoByName.get(partName) : void 0);
var GEOM = (tag) => ({ points: [[0, 0], [1, 0], [1, 1], [0, 1]], tag });
{
  const byRid = /* @__PURE__ */ new Map([["r1", GEOM("byRid")]]);
  const byName = /* @__PURE__ */ new Map([["\u4FA7\u677F", GEOM("byName")]]);
  const match = makeMatcher(byRid, byName);
  eq("A1 rid \u547D\u4E2D\u4F18\u5148\u4E8E\u540D\u79F0", match("r1", "\u4FA7\u677F").tag, "byRid");
  eq("A2 rid \u672A\u547D\u4E2D \u2192 \u9000\u540D\u79F0", match("r999", "\u4FA7\u677F").tag, "byName");
  eq("A3 \u90FD\u6CA1\u6709 \u2192 \u7F3A\u51E0\u4F55", match("r999", "\u4E0D\u5B58\u5728"), void 0);
  eq("A4 \u7A7A rid \u7A7A\u540D\u79F0 \u2192 \u7F3A\u51E0\u4F55", match("", ""), void 0);
}
{
  const byRid = /* @__PURE__ */ new Map([["row-abc", GEOM("contour")]]);
  const byName = /* @__PURE__ */ new Map([["\u8F6E\u5ED3 1", GEOM("contour")]]);
  const match = makeMatcher(byRid, byName);
  const hit = match("row-abc", "\u5EA7\u67B6\u4FA7\u677F");
  ok("B1 \u540D\u5B57\u5BF9\u4E0D\u4E0A\u4F46 rid \u5BF9\u5F97\u4E0A \u2192 \u80FD\u5339\u914D", !!hit);
  eq("B2 \u547D\u4E2D\u6765\u6E90\u662F rid", hit.tag, "contour");
}
{
  const byRid = /* @__PURE__ */ new Map();
  const byName = /* @__PURE__ */ new Map([["\u5EA7\u67B6\u4FA7\u677F", GEOM("dxf")]]);
  const match = makeMatcher(byRid, byName);
  const hit = match("row-abc", "\u5EA7\u67B6\u4FA7\u677F");
  ok("C1 DXF \u6CA1\u6709 rid \u2192 \u8D70\u540D\u79F0\u5339\u914D", !!hit);
  eq("C2 \u547D\u4E2D\u6765\u6E90\u662F\u540D\u79F0", hit.tag, "dxf");
}
{
  const byRid = /* @__PURE__ */ new Map([["r1", GEOM("contour")]]);
  const byName = /* @__PURE__ */ new Map([["\u5EA7\u67B6\u4FA7\u677F", GEOM("dxf")]]);
  const match = makeMatcher(byRid, byName);
  eq("D1 \u540C\u884C\u7684\u8F6E\u5ED3\u4E0E DXF \u90FD\u6709 \u2192 \u7528 rid\uFF08\u8F6E\u5ED3\u7ED1\u5B9A\u884C\uFF09", match("r1", "\u5EA7\u67B6\u4FA7\u677F").tag, "contour");
}
{
  const byRid = /* @__PURE__ */ new Map();
  const byName = /* @__PURE__ */ new Map();
  const match = makeMatcher(byRid, byName);
  eq("E1 \u7ED1\u5B9A\u88AB\u6E05 + \u540D\u79F0\u5BF9\u4E0D\u4E0A \u2192 \u7F3A\u51E0\u4F55\uFF08\u65AD\u7EBF\u5373\u6D88\u5931\uFF09", match("row-abc", "\u8F6E\u5ED3 1"), void 0);
}
console.log(`
[\u51E0\u4F55\u5339\u914D\u987A\u5E8F] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
