/**
 * assert-transform-producer.ts —— 变换 producer 的断言
 *
 * 覆盖：
 *   A 注册与签名（源码文本）
 *   B 无上游 → 不产出
 *   C 原样传递（无操作时 行数与内容不变）
 *   D 8 种操作各自的产出（deleteSpec/multiplySpec/filterPart/adjustSize/setPrice/setUtil）
 *   E rid 保留（删行后不错位）
 *   F 不修改入参（纯函数）
 */
import { readFileSync } from "node:fs";
import { transformProducer } from "@/app/editor/business/flow/transformProducer";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { nodeTypeOf } from "@/app/editor/business/flow/source";
import { applyTransforms } from "@/app/editor/business/transform/transformModel";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

/* ══════ A 注册与签名 ══════ */
{
    ok("A1 注册表有 transform", SOURCE_PRODUCERS.has("transform"));
    ok("A2 值是函数", typeof SOURCE_PRODUCERS.get("transform") === "function");
    const src = readFileSync("src/app/editor/business/flow/source.ts", "utf8");
    ok("A3 SourceProducer 有可选 ctx", /\(node: NodeModel, ctx\?: SourceContext\)/.test(src));
    ok("A4 调用时传 ctx", /produce\(upstream, ctx\)/.test(src));
}

/* ══════ 造数据 ══════ */
const HEADERS = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
const mkRow = (c: string[]): string[] => {
    const out = c.slice();
    while (out.length < 12) out.push("");
    return out;
};
const ROWS = [
    mkRow(["环保板材", "9MM", "座架侧板", "95.5*66", "1", "G", "", "", "0.92", "10", "", ""]),
    mkRow(["环保板材", "9MM", "扶手压板", "95*29.7", "1", "G", "", "", "0.92", "10", "左手，右手", ""]),
    mkRow(["木方", "2000*40*40", "框架", "83*2*4", "2", "", "", "", "1", "5", "左单，右单", ""]),
    mkRow(["海绵", "25D", "坐垫", "50*50", "1", "", "", "", "0.85", "30", "", ""]),
];
const RIDS = ["r1", "r2", "r3", "r4"];

const nodeOf = (ops: unknown[]): NodeModel => ({
    id: "n-transform",
    nodeType: "infinite-canvas.transform",
    params: { business: { role: "transform", transform: { ops } } },
}) as never;

const conns = [{ id: "c1", from: "n-sheet", to: "n-transform", fromPort: "", toPort: "rows", kind: "ref" }];

/**
 * 表格节点必须**同时**有 columns 和 rowCards，否则 tableConfigOf 返回空表
 * （tableModel.ts:212-218 的 usable() 判据）。
 */
const HEADER_COLS = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
const sheetOf = (rows: string[][], rids: string[]) => ({
    id: "n-sheet",
    nodeType: "infinite-canvas.sheet",
    params: {
        business: { role: "sheet" },
        protocolParams: {
            table: {
                kind: "table",
                columns: HEADER_COLS,
                rowCards: rows.map((c, i) => ({ rid: rids[i], c })),
            },
        },
    },
}) as never;

/** 跑一次 producer（用真实上游表格节点）*/
function run(ops: unknown[]): Array<{ rid: string; c: string[] }> {
    const node = nodeOf(ops);
    /* 上游 sheet 节点必须能被 rowsProducer 认出（tableConfigOf 读 protocolParams.table.rowCards）*/
    const upstream = sheetOf(ROWS, RIDS);
    const ctx = { nodes: [upstream, node as never] as never, connections: conns as never, producers: SOURCE_PRODUCERS };
    return transformProducer(node, ctx).map((s) => {
        const p = s.payload as { rid?: string; c?: string[] };
        return { rid: String(p.rid ?? ""), c: (p.c ?? []).slice() };
    });
}

/* ══════ B 无上游 → 不产出 ══════ */
{
    const out = transformProducer(nodeOf([]), { nodes: [], connections: [], producers: SOURCE_PRODUCERS } as never);
    eq("B1 无上游 → 空", out.length, 0);
    const out2 = transformProducer(nodeOf([]));
    eq("B2 无 ctx → 空", out2.length, 0);
}

