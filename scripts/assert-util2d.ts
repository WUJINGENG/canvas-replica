/**
 * assert-util2d.ts —— 二维反推利用率断言
 *
 * 口径与一维共享同一条源码公式（materialUsage.js:187-210 / WoodPage.jsx:814）：
 *   利用率 = ( Σ实际用量 × 平均原利用率 ) ÷ 排版用量
 * 一维用量是"条"，二维是"面积（mm²）"，所以这里验的是面积的换算与兜底。
 */
import {
    rowNetAreaMm2,
    rowUtil,
    avgUtilOf,
    actualAreaMm2,
    solveUtilization2D,
    layoutUsedAreaOf,
    polygonAreaMm2,
} from "@/app/editor/business/layout/util2d";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, extra?: unknown) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${name}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const near = (name: string, actual: number, expect: number, tol = 1e-6) => {
    ok(`${name}（期望 ${expect}，实际 ${actual}）`, Math.abs(actual - expect) <= tol, { actual, expect });
};
const eq = (name: string, actual: unknown, expect: unknown) => {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expect);
    ok(`${name}（期望 ${b}，实际 ${a}）`, a === b);
};

/* 造行：[类别 名称 子部件 尺寸 数量 ... 利用率] —— 列序照 12 列契约 */
const row = (cat: string, size: string, qty: string, util: string) => {
    const c = new Array<string>(12).fill("");
    c[0] = cat; c[1] = "测试"; c[3] = size; c[4] = qty; c[8] = util;
    return c;
};

/* ══════ A 单行净面积（cm² → mm² 的换算）══════ */
{
    /* 150.5cm × 1.7cm × 4 件 = 1023.4 cm² = 102340 mm²
       （等价源码板材 netUsage =(J*K*N)/10000 = 0.10234 m²）*/
    near("A1 净面积 = 长×宽×数量×100", rowNetAreaMm2(row("环保板材", "150.5×1.7×3.7", "4", "0.93")), 150.5 * 1.7 * 4 * 100);
    near("A2 与 m² 口径一致（÷1e6）", rowNetAreaMm2(row("环保板材", "150.5×1.7×3.7", "4", "0.93")) / 1e6, (150.5 * 1.7 * 4) / 10000);
    eq("A3 尺寸缺宽 → 0（算不出就不猜）", rowNetAreaMm2(row("环保板材", "150.5", "4", "0.93")), 0);
    eq("A4 数量 0 → 0", rowNetAreaMm2(row("环保板材", "150.5×1.7", "0", "0.93")), 0);
    /* 真实数据是全角 ×；半角 * 和 / 也要认（与 wood1d 同一套分隔符）*/
    near("A5 半角 * 也认", rowNetAreaMm2(row("环保板材", "10*20", "1", "0.9")), 10 * 20 * 1 * 100);
    near("A6 斜杠 / 也认", rowNetAreaMm2(row("环保板材", "10/20", "1", "0.9")), 10 * 20 * 1 * 100);
}

/* ══════ B 平均原利用率（只算 数量>0 且 利用率>0 的行）══════ */
{
    near("B1 两行 0.93 → 0.93", avgUtilOf([
        row("环保板材", "100×50", "2", "0.93"),
        row("环保板材", "80×40", "1", "0.93"),
    ]), 0.93);
    near("B2 0.9 与 0.5 → 算术平均 0.7", avgUtilOf([
        row("环保板材", "100×50", "2", "0.9"),
        row("环保板材", "80×40", "1", "0.5"),
    ]), 0.7);
    near("B3 空利用率行不进平均", avgUtilOf([
        row("环保板材", "100×50", "2", "0.9"),
        row("环保板材", "80×40", "1", ""),
    ]), 0.9);
    near("B4 数量 0 的行不进平均", avgUtilOf([
        row("环保板材", "100×50", "2", "0.9"),
        row("环保板材", "80×40", "0", "0.2"),
    ]), 0.9);
    eq("B5 全空 → 0", avgUtilOf([row("环保板材", "100×50", "2", "")]), 0);
}

