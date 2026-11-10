/**
 * assert-layout-merge.ts —— 排版结果统计补齐的断言
 *
 * 覆盖：lacksStats 判定 / 补 nestSummary / 补 costproPlates / 不覆盖已有 / best 为空原样
 */
import { mergeOutcomeStats, lacksStats } from "@/app/editor/business/layout/mergeOutcome";
import type { NestingOutcome } from "@/app/editor/business/layout/types";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

/* 造最小 outcome（只填断言用得到的字段）*/
const mk = (o: Partial<NestingOutcome>): NestingOutcome => ({
    sheets: 1,
    stripWidth: 2440,
    mode: "sheets",
    placements: [],
    ...o,
} as NestingOutcome);

/* ══════ ① lacksStats ══════ */
ok("A1 空对象算缺", lacksStats(mk({})));
ok("A2 有 nestSummary.utilization 算有", !lacksStats(mk({ nestSummary: { utilization: 82 } as never })));
ok("A3 有逐板 utilization 算有", !lacksStats(mk({ costproPlates: [{ utilization: 70 }] as never })));
ok("A4 utilization=0 仍算缺", lacksStats(mk({ nestSummary: { utilization: 0 } as never })));
ok("A5 null 算缺", lacksStats(null));

/* ══════ ② 补 nestSummary（这正是我们数据库里遇到的形态）══════ */
{
    const final = mk({});                       // 实测：nestSummary undefined
    const best = mk({ nestSummary: { utilization: 82 } as never });
    const out = mergeOutcomeStats(final, best);
    eq("B1 补上了 nestSummary", out.nestSummary, best.nestSummary);
}
/* ══════ ③ 补 costproPlates ══════ */
{
    const final = mk({ costproPlates: [{ index: 1, items: 16, usedMm: 1 }] as never });
    const best = mk({ costproPlates: [{ index: 1, items: 16, utilization: 68.5 }] as never });
    const out = mergeOutcomeStats(final, best);
    eq("B2 逐板统计被补齐", (out.costproPlates as Array<{ utilization?: number }>)[0].utilization, 68.5);
}
/* ══════ ④ 已有的一律不覆盖 ══════ */
{
    const final = mk({ nestSummary: { utilization: 90 } as never });
    const best = mk({ nestSummary: { utilization: 82 } as never });
    const out = mergeOutcomeStats(final, best);
    eq("B3 最终结果优先，不被 best 覆盖", (out.nestSummary as { utilization: number }).utilization, 90);
}
{
    const final = mk({ costproPlates: [{ index: 1, utilization: 75 }] as never });
    const best = mk({ costproPlates: [{ index: 1, utilization: 68 }] as never });
    const out = mergeOutcomeStats(final, best);
    eq("B4 逐板已有值不覆盖", (out.costproPlates as Array<{ utilization: number }>)[0].utilization, 75);
}
/* ══════ ⑤ best 为空 / 也缺 → 原样（绝不编数字）══════ */
{
    const final = mk({});
    const out1 = mergeOutcomeStats(final, null);
    eq("B5 best 为 null → 原样", out1, final);
    const out2 = mergeOutcomeStats(final, mk({}));
    ok("B6 best 也缺 → 仍无 nestSummary", out2.nestSummary === undefined);
}
/* ══════ ⑥ 其它字段一律用 final 的 ══════ */
{
    const final = mk({ sheets: 3, stripWidth: 5000 });
    const best = mk({ sheets: 1, stripWidth: 2440, nestSummary: { utilization: 80 } as never });
    const out = mergeOutcomeStats(final, best);
    eq("B7 sheets 用 final", out.sheets, 3);
    eq("B8 stripWidth 用 final", out.stripWidth, 5000);
}
/* ══════ ⑦ 不修改入参（纯函数）══════ */
{
    const final = mk({});
    const best = mk({ nestSummary: { utilization: 82 } as never });
    mergeOutcomeStats(final, best);
    ok("B9 final 未被就地修改", final.nestSummary === undefined);
}

console.log(`\n[排版统计补齐] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
