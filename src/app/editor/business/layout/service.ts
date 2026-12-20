/**
 * layout/service.ts —— 排版服务（★ GB-16 P5：编排从 EditorStage 迁出；纯逻辑，不依赖 React）
 *
 * 用户场景（深审方案 §2.7）：
 *   ① 一张卡 4 个桶，点「全部排」走开 → 按桶**排队、一个接一个**（用户 D2；NestFab 本机只有一个席位）
 *   ② 回来看每个桶：排队中 / 排样中 / 失败及原因 / 放弃
 *   ③ NestFab 排到一半发现参数错了 → 「放弃本次」（结果作废，旧结果保留）
 *   ④ 刷新页面 → 用 runId 问后端：还在跑就接着等；排完了就把结果取回来落库；后端已没有 → 明说「被中断」
 *
 * 唯一性（每件事只有一处）：
 *   · prepareRun      组请求 + 指纹 + 送排行（读口：layoutModelOf + bucketParamsOf + buildNestingRequest）
 *   · layoutResultOf  结果字段白名单（落库写哪些字段只在这里）
 *   · commit          唯一落库入口（isPersistableOutcome 守卫）
 *   · 记录解释        client.createRecordHandler（在线流与刷新后重放同一条路径）
 *   · 运行态          本服务的 ui 表（键 = runKeyOf(卡, 桶)）；EditorStage 只订阅、转给卡片
 *
 * 依赖全部注入（读图 / 写节点 / 传输 / 待接管记录），测试用假传输即可跑全流程（scripts/assert-layout-service.ts）。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import { businessOf, withBusiness, type BusinessLayoutResult } from "../types";
import { layoutModelOf } from "../flow/queries";
import { bucketParamsOf, buildNestingRequest, skippedPartsText, type SkippedPart } from "./params";
import { nestFingerprintOf, type NestInputFingerprint } from "./freshness";
import { buildLedger, ledgerRequestOf, type BucketRow, type LedgerRow, type UsageLedger } from "./usageLedger";
import { mergeOutcomeStats } from "./mergeOutcome";
import { isPersistableOutcome, runKeyOf, type NestingOutcome, type NestingRequest, type NestingUiMap, type NestingUiState } from "./types";
import {
    createRecordHandler,
    fetchNestingRunStatus,
    fetchUsageLedger,
    startNesting,
    stopNestingRun,
    type NestingCallbacks,
    type NestingRun,
    type NestingRunStatus,
} from "./client";
import { readStore, writeStore } from "../../../platform/storage";

/* ══════════════ 一次排版的上下文 ══════════════ */

/** 一次排版落库要带的东西（排版那一刻定下，结果回来时照用 —— 不回读界面）*/
export type RunMeta = {
    category: string;
    name: string;
    desc: string;
    /** GB-16 P4 输入指纹（layout/freshness）*/
    inputFingerprint: NestInputFingerprint;
    engine: "sparrow" | "nestfab";
    /** 本次请求的板 / 门幅（不规则容器不记）*/
    nestSpec?: { mode: "sheets" | "strip"; widthMm: number; lengthMm: number };
    /** 实际送排的行（buildNestingRequest 的 ridByIndex 去重）—— 结果只属于这些行 */
    selectedRids: string[];
    /** 用量账本（反推利用率的唯一分子来源）；取失败存 { error } */
    usageLedger: UsageLedger;
};

export type PreparedRun = {
    request: NestingRequest;
    ridByIndex: string[];
    meta: Omit<RunMeta, "usageLedger">;
    /** 送去取用量账本的行 */
    sent: BucketRow[];
    sheetSpec?: { lengthMm: number; widthMm: number };
    /** 轮廓无法送排、这次没参与的零件（buildNestingRequest 给出；排完要告诉用户）*/
    skipped: SkippedPart[];
};

/**
 * 组一次排版（纯函数）：**按出队那一刻**的图读桶、参数、零件 —— 排队期间改了参数，跑的就是新参数。
 * 参数按桶（bucketParamsOf：与卡片参数区、画布同一个读口）；容器只给皮料桶。
 */