/* ══════ C Σ实际用量（净 ÷ 该行原利用率）══════ */
{
    /* 0.10234 / 0.93 = 0.11004 m² */
    const one = [row("环保板材", "150.5×1.7×3.7", "4", "0.93")];
    near("C1 实际 = 净÷利用率", actualAreaMm2(one), (150.5 * 1.7 * 4 * 100) / 0.93);
    /* 利用率空 → 按 1 兜底（引擎口径 util>0?util:1）*/
    near("C2 利用率空 → 按 1（不除零）", actualAreaMm2([row("环保板材", "10×10", "1", "")]), 10 * 10 * 1 * 100);
    near("C3 利用率 0 → 按 1", actualAreaMm2([row("环保板材", "10×10", "1", "0")]), 10 * 10 * 1 * 100);
    near("C4 多行累加", actualAreaMm2([
        row("环保板材", "10×10", "1", "0.5"),
        row("环保板材", "10×10", "1", "0.5"),
    ]), 2 * (10 * 10 * 1 * 100) / 0.5);
}

/* ══════ D ★ 关键交叉验证：利用率一致时，公式退化为「需求面积 ÷ 消耗面积」══════ */
{
    const rows = [
        row("环保板材", "100×50", "2", "0.9"),   // 净 10000 cm² ×2 = 2000000 mm²
        row("环保板材", "80×40", "3", "0.9"),    // 净 3200 cm² ×3 = 960000 mm²
    ];
    const netSum = rows.reduce((s, r) => s + rowNetAreaMm2(r), 0);
    const consume = 2 * 1220 * 2440;              // 2 张 1220×2440
    const solved = solveUtilization2D(rows, consume);
    ok("D1 能算出来", solved.ok === true, solved);
    near("D2 利用率一致 → 等于 需求面积÷消耗面积", solved.util ?? 0, netSum / consume, 1e-9);
    /* 这条证明二维的反推与"面积利用率"在常见情况下是同一个数，
       差别只出现在组内各行原利用率不一致时（那时按 1/U 加权）。*/
}

/* ══════ E 利用率不一致时 ≠ 简单面积比（证明不是同义反复）══════ */
{
    const rows = [
        row("环保板材", "100×50", "1", "0.9"),
        row("环保板材", "100×50", "1", "0.5"),
    ];
    const consume = 2976800;
    const solved = solveUtilization2D(rows, consume);
    const netSum = rows.reduce((s, r) => s + rowNetAreaMm2(r), 0);
    const naive = netSum / consume;
    ok("E1 两行利用率不同 → 与简单面积比不同", Math.abs((solved.util ?? 0) - naive) > 1e-9, {
        source: solved.util, naive,
    });
    /* 手算校验：(净/0.9 + 净/0.5) × 0.7 ÷ consume */
    const net = 100 * 50 * 1 * 100;
    near("E2 手算一致", solved.util ?? 0, ((net / 0.9 + net / 0.5) * 0.7) / consume, 1e-12);
}

