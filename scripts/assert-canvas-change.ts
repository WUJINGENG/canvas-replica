/**
 * assert-canvas-change.ts —— 「数据变了」判定（flow/canvasChange.ts）
 *
 * 这是"内容变化 → 下游重算"的信号源，判错会毁掉体验，两个方向都要锁死：
 *   · 该算的必须算：改表格格子、改参数、新增节点
 *   · 不该算的绝不算：拖位置、改尺寸、选中、异步任务进度（否则每帧都触发重算 + 动效一直闪）
 */
import { contentSignatureOf, diffContent } from "@/app/editor/business/flow/canvasChange";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

const COLS = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];

const mkTable = (rows: string[][], extra?: Partial<NodeModel>): NodeModel => ({
    id: "t1",
    nodeType: "infinite-canvas.review",
    kind: "table",
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    params: {
        business: { role: "review" },
        protocolParams: { table: { kind: "table", columns: COLS, rowCards: rows.map((c, i) => ({ rid: "r" + i, c })) } },
    },
    ...extra,
}) as unknown as NodeModel;

const row = (name: string, remark: string) => {
    const c = new Array<string>(12).fill("");
    c[0] = "环保板材"; c[1] = name; c[3] = "60×50"; c[4] = "1"; c[7] = remark;
    return c;
};

/* ══════ A 该算的必须算 ══════ */
{
    const before = mkTable([row("9MM", "")]);
    const after = mkTable([row("9MM", "(1920*920)")]); // 改了备注
    ok("A1 改一个格子 → 签名不同", contentSignatureOf(before) !== contentSignatureOf(after));
    /* 走 diffContent（首帧之后）*/
    const first = diffContent(new Map(), [before]);
    ok("A2 首帧标记 first", first.first === true);
    eq("A3 首帧不产生 changed", first.changed, []);
    const second = diffContent(first.next, [after]);
    eq("A4 首帧之后再改 → 该节点进 changed", second.changed, ["t1"]);

    /* 新增节点也算变化 */
    const other = { ...after, id: "t2" } as unknown as NodeModel;
    const add = diffContent(second.next, [after, other]);
    eq("A5 新增节点 → 进 changed", add.changed, ["t2"]);

    /* 改参数（非表格节点）*/
    const img1 = { id: "i1", nodeType: "infinite-canvas.dxf", params: { business: { role: "dxf" } } } as unknown as NodeModel;
    const img2 = { id: "i1", nodeType: "infinite-canvas.dxf", params: { business: { role: "dxf", parsedAt: 1 } } } as unknown as NodeModel;
    ok("A6 改 params → 签名不同", contentSignatureOf(img1) !== contentSignatureOf(img2));
}

/* ══════ B 不该算的绝不算 ══════ */
{
    const a = mkTable([row("9MM", "")], { x: 0, y: 0 } as Partial<NodeModel>);
    const b = mkTable([row("9MM", "")], { x: 500, y: 300 } as Partial<NodeModel>);
    eq("B1 拖位置 → 签名相同", contentSignatureOf(a), contentSignatureOf(b));

    const c1 = mkTable([row("9MM", "")], { w: 100, h: 100 } as Partial<NodeModel>);
    const c2 = mkTable([row("9MM", "")], { w: 999, h: 777 } as Partial<NodeModel>);
    eq("B2 改尺寸 → 签名相同", contentSignatureOf(c1), contentSignatureOf(c2));

    /* 选中 / 运行态（都在顶层，不属于内容）*/
    const s1 = mkTable([row("9MM", "")], { selected: true } as Partial<NodeModel>);
    const s2 = mkTable([row("9MM", "")], { selected: false } as Partial<NodeModel>);
    eq("B3 选中变化 → 签名相同", contentSignatureOf(s1), contentSignatureOf(s2));

    const r1 = mkTable([row("9MM", "")], { run: { status: "running" } } as Partial<NodeModel>);
    const r2 = mkTable([row("9MM", "")], { run: { status: "idle" } } as Partial<NodeModel>);
    eq("B4 异步任务进度变化 → 签名相同", contentSignatureOf(r1), contentSignatureOf(r2));

    /* 无变化的 diff 必须返回空（否则会无限触发传播）*/
    const base = diffContent(new Map(), [a]);
    const same = diffContent(base.next, [b, c2, s2, r2]);
    eq("B5 位置/尺寸/选中/运行态全变但内容没变 → 不触发", same.changed, []);
}

/* ══════ C 一致性：同内容永远同签名 ══════ */
{
    const x = mkTable([row("9MM", "(1920*920)")]);
    const y = mkTable([row("9MM", "(1920*920)")]);
    eq("C1 同内容 → 同签名", contentSignatureOf(x), contentSignatureOf(y));

    /* 行序本身是数据：换序应当算变化 */
    const p = mkTable([row("A", ""), row("B", "")]);
    const q = mkTable([row("B", ""), row("A", "")]);
    ok("C2 换行序 → 签名不同（顺序也算数据）", contentSignatureOf(p) !== contentSignatureOf(q));
}

console.log(`\n[数据变更判定] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
