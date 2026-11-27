/**
 * assert-freshness.ts —— 排版结果「过期」判定（GB-16 P4，用户 D1）
 *
 * 规则：结果落库时存输入指纹（参数 / 皮张 / 送排零件几何含选用项）；行内容由用量账本的 rowHash 判。
 * ★ 2026-11-27 v2：零件签名 = { 形状指纹, 件数, 尺寸, 朝向 }；选用项只看选中那份的形状；行只看数量 / 尺寸；
 *   改子部件名称不算过期。v1（老结果）只读兼容，照旧规则比（见 G）。
 *   任一与现在不同 = 过期：结果保留、标「已过期」写原因、producer 不反写利用率、卡上给「重排」。
 *   唯一判定 layout/freshness.resultFreshnessOf —— 卡片与 producer 调同一个。
 *
 * 真实数据：scripts/fixtures/layout-util-real.json（KS1076 板材 4 桶、KS1315 头层牛皮）。
 */
import { readFileSync } from "node:fs";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import type { LayoutUtilPayload } from "@/app/editor/business/flow/source";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { bucketParamsOf } from "@/app/editor/business/layout/params";
import { nestFingerprintOf, resultFreshnessOf, staleText, type Freshness } from "@/app/editor/business/layout/freshness";
import { buildLedger, ledgerRequestOf } from "@/app/editor/business/layout/usageLedger";
import { hash32 } from "@/app/editor/business/layout/params";
import { normalizePolygonToOrigin } from "@/app/editor/business/layout/virtualStrip";
import type { LayoutGroup } from "@/app/editor/business/layout/model";
import type { BusinessLayout, BusinessLayoutResult } from "@/app/editor/business/types";
import { COL } from "@/app/editor/business/reviewRows";
import { stampFingerprints } from "./lib/stampFingerprint";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail: unknown = "") {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
}

type Graph = { nodes: any[]; connections: any[] };
const FIX: Record<string, Graph> = JSON.parse(readFileSync(new URL("./fixtures/layout-util-real.json", import.meta.url), "utf8"));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const layoutNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout?.results);
const layoutOf = (g: Graph): BusinessLayout => layoutNodeOf(g).params.business.layout;
const groupsOf = (g: Graph) => layoutModelOf(g.nodes, g.connections, layoutNodeOf(g).id).groups;
/** 现在这个桶算不算数（与卡片 / producer 同一个调用形状）*/
const freshOf = (g: Graph, key: string, groupOverride?: LayoutGroup | null): Freshness => {
    const layout = layoutOf(g);
    const group = groupOverride !== undefined ? groupOverride : (groupsOf(g).find((x) => x.key === key) ?? null);
    const bp = bucketParamsOf(layout, group);
    return resultFreshnessOf(layout.results![key] as BusinessLayoutResult, { params: bp.params, containers: bp.containers, group });
};
const reasons = (f: Freshness) => (f.state === "stale" ? f.reasons.join("；") : "");
const produce = (g: Graph) =>
    SOURCE_PRODUCERS.get("nesting")!(layoutNodeOf(g), { nodes: g.nodes, connections: g.connections, producers: SOURCE_PRODUCERS } as never).map(
        (s) => s.payload as LayoutUtilPayload,
    );
const stamped = (doc: string) => {
    const g = clone(FIX[doc]);
    stampFingerprints(g.nodes, g.connections);
    return g;
};

/* ══════ A 刚排完 = 新鲜；老结果 = 过期 ══════ */
console.log("\n[A] 刚排完 / 老结果");
{
    const g = stamped("KS1076");
    const keys = Object.keys(layoutOf(g).results!);
    ok("A1 KS1076 4 桶刚排完全部新鲜", keys.length === 4 && keys.every((k) => freshOf(g, k).state === "fresh"), keys.map((k) => reasons(freshOf(g, k))));
    ok("A2 指纹按 rid 记了送排零件（真实几何）", keys.every((k) => Object.keys((layoutOf(g).results![k] as BusinessLayoutResult).inputFingerprint!.parts).length > 0));
    ok("A3 刚排完 producer 不报 stale", produce(g).every((p) => p.issue?.code !== "stale"), produce(g).map((p) => p.issue));

    const legacy = clone(FIX.KS1076);
    const f = freshOf(legacy, keys[0]);
    ok("A4 没有输入记录的老结果 → 过期，提示重排", f.state === "stale" && /旧版本/.test(reasons(f)) && /重排/.test(reasons(f)), reasons(f));
    const pl = produce(legacy);
    ok("A5 老结果 producer：4 桶都 stale、一个利用率都不产出", pl.length === 4 && pl.every((p) => p.issue?.code === "stale" && p.util == null), pl.map((p) => p.issue?.code));
    ok("A6 原因文案 = 「结果已过期：…」+ 旧图保留 / 重排后才反写", pl.every((p) => /^结果已过期：/.test(p.issue!.reason) && /旧排版图保留/.test(p.issue!.reason) && /重排后才会反写利用率/.test(p.issue!.reason)), pl[0]?.issue?.reason);
}

