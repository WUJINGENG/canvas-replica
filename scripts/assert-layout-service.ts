/**
 * assert-layout-service.ts —— 排版服务（GB-16 P5）：排队 / 按桶运行态 / 停止放弃 / 落库守卫 / 刷新后接管
 *
 * 只换传输（假后端）与待接管存储（内存）；取数、组请求、落库都是真代码。
 * 真实数据：scripts/fixtures/layout-util-real.json（KS1076 板材 4 桶）。
 */
import { readFileSync, existsSync } from "node:fs";
import {
    createLayoutService,
    prepareRun,
    type NestingTransport,
    type PendingRun,
    type PendingStore,
} from "@/app/editor/business/layout/service";
import { layoutModelOf } from "@/app/editor/business/flow/queries";
import { runKeyOf, type NestingOutcome, type NestingRequest } from "@/app/editor/business/layout/types";
import type { NestingCallbacks, NestingRunStatus } from "@/app/editor/business/layout/client";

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
const tick = () => new Promise((r) => setTimeout(r, 0));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 一张可落库的结果（过 isPersistableOutcome：有板数 / 零件 / 逐板元数据）*/
const goodOutcome = (tag: number): NestingOutcome =>
    ({
        mode: "sheets",
        sheets: tag,
        sets: 1,
        stripWidth: 1220,
        unplaced: 0,
        elapsedMs: 10,
        density: 0.5,
        placements: [{ rid: "x", copyIndex: 0, bin: 0, xMm: tag, yMm: 0, angle: 0, points: [] }],
        costproPlates: [{ bin: 0, utilization: 0.5 }],
    }) as unknown as NestingOutcome;
/** 过程解（缺逐板统计）—— 不能落库 */
const partialOutcome = { mode: "sheets", sheets: 1, placements: [{}], costproPlates: [] } as unknown as NestingOutcome;

/* ── 假后端 ── */
type Stream = { request: NestingRequest; ridByIndex: string[]; cb: NestingCallbacks; aborted: boolean };
function harness(graph: Graph, opts: { pending?: PendingStore; status?: (runId: string) => Promise<NestingRunStatus> } = {}) {
    const streams: Stream[] = [];
    const stops: string[] = [];
    let saved: PendingRun[] = [];
    const pending: PendingStore = opts.pending ?? { load: () => clone(saved), save: (l) => (saved = clone(l)) };
    const transport: NestingTransport = {
        stream(request, ridByIndex, cb) {
            const s: Stream = { request, ridByIndex, cb, aborted: false };
            streams.push(s);
            return { abort: () => (s.aborted = true), isDone: () => false };
        },
        stop: (id) => void stops.push(id),
        status: opts.status ?? (async () => ({ state: "unknown" })),
        ledger: async () => ({ rows: [], sheetSpec: null }),
    };
    const svc = createLayoutService({
        getNodes: () => graph.nodes,
        getConnections: () => graph.connections,
        patchNodes: (fn) => (graph.nodes = fn(graph.nodes)),
        transport,
        pending,
        pollMs: 5,
    });
    return { svc, streams, stops, pending, savedOf: () => pending.load() };
}
const layoutNodeOf = (g: Graph) => g.nodes.find((n) => n.params?.business?.layout?.results);
const resultOf = (g: Graph, key: string) => layoutNodeOf(g).params.business.layout.results?.[key];
/** 能排的桶（KS1076 四个板材桶；辅布 / 人造革没连几何）*/
const keysOf = (g: Graph) =>
    layoutModelOf(g.nodes, g.connections, layoutNodeOf(g).id)
        .groups.map((x) => x.key)
        .filter((k) => prepareRun(g.nodes, g.connections, layoutNodeOf(g).id, k).ok);
const noGeoKeyOf = (g: Graph) =>
    layoutModelOf(g.nodes, g.connections, layoutNodeOf(g).id).groups.find((x) => !prepareRun(g.nodes, g.connections, layoutNodeOf(g).id, x.key).ok)!.key;
