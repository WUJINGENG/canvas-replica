/**
 * 断言 —— 用量三口径（usage.ts）
 * 每条期望值都是**手算**出来的（算式写在依据里），防止"代码和测试一起错"。
 * 运行：npm run assert:layout
 */
import { STRIP_LENGTH_CATEGORIES, layoutUsageOf, type UsageInput } from "../src/app/editor/business/layout/usage";
import type { NestingPlateMeta } from "../src/app/editor/business/layout/types";

let pass = 0;
const failures: string[] = [];

function near(name: string, actual: number, expected: number, eps: number, evidence: string): void {
    if (Math.abs(actual - expected) <= eps) pass += 1;
    else failures.push(`${name}\n    实际=${actual}\n    期望=${expected}±${eps}\n    依据=${evidence}`);
}
function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}

/**
 * 造一块板。
 * ⚠ isLast **不给就不写该字段**（undefined = 未知）。
 *   源项目兜底判据 `typeof p.isLast === 'boolean' ? p.isLast : i === last`（WoodPage.jsx:469）——
 *   显式 false 是「已知不是最后一张」，**不会**触发兜底；只有字段缺失才算未知。
 */
function plate(i: number, usedMm: number, fillDensity = 0, isLast?: boolean): NestingPlateMeta {
    const p: NestingPlateMeta = { index: i + 1, items: 1, usedMm, fillDensity };
    if (typeof isLast === "boolean") p.isLast = isLast;
    return p;
}

const base: UsageInput = {
    category: "环保板材",
    mode: "sheets",
    stripUsedMm: 0,
    plateL: 2000,
    sheets: 2,
    plates: [plate(0, 1950), plate(1, 800)],
};

/* ══ ① 类别白名单逐字照抄 ══ */
eq("STRIP_LENGTH_CATEGORIES 逐字", STRIP_LENGTH_CATEGORIES, ["人造革", "布类", "辅布"], "WoodPage.jsx:117");

/* ══ ② 口径③：固定板材（actualUsageOf 同款）══ */
{
    const r = layoutUsageOf(base);
    /* 手算：(2−1) + 800/2000 = 1.4 */
    near("板材：(n−1)+末张÷板长", r.value, 1.4, 1e-9, "WoodPage.jsx:265；手算 1+0.4=1.4");
}
{
    /* 一张板排满：末张实排=板长 → 恰好 1 张（用户口径 2026-10-11 的验收例）*/
    const r = layoutUsageOf({ ...base, sheets: 1, plates: [plate(0, 2000)] });
    near("一张排满 = 1 张", r.value, 1, 1e-9, "WoodPage.jsx:256「一张板排满→用量=1张✓」");
}
{
    const r = layoutUsageOf({ ...base, plateL: 0 });
    eq("板长缺失 → 0（不猜）", r.value, 0, "actualUsageOf L259 !(L>0) return null");
}

/* ══ ③ 口径③：条带（卷材）══ */
{
    const r = layoutUsageOf({ ...base, mode: "strip", stripUsedMm: 4880 });
    /* 手算：4880/1000 = 4.88 米；宽幅不参与 */
    near("条带：长度÷1000=米", r.value, 4.88, 1e-9, "WoodPage.jsx:249；4880/1000");
    eq("条带公式文案含'不是宽幅'", r.formula.includes("不是宽幅"), true, "WoodPage.jsx:251 原文强调");
}

/* ══ ④ 口径②：人造革/布类/辅布（板材模式也算长度）══ */
{
    const r = layoutUsageOf({ ...base, category: "布类" });
    /* 手算：(2−1)×2000 + 800 = 2800 mm → 2.8 米 */
    near("布类板材：((n−1)×L+末张)/1000", r.value, 2.8, 1e-9, "WoodPage.jsx:506；手算 2800/1000");
}
{
    const r = layoutUsageOf({ ...base, category: "人造革", mode: "strip", stripUsedMm: 3500 });
    near("人造革卷材：strip 长度", r.value, 3.5, 1e-9, "WoodPage.jsx:498");
}

