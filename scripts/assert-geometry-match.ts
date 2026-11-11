/**
 * assert-geometry-match.ts —— 核对表行 ↔ 几何 的匹配顺序（2026-11-11）
 *
 * 用户实测：「排版显示缺几何」。
 * 根因：轮廓 label 默认"轮廓 1/2/…"、partName 常为空 → 按名称永远对不上核对表。
 * 而轮廓自带它绑定的**核对表行身份**（partRowId），用它匹配才可靠。
 *
 * 匹配顺序（顺序本身就是契约，改顺序会静默改变行为）：
 *   ① 行身份 rid（轮廓绑定行）—— 最可靠
 *   ② 子部件名称 partName（DXF 的 pieceName 写在这一列）
 *   ③ 都对不上 → 缺几何（不猜）
 */
let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

/** 复刻 queries.ts 的匹配逻辑（同一套顺序）*/
const makeMatcher = (
    geoByRid: Map<string, { points: Array<[number, number]> }>,
    geoByName: Map<string, { points: Array<[number, number]> }>,
) => (rid: string, partName: string) =>
    geoByRid.get(rid) ?? (partName ? geoByName.get(partName) : undefined);

const GEOM = (tag: string) => ({ points: [[0, 0], [1, 0], [1, 1], [0, 1]] as Array<[number, number]>, tag });

/* ══════ A rid 优先 ══════ */
{
    const byRid = new Map([["r1", GEOM("byRid")]]);
    const byName = new Map([["侧板", GEOM("byName")]]);
    const match = makeMatcher(byRid, byName);

    /* rid 有 → 用 rid，即使名字也对得上另一个 */
    eq("A1 rid 命中优先于名称", (match("r1", "侧板") as { tag: string }).tag, "byRid");
    /* rid 没有 → 退名称 */
    eq("A2 rid 未命中 → 退名称", (match("r999", "侧板") as { tag: string }).tag, "byName");
    /* 都没有 → undefined（没几何）*/
    eq("A3 都没有 → 缺几何", match("r999", "不存在"), undefined);
    /* rid 空 + 名称空 → 缺几何（不能拿空串去查）*/
    eq("A4 空 rid 空名称 → 缺几何", match("", ""), undefined);
}

/* ══════ B 轮廓场景：label 是"轮廓 1"也对得上（靠 rid）══════ */
{
    /* 这条正是用户的真实情形：轮廓名对不上，但 rid 对得上 */
    const byRid = new Map([["row-abc", GEOM("contour")]]);
    const byName = new Map([["轮廓 1", GEOM("contour")]]);
    const match = makeMatcher(byRid, byName);

    const hit = match("row-abc", "座架侧板"); // 轮廓名是"轮廓 1"，核对表写"座架侧板"
    ok("B1 名字对不上但 rid 对得上 → 能匹配", !!hit);
    eq("B2 命中来源是 rid", (hit as unknown as { tag: string }).tag, "contour");
}

/* ══════ C DXF 场景：没有 rid，靠名称 ══════ */
{
    const byRid = new Map<string, { points: Array<[number, number]> }>(); // DXF 不写 rid
    const byName = new Map([["座架侧板", GEOM("dxf")]]);
    const match = makeMatcher(byRid, byName);

    const hit = match("row-abc", "座架侧板");
    ok("C1 DXF 没有 rid → 走名称匹配", !!hit);
    eq("C2 命中来源是名称", (hit as unknown as { tag: string }).tag, "dxf");
}

/* ══════ D 冲突：两边都有时 rid 赢（顺序稳定）══════ */
{
    const byRid = new Map([["r1", GEOM("contour")]]);
    const byName = new Map([["座架侧板", GEOM("dxf")]]);
    const match = makeMatcher(byRid, byName);
    eq("D1 同行的轮廓与 DXF 都有 → 用 rid（轮廓绑定行）", (match("r1", "座架侧板") as unknown as { tag: string }).tag, "contour");
    /* 说明：DXF 优先只发生在"按名称索引内部"（先到先得），跨索引时 rid 优先 */
}

/* ══════ E 断线语义：partRowId 被清 → 自然回退 ══════ */
{
    /* flow/derivers/contour.ts 会在来源行消失时清掉 partRowId。
       清掉之后：rid 索引里没有它 → 退名称；名称也没有 → 缺几何。
       也就是"断线即消失"，不需要额外清理代码。 */
    const byRid = new Map<string, { points: Array<[number, number]> }>(); // 绑定被清 → 空
    const byName = new Map<string, { points: Array<[number, number]> }>();
    const match = makeMatcher(byRid, byName);
    eq("E1 绑定被清 + 名称对不上 → 缺几何（断线即消失）", match("row-abc", "轮廓 1"), undefined);
}

console.log(`\n[几何匹配顺序] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