export function prepareRun(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
    bucketKey: string,
): { ok: true; run: PreparedRun } | { ok: false; error: string } {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return { ok: false, error: "排版卡已经不在了" };
    const group = layoutModelOf(nodes, connections, nodeId).groups.find((g) => g.key === bucketKey) ?? null;
    if (!group) return { ok: false, error: "这个桶现在没有零件了（行被删、改了类别 / 名称 / 规格，或被排除）" };
    const bp = bucketParamsOf(businessOf(node)?.layout, group);
    const built = buildNestingRequest({ params: bp.params, group, containers: bp.containers });
    if (!built.ok) return { ok: false, error: built.error };
    const req = built.request;
    const selectedRids = [...new Set(built.ridByIndex)];
    return {
        ok: true,
        run: {
            request: req,
            ridByIndex: built.ridByIndex,
            skipped: built.skipped,
            sent: ledgerRequestOf(group.rows, selectedRids),
            ...(req.mode === "sheets" && !req.containers?.length && req.binLength > 0 && req.binWidth > 0
                ? { sheetSpec: { lengthMm: req.binLength, widthMm: req.binWidth } }
                : {}),
            meta: {
                category: group.category,
                name: group.name,
                desc: group.desc,
                inputFingerprint: nestFingerprintOf({ params: bp.params, containers: bp.containers, signature: built.signature, sentRids: selectedRids }),
                engine: bp.params.engine,
                ...(req.containers?.length ? {} : { nestSpec: { mode: req.mode, widthMm: req.binWidth, lengthMm: req.binLength } }),
                selectedRids,
            },
        },
    };
}

/**
 * 结果字段白名单（**唯一**：写节点的字段很长，分散写必然某条路径少带一个 —— AGENTS §11 记过同类事故）。
 *   套数 / 板长只用结果自带的（producer 反写不回读界面）；selectedRids / 账本 / 指纹来自排版那一刻的 meta。
 */
export function layoutResultOf(meta: RunMeta, outcome: NestingOutcome, at: number): BusinessLayoutResult {
    return {
        category: meta.category,
        /* ★ 2026-12-19 这次用哪个引擎排的（画布渲染按它判要不要画孔，见 types.ts BusinessLayoutResult.engine 注释）*/
        engine: meta.engine,
        ...(meta.name ? { name: meta.name } : {}),
        ...(meta.desc ? { desc: meta.desc } : {}),
        sheets: outcome.sheets,
        sets: outcome.sets,
        stripWidth: outcome.stripWidth,
        mode: outcome.mode,
        ...(outcome.costproSheets !== undefined ? { costproSheets: outcome.costproSheets } : {}),
        ...(outcome.costproPlateL !== undefined ? { costproPlateL: outcome.costproPlateL } : {}),
        ...(outcome.costproPlateW !== undefined ? { costproPlateW: outcome.costproPlateW } : {}),
        ...(outcome.costproGap !== undefined ? { costproGap: outcome.costproGap } : {}),
        ...(outcome.costproStripLength !== undefined ? { costproStripLength: outcome.costproStripLength } : {}),
        ...(outcome.costproPlates ? { costproPlates: outcome.costproPlates } : {}),
        unplaced: outcome.unplaced,
        ...(outcome.nestSummary ? { nestSummary: outcome.nestSummary } : {}),
        ...(outcome.costproStripWidth !== undefined ? { costproStripWidth: outcome.costproStripWidth } : {}),
        /* 不规则容器：逐容器外接框 + 越界件数（要显示"裁不出来"的警告）*/
        ...(outcome.costproContainers ? { costproContainers: outcome.costproContainers } : {}),
        ...(outcome.costproSheetOffsets ? { costproSheetOffsets: outcome.costproSheetOffsets } : {}),
        ...(outcome.containerOverflow !== undefined ? { containerOverflow: outcome.containerOverflow } : {}),
        /* 数据层虚拟条带 mm 坐标（y 向上）；画布的世界坐标在 LayoutStage 里转 */
        placements: outcome.placements,
        elapsedMs: outcome.elapsedMs,
        at,
        inputFingerprint: meta.inputFingerprint,
        selectedRids: meta.selectedRids,
        ...(meta.nestSpec ? { nestSpec: meta.nestSpec } : {}),
        usageLedger: meta.usageLedger,
    };
}