/** 真实数据卡片参数是 NestFab；sparrow 场景显式切过去 */
const sparrowGraph = (): Graph => {
    const g = clone(FIX.KS1076);
    const layout = layoutNodeOf(g).params.business.layout;
    layout.params = { ...layout.params, engine: "sparrow" };
    return g;
};

/* ══════ A 排队：一个接一个，失败不拦后面 ══════ */
console.log("\n[A] 排队");
{
    const g = sparrowGraph();
    const id = layoutNodeOf(g).id;
    const keys = keysOf(g);
    const { svc, streams } = harness(g);
    const r = svc.enqueue(id, keys.slice(0, 3));
    await tick();
    const ui = svc.snapshot();
    ok("A1 三个桶入队、只起一个流", r.added === 3 && streams.length === 1, { r, n: streams.length });
    ok("A2 第一个排样中、后两个排队中", ui[runKeyOf(id, keys[0])]?.status === "running" && ui[runKeyOf(id, keys[1])]?.status === "queued" && ui[runKeyOf(id, keys[2])]?.status === "queued", ui);
    ok("A3 已在队里的桶不重复排", svc.enqueue(id, [keys[1]]).added === 0);
    const before = resultOf(g, keys[0]);
    streams[0].cb.onResult(goodOutcome(7));
    await tick();
    const res = resultOf(g, keys[0]);
    ok("A4 第一个落库（板数 / 送排行 / 指纹 / 账本）", res !== before && res.sheets === 7 && res.selectedRids.length > 0 && !!res.inputFingerprint && res.usageLedger?.v === 3, res && { sheets: res.sheets });
    ok("A5 第一个落库后运行态清空（空闲 = 无条目）", !svc.snapshot()[runKeyOf(id, keys[0])]);
    ok("A6 接着起第二个流", streams.length === 2);
    streams[1].cb.onError("后端炸了");
    await tick();
    const e = svc.snapshot()[runKeyOf(id, keys[1])];
    ok("A7 失败按桶记原因", e?.status === "error" && e.message === "后端炸了", e);
    ok("A8 失败不拦后面：起第三个流", streams.length === 3);
    ok("A9 失败不动旧结果", JSON.stringify(resultOf(g, keys[1])) === JSON.stringify(resultOf(FIX.KS1076, keys[1])));

    /* 桶没了 / 全缺几何 → 该桶失败说清原因，队列继续 */
    const noGeo = noGeoKeyOf(g);
    svc.enqueue(id, ["不存在的桶", noGeo, keys[3]]);
    streams[2].cb.onResult(goodOutcome(3));
    await tick();
    await tick();
    const gone = svc.snapshot()[runKeyOf(id, "不存在的桶")];
    ok("A10 桶没了 → 该桶失败说清原因", gone?.status === "error" && /没有零件了/.test(gone.message), gone);
    const ng = svc.snapshot()[runKeyOf(id, noGeo)];
    ok("A11 全缺几何 → 该桶失败说清原因", ng?.status === "error" && /缺几何/.test(ng.message), ng);
    ok("A12 跳过它们接着排下一个", streams.length === 4 && svc.snapshot()[runKeyOf(id, keys[3])]?.status === "running");
}

/* ══════ B 出队取消 / 出队那一刻取数 ══════ */
console.log("\n[B] 取消排队 / 出队取数");
{
    const g = sparrowGraph();
    const id = layoutNodeOf(g).id;
    const keys = keysOf(g);
    const { svc, streams } = harness(g);
    svc.enqueue(id, keys.slice(0, 3));
    await tick();
    ok("B1 取消排队成功", svc.cancel(id, keys[1], "discard").ok && !svc.snapshot()[runKeyOf(id, keys[1])]);
    /* 排队期间改参数（间隙）→ 出队时用新参数 */
    const layout = layoutNodeOf(g).params.business.layout;
    const oldReq = prepareRun(g.nodes, g.connections, id, keys[2]);
    layout.params = { ...layout.params, spacing: (Number(layout.params?.spacing) || 0) + 3 };
    const want = prepareRun(g.nodes, g.connections, id, keys[2]);
    streams[0].cb.onResult(goodOutcome(1));
    await tick();
    ok("B2 取消的桶不再跑（直接跳到第三个）", streams.length === 2);
    ok(
        "B3 出队那一刻取数：请求用改过的间隙",
        oldReq.ok && want.ok && streams[1].request.spacing === want.run.request.spacing && want.run.request.spacing !== oldReq.run.request.spacing,
        { got: streams[1].request.spacing, old: oldReq.ok && oldReq.run.request.spacing },
    );
}

