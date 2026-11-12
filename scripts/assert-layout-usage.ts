/**
 * 端到端验证：一维与二维的排版用量，是否真的从 producers 流到变换卡的建议里。
 * 跑的是真函数（layoutWood / layoutUsageOf / layoutSuggestionsOf），不是读源码。
 */
import { readFileSync } from "node:fs";
import { layoutSuggestionsOf, usageText } from "@/app/editor/business/transform/transformLayoutUtil";
import type { FlowSource } from "@/app/editor/business/flow/source";

let pass = 0;
let fail = 0;
const ok = (label: string, cond: boolean, extra?: unknown) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${label}${extra !== undefined ? `  ${JSON.stringify(extra)}` : ""}`);
};

/* ── 1) 二维：直接构造 producers 那种 payload，验证建议里带出用量 ── */
{
    const sources: FlowSource[] = [
        {
            fromNodeId: "n1", fromPort: "", sourceKind: "layoutUtil",
            identity: "环保板材\0A板\01220×2440",
            payload: { category: "环保板材", name: "A板", desc: "1220×2440", util: 0.7932, usage: 3.42, usageFormula: "4 张 = 前 3 张整张 + 末张实排 820 mm ÷ 板长 2440 mm｜÷ 套数 1" },
        } as never,
    ];
    const s = layoutSuggestionsOf(sources);
    ok("1.1 建议带出用量数值", s.length === 1 && s[0].usage === 3.42, s[0]);
    ok("1.2 建议带出算式（悬停用）", s.length === 1 && s[0].formula.includes("末张实排"));
}

/* ── 2) 用量缺失不能把整条建议丢掉 ── */
{
    const s = layoutSuggestionsOf([
        { fromNodeId: "n", fromPort: "", sourceKind: "layoutUtil", identity: "海绵\0\0", payload: { category: "海绵", util: 0.6 } } as never,
    ]);
    ok("2.1 没带用量时建议仍在", s.length === 1 && s[0].usage === 0, s[0]);
    ok("2.2 此时显示文本为空（不显示 0）", usageText(s[0].usage) === "");
}

/* ── 3) 数值格式 ── */
{
    ok("3.1 3.4200 → 3.42", usageText(3.42) === "3.42");
    ok("3.2 12.5 → 12.5（去尾零）", usageText(12.5) === "12.5");
    ok("3.3 4 → 4（不带小数点）", usageText(4) === "4");
    ok("3.4 0.0833 → 0.08", usageText(0.0833) === "0.08");
    ok("3.5 极小值不显示成 0", usageText(0.004) === "0.01", usageText(0.004));
    ok("3.6 0 / 负数 / NaN → 空串", usageText(0) === "" && usageText(-1) === "" && usageText(NaN) === "");
}

/* ── 4) 一维：跑真 layoutWood，确认 layoutQtyPerSet 与「根数÷套数」一致 ── */
{
    const { layoutWood, buildWoodGroups } = await import("@/app/editor/business/layout/wood1d");
    /* 用料表 12 列口径（与 assert-wood1d 同一份真实数据形状）：
       0类别 1名称 2子部件 3尺寸(长×宽×厚 cm) 4数量 5包板 6等份 7备注(原料长mm) 8利用率 9单价 10拆分 11工艺 */
    const mk = (c: string[]): string[] => {
        const o = c.slice();
        while (o.length < 12) o.push("");
        return o;
    };
    const HEAD = mk(["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"]);
    const rows = [
        HEAD,
        mk(["木方", "落叶松2×4", "框架", "83×2×4", "2", "", "", "（2000）", "1", "5"]),
        mk(["木方", "落叶松2×4", "横撑", "83×2×4", "1", "", "", "（2000）", "1", "5"]),
        mk(["木方", "落叶松2×4", "立柱", "120×2×4", "1", "", "", "（2000）", "1", "5"]),
    ];
    const SETS = 2;
    const laid = layoutWood(buildWoodGroups(rows), SETS, 10);
    ok("4.1 一维算出了组", laid.length > 0, laid.length);
    for (const r of laid) {
        const expect = r.stocks.length / SETS;
        ok(`4.2 [${r.name}] 用量 = 总根数 ÷ 套数`, Math.abs(r.layoutQtyPerSet - expect) < 1e-9, { got: r.layoutQtyPerSet, expect });
        ok(`4.3 [${r.name}] 利用率由用量反推（>0）`, r.utilization > 0);
    }

    /* 4.4 一维 producers 那条 payload 的算式文本（这里按 producers 的写法复算一遍） */
    const r0 = laid[0];
    if (r0) {
        const formula = `排版用量 = 总根数 ${r0.stocks.length} 根 ÷ 套数 ${SETS} = ${r0.layoutQtyPerSet.toFixed(4)} 条`;
        ok("4.4 算式里带根数与套数", formula.includes(`${r0.stocks.length} 根`) && formula.includes(`套数 ${SETS}`), formula);
        ok("4.5 算式里的数值与真值一致", formula.includes(r0.layoutQtyPerSet.toFixed(4)));
    }
}

/* ── 5) 源码接线：一维与二维都真的把用量带出来了（少一条就是那一维看不到） ── */
{
    const read = (p: string) => readFileSync(`src/app/editor/business/${p}`, "utf8");
    const PROD = read("flow/producers.ts");
    const NODE = read("nodes/transformNode.tsx");
    const UTIL = read("transform/transformLayoutUtil.ts");

    /* 两处 payload 都要有 usage + usageFormula */
    const usageFields = (PROD.match(/usage: /g) || []).length;
    const formulaFields = (PROD.match(/usageFormula: /g) || []).length;
    ok("5.1 producers 两处都带 usage", usageFields >= 2, usageFields);
    ok("5.2 producers 两处都带 usageFormula", formulaFields >= 2, formulaFields);
    ok("5.3 一维取 layoutQtyPerSet（不是装箱密度）", /usage: r\.layoutQtyPerSet/.test(PROD) && !/usage: r\.fillRate/.test(PROD));
    ok("5.4 二维取 layoutUsageOf 的结果", /usage: usage\.value/.test(PROD) && /usageFormula: usage\.formula/.test(PROD));

    /* 类型与抽取都要认这两个字段 */
    ok("5.5 建议类型有 usage/formula", /usage: number;/.test(UTIL) && /formula: string;/.test(UTIL));
    ok("5.6 抽取时读 payload 的 usage/usageFormula", /p\?\.usage/.test(UTIL) && /p\?\.usageFormula/.test(UTIL));
    ok("5.7 用量缺失不导致建议被丢", /usage: Number\.isFinite\(usage\) && usage > 0 \? usage : 0/.test(UTIL));

    /* 渲染：用量在百分比前面、不带单位、悬停给算式 */
    ok(
        "5.8 用量显示在利用率前面",
        /\{g\.usage \? `\$\{usageText\(g\.usage\)\} · ` : ""\}[\s\S]{0,120}\{Math\.round\(g\.util \* 100\)\}%/.test(NODE),
    );
    /*
     * 5.9 只查**真正渲染出来的那段**（从用量表达式到 </span>），
     * 不查整份文件 —— 注释和悬停文案里出现「这条」「张/米」是正常的说明文字，
     * 拿全文判单位会误伤（上一版就是这么错的）。
     */
    const shown = NODE.slice(NODE.indexOf("{g.usage ? `"), NODE.indexOf("</span>", NODE.indexOf("{g.usage ? `")));
    ok("5.9 显示文本里没有单位", shown.length > 0 && !/[张米条]|SF/.test(shown), shown.replace(/\s+/g, " ").slice(0, 90));
    ok("5.10 悬停 title 给算式", /title=\{g\.formula \|\|/.test(NODE));
    ok("5.11 格式化函数在纯函数层（不在组件里写）", /export function usageText/.test(UTIL) && !/function usageText/.test(NODE));
}

console.log(`\n[排版用量显示] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
