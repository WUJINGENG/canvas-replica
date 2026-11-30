/**
 * DXF 行身份统一断言（设计：docs/DXF行身份统一-设计与改动.md §7）
 * 运行：npm run check:dxfrid
 */
import { dxfRowIdOf, legacyDxfRowIdOf } from "../src/app/editor/business/dxf/rowId";
import { SOURCE_PRODUCERS } from "../src/app/editor/business/flow/producers";
import { migrateDxfRowIds } from "../src/app/editor/business/migrate";
import { commitTableRows, writeRowCellFromRoot } from "../src/app/editor/business/flow/commit";
import { partIdForRow } from "../src/app/editor/business/dxf/part-link";
import { newTaskRow, rowKeyOf } from "../src/app/editor/nodes/table/tableModel";
import { COL, REVIEW_HEADERS, sizeWithWaste } from "../src/app/editor/business/reviewRows";
import { businessOf } from "../src/app/editor/business/types";
import type { NodeModel } from "../src/app/editor/nodes/nodeModel";

let pass = 0;
const fails: string[] = [];
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else fails.push(`${name}  ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
};

const SHA = "a3f1c9e07b2d4e58f6a1b3c5d7e9f0a2b4c6d8e0f1a3b5c7d9e1f3a5b7c9d1e3";
const DXF_ID = "n-dxf";
const REVIEW_ID = "n-review";
const cells = (name: string) => {
    const c = new Array<string>(12).fill("");
    c[0] = "环保板材"; c[1] = name; c[3] = "60*50"; c[4] = "1";
    return c;
};

const dxfNode = (rows: Array<{ rid: string; c: string[]; touched?: number[] }>): NodeModel =>
    ({
        id: DXF_ID,
        nodeType: "infinite-canvas.dxf",
        params: {
            business: {
                role: "dxf",
                rows,
                attachment: { path: "" },
                dxf: { sourceSha256: SHA, parserVersion: "t", partIds: [10, 11], pieceKeys: ["P-A", "P-B"] },
            },
        },
    }) as unknown as NodeModel;

const rowsOf = (n: NodeModel) => ((businessOf(n) as { rows?: Array<{ rid: string; c: string[]; touched?: number[] }> })?.rows ?? []);
const produce = (n: NodeModel) => (SOURCE_PRODUCERS.get("dxf")!(n, { nodes: [n], connections: [] } as never) ?? []).filter((s) => s.sourceKind === "rows");

/* ═════ 1 三处同一套 rid ═════ */
{
    const n = dxfNode([{ rid: dxfRowIdOf(SHA, 0), c: cells("9MM") }, { rid: dxfRowIdOf(SHA, 1), c: cells("12MM") }]);
    const out = produce(n);
    ok("1.1 producer 发真身 rid", out.map((s) => s.identity).join() === rowsOf(n).map((r) => r.rid).join(), out.map((s) => s.identity));
    ok("1.2 与 Agent 直建核对表同号", newTaskRow(REVIEW_HEADERS, SHA, 1).rid === dxfRowIdOf(SHA, 1));
    ok("1.3 新旧号确实不同（迁移有意义）", dxfRowIdOf(SHA, 0) !== legacyDxfRowIdOf(SHA, 0));
}

/* ═════ 2 producer 原样转发（不按下标重算）═════ */
{
    const n = dxfNode([{ rid: dxfRowIdOf(SHA, 0), c: cells("9MM") }, { rid: "r-1-user", c: cells("复制行"), touched: [1] }]);
    const out = produce(n);
    ok("2.1 用户行 rid 原样", out[1]?.identity === "r-1-user", out[1]?.identity);
    ok("2.2 touched 随行流动", JSON.stringify((out[1]?.payload as { touched?: number[] })?.touched) === "[1]");
    const noRid = dxfNode([{ rid: "", c: cells("9MM") }]);
    ok("2.3 真身缺 rid → 退回唯一生成器", produce(noRid)[0]?.identity === dxfRowIdOf(SHA, 0));
}

/* ═════ 3 迁移：改号 + 幂等 ═════ */
{
    const old = dxfNode([
        { rid: legacyDxfRowIdOf(SHA, 0), c: cells("9MM") },
        { rid: legacyDxfRowIdOf(SHA, 1), c: cells("12MM") },
        { rid: "r-1-user", c: cells("复制行") },
    ]);
    const m1 = migrateDxfRowIds([old]);
    const rows = m1 ? rowsOf(m1[0]) : [];
    ok("3.1 老号改新号", rows[0]?.rid === dxfRowIdOf(SHA, 0) && rows[1]?.rid === dxfRowIdOf(SHA, 1), rows.map((r) => r.rid));
    ok("3.2 用户行不动", rows[2]?.rid === "r-1-user");
    ok("3.3 幂等（第二次 null）", m1 !== null && migrateDxfRowIds(m1) === null);
    ok("3.4 新数据不动", migrateDxfRowIds([dxfNode([{ rid: dxfRowIdOf(SHA, 0), c: cells("9MM") }])]) === null);
}

/* ═════ 4 迁移去重（修旧版提交追加出来的重复行）═════ */
{
    const dirty = dxfNode([
        { rid: legacyDxfRowIdOf(SHA, 0), c: cells("9MM"), touched: [3] },
        { rid: legacyDxfRowIdOf(SHA, 1), c: cells("12MM") },
        { rid: dxfRowIdOf(SHA, 0), c: cells("9MM改"), touched: [1] }, // 旧版提交追加的
        { rid: dxfRowIdOf(SHA, 1), c: cells("12MM") },
    ]);
    const m = migrateDxfRowIds([dirty]);
    const rows = m ? rowsOf(m[0]) : [];
    ok("4.1 行数回到裁片数", rows.length === 2, rows.length);
    ok("4.2 位置保首位", rows[0]?.rid === dxfRowIdOf(SHA, 0) && rows[1]?.rid === dxfRowIdOf(SHA, 1));
    ok("4.3 内容取最后一份（用户最新改动）", rows[0]?.c[1] === "9MM改", rows[0]?.c[1]);
    ok("4.4 touched 取并集", JSON.stringify(rows[0]?.touched) === "[1,3]", rows[0]?.touched);
}

/* ═════ 5 边界 ═════ */
{
    const noSha = dxfNode([{ rid: legacyDxfRowIdOf(SHA, 0), c: cells("9MM") }]);
    (businessOf(noSha) as { dxf: { sourceSha256: string } }).dxf.sourceSha256 = "";
    ok("5.1 无 sha 跳过", migrateDxfRowIds([noSha]) === null);
    const other = { id: "x", nodeType: "infinite-canvas.image", params: { business: { role: "image", rows: [{ rid: legacyDxfRowIdOf(SHA, 0), c: [] }] } } } as unknown as NodeModel;
    ok("5.2 非 DXF 节点不动", migrateDxfRowIds([other]) === null);
}

/* ═════ 6 核对表提交写回真身：内容更新、行数不变（旧版会追加）═════ */
{
    const dxf = dxfNode([{ rid: dxfRowIdOf(SHA, 0), c: cells("9MM") }, { rid: dxfRowIdOf(SHA, 1), c: cells("12MM") }]);
    const card = (i: number, name: string) => {
        const rid = dxfRowIdOf(SHA, i);
        return { rid, c: cells(name), src: { nodeId: DXF_ID, rowId: rid, identity: rowKeyOf(DXF_ID, rid) } };
    };
    const review = {
        id: REVIEW_ID,
        nodeType: "infinite-canvas.review",
        params: {
            business: { role: "review" },
            protocolParams: { table: { kind: "table", columns: REVIEW_HEADERS.slice(), rowCards: [card(0, "9MM"), card(1, "12MM")] } },
        },
    } as unknown as NodeModel;
    const edited = [card(0, "9MM-改过"), card(1, "12MM")];
    const after = commitTableRows([dxf, review], REVIEW_ID, edited as never);
    const root = after.find((n) => n.id === DXF_ID)!;
    const rows = rowsOf(root);
    ok("6.1 真身行数不变", rows.length === 2, rows.length);
    ok("6.2 改动写回真身", rows[0]?.c[1] === "9MM-改过", rows[0]?.c[1]);
}

/* ═════ 7 选中联动：真身 rows + 下游 rid 认出裁片 ═════ */
{
    const rows = [{ rid: dxfRowIdOf(SHA, 0) }, { rid: dxfRowIdOf(SHA, 1) }];
    const parts = [{ id: 10, pieceId: "P-A", pieceOccurrence: 1, points: [] }, { id: 11, pieceId: "P-B", pieceOccurrence: 1, points: [] }] as never;
    ok("7.1 核对表上报的 rid 认出裁片", partIdForRow({ rows, partIds: [10, 11], pieceKeys: ["P-A", "P-B"] }, parts, dxfRowIdOf(SHA, 1)) === 11);
}

/* ═════ 8 算空余 → 尺寸列（按 rid 写真身 + 全部投影）═════ */
{
    const dxf = dxfNode([{ rid: dxfRowIdOf(SHA, 0), c: cells("9MM") }, { rid: dxfRowIdOf(SHA, 1), c: cells("12MM") }]);
    const card = (i: number, size: string) => {
        const rid = dxfRowIdOf(SHA, i);
        const c = cells(i ? "12MM" : "9MM");
        c[COL.size] = size;
        return { rid, c, src: { nodeId: DXF_ID, rowId: rid, identity: rowKeyOf(DXF_ID, rid) } };
    };
    /* 核对表行序与真身相反（模拟用户排过序/插过行）：按下标对齐会写错行 */
    const review = {
        id: REVIEW_ID,
        nodeType: "infinite-canvas.review",
        params: {
            business: { role: "review" },
            protocolParams: { table: { kind: "table", columns: REVIEW_HEADERS.slice(), rowCards: [card(1, "80*40"), card(0, "60*50改")] } },
        },
    } as unknown as NodeModel;
    const write = (s: string) => sizeWithWaste(s, 250, 240);
    const after = writeRowCellFromRoot([dxf, review], DXF_ID, dxfRowIdOf(SHA, 1), COL.size, write);
    const rows = rowsOf(after.find((n) => n.id === DXF_ID)!);
    const cardsAfter = (after.find((n) => n.id === REVIEW_ID)!.params as { protocolParams: { table: { rowCards: { rid: string; c: string[] }[] } } })
        .protocolParams.table.rowCards;
    ok("8.1 真身第 2 行尺寸写入", rows[1]?.c[COL.size] === "60*50空25*24", rows[1]?.c[COL.size]);
    ok("8.2 真身第 1 行不动", rows[0]?.c[COL.size] === "60*50");
    ok("8.3 投影按 rid 命中（不按下标）", cardsAfter[0]?.c[COL.size] === "80*40空25*24", cardsAfter[0]?.c[COL.size]);
    ok("8.4 投影其它行不动", cardsAfter[1]?.c[COL.size] === "60*50改");
    ok("8.5 幂等（再写一次 → 同一引用）", writeRowCellFromRoot(after, DXF_ID, dxfRowIdOf(SHA, 1), COL.size, write) === after);
    const base = [dxf, review];
    ok("8.6 rid 不存在 → 原样", writeRowCellFromRoot(base, DXF_ID, "nope", COL.size, write) === base);
    ok("8.7 行身份/顺序不变", cardsAfter.map((c) => c.rid).join() === [dxfRowIdOf(SHA, 1), dxfRowIdOf(SHA, 0)].join());
}

console.log(`\nDXF 行身份：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
if (fails.length) process.exit(1);