/* ══ ⑤ 口径①：头层牛皮（满皮 + 官方最后一张按密度打折）══ */
{
    const r = layoutUsageOf({
        ...base,
        category: "头层牛皮",
        plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
        containersAreaM2: [4.0, 3.0],
        hideVersion: 95,
    });
    /* 手算：full = 825/(95×10) = 0.868421052631579
       板0（满皮）：4.0×10.76 / full = 43.04 / 0.868421… = 49.56105263…
       板1（余料）：denom = full/(80/100) = full/0.8 = 1.085526315789474
                    3.0×10.76 / 1.085526… = 32.28 / 1.085526… = 29.73684210…
       合计 = 79.29789473… */
    near("牛皮逐张（含余料打折）", r.value, 43.04 / (825 / 950) + 32.28 / (825 / 950 / 0.8), 1e-9, "WoodPage.jsx:447-471 手算");
    eq("牛皮公式文案标了最后一张", r.formula.includes("官方最后一张"), true, "WoodPage.jsx:479");
}
{
    /* isLast 缺省 → 入参最后一张兜底（旧数据口径）*/
    const r1 = layoutUsageOf({
        ...base,
        category: "头层牛皮",
        plates: [plate(0, 1900, 90), plate(1, 800, 80)],
        containersAreaM2: [4.0, 3.0],
        hideVersion: 95,
    });
    const r2 = layoutUsageOf({
        ...base,
        category: "头层牛皮",
        plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
        containersAreaM2: [4.0, 3.0],
        hideVersion: 95,
    });
    near("isLast 兜底=入参最后一张", r1.value, r2.value, 1e-9, "WoodPage.jsx:469 同款兜底");
    /* 显式 false = 已知不是最后一张 → 两板都按满皮（与「未知」区分开）*/
    const r3 = layoutUsageOf({
        ...base,
        category: "头层牛皮",
        plates: [plate(0, 1900, 90, false), plate(1, 800, 80, false)],
        containersAreaM2: [4.0, 3.0],
        hideVersion: 95,
    });
    near("显式 false 不打折", r3.value, 43.04 / (825 / 950) + 32.28 / (825 / 950), 1e-9, "两板都按满皮当量");
}

/* ══ ⑥ 牛皮数据不齐 → 落回口径③（源项目「不猜」规则）══ */
{
    /* 没导轮廓 */
    const r1 = layoutUsageOf({ ...base, category: "头层牛皮", hideVersion: 95 });
    /* 手算落回③：1 + 800/2000 = 1.4 */
    near("牛皮缺轮廓 → 落回③", r1.value, 1.4, 1e-9, "WoodPage.jsx:420-421 数据不齐落回");
    /* 版本数拿不到 */
    const r2 = layoutUsageOf({ ...base, category: "头层牛皮", containersAreaM2: [4.0, 3.0], hideVersion: 0 });
    near("牛皮无版本数 → 落回③", r2.value, 1.4, 1e-9, "usageRidIndex.js:102 返回0→调用方放弃");
    /* 张数对不上 */
    const r3 = layoutUsageOf({ ...base, category: "头层牛皮", containersAreaM2: [4.0], hideVersion: 95 });
    near("牛皮张数不符 → 落回③", r3.value, 1.4, 1e-9, "WoodPage.jsx:441-442 不猜");
}

/* ══ ⑦ 套数折算（三条口径最后都 ÷ sets）══ */
{
    const r = layoutUsageOf({ ...base, sets: 2 });
    near("板材 ÷ 套数", r.value, 0.7, 1e-9, "WoodPage.jsx:524 u.value/n；1.4/2");
    const rh = layoutUsageOf({
        ...base,
        category: "头层牛皮",
        plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
        containersAreaM2: [4.0, 3.0],
        hideVersion: 95,
        sets: 10,
    });
    const rFull = layoutUsageOf({
        ...base,
        category: "头层牛皮",
        plates: [plate(0, 1900, 90, false), plate(1, 800, 80, true)],
        containersAreaM2: [4.0, 3.0],
        hideVersion: 95,
    });
    near("牛皮 ÷ 套数", rh.value, rFull.value / 10, 1e-9, "WoodPage.jsx:476 sum/n");
}

/* ══ ⑧ 布类板材明细缺失 → 落回通用（不猜）══ */
{
    const r = layoutUsageOf({ ...base, category: "布类", plateL: 0, sheets: 0, plates: [] });
    eq("全缺 → 0", r.value, 0, "WoodPage.jsx:493 算不出长度落回旧口径；旧口径也缺 → 0");
}

console.log(`\n[用量三口径] 通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("[用量三口径] 全部通过 ✅");
