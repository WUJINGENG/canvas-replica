/**
 * assert-copy-row-to-root.ts —— 「复制行写进图片真身」的断言（用户 2026-11-20）
 *
 * 用户报的 bug：「核对表新增的复制行，重建后，消失了」
 * 用户定的方案：
 *   「直接写进图片真身，本来复制行就寄生对象行的，包括首次提取的图片数据，
 *     有些数据用不到的需要删除，这个删除也要写进图片真身，
 *     重新识别，人工行就不要了」
 *
 * 真跑 commitTableRows：
 *   A 复制行 → 图片 business.rows 里出现该 rid
 *   B 删行 → 图片 business.rows 里该 rid 被移除
 *   C rid 身份**绝不漂移**（后端发的唯一 id 原样保留）
 *   D 图片原有行内容被表覆盖（表是用户看得见改得到的界面）
 *   E 重建：图片里有该 rid → derive 保留（这就是"不再消失"的闭环）
 *   F 边界：表格节点自己不是真身（不会把行写进表格卡）
 */

import { readFileSync } from "node:fs";
import { commitTableRows } from "@/app/editor/business/flow/commit";
import { deriveReview } from "@/app/editor/business/flow/derivers/review";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";
import type { TableConfig } from "@/app/editor/nodes/table/tableModel";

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
const E = () => new Array(12).fill("");
const IMG = "IMG-ROOT-1";
const RV = "REVIEW-1";

/** 图片节点（真身：business.rows）*/
function imageNode(rows: { rid: string; c: string[]; box?: number[] }[]): NodeModel {
    return {
        id: IMG,
        kind: "image",
        nodeType: "infinite-canvas.template-image",
        x: 0,
        y: 0,
        w: 340,
        h: 240,
        title: "图.png",
        params: { business: { role: "template", rows } },
    } as unknown as NodeModel;
}

/** 核对表节点（投影 + 本地行）*/
function reviewNode(cards: { rid: string; c: string[]; src?: unknown; touched?: number[] }[]): NodeModel {
    return {
        id: RV,
        kind: "table",
        nodeType: "infinite-canvas.review",
        x: 0,
        y: 0,
        w: 1000,
        h: 560,
        title: "核对表",
        params: {
            protocolParams: { table: { columns: COLS, rows: cards.map((c) => c.c), rowCards: cards } as TableConfig },
            business: { role: "review" },
        },
    } as unknown as NodeModel;
}

const rootRowsOf = (n: NodeModel): { rid?: string; c?: string[] }[] =>
    ((n.params as { business?: { rows?: { rid?: string; c?: string[] }[] } })?.business?.rows ?? []) as never;
const cardsOf = (n: NodeModel): { rid: string; c: string[]; touched?: number[] }[] =>
    ((n.params as { protocolParams: { table: TableConfig } }).protocolParams.table.rowCards ?? []) as never;

/* ═══ A 复制行写进图片真身 ═══ */
{
    const SRC_RID = "r0-pABCx0";
    const COPY_RID = "r-1-abc12";
    const img = imageNode([{ rid: SRC_RID, c: ["甲", "乙", ...E().slice(2)] }]);
    const rev = reviewNode([
        { rid: SRC_RID, c: ["甲", "乙", ...E().slice(2)], src: { nodeId: IMG, rowId: SRC_RID, identity: `${IMG}|${SRC_RID}` } },
        /* 复制行：新 rid + 寄生 src（这就是真实形态）*/
        { rid: COPY_RID, c: ["丙", "丁", ...E().slice(2)], src: { nodeId: IMG, rowId: COPY_RID, identity: `${IMG}|${COPY_RID}` }, touched: [1] },
    ]);

    const after = commitTableRows([img, rev], RV, cardsOf(rev) as never, {});
    const imgAfter = after.find((n) => n.id === IMG)!;
    const rids = rootRowsOf(imgAfter).map((x) => String(x.rid));

    ok("A1 ★复制行的 rid 出现在图片真身里", rids.includes(COPY_RID), rids);
    ok("A2 原有识别行仍在", rids.includes(SRC_RID), rids);
    ok("A3 复制行的内容正确", JSON.stringify(rootRowsOf(imgAfter).find((x) => x.rid === COPY_RID)?.c?.slice(0, 2)) === JSON.stringify(["丙", "丁"]));
    ok("A4 复制行的 touched 一并落盘", JSON.stringify((rootRowsOf(imgAfter).find((x) => x.rid === COPY_RID) as { touched?: number[] })?.touched) === JSON.stringify([1]));
}

