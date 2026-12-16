/**
 * assert-agent-nodeops.ts —— 画布 Agent P2a（卡片内容）断言
 *
 *   A rowEdits 纯函数：改格（rid+列名）/ 列号 / 不存在的列 / 行已删 / 值没变 / touched / 追加 / 删行（含真身同步）
 *   B 与表格编辑器同口径：改格后结果 == 直接调 commitTableRows 的结果（同一提交口）
 *   C canvas_operate_node：表格读/改/删（删前确认）/ 变换 list/add/remove（覆盖规则）/ 不支持的卡 / 只读
 *   D 源码契约：只走 commitTableRows / mergeTransformOpWithOutcome，不碰派生结果
 *
 * 运行：npm run check:agentnodeops
 */
import { readFileSync } from "node:fs";
import { appendRow, columnIndexOf, deleteRowsByRid, readRows, setCellByRid } from "@/app/editor/business/table/rowEdits";
import { commitTableRows } from "@/app/editor/business/flow/commit";
import { withBusiness } from "@/app/editor/business/types";
import { NODE_OP_TOOLS } from "@/app/editor/agent/tools/nodeOps";
import { CONFIRM_ARG, CONFIRM_TOKEN } from "@/app/editor/agent/tools/canvas";
import { runAgentTurn } from "@/app/editor/agent/orchestrator";
import { transformOpsOf } from "@/app/editor/business/transform/transformParams";
import { tableRowSourceOf } from "@/app/editor/business/table/tableRowSource";
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import { REVIEW_HEADERS, COL } from "@/app/editor/business/reviewRows";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });
const run = async (name: string, fn: () => Promise<void> | void) => {
    try { await fn(); } catch (e) { fail += 1; console.log(`  ✗ ${name} 抛错：${(e as Error).message}`); }
};

/* ══════ 造数据：一张图纸真身 + 一张核对表（两行投影 + 一行自有）══════ */
const W = REVIEW_HEADERS.length;
const row = (p: Partial<Record<keyof typeof COL, string>>) => {
    const c = new Array<string>(W).fill("");
    for (const [k, v] of Object.entries(p)) c[(COL as Record<string, number>)[k]] = String(v);
    return c;
};
const IMG: NodeModel = {
    id: "img1", kind: "plugin", nodeType: BUSINESS_NODE_TYPES.templateImage, title: "图纸", x: 0, y: 0, w: 300, h: 200, visualH: 200,
    params: { business: { role: "template", rows: [{ rid: "a", c: row({ category: "海绵", name: "25D", qty: "1" }) }, { rid: "b", c: row({ category: "夹板", name: "9MM", qty: "2" }) }] } },
} as unknown as NodeModel;
const REVIEW: NodeModel = {
    id: "rv1", kind: "plugin", nodeType: BUSINESS_NODE_TYPES.review, title: "核对表", x: 400, y: 0, w: 500, h: 300, visualH: 300,
    params: {
        business: { role: "review" },
        protocolParams: {
            table: {
                kind: "table",
                columns: REVIEW_HEADERS.slice(),
                rowCards: [
                    { rid: "a", c: row({ category: "海绵", name: "25D", qty: "1" }), src: { nodeId: "img1", identity: "img1|a", rowId: "a" } },
                    { rid: "b", c: row({ category: "夹板", name: "9MM", qty: "2" }), src: { nodeId: "img1", identity: "img1|b", rowId: "b" } },
                    { rid: "u-own", c: row({ category: "木方", name: "40*40", qty: "4" }) },
                ],
            },
        },
    },
} as unknown as NodeModel;
const TF: NodeModel = {
    id: "tf1", kind: "plugin", nodeType: BUSINESS_NODE_TYPES.transform, title: "变换", x: 900, y: 0, w: 300, h: 200, visualH: 200,
    params: { business: { role: "transform", transform: { ops: [] } } },
} as unknown as NodeModel;
const BOM: NodeModel = { id: "bom1", kind: "plugin", nodeType: "infinite-canvas.bom", title: "BOM", x: 0, y: 0, w: 1, h: 1, visualH: 1, params: { business: { role: "bom" } } } as unknown as NodeModel;
const BASE = [IMG, REVIEW, TF, BOM];
const rowsOfNode = (nodes: readonly NodeModel[], id: string) => tableRowSourceOf(nodes.find((n) => n.id === id)!)!.rowsOf(nodes.find((n) => n.id === id)!);
const imgRows = (nodes: readonly NodeModel[]) => ((nodes.find((n) => n.id === "img1")!.params as { business: { rows: { rid: string; c: string[] }[] } }).business.rows);

