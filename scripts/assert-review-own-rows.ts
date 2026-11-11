/**
 * assert-review-own-rows.ts —— 核对表"**只认行**"契约（用户 2026-11-11 定稿）
 *
 * ══════════ 口径 ══════════
 *   上游（DXF / 图片识别）提供的是 **行身份 + 绑定关系**：有哪些行、对应哪条上游数据。
 *   **内容不归上游管** —— 这两类结果都必须人工核对，内容是人定的。
 *
 *   于是三条行为必须同时成立（缺一条就是架构被挖穿）：
 *     A 改格子只改内容，**不改归属**（行仍是上游投影）
 *     B 行已存在时，上游刷新**不覆盖内容**（手填的备注/利用率留得住）
 *     C 上游**断线**时，投影行**照旧消失**（"只认行"的必然结果）
 *     D 上游**新增行**时，第一次出现才灌内容
 *     E 自有行（用户自己插入/导入，无 src）不参与投影，任何重算都不删
 */
import { deriveReview } from "@/app/editor/business/flow/derivers/review";
import { setCell } from "@/app/editor/nodes/table/tableOps";
import { REVIEW_HEADERS } from "@/app/editor/business/reviewRows";
import { ridOfTaskRow } from "@/app/editor/nodes/table/tableModel";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";
import type { FlowSource } from "@/app/editor/business/flow/source";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

const SELF = "n-review";
const UP = "n-dxf";
const UP_IDENTITY = UP + "|dxf-0";
/** 核对表给这条上游行发的 rid —— 必须用同一个函数，不能手写 */
const UP_RID = ridOfTaskRow(UP_IDENTITY, 0);

const mkCells = (remark: string, util: string) => {
    const c = new Array<string>(12).fill("");
    c[0] = "环保板材"; c[1] = "9MM"; c[3] = "60×50"; c[4] = "2";
    c[7] = remark; c[8] = util;
    return c;
};

const reviewNode = (cards: unknown[]) => ({
    id: SELF,
    nodeType: "infinite-canvas.review",
    params: {
        business: { role: "review" },
        protocolParams: { table: { kind: "table", columns: REVIEW_HEADERS.slice(), rowCards: cards } },
    },
}) as unknown as NodeModel;

type Card = { rid: string; c: string[]; src?: { nodeId: string; identity: string }; box?: number[] };
const cardsOf = (n: NodeModel) =>
    (((n.params as { protocolParams?: { table?: { rowCards?: unknown[] } } })?.protocolParams?.table?.rowCards ?? []) as Card[]);

/** 上游 DXF 送来的行（内容与用户手填不同）*/
const upstreamSource = (rows?: string[][]): FlowSource => ({
    fromNodeId: UP,
    fromPort: "rows",
    toPort: "rows",
    sourceKind: "dxf",
    identity: UP_IDENTITY,
    payload: { rows: rows ?? [mkCells("(1220*2440)", "0.50")] },
});

const ctx = { nodes: [], connections: [] } as never;
/** 已存在的投影行（内容已被用户改过）*/
const projectedCard = (remark: string, util: string): Card => ({
    rid: UP_RID,
    c: mkCells(remark, util),
    src: { nodeId: UP, identity: UP_IDENTITY },
});

/* ══════ A 改格子只改内容，不改归属 ══════ */
{
    const n = reviewNode([projectedCard("", "")]);
    const edited = setCell(n, 0, 7, "(1920*920)");
    const card = cardsOf(edited)[0];
    eq("A1 内容已写入", card.c[7], "(1920*920)");
    eq("A2 归属仍是上游（不脱钩）", card.src?.nodeId, UP);
    eq("A3 绑定身份不变", card.src?.identity, UP_IDENTITY);
    eq("A4 rid 不变（稳定身份）", card.rid, UP_RID);
}

/* ══════ B 上游刷新不覆盖内容 ══════ */
{
    const n = reviewNode([projectedCard("(1920*920)", "0.8")]);
    const r = deriveReview(n, [upstreamSource()], ctx);
    const card = cardsOf(r.node)[0];
    eq("B1 手填备注没被上游打回", card.c[7], "(1920*920)");
    eq("B2 手填利用率没被上游打回", card.c[8], "0.8");
    eq("B3 归属仍是上游", card.src?.nodeId, UP);
    ok("B4 无变化 → 返回同一引用（不触发写盘）", r.node === n);
}

/* ══════ C 上游断线 → 投影行照旧消失（架构原则）══════ */
{
    const n = reviewNode([projectedCard("(1920*920)", "0.8")]);
    const r = deriveReview(n, [], ctx);
    eq("C1 断线后这一行消失（哪怕填过内容）", cardsOf(r.node).length, 0);
}

/* ══════ D 上游新增行 → 第一次出现才灌内容 ══════ */
{
    const n = reviewNode([]);
    const r = deriveReview(n, [upstreamSource()], ctx);
    const card = cardsOf(r.node)[0];
    eq("D1 新行 rid 来自上游身份", card.rid, UP_RID);
    eq("D2 新行内容来自上游", card.c[7], "(1220*2440)");
    eq("D3 新行归属上游", card.src?.nodeId, UP);
}

/* ══════ E 自有行（无 src）不参与投影 ══════ */
{
    const own: Card = { rid: "mine", c: mkCells("(1920*920)", "0.8") };
    const n = reviewNode([own]);
    const r1 = deriveReview(n, [upstreamSource()], ctx);
    const cards1 = cardsOf(r1.node);
    ok("E1 自有行保留", cards1.some((c) => c.rid === "mine"));
    ok("E2 同时铺上上游的新行", cards1.some((c) => c.rid === UP_RID));
    /* 断线后自有行仍留着（它不是投影）*/
    const r2 = deriveReview(n, [], ctx);
    eq("E3 断线后自有行仍在", cardsOf(r2.node).map((c) => c.rid), ["mine"]);
    eq("E4 自有行内容完好", cardsOf(r2.node)[0].c[7], "(1920*920)");
    /* 自有行有 src 指向自己时同样保留（历史数据兼容）*/
    const selfOwned: Card = { rid: "mine2", c: mkCells("x", "y"), src: { nodeId: SELF, identity: `${SELF}|mine2` } };
    const r3 = deriveReview(reviewNode([selfOwned]), [], ctx);
    eq("E5 src 指向自己的行也保留", cardsOf(r3.node).map((c) => c.rid), ["mine2"]);
}

/* ══════ F 断线再重连：内容回到上游值（证明没有幽灵内容残留）══════ */
{
    /* 用户填过的行 → 断线（行与内容一起消失）→ 重连（行按上游内容重新灌）*/
    const filled = reviewNode([projectedCard("(1920*920)", "0.8")]);
    const afterCut = deriveReview(filled, [], ctx);
    eq("F1 断线后行没了", cardsOf(afterCut.node).length, 0);

    /* 重连：拿断线后的状态继续派生，再喂一次上游 */
    const afterBack = deriveReview(afterCut.node, [upstreamSource()], ctx);
    const card = cardsOf(afterBack.node)[0];
    eq("F2 重连后行回来了", card?.rid, UP_RID);
    eq("F3 内容回到上游值（手填不残留）", card?.c[7], "(1220*2440)");
    eq("F4 利用率也是上游值", card?.c[8], "0.50");
}

console.log(`\n[核对表只认行] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
