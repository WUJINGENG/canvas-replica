/**
 * assert-transform-identity.ts —— 变换卡三项修正的断言（2026-12-11）
 *
 *   A 行身份随行（applyTransformsToRows）：不再事后猜 rid
 *   B 与老入口 applyTransforms 结果逐格一致（身份槽不影响任何计算）
 *   C producer 端到端：按规格拆行后 rid = 原rid#规格，稳定、互不相同
 *   D BOM 输入指纹 costingInputKey：内容变 → 指纹变；不变 → 指纹不变
 *   E 操作诊断 diagnoseTransforms：没命中的操作被标出来，结果与 applyTransforms 一致
 *   F 源码契约：旧的猜 rid 实现已删、BOM 写入带 inputKey
 *   G 同条件覆盖规则（mergeTransformOpWithOutcome）
 *   H 控件：下拉从第 0 行取、名称跟类别联动、添加走合并入口
 *
 * 运行：npm run check:tfidentity
 */
import { readFileSync } from "node:fs";
import {
    applyTransforms,
    applyTransformsToRows,
    diagnoseTransforms,
    type TransformOp,
} from "@/app/editor/business/transform/transformModel";
import { transformProducer } from "@/app/editor/business/flow/transformProducer";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { table1Of, costingInputKey } from "@/app/editor/business/bom/table1";
import { COL, REVIEW_HEADERS } from "@/app/editor/business/reviewRows";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";
import { mergeTransformOpWithOutcome, mergeNotice } from "@/app/editor/business/transform/transformOps";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

/* ══════ 造数据 ══════ */
const W = REVIEW_HEADERS.length;
const mk = (p: Partial<Record<keyof typeof COL, string>>): string[] => {
    const c = new Array<string>(W).fill("");
    for (const [k, v] of Object.entries(p)) c[(COL as Record<string, number>)[k]] = String(v);
    return c;
};
const ROWS = [
    { rid: "r1", c: mk({ category: "夹板", name: "9MM", subPart: "座架侧板", size: "100*50", qty: "3", board: "83", portions: "1", utilization: "0.9", unitPrice: "10", split: "左单，中单，右单" }) },
    { rid: "r2", c: mk({ category: "海绵", name: "25D", subPart: "坐垫", size: "60*60", qty: "1", board: "G", utilization: "0.85", unitPrice: "30", split: "中单" }) },
    { rid: "r3", c: mk({ category: "木方", name: "40*40", subPart: "扶手框", size: "80*4*4", qty: "2", board: "83", portions: "2", utilization: "1", unitPrice: "5", split: "左单，右单" }) },
];
const clone = () => ROWS.map((r) => ({ rid: r.rid, c: r.c.slice() }));

/* ══════ A 行身份随行 ══════ */
{
    const out = applyTransformsToRows(clone(), []);
    eq("A1 无操作：rid 原样", out.map((r) => r.rid), ["r1", "r2", "r3"]);
    eq("A2 无操作：内容原样", out.map((r) => r.c), ROWS.map((r) => r.c));
    ok("A3 输出每行 12 列（身份槽已剥）", out.every((r) => r.c.length === W), out.map((r) => r.c.length));
}
{
    /* 删中单：r2 整行删；r1 保留原 rid（数量 3→2）*/
    const out = applyTransformsToRows(clone(), [{ type: "deleteSpec", spec: "中单" }]);
    eq("A4 删行后 rid 不错位", out.map((r) => r.rid), ["r1", "r3"]);
    eq("A5 r1 数量按比例 3→2", out[0].c[COL.qty], "2");
}
{
    /* 只给左单 −5：多规格行拆成单规格子行，子行 rid = 原rid#规格 */
    const out = applyTransformsToRows(clone(), [{ type: "adjustSize", delta: -5, spec: "左单" }]);
    eq("A6 拆行 rid", out.map((r) => r.rid), ["r1#左单", "r1#中单", "r1#右单", "r2", "r3#左单", "r3#右单"]);
    ok("A7 拆出的 rid 互不相同", new Set(out.map((r) => r.rid)).size === out.length);
    eq("A8 只有左单子行被改长（100−5/1）", out.map((r) => r.c[COL.size]), ["95*50", "100*50", "100*50", "60*60", "77.5*4*4", "80*4*4"]);
    const again = applyTransformsToRows(clone(), [{ type: "adjustSize", delta: -5, spec: "左单" }]);
    eq("A9 同输入同输出（rid 稳定，不随次数漂）", again.map((r) => r.rid), out.map((r) => r.rid));
}
{
    /* 同一规格出现两次 = 两个组件 → 子行 rid 加序号，仍唯一 */
    const rows = [{ rid: "d1", c: mk({ category: "夹板", name: "9MM", subPart: "座", size: "100*50", qty: "2", board: "83", split: "中单，中单" }) }];
    const out = applyTransformsToRows(rows, [{ type: "adjustSize", delta: -5, spec: "中单" }]);
    eq("A10 重复规格子行 rid", out.map((r) => r.rid), ["d1#中单", "d1#中单~2"]);
}
{
    /* 拆行之后再删规格：派生 rid 继续跟着走 */
    const out = applyTransformsToRows(clone(), [
        { type: "adjustSize", delta: -5, spec: "左单" },
        { type: "deleteSpec", spec: "右单" },
    ]);
    eq("A11 链式操作 rid", out.map((r) => r.rid), ["r1#左单", "r1#中单", "r2", "r3#左单"]);
}
{
    const input = clone();
    const snap = JSON.stringify(input);
    applyTransformsToRows(input, [{ type: "setPrice", category: "夹板", price: 99 }]);
    eq("A12 不改入参", JSON.stringify(input), snap);
}