/** 把一个桶的结果写进排版卡（只写这一个键；撤销粒度 = 1 次排样）*/
export function withLayoutResult(node: NodeModel, bucketKey: string, result: BusinessLayoutResult): NodeModel {
    const layout = businessOf(node)?.layout ?? {};
    return withBusiness(node, { layout: { ...layout, results: { ...(layout.results ?? {}), [bucketKey]: result } } });
}

/* ══════════════ 注入的依赖 ══════════════ */

export type NestingTransport = {
    stream(request: NestingRequest, ridByIndex: string[], callbacks: NestingCallbacks): NestingRun;
    stop(runId: string): void;
    status(runId: string): Promise<NestingRunStatus>;
    ledger(rows: readonly BucketRow[], opts: { sheetSpec?: { lengthMm: number; widthMm: number } }): Promise<{ rows: LedgerRow[]; sheetSpec: UsageLedger["sheetSpec"] }>;
};

/** 真后端（/api/nesting-stream · nesting-stop · nesting-run-status · /api/v2/engine/net-usage）*/
export const HTTP_NESTING_TRANSPORT: NestingTransport = {
    stream: startNesting,
    stop: stopNestingRun,
    status: fetchNestingRunStatus,
    ledger: fetchUsageLedger,
};

/** 已拿到 runId 的运行（刷新后靠它接管；结果落库 / 失败 / 放弃后删除）*/
export type PendingRun = {
    nodeId: string;
    bucketKey: string;
    runId: string;
    startedAt: number;
    meta: RunMeta;
    /** 重放后端记录要用（坐标口径 stripContextOf + 零件身份）*/
    request: NestingRequest;
    ridByIndex: string[];
};

export type PendingStore = { load(): PendingRun[]; save(list: PendingRun[]): void };

/** 浏览器本地（按画布）：刷新还在；换浏览器没有 —— 后端登记本来也只保留 30 分钟 */
export function browserPendingStore(canvasId: string): PendingStore {
    const key = `costpro.nesting.pending.${canvasId}`;
    return {
        load: () => {
            try {
                const v = JSON.parse(readStore(key) ?? "[]");
                return Array.isArray(v) ? (v as PendingRun[]) : [];
            } catch {
                return [];
            }
        },
        save: (list) => writeStore(key, JSON.stringify(list)),
    };
}

export type LayoutServiceDeps = {
    getNodes(): readonly NodeModel[];
    getConnections(): readonly ConnectionModel[];
    patchNodes(fn: (prev: NodeModel[]) => NodeModel[]): void;
    transport: NestingTransport;
    pending: PendingStore;
    /** 接管时问后端的间隔（默认 3 秒）*/
    pollMs?: number;
    now?: () => number;
};

export type CancelMode = "keepBest" | "discard";

export type LayoutService = ReturnType<typeof createLayoutService>;

/* ══════════════ 服务 ══════════════ */

/** 接管时连续查不到状态（网络 / 后端没起）最多重试几次 */
const STATUS_RETRIES = 5;