/* ══════ C 无操作 → 原样 ══════ */
{
    const out = run([]);
    eq("C1 行数不变", out.length, ROWS.length);
    eq("C2 rid 保留", out.map((o) => o.rid), RIDS);
    eq("C3 内容不变", out.map((o) => o.c), ROWS.map((r) => r.slice()));
}

/* ══════ D 各种操作 ══════ */
{
    /* setPrice：改木方单价 5 → 8 */
    const out = run([{ type: "setPrice", category: "木方", price: 8 }]);
    eq("D1 setPrice 改了木方", out[2].c[9], "8");
    eq("D2 setPrice 未动其他", out[0].c[9], "10");
}
{
    /* setUtil：改环保板材利用率 0.92 → 0.7 */
    const out = run([{ type: "setUtil", category: "环保板材", util: 0.7 }]);
    const eco = out.filter((o) => o.c[0] === "环保板材");
    eq("D3 setUtil 命中两行环保板材", eco.length, 2);
    eq("D3b 两行利用率都变成 0.7", eco.map((o) => o.c[8]), ["0.7", "0.7"]);
}
{
    /* deleteSpec：删「右手」→ 行2 变单规格；行3 变单规格 */
    const out = run([{ type: "deleteSpec", spec: "右手" }]);
    ok("D4 deleteSpec 行数不增", out.length <= ROWS.length, out.length);
    const row2 = out.find((o) => o.rid === "r2");
    eq("D5 行2(左手，右手) 删右手后只剩左手", row2?.c[10], "左手");
    const row3 = out.find((o) => o.rid === "r3");
    eq("D6 行3(左单，右单) 不含右手 → 原样不动", row3?.c[10], "左单，右单");
}
{
    /* filterPart：只留「屏架」类 → 座架侧板等应被删 */
    const out = run([{ type: "filterPart", part: "屏架" }]);
    ok("D7 filterPart 有删除效果", out.length < ROWS.length, out.length);
}
{
    /* adjustSize：包板非 G 的行才改 */
    const out = run([{ type: "adjustSize", delta: -5 }]);
    const row1 = out.find((o) => o.rid === "r1");
    eq("D8 包板=G 的行尺寸不动", row1?.c[3], "95.5*66");
    const row3 = out.find((o) => o.rid === "r3");
    /* 源码 adjustSize：if (bb === 'G' || !bb) return r —— 包板为空**也不改** */
    eq("D9 包板空的行也不改（源码口径）", row3?.c[3], "83*2*4");
}
{
    /* 多操作叠加 */
    const out = run([
        { type: "setPrice", category: "木方", price: 9 },
        { type: "setUtil", category: "海绵", util: 0.6 },
    ]);
    eq("D10 叠加：木方价", out.find((o) => o.c[0] === "木方")?.c[9], "9");
    eq("D11 叠加：海绵率", out.find((o) => o.c[0] === "海绵")?.c[8], "0.6");
}

/* ══════ E rid 不错位（删行后）══════ */
{
    /* 删掉第 1 行（让它只为一个规格服务 → 整行删除）*/
    const rows = [
        mkRow(["环保板材", "9MM", "A", "10*10", "1", "", "", "", "1", "1", "左单", ""]),
        mkRow(["环保板材", "9MM", "B", "20*20", "1", "", "", "", "1", "1", "", ""]),
        mkRow(["环保板材", "9MM", "C", "30*30", "1", "", "", "", "1", "1", "", ""]),
    ];
    const upstream = sheetOf(rows, rows.map((_c, i) => `x${i}`));
    const node = nodeOf([{ type: "deleteSpec", spec: "左单" }]);
    const ctx = { nodes: [upstream, node as never] as never, connections: conns as never, producers: SOURCE_PRODUCERS };
    const out = transformProducer(node, ctx).map((s) => (s.payload as { rid: string }).rid);
    /* 行0 拆分="左单" → 整行删除；行1/行2 无拆分 → 保留 */
    eq("E1 删行后 rid 不错位", out, ["x1", "x2"]);
}

/* ══════ F 纯函数（不改入参）══════ */
{
    const snapshot = JSON.stringify(ROWS);
    run([{ type: "setPrice", category: "木方", price: 99 }]);
    eq("F1 入参未被修改", JSON.stringify(ROWS), snapshot);
}

console.log(`\n[变换 producer] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