/* ══════ B 与老入口逐格一致 ══════ */
{
    const OPS: TransformOp[][] = [
        [{ type: "deleteSpec", spec: "中单" }],
        [{ type: "multiplySpec", spec: "右单", factor: 2 }],
        [{ type: "filterPart", part: "座架" }],
        [{ type: "adjustSize", delta: -5 }],
        [{ type: "adjustSize", delta: 7, spec: "右单" }],
        [{ type: "setPrice", category: "海绵", price: 12 }],
        [{ type: "setUtil", category: "夹板", util: 0.7 }],
        [{ type: "deleteSpec", spec: "左单" }, { type: "multiplySpec", spec: "右单", factor: 2 }, { type: "adjustSize", delta: -3 }],
    ];
    OPS.forEach((ops, k) => {
        const legacy = applyTransforms(table1Of(clone()), ops).slice(1);
        const fresh = applyTransformsToRows(clone(), ops).map((r) => r.c);
        eq(`B${k + 1} 与 applyTransforms 逐格一致`, fresh, legacy);
    });
}

/* ══════ C producer 端到端 ══════ */
{
    const sheet = {
        id: "n-sheet",
        nodeType: "infinite-canvas.sheet",
        params: {
            business: { role: "sheet" },
            protocolParams: { table: { kind: "table", columns: REVIEW_HEADERS.slice(), rowCards: clone() } },
        },
    } as never;
    const tf = (ops: unknown[]): NodeModel =>
        ({ id: "n-tf", nodeType: "infinite-canvas.transform", params: { business: { role: "transform", transform: { ops } } } }) as never;
    const conns = [{ id: "c1", from: "n-sheet", to: "n-tf", fromPort: "", toPort: "rows", kind: "ref" }];
    const run = (ops: unknown[]) => {
        const node = tf(ops);
        return transformProducer(node, { nodes: [sheet, node] as never, connections: conns as never, producers: SOURCE_PRODUCERS }).map(
            (s) => ({ id: s.identity, rid: (s.payload as { rid: string }).rid, n: (s.payload as { c: string[] }).c.length }),
        );
    };
    const out = run([{ type: "adjustSize", delta: -5, spec: "左单" }]);
    eq("C1 producer 拆行 rid", out.map((o) => o.rid), ["r1#左单", "r1#中单", "r1#右单", "r2", "r3#左单", "r3#右单"]);
    ok("C2 identity 与 payload.rid 一致", out.every((o) => o.id === o.rid));
    ok("C3 不再出现 t-new-*", out.every((o) => !String(o.rid).startsWith("t-new-")));
    ok("C4 payload 仍是 12 列", out.every((o) => o.n === W));
    eq("C5 无操作 rid 原样", run([]).map((o) => o.rid), ["r1", "r2", "r3"]);
}

