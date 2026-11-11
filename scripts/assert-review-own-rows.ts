/**
 * assert-review-own-rows.ts —— 核对表：用户手改的行必须留住（2026-11-11 实测 bug）
 *
 * 现象：在核对表里手填「备注 / 利用率」→ 一刷新就丢。
 * 根因两处：
 *   ① `setCell` 只改内容、不改归属 → 这行仍算"投影行"
 *   ② `review` 派生器第 ③ 步按 rid 匹配就整行覆盖 → 连"自有行"也被上游数据打回
 *
 * 模型（review.ts 文件头）：行分两种
 *   · 投影行 src.nodeId = 上游节点 → 上游在就在、上游断开就消失
 *   · 自有行 src.nodeId = 本节点   → **真身**，任何重算都不覆盖
 * 所以"用户一改 = 这行归自己"，这是模型本来就该有的行为。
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
/** 上游 dxf 源的 identity（与下方 upstreamSource 一致）*/
const UP_IDENTITY = UP + "|dxf-0";
/** 核对表给这条上游行发的 rid —— 必须用同一个函数，不能手写 */
const UP_RID = ridOfTaskRow(UP_IDENTITY, 0);

/** 12 列行 */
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

const cardsOf = (n: NodeModel) =>
    ((n.params as { protocolParams?: { table?: { rowCards?: unknown[] } } })?.protocolParams?.table?.rowCards ?? []) as {
        rid: string; c: string[]; src?: { nodeId: string; identity: string };
    }[];

/** 上游 DXF 送来的行（内容与用户手填不同）*/
const upstreamSource = (): FlowSource => ({
    fromNodeId: UP,
    fromPort: "rows",
    toPort: "rows",
    sourceKind: "dxf",
    identity: `${UP}|dxf-0`,
    payload: { rows: [mkCells("(1220*2440)", "0.50")] },
});

const ctx = { nodes: [], connections: [] } as never;

/* ══════ A setCell：一改就归自己 ══════ */
{
    /* 投影行（src 指向上游）*/
    const projected = reviewNode([
        { rid: UP_RID, c: mkCells("", ""), src: { nodeId: UP, identity: `${UP}|dxf-0` } },
    ]);
    const edited = setCell(projected, 0, 7, "(1920*920)");
    const card = cardsOf(edited)[0];
    eq("A1 改备注后归属变成自己", card.src?.nodeId, SELF);
    eq("A2 归属身份 = 本节点|rid", card.src?.identity, `${SELF}|${UP_RID}`);
    eq("A3 内容已写入", card.c[7], "(1920*920)");

    /* 自有行再改 → 只改内容，归属不变 */
    const owned = reviewNode([
        { rid: "r1", c: mkCells("", ""), src: { nodeId: SELF, identity: `${SELF}|r1` } },
    ]);
    const e2 = setCell(owned, 0, 8, "0.8");
    eq("A4 自有行再改仍是自己", cardsOf(e2)[0].src?.nodeId, SELF);
    eq("A5 内容已写入", cardsOf(e2)[0].c[8], "0.8");

    /* 没 src 的旧行（导入的历史数据）→ 改一下也归自己 */
    const legacy = reviewNode([{ rid: "old1", c: mkCells("", "") }]);
    const e3 = setCell(legacy, 0, 7, "x");
    eq("A6 无归属的旧行改后归自己", cardsOf(e3)[0].src?.nodeId, SELF);
}

/* ══════ B 派生：自有行不被上游覆盖（本次核心修复）══════ */
{
    /* 用户手填过的行（自有）+ 上游又送来同 rid、不同内容 */
    const edited = reviewNode([
        {
            rid: UP_RID,
            c: mkCells("(1920*920)", "0.8"),
            src: { nodeId: SELF, identity: `${SELF}|${UP_RID}` },
        },
    ]);
    const r = deriveReview(edited, [upstreamSource()], ctx);
    const card = cardsOf(r.node)[0];
    eq("B1 手填的备注没被上游打回", card.c[7], "(1920*920)");
    eq("B2 手填的利用率没被上游打回", card.c[8], "0.8");
    eq("B3 归属仍是自己", card.src?.nodeId, SELF);
    ok("B4 返回同一引用（无变化，不触发写盘）", r.node === edited);
}

/* ══════ C 派生：投影行照旧被上游刷新（别把功能改死）══════ */
{
    const projected = reviewNode([
        { rid: UP_RID, c: mkCells("", ""), src: { nodeId: UP, identity: `${UP}|dxf-0` } },
    ]);
    const r = deriveReview(projected, [upstreamSource()], ctx);
    const card = cardsOf(r.node)[0];
    eq("C1 投影行内容来自上游", card.c[7], "(1220*2440)");
    eq("C2 投影行利用率来自上游", card.c[8], "0.50");
    eq("C3 归属仍是上游", card.src?.nodeId, UP);
}

/* ══════ D 派生：上游断开 → 投影行消失、自有行留下 ══════ */
{
    const mixed = reviewNode([
        { rid: UP_RID, c: mkCells("", ""), src: { nodeId: UP, identity: `${UP}|dxf-0` } },
        { rid: "mine", c: mkCells("(1920*920)", "0.8"), src: { nodeId: SELF, identity: `${SELF}|mine` } },
    ]);
    const r = deriveReview(mixed, [], ctx);
    const cards = cardsOf(r.node);
    eq("D1 只剩自有行", cards.map((c) => c.rid), ["mine"]);
    eq("D2 自有行内容完整", cards[0].c[7], "(1920*920)");
}

console.log(`\n[核对表自有行] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
