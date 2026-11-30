/**
 * 核对表选中行 → DXF 卡裁片（part-link.partIdForRow）断言
 * 运行：npm run check:dxflink
 */
import { partIdForRow } from "../src/app/editor/business/dxf/part-link";

let pass = 0;
const fails: string[] = [];
const ok = (name: string, cond: boolean, detail = "") => {
    if (cond) pass += 1;
    else fails.push(`${name}${detail ? `  ${detail}` : ""}`);
};

const part = (id: number, pieceId: string, occ = 1) => ({ id, pieceId, pieceOccurrence: occ, points: [] }) as never;
const parts = [part(10, "P-A"), part(11, "P-B"), part(12, "P-B", 2)];
const meta = { rows: [{ rid: "r1" }, { rid: "r2" }, { rid: "r3" }], partIds: [10, 11, 12], pieceKeys: ["P-A", "P-B", "P-B#2"] };

ok("1 几何身份命中", partIdForRow(meta, parts, "r1") === 10);
ok("2 同 pieceId 第 2 次出现", partIdForRow(meta, parts, "r3") === 12);
/* 重新解析后序号变了，几何身份不变 → 仍认对 */
const reparsed = [part(7, "P-B", 2), part(8, "P-A"), part(9, "P-B")];
ok("3 序号变化仍按几何身份认", partIdForRow(meta, reparsed, "r1") === 8 && partIdForRow(meta, reparsed, "r3") === 7);
/* 没有 pieceKey → 回退序号 */
ok("4 回退 partIds", partIdForRow({ rows: meta.rows, partIds: meta.partIds }, parts, "r2") === 11);
ok("5 回退序号已不存在 → null", partIdForRow({ rows: meta.rows, partIds: [99, 98, 97] }, parts, "r2") === null);
ok("6 rid 不属于本卡 → null", partIdForRow(meta, parts, "x9") === null);
ok("7 空 rid → null", partIdForRow(meta, parts, "") === null);
ok("8 无索引 → null", partIdForRow(undefined, parts, "r1") === null);
ok("9 rows 缺失 → null", partIdForRow({ rows: undefined, partIds: [10] }, parts, "r1") === null);

console.log(`\nDXF 行→裁片：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
if (fails.length) process.exit(1);