/* ══════ D BOM 输入指纹 ══════ */
{
    const base = clone();
    const k0 = costingInputKey(base);
    eq("D1 同内容同指纹", costingInputKey(clone()), k0);
    const price = clone();
    price[1].c[COL.unitPrice] = "31";
    ok("D2 只改单价（行数不变）→ 指纹变", costingInputKey(price) !== k0);
    const util = clone();
    util[0].c[COL.utilization] = "0.8";
    ok("D3 只改利用率 → 指纹变", costingInputKey(util) !== k0);
    ok("D4 行序变 → 指纹变（引擎按位置读行）", costingInputKey([base[1], base[0], base[2]]) !== k0);
    const rid = clone();
    rid[0].rid = "other";
    eq("D5 只换 rid → 指纹不变（不影响金额）", costingInputKey(rid), k0);
    ok("D6 删一行 → 指纹变", costingInputKey(base.slice(0, 2)) !== k0);
    eq("D7 空表也有确定指纹", costingInputKey([]), costingInputKey([]));
}

/* ══════ E 操作诊断 ══════ */
{
    const t = table1Of(clone());
    const ops: TransformOp[] = [
        { type: "deleteSpec", spec: "贵妃位" },               // 没这个规格
        { type: "setPrice", category: "夹板", price: 10 },     // 值本来就是 10
        { type: "setPrice", category: "海绵", price: 12 },     // 生效
        { type: "filterPart", part: "屏架" },                 // 上游没有屏架 → 生效但要提示
    ];
    const d = diagnoseTransforms(t, ops);
    eq("E1 报告条数 = 操作条数", d.reports.length, ops.length);
    eq("E2 生效标记", d.reports.map((r) => r.effective), [false, false, true, true]);
    ok("E3 未命中规格有原因", /没有任何行/.test(d.reports[0].warning ?? ""), d.reports[0]);
    ok("E4 值本来就是 → 有原因", /本来就是 10/.test(d.reports[1].warning ?? ""), d.reports[1]);
    ok("E5 生效的不报", !d.reports[2].warning, d.reports[2]);
    ok("E6 只留不存在的部件 → 生效但提示", /没有「屏架」/.test(d.reports[3].warning ?? ""), d.reports[3]);
    eq("E7 诊断结果与 applyTransforms 一致", d.data, applyTransforms(t, ops));
}
{
    /* 被前面的操作删掉之后再引用 → 后一条未生效 */
    const d = diagnoseTransforms(table1Of(clone()), [
        { type: "deleteSpec", spec: "中单" },
        { type: "setPrice", category: "海绵", price: 5 },
    ]);
    eq("E8 前一条删光了海绵 → 后一条未生效", d.reports.map((r) => r.effective), [true, false]);
    ok("E9 原因指出没有该行", /没有「海绵」的行/.test(d.reports[1].warning ?? ""), d.reports[1]);
}
{
    const d = diagnoseTransforms(table1Of(clone()), [{ type: "adjustSize", delta: -5, spec: "贵妃位" }]);
    eq("E10 加减尺寸指定不存在的规格 → 未生效", d.reports[0].effective, false);
}

