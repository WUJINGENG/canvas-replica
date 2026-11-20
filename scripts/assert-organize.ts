/**
 * assert-organize.ts —— 「一键整理·按类别聚拢」的断言（用户 2026-11-20）
 *
 * 用户口径：
 *   「按类别聚拢，不按组内网格，竖向排列，触发方式与一键整理按钮放一起，
 *    把它当成一种整理模式，用户点击按钮切换」
 *
 * 真跑纯函数 arrangeByStrategy(byCategory)：
 *   · 同类别 = 一列（x 相同），列内竖向（y 递增不重叠）
 *   · 未分类垫底（最右列），且不丢任何卡
 *   · 列序按"该列最小原始 x"（保持用户原有左右顺序）
 *   · 类别判断走 name-category.detectFromFileName（不重写规则）
 */

import { readFileSync } from "node:fs";
import {
    STRATEGY_CYCLE,
    STRATEGY_LABEL,
    arrangeByStrategy,
    type ArrangeCard,
} from "@/app/editor/organizeStrategies";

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

/* ═══ A 策略注册：第五种进了循环、有中文名 ═══ */
{
    ok("A1 byCategory 在循环里（点按钮能切到）", STRATEGY_CYCLE.includes("byCategory"));
    ok("A2 directed 仍是第一个（第一下=与以前完全一样）", STRATEGY_CYCLE[0] === "directed");
    ok("A3 有中文名『按类别聚拢』", STRATEGY_LABEL.byCategory === "按类别聚拢");
}

/* ═══ B 布局真跑（gapX=120 / gapY=80 默认）═══ */
{
    const cards: ArrangeCard[] = [
        { id: "C", x: 0, y: 0, w: 100, h: 100, fileName: "木方C.png" },
        { id: "A", x: 400, y: 0, w: 100, h: 100, fileName: "海绵A.png" },
        { id: "B", x: 100, y: 500, w: 100, h: 100, fileName: "海绵B.png" },
        { id: "D", x: 200, y: 0, w: 100, h: 100, fileName: "真皮D.png" },
        { id: "E", x: 50, y: 0, w: 100, h: 100, fileName: "杂项E.png" },
    ];
    const r = arrangeByStrategy(cards, "byCategory", {});
    ok("B0 返回了结果（不是 null）", !!r);
    if (!r) process.exit(1);
    const g = (id: string) => r.get(id) as { x: number; y: number };

    /* 列序：木方(原始x=0) → 海绵(100) → 真皮(200) → 未分类(垫底)
     * 列间距 = 图宽100 + 核对表宽1000 = 1100（用户：不同列间隔一个核对表空间）*/
    ok("B1 木方列最左 x=0", g("C").x === 0, g("C"));
    ok("B2 海绵列 x=1100（列间空一张核对表宽1000）", g("A").x === 1100 && g("B").x === 1100, { A: g("A"), B: g("B") });
    ok("B3 真皮列 x=2200", g("D").x === 2200, g("D"));
    ok("B4 未分类列最右 x=3300（垫底）", g("E").x === 3300, g("E"));

    /* 列内竖向：海绵两张按原始 y 排（A=0 上，B=500 下）
     * 列内间距 = 图高100 + 核对表高560 = 660（用户：高度也要放下一个核对表）*/
    ok("B5 海绵列内 A 在上 y=0", g("A").y === 0, g("A"));
    ok("B6 海绵列内 B 在下 y=660（列间空一张核对表高560）", g("B").y === 660, g("B"));
    ok("B7 同类同列（A/B 同 x）= 聚拢", g("A").x === g("B").x);

    /* 不丢卡 */
    ok("B8 五张全有坐标（不丢任何卡）", r.size === 5, r.size);

    /* 未分类 x 必须最大（垫底） */
    const xs = [...r.values()].map((p) => p.x);
    ok("B9 未分类是最右列", g("E").x === Math.max(...xs), { max: Math.max(...xs), E: g("E").x });

    /* ★ 间距=核对表尺寸（用户 2026-11-20 明确口径，锁死防回退成 120/80 网格间距）*/
    ok("B10 列间距 = 图宽 + 1000（核对表宽）", g("A").x - g("C").x === 100 + 1000, g("A").x - g("C").x);
    ok("B11 列内间距 = 图高 + 560（核对表高）", g("B").y - g("A").y === 100 + 560, g("B").y - g("A").y);
}

/* ═══ C 边界 ═══ */
{
    /* 单张：既有守卫 cards.length<2 直接返回空 map（单卡无需移动，与 horizontal/vertical 一致）*/
    const one = arrangeByStrategy([{ id: "S", x: 10, y: 10, w: 50, h: 50, fileName: "海绵.png" }], "byCategory", {});
    ok("C1 单卡返回空 map（无需移动，不崩）", !!one && one.size === 0, one?.size);

    /* 无 fileName → 全归未分类，仍不丢 */
    const noName = arrangeByStrategy(
        [
            { id: "X", x: 0, y: 0, w: 100, h: 100 },
            { id: "Y", x: 300, y: 0, w: 100, h: 100 },
        ],
        "byCategory",
        {},
    );
    ok("C2 无文件名时不丢卡", !!noName && noName.size === 2);
    ok("C3 无文件名时同归未分类成一列", noName!.get("X")!.x === noName!.get("Y")!.x, {
        X: noName!.get("X"),
        Y: noName!.get("Y"),
    });

    /* directed 仍返回 null（交回原算法，行为不变）*/
    ok("C4 directed 仍交回原算法（返回 null）", arrangeByStrategy([{ id: "Z", x: 0, y: 0, w: 1, h: 1 }], "directed", {}) === null);
}

/* ═══ D 数据搬运：类别从哪来（关联/引用核查）═══ */
{
    const proj = read("src/app/editor/cardProjections.ts");
    ok("D1 投影搬运 fileName（类别数据入口）", /fileName: biz\?\.attachment\?\.fileName/.test(proj));
    const strat = read("src/app/editor/organizeStrategies.ts");
    ok("D2 类别判断复用 detectFromFileName（不重写规则）", /detectFromFileName/.test(strat));
    ok("D3 未分类有兜底常量（不丢卡）", /UNCATEGORIZED/.test(strat));
}

console.log(`[一键整理·按类别] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
