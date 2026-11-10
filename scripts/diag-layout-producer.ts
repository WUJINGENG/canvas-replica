/**
 * 诊断：排版 producer 到底产不产出 layoutUtil（用真实 Map，不改产品代码）
 */
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};

const producer = SOURCE_PRODUCERS.get("nesting");
ok("register: 有 nesting producer", typeof producer === "function", typeof producer);
console.log(`\nnesting producer = ${typeof producer}`);
if (!producer) { console.log("注册表里的键：", [...SOURCE_PRODUCERS.keys()].join(", ")); process.exit(1); }

const fakeNode = (layout: unknown) => ({
    id: "n-layout",
    nodeType: "infinite-canvas.nesting",
    params: { business: { role: "nesting", layout } },
}) as never;

/* ① results 带 nestSummary.utilization（官方百分数） */
{
    const out = producer(fakeNode({
        results: {
            头层牛皮: { category: "头层牛皮", sheets: 2, nestSummary: { utilization: 82 } },
            海绵: { category: "海绵", sheets: 1, nestSummary: { utilization: 65.5 } },
        },
    }));
    console.log(`\n① 带 nestSummary → 产出 ${out.length} 条`);
    for (const s of out) console.log("   ", JSON.stringify({ kind: s.sourceKind, identity: s.identity, payload: s.payload }));
    ok("①1 产出两条", out.length === 2);
    ok("①2 sourceKind = layoutUtil", out.every((s) => s.sourceKind === "layoutUtil"));
    ok("①3 利用率换成小数", out[0]?.payload && (out[0].payload as { util: number }).util === 0.82);
}

/* ② results 里没有 nestSummary（只有 bins）—— 这是 sparrow 常见形态 */
{
    const out = producer(fakeNode({
        results: {
            头层牛皮: { category: "头层牛皮", sheets: 2, costproPlates: [{ utilization: 82 }] },
        },
    }));
    console.log(`\n② 只有 costproPlates、无 nestSummary → 产出 ${out.length} 条`);
    /* 修复前这里是 0 条（只认 nestSummary）→ 排版结果到不了变换。
       修复后走 utilizationOf 的逐板兜底 → 应当产出 1 条。*/
    ok("② 无 nestSummary 时走逐板兜底，产出 1 条", out.length === 1, out.length);
    ok("②b 兜底值 = 82%", out[0]?.payload && (out[0].payload as { util: number }).util === 0.82);
}

/* ③ 完全没有 layout */
{
    const out = producer(fakeNode(undefined));
    ok("③ 无 layout → 空", out.length === 0);
}

console.log(`\n[诊断] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
