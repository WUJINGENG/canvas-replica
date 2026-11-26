/**
 * assert-binding-keep.ts —— GB-16 P2「绑定不丢」+ 几何冲突（真函数、真 fixture，不复刻逻辑）
 *
 * 口径（用户 2026-11-26）：
 *   · 绑定（contour.partRowId）是用户数据：拉断行线 / 行重新识别换号都**不删**，卡上判「失效」，
 *     能按绑定快照找到唯一内容一致的零件时给「建议改绑」，由用户确认（不自动写）。
 *   · D3：同一零件对上多份几何 → 标冲突，用户选一份；没选 = 不排（不偷偷挑第一条）。
 *   · 绑的是本卡没收到的行 → 计入 foreignContours（按轮廓卡），不静默少件。
 *
 * 运行：在 assert:layout 链里。
 */
import { readFileSync } from "node:fs";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import type { LayoutPart } from "@/app/editor/business/layout/model";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { collectInboundSources } from "@/app/editor/business/flow/source";
import { deriveContour } from "@/app/editor/business/flow/derivers/contour";
import { bindingStateOf, rebindCandidateOf } from "@/app/editor/business/contour/row-binding";
import { mergePartRows } from "@/app/editor/business/rowParts";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
};

type Graph = { nodes: any[]; connections: any[] };
const FIX: Record<string, Graph> = JSON.parse(readFileSync(new URL("./fixtures/layout-util-real.json", import.meta.url), "utf8"));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const layoutNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout);
const contourNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.contour);
const modelOf = (g: Graph) => layoutModelOf(g.nodes as never, g.connections as never, layoutNodeOf(g).id);
const partsOf = (g: Graph): LayoutPart[] => modelOf(g).groups.flatMap((x) => x.parts);
const rowsOf = (g: Graph) => {
    const seen = new Set<string>();
    return modelOf(g).groups.flatMap((x) => x.rows).filter((r) => (seen.has(r.rid) ? false : (seen.add(r.rid), true)));
};
const base = () => {
    const g = clone(FIX.KS1077);
    const cn = contourNodeOf(g);
    const c0 = cn.params.business.contour.frames[0].contours[0];
    return { g, cn, c0, rid: String(c0.partRowId) };
};
/** 把某行的 rid 换掉（模拟核对表重新识别换号），所有表卡一起换 */
const renameRid = (g: Graph, from: string, to: string) => {
    for (const n of g.nodes) for (const rc of n.params?.protocolParams?.table?.rowCards ?? []) if (rc.rid === from) rc.rid = to;
};

/* ══════ A 拉断行线：派生器不动绑定 ══════ */
{
    const { g, cn } = base();
    const before = cn.params.business.contour.frames.flatMap((f: any) => f.contours.map((c: any) => c.partRowId));
    const sources = collectInboundSources(g.nodes as never, g.connections as never, cn.id, SOURCE_PRODUCERS as never).filter((s) => s.sourceKind !== "rows");
    const next = deriveContour(cn as never, sources, {} as never).node as any;
    const after = (next.params.business.contour.frames ?? []).flatMap((f: any) => f.contours.map((c: any) => c.partRowId));
    ok("A1 断了行线，partRowId 一条不少", JSON.stringify(after) === JSON.stringify(before), { before: before.length, after: after.length });
}

