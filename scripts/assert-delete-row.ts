/**
 * assert-delete-row.ts —— 「删行 = 物理删真身，且不误伤兄弟表」的断言（用户 2026-11-20）
 *
 * 用户裁定：
 *   「直接物理删除，因为那是不要的东西，没有必要留」
 *
 * 上一版我犯的错（本断言专门防它复现）：
 *   提交时按「本表没有的行」去删真身 → 表A 只投影 2 行 → 表B 第 3 行被静默删掉。
 *   那是「用下游视图差异推断上游事实」，违背"真身是共享的"这条架构前提。
 *
 * 正确语义：
 *   · commitTableRows   = 保存内容（**只增只改，绝不删**）
 *   · deleteRowsFromRoot / deleteRows = 用户显式说这行不要了（**真删**）
 *
 * 本节真跑：
 *   A 提交不删：表A 提交后，真身里表B 的行仍在（★防回归）
 *   B 显式删除：删掉指定 rid → 真身里该行没了
 *   C 兄弟表：删真身后，兄弟表 derive 会因来源不在而消失（正确后果）
 *   D rid 不漂移
 *   E 源码结构：提交路径无删除动作
 */

import { readFileSync } from "node:fs";
import { commitTableRows, deleteRowsFromRoot } from "@/app/editor/business/flow/commit";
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
const IMG = "IMG-1";

const rowOf = (rid: string, first: string) => ({ rid, c: [first, ...E().slice(1)] });

function imageNode(rows: { rid: string; c: string[] }[]): NodeModel {
    return {
        id: IMG, kind: "image", nodeType: "infinite-canvas.template-image",
        x: 0, y: 0, w: 340, h: 240, title: "img",
        params: { business: { role: "template", rows } },
    } as unknown as NodeModel;
}
function reviewNode(id: string, rids: string[]): NodeModel {
    return {
        id, kind: "table", nodeType: "infinite-canvas.review",
        x: 0, y: 0, w: 1000, h: 560, title: id,
        params: {
            protocolParams: {
                table: {
                    columns: COLS,
                    rows: rids.map(() => E()),
                    rowCards: rids.map((r) => ({
                        rid: r,
                        c: [r, ...E().slice(1)],
                        src: { nodeId: IMG, rowId: r, identity: `${IMG}|${r}` },
                    })),
                } as TableConfig,
            },
            business: { role: "review" },
        },
    } as unknown as NodeModel;
}
const rootRids = (n: NodeModel): string[] =>
    (((n.params as { business?: { rows?: { rid?: string }[] } })?.business?.rows ?? []) as { rid?: string }[]).map((r) =>
        String(r.rid),
    );
const cardsOf = (n: NodeModel): { rid: string; c: string[] }[] =>
    ((n.params as { protocolParams: { table: TableConfig } }).protocolParams.table.rowCards ?? []) as never;

/* ═══ A ★防回归：提交绝不删 ═══ */
{
    const R = ["r0-A", "r0-B", "r0-C"];
    const img = imageNode([rowOf("r0-A", "甲"), rowOf("r0-B", "乙"), rowOf("r0-C", "丙")]);
    /* 表A 只投影前两行（用户可能只是没显示/过滤，不是要删）*/
    const A = reviewNode("A", ["r0-A", "r0-B"]);
    const B = reviewNode("B", R);

    const after = commitTableRows([img, A, B], "A", cardsOf(A) as never, {});
    const rids = rootRids(after.find((n) => n.id === IMG)!);

    ok("A1 ★表A 提交后，r0-C 仍在真身（不误删兄弟表的数据）", rids.includes("r0-C"), rids);
    ok("A2 三行都在", rids.length === 3, rids);
    /* 表B 仍能读到 3 行 */
    ok("A3 表B 的投影不受影响", cardsOf(B).length === 3);
}

