/**
 * assert-copy-row.ts —— 「复制行是自有行，重建不消失」的断言（用户 2026-11-20）
 *
 * 用户报的 bug：「核对表新增的复制行，重建后，消失了」
 *
 * 根因：复制行整条继承了源行的 `src`（指向图片节点），但它的 rid 是新号、
 *   上游没有这条数据 → derive 第 143 行判为「投影消失」→ 删掉。
 *   旧代码 `{ rid, c }` 因为**没有 src** 反而是自有行，所以没暴露；
 *   我把复制行改成整条浅拷贝（为了修 box/touched 丢失）时把这个缺陷放大了。
 *
 * 口径依据（reviewRows.ts 原注释）：
 *   「人工行 / 导入行 / 复制行：**没有 src** → 任何重算都不会删它」
 *
 * 本节真跑 deriveReview：
 *   A 复制行（无 src）重建后留下
 *   B 复制行若带源 src → 会被删（证明这条约束真的存在，不是我猜的）
 *   C 复制行的 box/touched/edited 都保留
 *   D 源码结构：两处复制行都 delete src
 */

import { readFileSync } from "node:fs";
import { deriveReview } from "@/app/editor/business/flow/derivers/review";
import type { TableConfig, TableRowCard } from "@/app/editor/nodes/table/tableModel";
import { setRowCards } from "@/app/editor/nodes/table/tableOps";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const read = (p: string) => readFileSync(p, "utf8");

const COLS = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
const EMPTY = new Array(12).fill("");

/** 造核对表节点（带 rowCards） */
function reviewNode(cards: TableRowCard[]): never {
    return {
        id: "REVIEW1",
        kind: "table",
        nodeType: "infinite-canvas.review",
        x: 0,
        y: 0,
        w: 1000,
        h: 560,
        title: "核对表",
        params: {
            protocolParams: {
                table: {
                    columns: COLS,
                    rows: cards.map((c) => c.c),
                    rowCards: cards,
                } as TableConfig,
            },
            business: { role: "review" },
        },
    } as never;
}

/** 取 derive 结果里的 rowCards（derive 返回 { node, tasks }，不是 node 本身）*/
function cardsOf(result: unknown): TableRowCard[] {
    const node = (result as { node?: unknown })?.node;
    const t =
        ((node as { params?: { protocolParams?: { table?: TableConfig } } })?.params?.protocolParams?.table) ??
        ({} as TableConfig);
    return t.rowCards ?? [];
}