/* ══════ B 行换号：绑定失效但保留，建议改绑唯一一条 ══════ */
{
    const { g, cn } = base();
    const all = cn.params.business.contour.frames.flatMap((f: any) => f.contours);
    /* 真数据：r-1-vk8jp（抽尾 42*6.7）是唯一一行；r-1-z9fly 与 r-1-j3c1h 内容完全一样（用户复制出来的两行）*/
    const c0 = all.find((c: any) => c.partRowId === "r-1-vk8jp");
    const rid = "r-1-vk8jp";
    ok("B0 fixture 里有绑 r-1-vk8jp 的轮廓", !!c0);
    const stOk = bindingStateOf(c0, rowsOf(g) as never);
    ok("B0b 原状 = ok，无建议", stOk.state === "ok" && stOk.suggestion === null, stOk.state);
    renameRid(g, rid, `${rid}-new`);
    const st = bindingStateOf(c0, rowsOf(g) as never);
    ok("B1 换号后 = stale（绑定还在）", st.state === "stale" && c0.partRowId === rid, st.state);
    ok("B2 建议改绑 = 内容一致的那一行", st.suggestion?.partKey === `${rid}-new`, st.suggestion?.partKey);
    const parts = mergePartRows(rowsOf(g) as never);
    ok("B4 快照对不上（改过片名）→ 不建议", rebindCandidateOf(parts, { ...c0, label: "别的片名" }) === null);
    ok("B4b 快照对不上（改过宽高）→ 不建议", rebindCandidateOf(parts, { ...c0, physicalWidth: Number(c0.physicalWidth) + 5 }) === null);
    ok("B4c 宽高互换也认", rebindCandidateOf(parts, { ...c0, physicalWidth: c0.physicalHeight, physicalHeight: c0.physicalWidth })?.partKey === `${rid}-new`);
    /* 两行内容一模一样 → 换号后不知道接哪一行 → 不建议（真数据，不是造的）*/
    const twinC = all.find((c: any) => c.partRowId === "r-1-z9fly");
    renameRid(g, "r-1-z9fly", "r-1-z9fly-new");
    const st2 = bindingStateOf(twinC, rowsOf(g) as never);
    ok("B3 有两个内容一致的零件 → stale 但不建议（不猜）", st2.state === "stale" && st2.suggestion === null, st2.suggestion?.partKey);
    const m = modelOf(g);
    const cnId = contourNodeOf(g).id;
    ok("B5 排版卡计入「绑的行不在本表」", m.foreignContours.some((f) => f.nodeId === cnId && f.count === 2), m.foreignContours);
}

/* ══════ C 冲突：两条轮廓绑同一行 → 不排，选了才排 ══════ */
{
    const { g, cn, c0, rid } = base();
    const dup = { ...clone(c0), id: `${c0.id}-dup`, label: "复制的轮廓" };
    cn.params.business.contour.frames[0].contours.push(dup);
    const p = partsOf(g).find((x) => x.rid === rid)!;
    ok("C1 冲突 → 缺几何，原因 conflict", !p.points && p.missingReason === "conflict", p.missingReason);
    ok("C2 两个候选，未选", p.conflict?.options.length === 2 && !p.conflict.picked, p.conflict);
    const others = partsOf(g).filter((x) => x.rid !== rid && x.conflict);
    ok("C3 其他零件不受影响", others.length === 0, others.length);
    layoutNodeOf(g).params.business.layout.geometryPick = { [p.conflict!.key]: `contour:${dup.id}` };
    const p2 = partsOf(g).find((x) => x.rid === rid)!;
    ok("C4 选了一份 → 有几何、记着选中项", !!p2.points && p2.conflict?.picked === `contour:${dup.id}` && !p2.missingReason, p2.conflict);
    layoutNodeOf(g).params.business.layout.geometryPick = { [p.conflict!.key]: "contour:不存在" };
    ok("C5 选中项已不在候选里 → 视同没选", partsOf(g).find((x) => x.rid === rid)!.missingReason === "conflict");
    dup.visible = false;
    const p3 = partsOf(g).find((x) => x.rid === rid)!;
    ok("C6 隐藏掉一条 → 冲突消失", !!p3.points && !p3.conflict, p3.conflict);
}

/* ══════ D 正常 fixture：没有冲突、没有外表轮廓 ══════ */
for (const key of ["KS1271", "KS1076", "KS1075", "KS1077"]) {
    const m = modelOf(FIX[key]);
    const conflicts = m.groups.flatMap((x) => x.parts).filter((p) => p.conflict).length;
    ok(`D1 ${key} 无冲突、无外表轮廓`, conflicts === 0 && m.foreignContours.length === 0, { conflicts, foreign: m.foreignContours });
}

console.log(`\n绑定不丢 / 几何冲突（GB-16 P2）：${pass} 通过 / ${fail} 失败`);
if (fail) process.exit(1);