/* ══════ C 停止 / 放弃 / 落库守卫 ══════ */
console.log("\n[C] 停止与放弃");
{
    const g = sparrowGraph();
    const id = layoutNodeOf(g).id;
    const keys = keysOf(g);
    const h = harness(g);
    h.svc.enqueue(id, [keys[0]]);
    await tick();
    const s = h.streams[0];
    s.cb.onRunId?.("b-1");
    ok("C1 拿到 runId 即记待接管", h.savedOf().length === 1 && h.savedOf()[0].runId === "b-1");
    const bestFrame = { sequence: 7, mode: "sheets", placements: [], sheets: 5, stripWidth: 0, stripHeight: 0, plates: [] } as never;
    s.cb.onCandidate?.(goodOutcome(5), bestFrame);
    h.svc.toggleFrozen(id, keys[0]);
    const fr = h.svc.snapshot()[runKeyOf(id, keys[0])];
    ok("C2 「最佳效果」只切显示、不落库", fr?.status === "running" && fr.frozen === true && resultOf(g, keys[0])?.sheets !== 5);
    /* ★ 2026-11-27 最优解画面交给界面：「最佳效果」显示本次的，不再退回上次落库的 */
    ok("C2b 运行态带本次最优解画面", fr?.status === "running" && (fr as { best?: { sequence?: number } }).best?.sequence === 7);
    const r = h.svc.cancel(id, keys[0], "keepBest");
    ok("C3 sparrow 停止 = 采纳当前最优可行解", r.ok && resultOf(g, keys[0])?.sheets === 5);
    ok("C4 停止通知后端 + 断流 + 删待接管 + 回空闲", h.stops.includes("b-1") && s.aborted && h.savedOf().length === 0 && !h.svc.snapshot()[runKeyOf(id, keys[0])]);

    /* 过程解不落库 */
    h.svc.enqueue(id, [keys[1]]);
    await tick();
    const before = JSON.stringify(resultOf(g, keys[1]));
    h.streams[1].cb.onResult(partialOutcome);
    await tick();
    const st = h.svc.snapshot()[runKeyOf(id, keys[1])];
    ok("C5 过程解不落库、旧结果不动、说清原因", JSON.stringify(resultOf(g, keys[1])) === before && st?.status === "error" && /只有过程解/.test(st.message), st);
    h.svc.clearNotice(id, keys[1]);
    ok("C6 「知道了」清掉失败原因", !h.svc.snapshot()[runKeyOf(id, keys[1])]);

    /* NestFab：只能放弃 */
    const layout = layoutNodeOf(g).params.business.layout;
    layout.params = { ...layout.params, engine: "nestfab" };
    h.svc.enqueue(id, [keys[2]]);
    await tick();
    const nf = h.streams[2];
    ok("C7 NestFab 运行态标了引擎", (h.svc.snapshot()[runKeyOf(id, keys[2])] as { engine?: string })?.engine === "nestfab" && nf.request.engine === "nestfab");
    nf.cb.onRunId?.("n-1");
    const refuse = h.svc.cancel(id, keys[2], "keepBest");
    ok("C8 NestFab「停止并保留」被拒并给原因", !refuse.ok && /一次性求解/.test((refuse as { reason: string }).reason) && !nf.aborted);
    const before2 = JSON.stringify(resultOf(g, keys[2]));
    ok("C9 NestFab 放弃：成功", h.svc.cancel(id, keys[2], "discard").ok);
    const n = h.svc.snapshot()[runKeyOf(id, keys[2])];
    ok("C10 放弃：杀后端 + 断流 + 结果作废 + 旧结果保留 + 提示", h.stops.includes("n-1") && nf.aborted && JSON.stringify(resultOf(g, keys[2])) === before2 && n?.status === "notice" && /已放弃/.test(n.message), n);
    nf.cb.onResult(goodOutcome(9));
    ok("C11 放弃后迟到的结果不落库", resultOf(g, keys[2])?.sheets !== 9);
}