/* ══════ B 参数 ══════ */
console.log("\n[B] 参数改了");
{
    const g = stamped("KS1076");
    const key = Object.keys(layoutOf(g).results!)[0];
    layoutOf(g).params = { ...layoutOf(g).params, spacing: (Number(layoutOf(g).params?.spacing) || 0) + 2 } as never;
    const f = freshOf(g, key);
    ok("B1 间隙改了 → 过期，原因写出旧值 → 新值", f.state === "stale" && /参数改了：间隙 \d+ → \d+/.test(reasons(f)), reasons(f));
    const p = produce(g);
    ok("B2 producer：4 桶全 stale（间隙是卡片级参数）、不反写", p.length === 4 && p.every((x) => x.issue?.code === "stale" && x.util == null && /间隙/.test(x.issue.reason)), p.map((x) => x.issue?.reason));

    const g2 = stamped("KS1076");
    const k2 = Object.keys(layoutOf(g2).results!)[0];
    layoutOf(g2).params = { ...layoutOf(g2).params, containerKind: "strip" } as never;
    ok("B3 板材桶的容器形态 / 板规格取备注：界面改形态不参与 → 仍新鲜", freshOf(g2, k2).state === "fresh", reasons(freshOf(g2, k2)));
    layoutOf(g2).params = { ...layoutOf(g2).params, margin: (Number(layoutOf(g2).params?.margin) || 0) + 5 } as never;
    ok("B3' 边距改了 → 过期", /边距 \d+ → \d+/.test(reasons(freshOf(g2, k2))), reasons(freshOf(g2, k2)));

    const g3 = stamped("KS1076");
    const k3 = Object.keys(layoutOf(g3).results!)[0];
    layoutOf(g3).params = { ...layoutOf(g3).params, sets: 7 } as never;
    ok("B4 套数改了 → 过期", /数量 \d+ → 7/.test(reasons(freshOf(g3, k3))), reasons(freshOf(g3, k3)));
}

/* ══════ C 皮张（只属于皮料桶）══════ */
console.log("\n[C] 皮张");
{
    const hide = [{ points: [[0, 0], [1000, 0], [1100, 800], [0, 900]] as [number, number][] }];
    const g = clone(FIX.KS1315);
    layoutOf(g).containers = hide as never;
    stampFingerprints(g.nodes, g.connections);
    const key = Object.keys(layoutOf(g).results!)[0];
    ok("C1 皮料桶带皮张刚排完 → 新鲜", freshOf(g, key).state === "fresh", reasons(freshOf(g, key)));
    layoutOf(g).containers = hide.map((c) => ({ points: c.points.map(([x, y]) => [x + 500, y - 30]) })) as never;
    ok("C2 皮张只是平移 → 仍新鲜", freshOf(g, key).state === "fresh", reasons(freshOf(g, key)));
    layoutOf(g).containers = [{ points: [[0, 0], [1200, 0], [1200, 900], [0, 900]] }] as never;
    ok("C3 换了一张皮 → 过期", /皮张（容器）换了/.test(reasons(freshOf(g, key))), reasons(freshOf(g, key)));
    layoutOf(g).containers = [] as never;
    ok("C4 皮张全删 → 过期", /皮张（容器）换了/.test(reasons(freshOf(g, key))), reasons(freshOf(g, key)));

    const b = stamped("KS1076");
    const bk = Object.keys(layoutOf(b).results!)[0];
    layoutOf(b).containers = hide as never;
    ok("C5 板材桶不吃皮张：卡上加了皮张 → 板材结果仍新鲜", freshOf(b, bk).state === "fresh", reasons(freshOf(b, bk)));
}