/* ═══ A/B 真跑 derive：复制行留不留 ═══ */
{
    const IMG = "IMAGE1";
    const c = ["甲", "乙", "丙", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

    /* ① 投影行（正常来自图片）+ 复制行（无 src = 自有行） */
    const projected: TableRowCard = {
        rid: "src-row",
        c: [...c],
        src: { nodeId: IMG, rowId: "src-row", identity: `${IMG}|src-row` },
    };
    const copyOwn: TableRowCard = { rid: "copy-own", c: [...c], touched: [4], box: [0.1, 0.2, 0.3, 0.4] };

    /* 上游仍在：图片节点产出 src-row（所以投影行应保留）*/
    const sources = [
        {
            fromNodeId: IMG,
            fromPort: "rows",
            sourceKind: "rows" as const,
            identity: "src-row",
            payload: { rid: "src-row", c: [...c] },
        },
    ];
    const ctx = { nodes: [{ id: IMG, kind: "image", x: 0, y: 0, w: 100, h: 100, params: {} }] };

    const out1 = cardsOf(deriveReview(reviewNode([projected, copyOwn]), sources as never, ctx as never));
    ok("A1 投影行还在（上游在）", out1.some((x) => x.rid === "src-row"), out1.map((x) => x.rid));
    ok("A2 ★复制行（无 src）重建后留下", out1.some((x) => x.rid === "copy-own"), out1.map((x) => x.rid));
    const kept = out1.find((x) => x.rid === "copy-own");
    ok("A3 复制行的 touched 保留", JSON.stringify(kept?.touched) === JSON.stringify([4]), kept?.touched);
    ok("A4 复制行的 box 保留", JSON.stringify(kept?.box) === JSON.stringify([0.1, 0.2, 0.3, 0.4]), kept?.box);
    ok("A5 复制行 src 指向自己（自有行）", kept?.src?.nodeId === "REVIEW1", kept?.src);

    /* ② 反证：复制行若**继承**源 src，且上游没有它的 rid → 会被删 */
    const copyBad: TableRowCard = {
        rid: "copy-bad",
        c: [...c],
        src: { nodeId: IMG, rowId: "copy-bad", identity: `${IMG}|copy-bad` },
    };
    const out2 = cardsOf(deriveReview(reviewNode([projected, copyBad]), sources as never, ctx as never));
    ok("B1 ★反证：继承 src 的复制行会被删（这就是用户报的现象）", !out2.some((x) => x.rid === "copy-bad"), out2.map((x) => x.rid));

    /* ③ 上游断线：投影行消失，但复制行留下 */
    const out3 = cardsOf(deriveReview(reviewNode([projected, copyOwn]), [] as never, ctx as never));
    ok("A6 上游断线 → 投影行消失", !out3.some((x) => x.rid === "src-row"), out3.map((x) => x.rid));
    ok("A7 ★上游断线 → 复制行仍在（自有行不随上游死）", out3.some((x) => x.rid === "copy-own"), out3.map((x) => x.rid));
}

/* ═══ C 源码结构：两处复制行都去 src ═══ */
{
    const te = read("src/app/editor/business/table/TableEditorCore.tsx");
    /* ★ 2026-11-24 两处复制行收进同一个构造 rowParts.splitCopyOf（另记 splitOf，见 assert-row-split）*/
    const rp = read("src/app/editor/business/rowParts.ts");
    ok("C1 构造整条拷贝", /\{\s*\.\.\.source,\s*rid,\s*c:\s*\[\.\.\.source\.c\]/.test(rp));
    ok("C2 ★构造删掉 src", /delete copy\.src;/.test(rp));
    /* 两处调用都走它 */
    ok("C3 duplicateRow 走共用构造", /splitCopyOf\(source, rows, ridOfUserRow\(used\)\)/.test(te));
    ok("C4 ★右键复制行也走共用构造", /splitCopyOf\(next\[i\], rows, rid\)/.test(te));
}

/* ═══ D 挑字段陷阱：所有"拆开重拼"的地方都要带 touched ═══ */
{
    /*
     * ★ 这个坑已经踩过四次（src / box / origin / rowId，注释里都留着教训）：
     *   行对象的字段只要经过一次「挑字段重拼」，没列进去的就读一次即丢。
     *   touched 是行的一部分 → 每个挑字段处都必须显式搬。
     */
    const tm = read("src/app/editor/nodes/table/tableModel.ts");
    ok("D1 ★tableConfigOf 搬 touched（读盘不丢）", /touchedRaw[\s\S]{0,400}?\.\.\.\(touched && touched\.length \? \{ touched \}/.test(tm));
    ok("D2 tableConfigOf 注释写明『行上加字段这里必须同步』",
       /行上加字段，这里必须同步加|字段加到行上/.test(tm));

    const ops = read("src/app/editor/nodes/table/tableOps.ts");
    ok("D3 setTableShape / setRowCards 整条拷贝（天然带 touched）", /\.\.\.card, c: card\.c\.slice\(\)/.test(ops));

    /* 真跑：写盘再读回来，touched 必须还在（这是"重建后手改还在"的完整闭环）*/
    const node = {
        id: "RV",
        kind: "table",
        nodeType: "infinite-canvas.review",
        x: 0,
        y: 0,
        w: 1000,
        h: 560,
        title: "t",
        params: {
            protocolParams: {
                table: {
                    columns: COLS,
                    rows: [[...EMPTY]],
                    rowCards: [{ rid: "r1", c: [...EMPTY], touched: [3, 4] }],
                } as TableConfig,
            },
            business: { role: "review" },
        },
    } as never;
    const written = setRowCards(node, [{ rid: "r1", c: [...EMPTY], touched: [3, 4] }] as never);
    const back = ((written.params as { protocolParams: { table: TableConfig } }).protocolParams.table).rowCards;
    ok("D4 ★写盘→读回 touched 仍在（闭环）", JSON.stringify(back[0]?.touched) === JSON.stringify([3, 4]), back[0]?.touched);
}

console.log(`[复制行=自有行] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
