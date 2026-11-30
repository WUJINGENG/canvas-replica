// src/app/editor/business/dxf/part-link.ts
function partIdForRow(meta2, parts2, rid) {
  if (!meta2 || !rid) return null;
  const rows = Array.isArray(meta2.rows) ? meta2.rows : [];
  const index = rows.findIndex((row) => row.rid === rid);
  if (index < 0) return null;
  return partIdAtIndex(meta2, parts2, index);
}
function partIdAtIndex(meta2, parts2, index) {
  if (!meta2 || index < 0) return null;
  const key = meta2.pieceKeys?.[index];
  if (key) {
    const hit = parts2.find((part2) => {
      const id = String(part2.pieceId || "");
      if (!id) return false;
      const occurrence = Number(part2.pieceOccurrence) || 1;
      return (occurrence > 1 ? `${id}#${occurrence}` : id) === key;
    });
    if (hit) return hit.id;
  }
  const fallback = meta2.partIds?.[index];
  return typeof fallback === "number" && parts2.some((part2) => part2.id === fallback) ? fallback : null;
}

// scripts/assert-dxf-part-link.ts
var pass = 0;
var fails = [];
var ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? `  ${detail}` : ""}`);
};
var part = (id, pieceId, occ = 1) => ({ id, pieceId, pieceOccurrence: occ, points: [] });
var parts = [part(10, "P-A"), part(11, "P-B"), part(12, "P-B", 2)];
var meta = { rows: [{ rid: "r1" }, { rid: "r2" }, { rid: "r3" }], partIds: [10, 11, 12], pieceKeys: ["P-A", "P-B", "P-B#2"] };
ok("1 \u51E0\u4F55\u8EAB\u4EFD\u547D\u4E2D", partIdForRow(meta, parts, "r1") === 10);
ok("2 \u540C pieceId \u7B2C 2 \u6B21\u51FA\u73B0", partIdForRow(meta, parts, "r3") === 12);
var reparsed = [part(7, "P-B", 2), part(8, "P-A"), part(9, "P-B")];
ok("3 \u5E8F\u53F7\u53D8\u5316\u4ECD\u6309\u51E0\u4F55\u8EAB\u4EFD\u8BA4", partIdForRow(meta, reparsed, "r1") === 8 && partIdForRow(meta, reparsed, "r3") === 7);
ok("4 \u56DE\u9000 partIds", partIdForRow({ rows: meta.rows, partIds: meta.partIds }, parts, "r2") === 11);
ok("5 \u56DE\u9000\u5E8F\u53F7\u5DF2\u4E0D\u5B58\u5728 \u2192 null", partIdForRow({ rows: meta.rows, partIds: [99, 98, 97] }, parts, "r2") === null);
ok("6 rid \u4E0D\u5C5E\u4E8E\u672C\u5361 \u2192 null", partIdForRow(meta, parts, "x9") === null);
ok("7 \u7A7A rid \u2192 null", partIdForRow(meta, parts, "") === null);
ok("8 \u65E0\u7D22\u5F15 \u2192 null", partIdForRow(void 0, parts, "r1") === null);
ok("9 rows \u7F3A\u5931 \u2192 null", partIdForRow({ rows: void 0, partIds: [10] }, parts, "r1") === null);
console.log(`
DXF \u884C\u2192\u88C1\u7247\uFF1A${pass} \u901A\u8FC7 / ${fails.length} \u5931\u8D25`);
for (const f of fails) console.log(`  \u2717 ${f}`);
if (fails.length) process.exit(1);