/* ══════ D 零件几何（P1 形状 / P2 选用项）══════ */
console.log("\n[D] 零件几何");
{
    const g = stamped("KS1076");
    const key = Object.keys(layoutOf(g).results!).find((k) => (groupsOf(g).find((x) => x.key === k)?.parts.length ?? 0) >= 2)!;
    const group = groupsOf(g).find((x) => x.key === key)!;
    const withPart = (i: number, patch: (p: LayoutGroup["parts"][number]) => LayoutGroup["parts"][number] | null): LayoutGroup => ({
        ...group,
        parts: group.parts.map((p, j) => (j === i ? patch(p) : p)).filter((p): p is LayoutGroup["parts"][number] => !!p),
    });
    const moved = withPart(0, (p) => ({ ...p, points: p.points!.map(([x, y]) => [x + 123, y + 45] as [number, number]) }));
    ok("D1 零件整体平移 → 仍新鲜", freshOf(g, key, moved).state === "fresh", reasons(freshOf(g, key, moved)));
    const reshaped = withPart(0, (p) => ({ ...p, points: p.points!.map(([x, y], k) => (k === 0 ? [x, y + 5] : [x, y]) as [number, number]) }));
    ok("D2 零件形状改了 → 过期「零件形状改了 1 个」", /零件形状改了 1 个/.test(reasons(freshOf(g, key, reshaped))), reasons(freshOf(g, key, reshaped)));
    const picked = withPart(0, (p) => ({ ...p, conflict: { ...(p.conflict ?? {}), picked: "另一份几何" } as never, points: p.points!.map(([x, y], k) => (k === 0 ? [x, y + 5] : [x, y]) as [number, number]) }));
    ok("D3 冲突时改选另一份（形状不同的）几何 → 过期", /零件形状改了 1 个/.test(reasons(freshOf(g, key, picked))), reasons(freshOf(g, key, picked)));
    const pickedSame = withPart(0, (p) => ({ ...p, conflict: { ...(p.conflict ?? {}), picked: "另一份几何" } as never }));
    ok("D3' 改选的那份形状一样（只是来源 id 不同）→ 仍新鲜", freshOf(g, key, pickedSame).state === "fresh", reasons(freshOf(g, key, pickedSame)));
    const noGeo = withPart(0, (p) => ({ ...p, points: null }));
    ok("D4 零件现在缺几何 → 过期", /1 个零件现在缺几何/.test(reasons(freshOf(g, key, noGeo))), reasons(freshOf(g, key, noGeo)));
    const gone = withPart(0, () => null);
    ok("D5 送排零件不在本桶 → 过期", /1 个零件已不在本桶/.test(reasons(freshOf(g, key, gone))), reasons(freshOf(g, key, gone)));
    const added: LayoutGroup = { ...group, parts: [...group.parts, { ...group.parts[0], rid: "new-rid" }] };
    ok("D6 桶里新增了有几何的零件 → 过期", /新增 1 个零件没排/.test(reasons(freshOf(g, key, added))), reasons(freshOf(g, key, added)));
    const addedNoGeo: LayoutGroup = { ...group, parts: [...group.parts, { ...group.parts[0], rid: "new-rid", points: null }] };
    ok("D7 新增的零件没几何（本来就排不了）→ 不算过期", freshOf(g, key, addedNoGeo).state === "fresh", reasons(freshOf(g, key, addedNoGeo)));
    ok("D8 桶没了 → 过期", /没有零件/.test(reasons(freshOf(g, key, null))), reasons(freshOf(g, key, null)));
}

/* ══════ E 行内容（用量账本 rowHash，同一个 changedRowsOf）══════ */
console.log("\n[E] 行内容");
{
    const g = stamped("KS1076");
    const key = Object.keys(layoutOf(g).results!)[0];
    const group = groupsOf(g).find((x) => x.key === key)!;
    const result = layoutOf(g).results![key] as BusinessLayoutResult;
    const sent = ledgerRequestOf(group.rows, (result.selectedRids ?? []).map(String));
    result.usageLedger = buildLedger(sent, {
        rows: sent.map((r: any) => ({ rid: r.rid, ok: true, skipped: false, code: "ok", base: 0.5, netUsage: 0.4, actualUsage: 0.5, unit: "张", hollow: false, specMissing: false })),
        sheetSpec: { lengthMm: 2440, widthMm: 1220 },
    } as never);
    ok("E1 带账本刚排完 → 新鲜", freshOf(g, key).state === "fresh", reasons(freshOf(g, key)));
    const rowCards = (): any[] => g.nodes.flatMap((n) => n.params?.protocolParams?.table?.rowCards ?? []);
    const target = rowCards().find((rc) => rc.rid === group.rows[0].rid);
    const oldUtil = target.c[COL.utilization];
    target.c[COL.utilization] = "0.33";
    ok("E2 只改利用率列（采用反写）→ 不算过期", freshOf(g, key).state === "fresh", reasons(freshOf(g, key)));
    target.c[COL.utilization] = oldUtil;
    const oldSub = target.c[COL.subPart];
    target.c[COL.subPart] = `${oldSub}改名`;
    ok("E2' 只改子部件名称（显示名）→ 不算过期", freshOf(g, key).state === "fresh", reasons(freshOf(g, key)));
    target.c[COL.subPart] = oldSub;
    const oldQty = target.c[COL.qty];
    target.c[COL.qty] = String((Number(target.c[COL.qty]) || 1) + 1);
    ok("E3 改了数量 → 过期「零件数量改了 1 个」", /零件数量改了 1 个/.test(reasons(freshOf(g, key))), reasons(freshOf(g, key)));
    target.c[COL.qty] = oldQty;
    target.c[COL.size] = `${target.c[COL.size]}0`;
    ok("E4 改了尺寸 → 过期「零件尺寸改了 1 个」", /零件尺寸改了 1 个/.test(reasons(freshOf(g, key))), reasons(freshOf(g, key)));
}