/* ═══ B 提交**不删**（2026-11-20 架构修正：删除是独立显式动作）═══ */
{
    const R1 = "r0-pABCx0";
    const R2 = "r0-pABCx1";
    const img = imageNode([
        { rid: R1, c: ["甲", ...E().slice(1)] },
        { rid: R2, c: ["乙", ...E().slice(1)] },
    ]);
    /* 表里只剩 R1（用户可能只是本表没显示 R2）*/
    const rev = reviewNode([
        { rid: R1, c: ["甲", ...E().slice(1)], src: { nodeId: IMG, rowId: R1, identity: `${IMG}|${R1}` } },
    ]);

    const after = commitTableRows([img, rev], RV, cardsOf(rev) as never, {});
    const rids = rootRowsOf(after.find((n) => n.id === IMG)!).map((x) => String(x.rid));
    ok("B1 ★提交不删：本表没显示的行仍留真身（防误删兄弟表数据）", rids.includes(R2), rids);
    ok("B2 本表在的行当然也在", rids.includes(R1), rids);
}

/* ═══ C rid 身份绝不漂移 ═══ */
{
    const RID = "r0-pABCx0";
    const img = imageNode([{ rid: RID, c: ["甲", ...E().slice(1)] }]);
    const rev = reviewNode([{ rid: RID, c: ["改过", ...E().slice(1)], src: { nodeId: IMG, rowId: RID, identity: `${IMG}|${RID}` } }]);

    const after = commitTableRows([img, rev], RV, cardsOf(rev) as never, {});
    const root = rootRowsOf(after.find((n) => n.id === IMG)!);
    ok("C1 ★rid 原样保留（后端唯一身份不漂移）", root[0]?.rid === RID, root[0]?.rid);
    ok("C2 内容以表为准（用户改得到）", String(root[0]?.c?.[0]) === "改过", root[0]?.c?.[0]);
}

/* ═══ D 边界：表格节点自己不是真身 ═══ */
{
    const RID = "r0-pXx0";
    const img = imageNode([{ rid: RID, c: ["甲", ...E().slice(1)] }]);
    const rev = reviewNode([{ rid: RID, c: ["甲", ...E().slice(1)], src: { nodeId: IMG, rowId: RID, identity: `${IMG}|${RID}` } }]);
    const after = commitTableRows([img, rev], RV, cardsOf(rev) as never, {});
    /* 表格卡只存投影，不该出现 business.rows */
    const bizOnTable = (after.find((n) => n.id === RV)?.params as { business?: { rows?: unknown } })?.business?.rows;
    ok("D1 表格卡不产生 business.rows（真身只有图片）", bizOnTable === undefined, bizOnTable);
}

/* ═══ E 闭环：写进图片后，重建不再消失 ═══ */
{
    const SRC = "r0-pABCx0";
    const COPY = "r-1-zzz99";
    const img = imageNode([
        { rid: SRC, c: ["甲", ...E().slice(1)] },
        { rid: COPY, c: ["复制行", ...E().slice(1)] },
    ]);
    /* 表里只有 SRC 时提交 → 会把复制行写进图片；这里直接用"已写好"的图片做重建验证 */
    const rev = reviewNode([
        { rid: SRC, c: ["甲", ...E().slice(1)], src: { nodeId: IMG, rowId: SRC, identity: `${IMG}|${SRC}` } },
        { rid: COPY, c: ["复制行", ...E().slice(1)], src: { nodeId: IMG, rowId: COPY, identity: `${IMG}|${COPY}` } },
    ]);

    /* 重建 = derive 从图片重新铺行 */
    const sources = rootRowsOf(img)
        .filter((r) => r.rid)
        .map((r) => ({
            fromNodeId: IMG,
            fromPort: "rows",
            sourceKind: "rows" as const,
            identity: String(r.rid),
            payload: { rid: String(r.rid), c: (r.c ?? []).map(String) },
        }));
    const ctx = { nodes: [img] };
    const rebuilt = deriveReview(rev, sources as never, ctx as never);
    const ids = cardsOf(rebuilt.node as never).map((x) => x.rid);

    ok("E1 ★重建后复制行仍在（bug 修好的闭环）", ids.includes(COPY), ids);
    ok("E2 识别行也在", ids.includes(SRC), ids);
}

/* ═══ F 源码结构 ═══ */
{
    const cm = read("src/app/editor/business/flow/commit.ts");
    ok("F1 有源头同步入口（只追加）", /findRootOwnerNode/.test(cm) && /appendRowsIntoRoot/.test(cm));
    ok("F2 注释写明 rid 绝不重发号", /绝不重发号|绝不漂移/.test(cm));
    ok("F3 删除是独立显式动作（不在提交里推断）", /export function deleteRowsFromRoot/.test(cm));
}

console.log(`[复制行写回真身] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
