/**
 * assert-geometry-match.ts —— 核对表行 ↔ 几何 的匹配顺序
 *
 * 用户实测（2026-11-11）：「排版显示缺几何」—— 轮廓 label 默认"轮廓 1/2/…"，按名称永远对不上核对表。
 * 用户实测（2026-11-26）：DXF 卡连排版卡报「缺几何 · 名称对不上 DXF」—— DXF 不一定有片名。
 * 两次是同一个根因：按名字配几何。现在只认身份（真管线回归见 assert-dxf-layout-geometry.ts）。
 *
 * 匹配顺序（顺序本身就是契约，改顺序会静默改变行为）：
 *   ① 轮廓：绑定的行身份 rid（partRowId）
 *   ② 没有轮廓 → DXF：这一行解析出的那片（DXF 几何随行身份下发，同样按 rid）
 *   ③ 都对不上 → 缺几何（不猜、不按名字撞）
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

type Geo = { points: Array<[number, number]>; tag: string };
/** 复刻 layout/model.ts 的匹配顺序（轮廓按 rid → DXF 按 rid；名字不参与）*/
const makeMatcher = (contourByRid: Map<string, Geo>, dxfByRid: Map<string, Geo>) => (rid: string, _partName: string) =>
    rid ? contourByRid.get(rid) ?? dxfByRid.get(rid) : undefined;

const GEOM = (tag: string): Geo => ({ points: [[0, 0], [1, 0], [1, 1], [0, 1]], tag });

/* ══════ A 轮廓优先于 DXF（同一行两边都有）══════ */
{
    const match = makeMatcher(new Map([["r1", GEOM("contour")]]), new Map([["r1", GEOM("dxf")], ["r2", GEOM("dxf")]]));
    eq("A1 同一行轮廓与 DXF 都有 → 用轮廓", match("r1", "侧板")?.tag, "contour");
    eq("A2 只有 DXF → 用 DXF", match("r2", "侧板")?.tag, "dxf");
    eq("A3 都没有 → 缺几何", match("r999", "侧板"), undefined);
    eq("A4 空 rid → 缺几何（不能拿空串去查）", match("", ""), undefined);
}

/* ══════ B 轮廓场景：label 是"轮廓 1"也对得上（靠 rid）══════ */
{
    const match = makeMatcher(new Map([["row-abc", GEOM("contour")]]), new Map());
    const hit = match("row-abc", "座架侧板"); // 轮廓名是"轮廓 1"，核对表写"座架侧板"
    ok("B1 名字对不上但 rid 对得上 → 能匹配", !!hit);
    eq("B2 命中来源是 rid", hit?.tag, "contour");
}

/* ══════ C DXF 场景：无片名 / 改过名都靠 rid ══════ */
{
    const match = makeMatcher(new Map(), new Map([["dxf-row-0", GEOM("dxf")]]));
    eq("C1 DXF 无片名（子部件名称空）→ 按 rid 照样匹配", match("dxf-row-0", "")?.tag, "dxf");
    eq("C2 核对表改了名 → 按 rid 照样匹配", match("dxf-row-0", "改过的名字")?.tag, "dxf");
    eq("C3 别的表的行、名字和 DXF 片名相同 → 不配（不按名字撞）", match("other-row", "座架侧板"), undefined);
}

/* ══════ E 断线语义：partRowId 被清 → 自然缺几何 ══════ */
{
    const match = makeMatcher(new Map(), new Map());
    eq("E1 绑定被清 → 缺几何（断线即消失）", match("row-abc", "轮廓 1"), undefined);
}

console.log(`\n[几何匹配顺序] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);