/* ══════ G v1 老结果只读兼容（2026-11-27 前落库：照当时规则比，不迁移、不改写）══════ */
console.log("\n[G] v1 老结果");
{
    const g = stamped("KS1076");
    const key = Object.keys(layoutOf(g).results!)[0];
    const group = groupsOf(g).find((x) => x.key === key)!;
    const result = layoutOf(g).results![key] as BusinessLayoutResult;
    const v2 = result.inputFingerprint as Extract<BusinessLayoutResult["inputFingerprint"], { v: 2 }>;
    /* 按 v1 当时的写法盖章（测试侧还原老存档的样子：归零 + toFixed(2) 的点串 hash | 选用项）*/
    const legacyHash = (pts: ReadonlyArray<readonly [number, number]>) => hash32(normalizePolygonToOrigin(pts).map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(";"));
    const parts: Record<string, string> = {};
    for (const p of group.parts) if (p.points && p.rid in v2.parts) parts[p.rid] = hash32(`${legacyHash(p.points)}|${p.conflict?.picked ?? ""}`);
    result.inputFingerprint = { v: 1, params: v2.params, containers: v2.containers, parts } as never;
    ok("G1 v1 结果照旧规则比：没改 → 新鲜", freshOf(g, key).state === "fresh", reasons(freshOf(g, key)));
    const reshaped: LayoutGroup = { ...group, parts: group.parts.map((p, j) => (j === 0 ? { ...p, points: p.points!.map(([x, y], k) => (k === 0 ? [x, y + 5] : [x, y]) as [number, number]) } : p)) };
    ok("G2 v1 结果改了形状 → 过期", /零件形状改了 1 个/.test(reasons(freshOf(g, key, reshaped))), reasons(freshOf(g, key, reshaped)));
    const loading: LayoutGroup = { ...group, parts: group.parts.map((p) => ({ ...p, points: null, geoLoading: true as const })) };
    const fl = freshOf(g, key, loading);
    ok("G3 v1 结果 + 几何还在加载（v1 没有可比的存档指纹）→ 核对中，不是过期", fl.state === "checking", fl);
}

/* ══════ F 只有一个判定（源码级）══════ */
console.log("\n[F] 唯一判定");
{
    const root = new URL("../src/app/editor/", import.meta.url);
    const src = (p: string) => readFileSync(new URL(p, root), "utf8");
    const pr = src("business/flow/producers.ts");
    const ln = src("business/nodes/layoutNode.tsx");
    const sv = src("business/layout/service.ts");
    ok("F1 producer 先判新鲜再反推", pr.indexOf("resultFreshnessOf(") > 0 && pr.indexOf("resultFreshnessOf(") < pr.indexOf("solveFromLedger(result"));
    ok("F2 卡片用同一个判定", /resultFreshnessOf\(/.test(ln) && /已过期/.test(ln) && /"重排"/.test(ln));
    ok("F3 落库存输入指纹（GB-16 P5：在 layout/service）", /inputFingerprint: meta\.inputFingerprint/.test(sv) && /nestFingerprintOf\(\{/.test(sv));
    const codeOnly = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const all = ["business/layout/params.ts", "business/types.ts", "EditorStage.tsx", "business/layout/service.ts", "business/flow/producers.ts"].map((p) => codeOnly(src(p))).join("\n");
    ok("F4 旧的 paramsHash / partsHash 已删（写了没人读）", !/paramsHash|partsHash|paramsHashOf|partsHashOf/.test(all));
    ok("F5 staleText 一句话", staleText({ state: "stale", reasons: ["a", "b"] }) === "结果已过期：a；b" && staleText({ state: "fresh" }) === "" && /^正在核对：/.test(staleText({ state: "checking", reason: "x" })));
    const fp = nestFingerprintOf({ params: { engine: "sparrow", containerKind: "sheet", binWidth: 1220, binLength: 2440, spacing: 1, margin: 0, rotations: "free", sets: 1 } as never, containers: [], group: { parts: [] }, sentRids: [] });
    ok("F6 指纹存明文参数（原因能说出旧值）、带版本号 v2", fp.v === 2 && fp.params.spacing === 1 && fp.params.binLength === 2440 && fp.containers === "");
}

console.log(`\n[结果过期判定] 通过 ${pass} 条，失败 ${fail} 条`);
if (fail) process.exit(1);
