/**
 * assert-sources-at-port.ts —— 端口读取口径断言（2026-11-11 第 2 步）
 *
 * 锁死三件事（用户 D2 定稿口径）：
 *   A 按口取：只取接在指定入口端口上的线，别的口上的线一律不算
 *   B 全给：同一个口接了几份就返回几份 —— 不去重、不取舍、不告警
 *   C 兼容：不传端口时沿用旧行为（该节点全部入线），迁移期调用方零影响
 *
 * 为什么用假节点/假 producer：这是纯数据流规则（flow/source.ts 的契约），
 *   与具体业务节点无关；用真节点会把 React/注册表拖进来，测的反而不是规则本身。
 */
import {
    sourcesAtPort,
    collectInboundSources,
    type SourceProducer,
    type SourceKind,
} from "@/app/editor/business/flow/source";
import type { NodeModel } from "@/app/editor/business/nodes/nodeModel";
import type { ConnectionModel } from "@/app/editor/nodes/demoConnections";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, extra?: unknown) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${name}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (name: string, actual: unknown, expect: unknown) => {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expect);
    ok(`${name}（期望 ${b}，实际 ${a}）`, a === b);
};

/* ── 假节点：只要 id / nodeType（生产代码只用这两个）── */
const node = (id: string, nodeType: string) => ({ id, nodeType }) as unknown as NodeModel;
const conn = (from: string, to: string, fromPort: string, toPort: string) =>
    ({ id: `${from}->${to}:${toPort}`, from, to, fromPort, toPort, kind: "flow" }) as unknown as ConnectionModel;

/** 假 producer：一个节点按需产出若干 source，内容只是可识别的标记 */
const mkProducer = (spec: Record<string, Array<{ kind: SourceKind; identity: string }>>) => {
    const produce: SourceProducer = (n) => {
        const list = spec[String(n.id)] ?? [];
        return list.map((x) => ({
            fromNodeId: String(n.id),
            fromPort: "",
            sourceKind: x.kind,
            identity: x.identity,
            payload: { mark: `${n.id}:${x.identity}` },
        }));
    };
    return produce;
};

const NODES = [node("A", "infinite-canvas.review"), node("B", "infinite-canvas.dxf"), node("T", "infinite-canvas.nesting")];
const PRODUCERS = new Map<string, SourceProducer>([
    ["review", mkProducer({ A: [{ kind: "rows", identity: "a1" }, { kind: "rows", identity: "a2" }] })],
    ["dxf", mkProducer({ B: [{ kind: "dxf", identity: "b1" }] })],
]);
const marks = (list: readonly { payload: unknown }[]) =>
    list.map((s) => (s.payload as { mark: string }).mark);

/* ══════ A 按口取 ══════ */
{
    const conns = [conn("A", "T", "rows", "rows"), conn("B", "T", "parts", "parts")];
    const atRows = sourcesAtPort(NODES, conns, "T", PRODUCERS, "rows");
    const atParts = sourcesAtPort(NODES, conns, "T", PRODUCERS, "parts");
    eq("A1 rows 口只拿到 A 的两份", marks(atRows), ["A:a1", "A:a2"]);
    eq("A2 parts 口只拿到 B 的一份", marks(atParts), ["B:b1"]);
    eq("A3 不串味（rows 口里没有 B）", atRows.some((s) => s.fromNodeId === "B"), false);
    eq("A4 不串味（parts 口里没有 A）", atParts.some((s) => s.fromNodeId === "A"), false);

    /* A5 口上没有线 → 空（不猜、不给默认值）*/
    eq("A5 空口的线 → 空数组", sourcesAtPort(NODES, conns, "T", PRODUCERS, "util"), []);
    /* A6 没有任何入线 → 空 */
    eq("A6 无入线节点 → 空数组", sourcesAtPort(NODES, [], "T", PRODUCERS, "rows"), []);
}

/* ══════ B 全给：不去重、不取舍 ══════ */
{
    /* 同一个口接了两条线（两个不同上游）→ 两份都要 */
    const twoUpstreams = [conn("A", "T", "rows", "rows"), conn("B", "T", "rows", "rows")];
    const got = sourcesAtPort(NODES, twoUpstreams, "T", PRODUCERS, "rows");
    eq("B1 同口两个上游 → 全给（2+1 份）", marks(got).sort(), ["A:a1", "A:a2", "B:b1"].sort());

    /* 同一个上游被接了两条线到同一个口 → 不去重（身份相同也不合并）*/
    const dupLines = [conn("A", "T", "rows", "rows"), conn("A", "T", "rows", "rows")];
    const dup = sourcesAtPort(NODES, dupLines, "T", PRODUCERS, "rows");
    eq("B2 同一条线接两次 → 不去重（4 份）", dup.length, 4);
    ok("B3 身份相同的源原样保留（去重不是读取端的事）", dup.filter((s) => s.identity === "a1").length === 2);

    /* 顺序：按连线顺序，不排序、不重排（读取端不替用户决定优先级）*/
    const ordered = sourcesAtPort(
        NODES,
        [conn("B", "T", "parts", "rows"), conn("A", "T", "rows", "rows")],
        "T",
        PRODUCERS,
        "rows",
    );
    eq("B4 顺序 = 连线顺序（不重排）", marks(ordered), ["B:b1", "A:a1", "A:a2"]);
}

/* ══════ C 兼容：不传端口 = 旧行为（全部入线）══════ */
{
    const conns = [conn("A", "T", "rows", "rows"), conn("B", "T", "parts", "parts")];
    const all = collectInboundSources(NODES, conns, "T", PRODUCERS);
    eq("C1 不传端口 → 全部入线（3 份）", all.length, 3);
    const viaPort = sourcesAtPort(NODES, conns, "T", PRODUCERS, "rows");
    ok("C2 传端口 → 是旧行为的子集", viaPort.length < all.length);
    /* C3 fromPort 记录的是**这条线**的源端口 */
    const fromPorts = sourcesAtPort(NODES, conns, "T", PRODUCERS, "rows").map((s) => s.fromPort);
    eq("C3 fromPort 取自连线（不是猜的）", [...new Set(fromPorts)], ["rows"]);
}

console.log(`\n[端口读取] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