/* ══════ D 刷新后接管 ══════ */
console.log("\n[D] 刷新后接管");
{
    /* 后端真实形状的 sparrow 结果（同 assert-layout-normalize ①）*/
    const sq = (x: number, y: number) => [[x, y], [x + 10, y], [x + 10, y + 10], [x, y + 10]];
    const raw = {
        engine: "sparrow-native", sheets: 2, density: 0.8, stripWidth: 4880, elapsedMs: 1234, unplaced: 0, utilization: 76.56,
        placements: [
            { key: "0-0", id: 0, name: "r1", rotation: 90, translation: [10, 20], sheetIndex: 0, points: sq(10, 20), areaMm2: 100 },
            { key: "0-1", id: 0, name: "r1", rotation: 0, translation: [40, 20], sheetIndex: 1, points: sq(40, 20), areaMm2: 100 },
        ],
    };
    const g0 = clone(FIX.KS1076);
    const id = layoutNodeOf(g0).id;
    const keys = keysOf(g0);
    const prep = prepareRun(g0.nodes, g0.connections, id, keys[0]);
    if (!prep.ok) throw new Error(prep.error);
    const pend = (bucketKey: string, runId: string): PendingRun => ({
        nodeId: id,
        bucketKey,
        runId,
        startedAt: 123,
        meta: { ...prep.run.meta, usageLedger: { v: 2, sheetSpec: null, rows: {} } },
        request: { ...prep.run.request, mode: "strip", binWidth: 1000, binLength: 1000, materialLengthMm: 2000, edgeSpacingMm: 0 },
        ridByIndex: ["r1"],
    });
    let saved: PendingRun[] = [pend(keys[0], "r-done"), pend(keys[1], "r-gone"), pend(keys[2], "r-run")];
    const store: PendingStore = { load: () => clone(saved), save: (l) => (saved = clone(l)) };
    let runPolls = 0;
    const status = async (runId: string): Promise<NestingRunStatus> => {
        if (runId === "r-done") return { state: "done", records: [{ kind: "result", result: raw }] };
        if (runId === "r-run") return ++runPolls < 3 ? { state: "running" } : { state: "done", records: [{ kind: "result", result: raw }] };
        return { state: "unknown" };
    };
    const g = clone(FIX.KS1076);
    const h = harness(g, { pending: store, status });
    h.svc.recover();
    const st0 = h.svc.snapshot();
    ok("D1 接管的桶显示排样中（标了接管、沿用原起点）", st0[runKeyOf(id, keys[2])]?.status === "running" && (st0[runKeyOf(id, keys[2])] as { recovered?: boolean }).recovered === true && (st0[runKeyOf(id, keys[2])] as { startedAt: number }).startedAt === 123);
    h.svc.enqueue(id, [keys[3]]);
    await tick();
    ok("D2 接管期间新排的桶排队等（不和后端抢席位）", h.streams.length === 0 && h.svc.snapshot()[runKeyOf(id, keys[3])]?.status === "queued");
    await tick();
    ok("D3 已排完 → 取回结果落库（走同一个解释口）", resultOf(g, keys[0])?.sheets === 2 && !h.svc.snapshot()[runKeyOf(id, keys[0])], resultOf(g, keys[0])?.sheets);
    const gone = h.svc.snapshot()[runKeyOf(id, keys[1])];
    ok("D4 后端没有了 → 明说被中断、请重排", gone?.status === "error" && /被中断/.test(gone.message) && /重排/.test(gone.message), gone);
    await wait(60);
    ok("D5 还在跑 → 轮询直到排完落库", runPolls >= 3 && resultOf(g, keys[2])?.sheets === 2 && !h.svc.snapshot()[runKeyOf(id, keys[2])], runPolls);
    ok("D6 接管全部收尾 → 待接管清空", saved.length === 0, saved.length);
    await tick();
    ok("D7 接管结束后队列接着跑", h.streams.length === 1 && h.svc.snapshot()[runKeyOf(id, keys[3])]?.status === "running");

    /* 接管中放弃 */
    saved = [pend(keys[0], "r-run2")];
    const h2 = harness(clone(FIX.KS1076), { pending: store, status: async () => ({ state: "running" }) });
    h2.svc.recover();
    ok("D8 接管中可放弃：停后端 + 提示 + 删记录", h2.svc.cancel(id, keys[0], "discard").ok && h2.stops.includes("r-run2") && h2.svc.snapshot()[runKeyOf(id, keys[0])]?.status === "notice" && saved.length === 0);
    h2.svc.dispose();
}