export function createLayoutService(deps: LayoutServiceDeps) {
    const now = deps.now ?? Date.now;
    const pollMs = deps.pollMs ?? 3000;

    let ui: Record<string, NestingUiState> = {};
    const listeners = new Set<() => void>();
    const setUi = (key: string, next: NestingUiState | null) => {
        const copy = { ...ui };
        if (next) copy[key] = next;
        else delete copy[key];
        ui = copy;
        for (const l of listeners) l();
    };
    const patchRunning = (key: string, patch: Partial<Extract<NestingUiState, { status: "running" }>>) => {
        const cur = ui[key];
        if (cur?.status === "running") setUi(key, { ...cur, ...patch });
    };
    const fail = (message: string): NestingUiState => ({ status: "error", message, at: now() });
    const notice = (message: string): NestingUiState => ({ status: "notice", message, at: now() });

    /* 待接管记录（内存一份，变了就写回 store）*/
    let pendingList: PendingRun[] = [];
    const savePending = () => deps.pending.save(pendingList);
    const addPending = (p: PendingRun) => {
        pendingList = [...pendingList.filter((x) => runKeyOf(x.nodeId, x.bucketKey) !== runKeyOf(p.nodeId, p.bucketKey)), p];
        savePending();
    };
    const dropPending = (key: string) => {
        const next = pendingList.filter((x) => runKeyOf(x.nodeId, x.bucketKey) !== key);
        if (next.length !== pendingList.length) {
            pendingList = next;
            savePending();
        }
    };

    /**
     * 唯一落库入口：完整才写（否则给原因、旧结果不动）；返回结束后的运行态（null = 空闲）。
     * skipped = 这次没送排的零件 → 保存成功也要留一条提示，写明是哪几个、为什么（刷新后接管拿不到这份名单，传空）。
     */
    const commit = (nodeId: string, bucketKey: string, meta: RunMeta, outcome: NestingOutcome, skipped: readonly SkippedPart[] = []): NestingUiState | null => {
        if (!isPersistableOutcome(outcome)) {
            return fail("这次排版只有过程解（缺逐板统计），已跳过保存；画面上仍是上一次保存的完整结果。请让它跑完或点「最佳效果」后再停止。");
        }
        const result = layoutResultOf(meta, outcome, now());
        deps.patchNodes((prev) => prev.map((n) => (n.id === nodeId ? withLayoutResult(n, bucketKey, result) : n)));
        if (!skipped.length) return null;
        return notice(`已排完；${skipped.length} 个零件轮廓无法送排，没参与本次排版：${skippedPartsText(skipped)}`);
    };

    /* ── 队列：全局一个接一个（D2）—— 刷新前开始、正在接管的也算占着 ── */
    type Item = { nodeId: string; bucketKey: string; key: string };
    let queue: Item[] = [];
    type Active = Item & {
        token: number;
        engine: "sparrow" | "nestfab";
        run: NestingRun | null;
        runId: string;
        best: NestingOutcome | null;
        meta: RunMeta | null;
        skipped: SkippedPart[];
    };
    let active: Active | null = null;
    let tokenSeq = 0;
    type Recovering = { pending: PendingRun; timer: ReturnType<typeof setTimeout> | null; misses: number; discarded: boolean };
    const recovering = new Map<string, Recovering>();

    const busy = (key: string) => active?.key === key || recovering.has(key) || queue.some((q) => q.key === key);

    const pump = () => {
        if (active || recovering.size) return;
        const item = queue.shift();
        if (item) void runItem(item);
    };
    const finishActive = (key: string, state: NestingUiState | null) => {
        dropPending(key);
        active = null;
        setUi(key, state);
        pump();
    };

    async function runItem(item: Item) {
        const prepared = prepareRun(deps.getNodes(), deps.getConnections(), item.nodeId, item.bucketKey);
        if (!prepared.ok) {
            setUi(item.key, fail(prepared.error));
            pump();
            return;
        }
        const { request, ridByIndex, sent, sheetSpec, skipped, meta: base } = prepared.run;
        const token = ++tokenSeq;
        const me: Active = { ...item, token, engine: base.engine, run: null, runId: "", best: null, meta: null, skipped };
        active = me;
        const isMine = () => active?.token === token;
        const startedAt = now();
        setUi(item.key, { status: "running", phase: "准备中", preview: null, startedAt, engine: base.engine });

        /* 先取用量账本再起流（取失败不阻断：账本记 { error }，变换卡显示真实原因）*/
        let usageLedger: UsageLedger;
        try {
            usageLedger = buildLedger(sent, await deps.transport.ledger(sent, sheetSpec ? { sheetSpec } : {}));
        } catch (e) {
            usageLedger = { v: 3, sheetSpec: null, rows: {}, error: e instanceof Error ? e.message : String(e) };
        }
        /* 等账本期间被取消 → 取消那边已收尾 */
        if (!isMine()) return;
        const meta: RunMeta = { ...base, usageLedger };
        me.meta = meta;
        me.run = deps.transport.stream(request, ridByIndex, {
            onRunId: (runId) => {
                if (!isMine()) return;
                me.runId = runId;
                addPending({ nodeId: item.nodeId, bucketKey: item.bucketKey, runId, startedAt, meta, request, ridByIndex });
            },
            onPhase: (phase) => isMine() && patchRunning(item.key, { phase }),
            onPreview: (preview) => isMine() && patchRunning(item.key, { preview }),
            onCandidate: (outcome, preview) => {
                if (!isMine()) return;
                me.best = outcome;
                /* ★ 2026-11-27 最优解画面交给界面（「最佳效果」显示本次的，不再退回上次落库的）*/
                if (preview) patchRunning(item.key, { best: preview });
            },
            onResult: (outcome) => {
                if (!isMine()) return;
                /* sparrow 最终帧不带逐板统计（只有 candidate 带）→ 用最优可行解补齐缺的字段，已有的不覆盖 */
                finishActive(item.key, commit(item.nodeId, item.bucketKey, meta, mergeOutcomeStats(outcome, me.best), skipped));
            },
            onError: (message) => {
                if (isMine()) finishActive(item.key, fail(message));
            },
        });
    }

    /* ── 刷新后接管 ── */
    const endRecover = (key: string, state: NestingUiState | null) => {
        const r = recovering.get(key);
        if (r?.timer) clearTimeout(r.timer);
        recovering.delete(key);
        dropPending(key);
        setUi(key, state);
        pump();
    };
    async function poll(key: string) {
        const r = recovering.get(key);
        if (!r) return;
        r.timer = null;
        const p = r.pending;
        let st: NestingRunStatus;
        try {
            st = await deps.transport.status(p.runId);
        } catch (e) {
            if (recovering.get(key) !== r) return;
            r.misses += 1;
            if (r.misses >= STATUS_RETRIES) {
                endRecover(key, fail(`查不到刷新前那次排样的状态（${e instanceof Error ? e.message : String(e)}），请重排`));
            } else r.timer = setTimeout(() => void poll(key), pollMs);
            return;
        }
        if (recovering.get(key) !== r) return;
        r.misses = 0;
        if (st.state === "running") {
            r.timer = setTimeout(() => void poll(key), pollMs);
            return;
        }
        if (st.state === "unknown") {
            endRecover(key, fail("上次排样被中断（后端已经没有这次运行，可能重启过或超过 30 分钟），旧结果还在，请重排"));
            return;
        }
        if (st.state === "error" || r.discarded) {
            endRecover(key, r.discarded ? notice("已放弃刷新前开始的那次排样，保留上一次的结果") : fail(`刷新前那次排样失败：${st.state === "error" ? st.message : ""}`));
            return;
        }
        /* done：后端登记的记录（最后一个可行解 + 最终结果）走在线流同一个解释口 */
        let best: NestingOutcome | null = null;
        let outcome: NestingOutcome | null = null;
        let error = "";
        const handle = createRecordHandler(p.request, p.ridByIndex, {
            onCandidate: (o) => (best = o),
            onResult: (o) => (outcome = o),
            onError: (m) => (error = m),
        });
        for (const rec of st.records) handle(rec);
        if (outcome) endRecover(key, commit(p.nodeId, p.bucketKey, p.meta, mergeOutcomeStats(outcome, best)));
        else endRecover(key, fail(`刷新前那次排样没有拿回结果：${error || "后端没有登记最终结果"}`));
    }

    return {
        /** 订阅运行态（EditorStage 用 useSyncExternalStore）*/
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        snapshot(): NestingUiMap {
            return ui;
        },

        /** 排队（单桶「开始排版」= 一个桶的队列；「全部排」= 多个）。已在排 / 排队的桶跳过 */
        enqueue(nodeId: string, bucketKeys: readonly string[]): { added: number; skipped: number } {
            let added = 0;
            for (const bucketKey of bucketKeys) {
                const key = runKeyOf(nodeId, bucketKey);
                if (busy(key)) continue;
                queue.push({ nodeId, bucketKey, key });
                setUi(key, { status: "queued", queuedAt: now() });
                added += 1;
            }
            pump();
            return { added, skipped: bucketKeys.length - added };
        },

        /**
         * 停止 / 放弃。
         *   · 排队中 → 出队
         *   · sparrow keepBest → 采纳截至当前的最优可行解（仍过落库守卫）、通知后端停
         *   · NestFab 只能 discard（官方一次性求解，停 = 没有结果）→ 杀进程、结果作废、旧结果保留
         *   · 刷新后接管的：discard 直接作废；sparrow keepBest → 让后端停、接着等它返回最优解
         */
        cancel(nodeId: string, bucketKey: string, mode: CancelMode): { ok: true } | { ok: false; reason: string } {
            const key = runKeyOf(nodeId, bucketKey);
            const qi = queue.findIndex((q) => q.key === key);
            if (qi >= 0) {
                queue = queue.filter((_, i) => i !== qi);
                setUi(key, null);
                return { ok: true };
            }
            const rec = recovering.get(key);
            if (rec) {
                const engine = rec.pending.meta.engine;
                if (mode === "keepBest" && engine === "nestfab") return { ok: false, reason: "NestFab 中途停止就没有结果，只能「放弃本次」" };
                deps.transport.stop(rec.pending.runId);
                if (mode === "discard") {
                    rec.discarded = true;
                    endRecover(key, notice("已放弃刷新前开始的那次排样，保留上一次的结果"));
                } else patchRunning(key, { phase: "停止中，等后端交回最优解" });
                return { ok: true };
            }
            const a = active;
            if (!a || a.key !== key) return { ok: false, reason: "这个桶没有在排" };
            if (mode === "keepBest" && a.engine === "nestfab") {
                return { ok: false, reason: "NestFab 是一次性求解，中途停止会丢掉本次结果；要么等它排完，要么「放弃本次」" };
            }
            if (a.runId) deps.transport.stop(a.runId);
            a.run?.abort();
            const state =
                mode === "discard"
                    ? notice("已放弃本次排样，保留上一次的结果")
                    : a.best && a.meta
                      ? commit(a.nodeId, a.bucketKey, a.meta, a.best, a.skipped)
                      : null;
            finishActive(key, state);
            return { ok: true };
        },

        /** 「最佳效果」⇄「实时」只切显示（不落库、不停求解）*/
        toggleFrozen(nodeId: string, bucketKey: string): void {
            const key = runKeyOf(nodeId, bucketKey);
            const cur = ui[key];
            if (cur?.status === "running") setUi(key, { ...cur, frozen: !cur.frozen });
        },

        /** 用户关掉一条提示 / 失败原因 */
        clearNotice(nodeId: string, bucketKey: string): void {
            const key = runKeyOf(nodeId, bucketKey);
            const cur = ui[key];
            if (cur?.status === "error" || cur?.status === "notice") setUi(key, null);
        },

        /** 刷新 / 重新进入画布后：把本画布还没收尾的运行接回来 */
        recover(): void {
            pendingList = deps.pending.load();
            for (const p of pendingList) {
                const key = runKeyOf(p.nodeId, p.bucketKey);
                if (recovering.has(key) || active?.key === key) continue;
                recovering.set(key, { pending: p, timer: null, misses: 0, discarded: false });
                setUi(key, { status: "running", phase: "接管刷新前的排样…", preview: null, startedAt: p.startedAt, engine: p.meta.engine, recovered: true });
                void poll(key);
            }
        },

        /** 卡被删：它的排队、在跑、接管全部作废（后端也停），不留待接管记录 */
        cancelNode(nodeId: string): void {
            queue = queue.filter((q) => {
                if (q.nodeId !== nodeId) return true;
                setUi(q.key, null);
                return false;
            });
            for (const [key, r] of [...recovering]) {
                if (r.pending.nodeId !== nodeId) continue;
                deps.transport.stop(r.pending.runId);
                endRecover(key, null);
            }
            const a = active;
            if (a && a.nodeId === nodeId) {
                if (a.runId) deps.transport.stop(a.runId);
                a.run?.abort();
                finishActive(a.key, null);
            }
        },

        /**
         * 离开画布 / 卸载：断开前端流、清空队列，但**不停后端、不删待接管记录** ——
         *   回到这张画布时 recover() 会把结果取回来（后端登记保留 30 分钟）。
         */
        dispose(): void {
            queue = [];
            active?.run?.abort();
            active = null;
            for (const r of recovering.values()) if (r.timer) clearTimeout(r.timer);
            recovering.clear();
            ui = {};
            for (const l of listeners) l();
        },
    };
}