/* ══════ F 排版用量（实际消耗面积）══════
 * 用户 2026-11-11 定稿口径：
 *   · 固定板材：满板 = 板长×板宽（如 2.44×1.22=2.9768㎡），最后一张 = 已排长度×板宽
 *   · 不规则（牛皮/容器）：满容器 = 整个容器面积，最后一张 = 该张百分比×容器面积
 *   · 人造革/辅布/布类：已排长度×板材宽
 * 这就是"两个利用率"的落点：满板不按百分比、末张按百分比折。
 */
{
    const PL = 2440;
    const PW = 1220;
    const FULL = PL * PW;               // 2.9768 ㎡ = 2,976,800 mm²

    /* F1 两张都排满 → 2 × 整板（用户口径：排满就按排满算，不看它利用率多少）*/
    near(
        "F1 两张满板 → 2×整板面积",
        layoutUsedAreaOf(
            { mode: "sheets", plates: [{ usedMm: PL, sheetAreaMm2: FULL }, { usedMm: PL, sheetAreaMm2: FULL }] },
            { plateL: PL, plateW: PW },
        ),
        2 * FULL,
    );

    /* F2 ★ 关键：最后一张只算已排长度×板宽（截图那台：Sheet2 已排 156mm）*/
    near(
        "F2 满板 + 末张(156mm) → 整板 + 156×板宽",
        layoutUsedAreaOf(
            { mode: "sheets", plates: [{ usedMm: PL, sheetAreaMm2: FULL }, { usedMm: 156, sheetAreaMm2: FULL }] },
            { plateL: PL, plateW: PW },
        ),
        FULL + 156 * PW,
    );
    ok(
        "F2b 末张只算已用部分 < 按两张整板算（不虚高）",
        layoutUsedAreaOf(
            { plates: [{ usedMm: PL }, { usedMm: 156 }] },
            { plateL: PL, plateW: PW },
        ) < 2 * FULL,
    );

    /* F3 不规则：满容器整块，末张按百分比 × 容器面积 */
    const C = 5_000_000;                 // 一个容器 5,000,000 mm²
    near(
        "F3 不规则 满容器 + 末张 40%",
        layoutUsedAreaOf(
            { plates: [{ sheetAreaMm2: C }, { sheetAreaMm2: C, utilization: 40 }] },
            { plateL: PL, plateW: PW, containerAreas: [C, C] },
        ),
        C + 0.4 * C,
    );
    near(
        "F3b 不规则 末张 100% → 两块整容器",
        layoutUsedAreaOf(
            { plates: [{ sheetAreaMm2: C }, { sheetAreaMm2: C, utilization: 100 }] },
            { containerAreas: [C, C] },
        ),
        2 * C,
    );
    /* 末张没有百分比 → 退"已排长度×板宽"，不猜 0 */
    near(
        "F3c 不规则末张缺百分比 → 退 已排长×板宽",
        layoutUsedAreaOf(
            { plates: [{ sheetAreaMm2: C }, { sheetAreaMm2: C, usedMm: 200 }] },
            { plateW: PW, containerAreas: [C, C] },
        ),
        C + 200 * PW,
    );

    /* F4 布类/人造革/辅布：已排长度 × 板材宽 */
    near(
        "F4 条带 = 已排总长 × 板宽",
        layoutUsedAreaOf({ mode: "strip", stripWidth: 5000 }, { plateW: PW }),
        5000 * PW,
    );

    /* F5 没有逐板数据 → 兜 张数×整板（唯一拿不到逐板的场景）*/
    near(
        "F5 无逐板数据 → 张数×整板",
        layoutUsedAreaOf({ sheets: 2 }, { plateL: PL, plateW: PW }),
        2 * FULL,
    );

    /* F6 边界 */
    eq("F6 空结果 → 0", layoutUsedAreaOf({}, { plateL: PL, plateW: PW }), 0);
    eq("F7 null → 0", layoutUsedAreaOf(null, { plateW: PW }), 0);
    eq("F8 全无尺寸 → 0（不猜）", layoutUsedAreaOf({ plates: [{}], }, {}), 0);

    /* F9 容器面积本身（鞋带公式）*/
    near("F9 矩形轮廓面积", polygonAreaMm2([[0, 0], [1000, 0], [1000, 500], [0, 500]]), 500_000);
    eq("F10 少于三点 → 0", polygonAreaMm2([[0, 0], [1, 1]]), 0);
}

/* ══════ G 拒绝条件 / 兜底（与一维 solveUtilization 同族）══════ */
{
    const rows = [row("环保板材", "100×50", "1", "0.9")];
    ok("G1 净用量 0（尺寸缺宽）→ 拒绝", solveUtilization2D([row("环保板材", "100", "1", "0.9")], 2976800).ok === false);

    /*
     * ★ G2 2026-11-11 改：原利用率全空时**不再拒绝**，按 1（不加权）兜底。
     *   原因：二维的行来自核对表（AI 识别），利用率列常常是空的；
     *        一维吃用料表那列有值 —— 这正是"一维有结果、二维没结果"的根因。
     *   兜底后公式退化为「需求面积 ÷ 消耗面积」，仍是有意义的面积利用率。
     */
    const noUtil = solveUtilization2D([row("环保板材", "100×50", "1", "")], 2976800);
    ok("G2 利用率全空 → 仍能算出（不丢整类）", noUtil.ok === true, noUtil);
    ok("G2b 并标记用了兜底", noUtil.avgFallback === true);
    near("G2c 兜底值 = 需求面积 ÷ 消耗面积", noUtil.util ?? 0, (100 * 50 * 1 * 100) / 2976800);

    ok("G3 消耗面积 0 → 拒绝", solveUtilization2D(rows, 0).ok === false);
    ok("G4 正常 → ok", solveUtilization2D(rows, 2976800).ok === true);
    ok("G4b 有利用率时**不**标记兜底", solveUtilization2D(rows, 2976800).avgFallback === undefined);
    /* ★ 故意不设上限：排版比估算更省时 >100% 正常（源码 :193-196）*/
    const big = solveUtilization2D(rows, 1000);
    ok("G5 可 >1（不拦）", (big.util ?? 0) > 1, big);
    ok("G6 >1 仍 ok", big.ok === true);
}

/* ══════ H rowUtil 取的是第 8 列 ══════ */
{
    near("H1 取利用率列", rowUtil(row("环保板材", "10×10", "1", "0.93")), 0.93);
    eq("H2 空 → 0", rowUtil(row("环保板材", "10×10", "1", "")), 0);
}

console.log(`\n[二维反推利用率] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