/* ══════ F 源码契约 ══════ */
{
    const producer = readFileSync("src/app/editor/business/flow/transformProducer.ts", "utf8");
    ok("F1 producer 不再有猜 rid 的函数", !/function reattachRids/.test(producer));
    ok("F2 producer 不再自己垫表头", !/new Array<string>\(12\)\.fill/.test(producer));
    ok("F3 producer 用 applyTransformsToRows", /applyTransformsToRows\(/.test(producer));
    const bom = readFileSync("src/app/editor/business/bom/BomNode.tsx", "utf8");
    ok("F4 BOM 核算写入带 inputKey", /sourceCount: rows\.length, inputKey,/.test(bom));
    ok("F5 BOM 有过期判定", /bom\.inputKey !== currentKey/.test(bom));
    const node = readFileSync("src/app/editor/business/nodes/transformNode.tsx", "utf8");
    ok("F6 变换卡用诊断入口", /diagnoseTransforms\(/.test(node) && /reports=\{reports\}/.test(node));
}

/* ══════ G 同条件覆盖规则（2026-12-11 启用）══════ */
{
    const m = mergeTransformOpWithOutcome;
    const a = m([], { type: "setPrice", category: "夹板", price: 10 });
    eq("G1 首次添加 = added", [a.kind, a.list.length], ["added", 1]);
    const b = m(a.list, { type: "setPrice", category: "夹板", price: 12 });
    eq("G2 同类别改价 = 原位覆盖", [b.kind, b.index, b.list.length, (b.list[0] as { price: number }).price], ["replaced", 0, 1, 12]);
    const c = m(b.list, { type: "setPrice", category: "夹板", price: 12 });
    eq("G3 覆盖成同样的值 = 跳过（不写节点）", c.kind, "skipped");
    const d = m(b.list, { type: "setPrice", category: "夹板", name: "9MM", price: 8 });
    eq("G4 加了名称 = 不同条件，追加", [d.kind, d.list.length], ["added", 2]);

    const s1 = m([{ type: "deleteSpec", spec: "中单" }, { type: "setPrice", category: "海绵", price: 3 }], { type: "multiplySpec", spec: "右单", factor: 2 });
    const s2 = m(s1.list, { type: "multiplySpec", spec: "右单", factor: 3 });
    eq("G5 ×N 改倍数 = 原位覆盖，位置不动", [s2.kind, s2.index, s2.list.map((o) => o.type)], ["replaced", 2, ["deleteSpec", "setPrice", "multiplySpec"]]);
    eq("G6 覆盖后倍数是新值", (s2.list[2] as { factor: number }).factor, 3);

    const f1 = m([], { type: "filterPart", part: "手架" });
    const f2 = m(f1.list, { type: "filterPart", part: "手架" });
    eq("G7 只留部件重复 = 跳过", [f2.kind, f2.list.length], ["skipped", 1]);

    const z1 = m([], { type: "adjustSize", delta: -5 });
    const z2 = m(z1.list, { type: "adjustSize", delta: -5 });
    eq("G8 加减尺寸 = 累加两条", [z2.kind, z2.list.length], ["added", 2]);

    const e = m([], { type: "setUtil", category: "海绵", util: 0 });
    eq("G9 利用率 0 = 空操作不加", [e.kind, e.list.length], ["empty", 0]);

    const manual = m([], { type: "setUtil", category: "夹板", util: 0.8 });
    const adopted = m(manual.list, { type: "setUtil", category: "夹板", name: "9MM", desc: "2440*1220", util: 0.9 });
    eq("G10 手工改率 与 采用的桶级改率 互不覆盖", [adopted.kind, adopted.list.length], ["added", 2]);

    ok("G11 覆盖有提示", /已改写第 1 条/.test(mergeNotice("replaced", 0, { type: "setPrice", category: "夹板", price: 12 })));
    ok("G12 跳过有提示", /没有重复添加/.test(mergeNotice("skipped", 0, { type: "filterPart", part: "手架" })));
    eq("G13 普通追加不提示", mergeNotice("added", 1, { type: "adjustSize", delta: 1 }), "");
}

/* ══════ H 控件源码契约（下拉 / 联动 / 合并入口）══════ */
{
    const ctl = readFileSync("src/app/editor/business/transform/transformControls.tsx", "utf8");
    ok("H1 下拉选项从第 0 行取（行不带表头）", !/for \(let i = 1; i < rows\.length/.test(ctl));
    ok("H2 只有 1 行数据也能操作", /rows\.length === 0;/.test(ctl) && !/rows\.length <= 1/.test(ctl));
    ok("H3 名称下拉按类别过滤", /cat \? rows\.filter\(\(r\) => String\(r\?\.\[COL\.category\]/.test(ctl));
    ok("H4 换类别会清掉不属于它的名称", /if \(!stillThere\) setName\(""\);/.test(ctl));
    ok("H5 控件不再直接 onAdd({ … })", !/onAdd\(\{/.test(ctl));
    const node = readFileSync("src/app/editor/business/nodes/transformNode.tsx", "utf8");
    ok("H6 卡片添加走合并规则", /mergeTransformOpWithOutcome\(transformOpsOf\(/.test(node));
    ok("H7 卡片不再无条件追加", !/\[\.\.\.transformOpsOf\(cur\), op\]/.test(node));
}

console.log(`\n[变换卡 身份/过期/诊断] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