/* ══════ E 离开画布 / 删卡 ══════ */
console.log("\n[E] dispose / cancelNode");
{
    const g = sparrowGraph();
    const id = layoutNodeOf(g).id;
    const keys = keysOf(g);
    const h = harness(g);
    h.svc.enqueue(id, keys.slice(0, 2));
    await tick();
    h.streams[0].cb.onRunId?.("b-9");
    h.svc.dispose();
    ok("E1 离开画布：断前端流、不停后端、保留待接管（回来接管）", h.streams[0].aborted && h.stops.length === 0 && h.savedOf().length === 1 && Object.keys(h.svc.snapshot()).length === 0);

    const g2 = sparrowGraph();
    const h2 = harness(g2);
    h2.svc.enqueue(id, keys.slice(0, 2));
    await tick();
    h2.streams[0].cb.onRunId?.("b-10");
    h2.svc.cancelNode(id);
    await tick();
    ok("E2 删卡：停后端 + 断流 + 清队列 + 删待接管 + 不再起流", h2.stops.includes("b-10") && h2.streams[0].aborted && h2.savedOf().length === 0 && Object.keys(h2.svc.snapshot()).length === 0 && h2.streams.length === 1);
}

/* ══════ F 编排只在服务（源码级）══════ */
console.log("\n[F] 唯一编排");
{
    const root = new URL("../src/app/editor/", import.meta.url);
    const src = (p: string) => readFileSync(new URL(p, root), "utf8");
    const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const st = code(src("EditorStage.tsx"));
    ok("F1 EditorStage 不再编排排样", !/startRun|stopRun|persistOutcome|buildNestingRequest|fetchUsageLedger|patchNestingUi|nestRunTokenRef|runMetaRef|mergeOutcomeStats/.test(st));
    ok("F2 EditorStage 只接服务（订阅 + 接管 + 卸载）", /createLayoutService\(/.test(st) && /useSyncExternalStore\(layoutService\.subscribe, layoutService\.snapshot\)/.test(st) && /layoutService\.recover\(\)/.test(st) && /layoutService\.dispose\(\)/.test(st) && /layoutService\.cancelNode\(id\)/.test(st));
    ok("F3 runner.ts 已删", !existsSync(new URL("business/layout/runner.ts", root)));
    const sv = code(src("business/layout/service.ts"));
    ok("F4 落库只有 commit 一处写节点", (sv.match(/deps\.patchNodes\(/g) ?? []).length === 1 && (sv.match(/withLayoutResult\(/g) ?? []).length === 2);
    ok("F5 在线流与接管重放同一个解释口", /createRecordHandler\(/.test(code(src("business/layout/client.ts"))) && /createRecordHandler\(p\.request, p\.ridByIndex/.test(sv));
    const ln = src("business/nodes/layoutNode.tsx");
    ok("F6 卡片按桶读运行态 + 全部排 + 放弃本次 + 取消排队", /runKeyOf\(node\.id, bucketKey\)/.test(ln) && /全部排/.test(ln) && /放弃本次/.test(ln) && /取消排队/.test(ln));
}

console.log(`\n[排版服务] 通过 ${pass} 条，失败 ${fail} 条`);
if (fail) process.exit(1);