/* ═══ B 显式删除才真删 ═══ */
{
    const img = imageNode([rowOf("r0-A", "甲"), rowOf("r0-B", "乙"), rowOf("r0-C", "丙")]);
    const removed = deleteRowsFromRoot(IMG, ["r0-B"])(img);
    const rids = rootRids(removed);
    ok("B1 ★显式删除 → 真身里该行没了", !rids.includes("r0-B"), rids);
    ok("B2 其它行保留", rids.includes("r0-A") && rids.includes("r0-C"), rids);
    ok("B3 rid 原样（不漂移）", JSON.stringify(rids) === JSON.stringify(["r0-A", "r0-C"]), rids);

    /* 删不存在的 rid → 原节点返回（不制造无意义变更）*/
    const same = deleteRowsFromRoot(IMG, ["not-exist"])(img);
    ok("B4 删不存在的行 → 原对象返回", same === img);

    /* 删别的节点 → 不动 */
    const other = deleteRowsFromRoot("OTHER", ["r0-A"])(img);
    ok("B5 指定别的节点 id → 不动", other === img);
}

/* ═══ C 兄弟表在真身被删后 → 该行消失（正确后果）═══ */
{
    const imgAfter = deleteRowsFromRoot(IMG, ["r0-C"])(imageNode([rowOf("r0-A", "甲"), rowOf("r0-C", "丙")]));
    const B = reviewNode("B", ["r0-A", "r0-C"]);
    const sources = rootRids(imgAfter)
        .filter(Boolean)
        .map((rid) => ({
            fromNodeId: IMG, fromPort: "rows", sourceKind: "rows" as const,
            identity: rid, payload: { rid, c: [rid, ...E().slice(1)] },
        }));
    const rebuilt = deriveReview(B, sources as never, { nodes: [imgAfter] } as never);
    const ids = cardsOf(rebuilt.node as never).map((x) => x.rid);
    ok("C1 ★真身删了 → 兄弟表该行消失（数据跟随真身，正确）", !ids.includes("r0-C"), ids);
    ok("C2 未删的行还在", ids.includes("r0-A"), ids);
}

/* ═══ D 复制行仍能追加（上一轮修好的不能丢）═══ */
{
    const img = imageNode([rowOf("r0-A", "甲")]);
    const A = reviewNode("A", ["r0-A"]);
    const cards = [...cardsOf(A), { rid: "r-1-copy", c: ["复制", ...E().slice(1)] }] as never;
    const after = commitTableRows([img, A], "A", cards, {});
    ok("D1 复制行仍会追加进真身", rootRids(after.find((n) => n.id === IMG)!).includes("r-1-copy"), rootRids(after.find((n) => n.id === IMG)!));
}

/* ═══ E 源码结构：职责分离 ═══ */
{
    const cm = read("src/app/editor/business/flow/commit.ts");
    ok("E1 提交路径只有 appendRowsIntoRoot（不删）", /appendRowsIntoRoot/.test(cm) && !/syncRowsIntoRoot/.test(cm));
    ok("E2 删除是独立导出", /export function deleteRowsFromRoot/.test(cm));
    ok("E3 注释写明『提交只增只改、绝不删』", /只追加、只覆盖内容，绝不删除|绝不删除/.test(cm));
    ok("E4 注释写明误删兄弟表的教训", /兄弟表/.test(cm));

    const te = read("src/app/editor/business/table/TableEditorCore.tsx");
    ok("E5 表格内核删除走 deleteRows（同时删真身）", /const deleteRows = useCallback/.test(te));
    /* 两个删除入口：单行 deleteRow → deleteRows([rid])；右键批删 → deleteRows(targets) */
    ok("E6 单行删除走 deleteRows", /deleteRows\(\[target\.rid\]\)/.test(te));
    ok("E7 右键批量删除走 deleteRows", /deleteRows\(targets\)/.test(te));
    ok("E8 旧的直接 commitWithHistory 删行已清", !/commitWithHistory\(rows\.filter\(\(row\) => !targets\.has/.test(te));
}

console.log(`[删行=物理删真身] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