/** 一个可写的内存画布（模拟 doc.setNodes 的函数式写）*/
function memDoc(init: NodeModel[]) {
    let nodes = init.slice();
    return {
        get: () => nodes,
        ctx: (over: Partial<{ canEdit: boolean; selection: string[] }> = {}) => ({
            getNodes: () => nodes,
            getConnections: () => [] as never,
            getSelection: () => over.selection ?? [],
            canEdit: over.canEdit ?? true,
            patchNodes: (fn: (prev: NodeModel[]) => NodeModel[]) => { nodes = fn(nodes); },
        }),
    };
}
const op = NODE_OP_TOOLS[0];

await (async () => {
    /* ══════ A rowEdits ══════ */
    await run("A", () => {
        eq("A1 中文列名", columnIndexOf(REVIEW_HEADERS, "单价"), COL.unitPrice);
        eq("A2 1 基列号", columnIndexOf(REVIEW_HEADERS, 2), 1);
        eq("A3 不存在的列", columnIndexOf(REVIEW_HEADERS, "颜色"), -1);

        const r1 = setCellByRid(BASE, "rv1", "a", "单价", "30");
        ok("A4 改格成功", r1.ok, r1);
        if (r1.ok) {
            eq("A5 本表那一格变了", rowsOfNode(r1.nodes, "rv1").find((r) => r.rid === "a")?.c[COL.unitPrice], "30");
            eq("A6 投影行写回真身（图纸 business.rows）", imgRows(r1.nodes).find((r) => r.rid === "a")?.c[COL.unitPrice], "30");
            ok("A7 标记手改列 touched", (rowsOfNode(r1.nodes, "rv1").find((r) => r.rid === "a")?.touched ?? []).includes(COL.unitPrice));
            ok("A8 不改入参", (BASE[1].params as { protocolParams: { table: { rowCards: { c: string[] }[] } } }).protocolParams.table.rowCards[0].c[COL.unitPrice] === "");
        }
        const r2 = setCellByRid(BASE, "rv1", "a", "颜色", "红");
        ok("A9 不存在的列 → BAD_COLUMN", !r2.ok && r2.code === "BAD_COLUMN");
        const r3 = setCellByRid(BASE, "rv1", "zz", "单价", "1");
        ok("A10 rid 不存在 → ROW_GONE（不按行号兜底）", !r3.ok && r3.code === "ROW_GONE");
        const r4 = setCellByRid(BASE, "rv1", "a", "数量", "1");
        ok("A11 值没变 → NO_CHANGE", !r4.ok && r4.code === "NO_CHANGE");
        ok("A12 非表格卡 → NOT_TABLE", !setCellByRid(BASE, "tf1", "a", "单价", "1").ok);

        const r5 = appendRow(BASE, "rv1", { 类别: "胶水", 名称: "白胶", 数量: "1" });
        ok("A13 追加成功", r5.ok);
        if (r5.ok) {
            const rows = rowsOfNode(r5.nodes, "rv1");
            eq("A14 行数 +1", rows.length, 4);
            eq("A15 新行内容", [rows[3].c[COL.category], rows[3].c[COL.name]], ["胶水", "白胶"]);
            ok("A16 新行有新 rid", !!rows[3].rid && !["a", "b", "u-own"].includes(rows[3].rid));
        }
        ok("A17 追加空行 → EMPTY", !appendRow(BASE, "rv1", {}).ok);
        ok("A18 追加不存在的列 → BAD_COLUMN", !appendRow(BASE, "rv1", { 颜色: "红" }).ok);

        const r6 = deleteRowsByRid(BASE, "rv1", ["b"]);
        ok("A19 删行成功", r6.ok);
        if (r6.ok) {
            eq("A20 本表删掉 b", rowsOfNode(r6.nodes, "rv1").map((r) => r.rid), ["a", "u-own"]);
            /*
             * A21 真身同步删 b：真身里 b 必须没了。u-own 出现在真身里是 commitTableRows ②b 的既定规则
             *   （本表无 src 的行统一落到源头真身，只增不删；flow/commit.ts appendRowsIntoRoot），
             *   表格编辑器 TableEditorCore.deleteRows 同样先 commit 再删真身 → 结果相同。旧期望 ["a"] 与该规则矛盾。
             */
            eq("A21 真身同步删 b", imgRows(r6.nodes).map((r) => r.rid), ["a", "u-own"]);
            /* A21b 与表格编辑器删行逐步同构：① commitTableRows(去掉 b) ② 真身按 rid 删 b */
            {
                const realNow = Date.now;
                Date.now = () => 1_700_000_000_000;
                try {
                    const again = deleteRowsByRid(BASE, "rv1", ["b"]);
                    const step1 = commitTableRows(BASE, "rv1", rowsOfNode(BASE, "rv1").filter((r) => r.rid !== "b"));
                    const editorWay = step1.map((n) => {
                        if (n.id !== "img1") return n;
                        const biz = (n.params as { business: { rows: { rid: string }[] } }).business;
                        return withBusiness(n, { rows: biz.rows.filter((r) => r.rid !== "b") } as never);
                    });
                    ok("A21b 删行与表格编辑器删行逐字节一致", again.ok && JSON.stringify(again.nodes) === JSON.stringify(editorWay));
                } finally {
                    Date.now = realNow;
                }
            }
        }
        const r7 = deleteRowsByRid(BASE, "rv1", ["u-own"]);
        ok("A22 删自有行不动真身", r7.ok && imgRows(r7.nodes).length === 2);
        ok("A23 删不存在的行 → ROW_GONE", !deleteRowsByRid(BASE, "rv1", ["zz"]).ok);

        const rr = readRows(REVIEW, { limit: 2 });
        eq("A24 读行分页", [rr.total, rr.rows.length, rr.rows[0].rid, rr.rows[0].index], [3, 2, "a", 1]);
        eq("A25 读行按关键词", readRows(REVIEW, { match: "夹板" }).rows.map((r) => r.rid), ["b"]);
        eq("A26 读行只要部分列", Object.keys(readRows(REVIEW, { columns: ["类别", "单价"] }).rows[0].cells), ["类别", "单价"]);
    });

    /* ══════ B 与表格编辑器同一个提交口 ══════ */
    await run("B", () => {
        /* withBusiness 会写 updatedAt = Date.now()；两次调用跨毫秒就会不同（B1 偶发失败的原因）→ 固定时钟再比逐字节 */
        const realNow = Date.now;
        Date.now = () => 1_700_000_000_000;
        try {
        const viaAgent = setCellByRid(BASE, "rv1", "b", "利用率", "0.9");
        const rows = rowsOfNode(BASE, "rv1").map((r) => ({ ...r, c: r.c.slice() }));
        const at = rows.findIndex((r) => r.rid === "b");
        rows[at] = { ...rows[at], c: rows[at].c.map((v, i) => (i === COL.utilization ? "0.9" : v)), touched: [COL.utilization] };
        const viaEditor = commitTableRows(BASE, "rv1", rows);
        ok("B1 改格结果与表格编辑器提交逐字节一致", viaAgent.ok && JSON.stringify(viaAgent.nodes) === JSON.stringify(viaEditor));
        } finally {
            Date.now = realNow;
        }
    });

    /* ══════ C canvas_operate_node ══════ */
    await run("C", async () => {
        const d = memDoc(BASE);
        let r = await op.run({ nodeId: "rv1", operationId: "read_rows", input: { limit: 10 } }, d.ctx());
        ok("C1 读行", r.ok && (r.details as { total: number }).total === 3);
        r = await op.run({ nodeId: "rv1", operationId: "set_cell", input: { rid: "a", column: "单价", value: "12" } }, d.ctx());
        ok("C2 改格写进画布", r.ok && rowsOfNode(d.get(), "rv1").find((x) => x.rid === "a")?.c[COL.unitPrice] === "12", r);
        ok("C3 返回 after 摘要", !!(r.details as { after?: unknown }).after);
        r = await op.run({ nodeId: "rv1", operationId: "set_cell", input: { rid: "a", column: "单价", value: "12" } }, d.ctx({ canEdit: false }));
        ok("C4 只读画布拒绝修改", !r.ok && /只读/.test(r.message));
        r = await op.run({ nodeId: "rv1", operationId: "read_rows", input: {} }, d.ctx({ canEdit: false }));
        ok("C5 只读画布仍可读", r.ok);

        let confirm = false;
        try { await op.run({ nodeId: "rv1", operationId: "delete_row", input: { rids: ["b"] } }, d.ctx()); } catch (e) { confirm = (e as { code?: string }).code === "CANVAS_RISK_CONFIRM"; }
        ok("C6 删行先要确认", confirm);
        ok("C7 未确认没删", rowsOfNode(d.get(), "rv1").length === 3);
        r = await op.run({ nodeId: "rv1", operationId: "delete_row", input: { rids: ["b"] }, [CONFIRM_ARG]: CONFIRM_TOKEN }, d.ctx());
        ok("C8 确认后删除（本表与真身都没了 b）", r.ok && rowsOfNode(d.get(), "rv1").length === 2 && !imgRows(d.get()).some((x) => x.rid === "b"), r);

        r = await op.run({ nodeId: "tf1", operationId: "add_op", input: { op: { type: "setPrice", category: "夹板", price: 2.5 } } }, d.ctx());
        ok("C9 变换加操作", r.ok && transformOpsOf(d.get().find((n) => n.id === "tf1")!).length === 1, r);
        r = await op.run({ nodeId: "tf1", operationId: "add_op", input: { op: { type: "setPrice", category: "夹板", price: 3 } } }, d.ctx());
        ok("C10 同条件改价 → 原位覆盖", r.ok && (r.details as { kind: string }).kind === "replaced" && transformOpsOf(d.get().find((n) => n.id === "tf1")!).length === 1, r);
        r = await op.run({ nodeId: "tf1", operationId: "add_op", input: { op: { type: "setPrice", category: "夹板", price: 3 } } }, d.ctx());
        ok("C11 一模一样 → 跳过不写", !r.ok && (r.details as { kind: string }).kind === "skipped");
        r = await op.run({ nodeId: "tf1", operationId: "add_op", input: { op: { type: "setUtil", category: "海绵", util: 0 } } }, d.ctx());
        ok("C12 利用率 0 → 拒绝", !r.ok);
        r = await op.run({ nodeId: "tf1", operationId: "add_op", input: { op: { type: "rm -rf" } } }, d.ctx());
        ok("C13 未知类型 → 拒绝", !r.ok && /op\.type/.test(r.message));
        await op.run({ nodeId: "tf1", operationId: "add_op", input: { op: { type: "adjustSize", delta: -5 } } }, d.ctx());
        await op.run({ nodeId: "tf1", operationId: "add_op", input: { op: { type: "adjustSize", delta: -5 } } }, d.ctx());
        eq("C14 加减尺寸累加", transformOpsOf(d.get().find((n) => n.id === "tf1")!).length, 3);
        r = await op.run({ nodeId: "tf1", operationId: "list_ops" }, d.ctx());
        eq("C15 列出操作（1 基序号）", (r.details as { ops: { index: number }[] }).ops.map((o) => o.index), [1, 2, 3]);
        r = await op.run({ nodeId: "tf1", operationId: "remove_op", input: { index: 1 } }, d.ctx());
        ok("C16 删除第 1 条", r.ok && transformOpsOf(d.get().find((n) => n.id === "tf1")!)[0].type === "adjustSize", r);
        r = await op.run({ nodeId: "tf1", operationId: "remove_op", input: { index: 9 } }, d.ctx());
        ok("C17 序号越界拒绝", !r.ok);

        r = await op.run({ nodeId: "bom1", operationId: "set_cell", input: {} }, d.ctx());
        ok("C18 BOM（结果）不能改", !r.ok && (/暂不支持|没有操作 set_cell|开始核算/.test(r.message)), r);

        /* 端到端：模型自写确认标记无效 */
        const d2 = memDoc(BASE);
        const out = await runAgentTurn(
            async () => ({ content: "", toolCalls: [{ id: "x", name: "canvas_operate_node", arguments: JSON.stringify({ nodeId: "rv1", operationId: "delete_row", input: { rids: ["a"] }, [CONFIRM_ARG]: CONFIRM_TOKEN }) }] }),
            { request: "删第一行", mode: "task", history: [], nodeIds: [], snapshot: "{}", ctx: d2.ctx() },
        );
        ok("C19 模型自写确认 → 仍要用户确认", !!out.confirmation && rowsOfNode(d2.get(), "rv1").length === 3, out);
    });

    /* ══════ D 源码契约 ══════ */
    await run("D", () => {
        const re = readFileSync("src/app/editor/business/table/rowEdits.ts", "utf8");
        ok("D1 表格写只走 commitTableRows", /commitTableRows\(nodes, tableId, rows\)/.test(re) && !/setProtocolParam|protocolParams\s*=/.test(re));
        ok("D2 改格与编辑器同口径（touched + 材料补全）", /fillAfterCellEdit\(/.test(re) && /touched = Array\.from\(new Set/.test(re));
        ok("D3 行读法与编辑器一致（tableRowSourceOf）", /tableRowSourceOf\(node\)\?\.rowsOf\(node\)/.test(re));
        const no = readFileSync("src/app/editor/agent/tools/nodeOps.ts", "utf8");
        ok("D4 变换写走合并规则", /mergeTransformOpWithOutcome\(transformOpsOf\(x\), norm\)\.list/.test(no) && /setTransformOps\(/.test(no));
        ok("D5 写入是函数式（在最新值上重算）", /write\(\(prev\) =>/.test(no));
        ok("D6 不开放直接改排版结果 JSON", !/withLayoutResult\(/.test(no) && !/layout:\s*\{\s*results/.test(no));
        const panel = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
        ok("D7 面板给工具函数式写入口", /patchNodes: \(fn\) => docRef\.current\.setNodes\(\(prev\) => fn\(prev\)\)/.test(panel));
    });
})();

console.log(`\n[画布 Agent 卡片内容] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
