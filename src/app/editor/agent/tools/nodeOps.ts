/**
 * agent/tools/nodeOps.ts —— P2a 卡片内容工具（2026-12-16）
 *
 * 照标的 `canvas_operate_node`（L20076 / 执行 L43247）：模型不需要懂卡片内部数据结构，
 *   按"这张卡支持哪些操作"挑一个 operationId，填 input。
 * 本项目三类卡（P2a 表格 / 变换；P2b 排版）：
 *   · 核对表 / 用料表：read_rows / set_cell / append_row / delete_row(高风险，需确认)
 *   · 变换卡：list_ops / add_op / remove_op
 *   写入口全部是已有的唯一实现：
 *     表格 → business/table/rowEdits（产出交给 flow/commit.commitTableRows，与表格编辑器同一个提交口）
 *     变换 → transformOps.mergeTransformOpWithOutcome + transformParams.setTransformOps（同条件覆盖规则自动生效）
 *   不开放：变换后的行 / BOM / 排版结果（派生数据只读，设计 v3 B12/B19）；排版参数（P2b 先重构写入口）。
 *
 * 写操作返回里带 details.after（改完的摘要），模型不必再读一次。
 */
import type { AgentToolDef, AgentToolContext } from "./registry";
import { resolveNode } from "../locate";
import { roleOfCard, titleOfCard, summarizeCard } from "../snapshot";
import { CanvasNodeAmbiguityError, type AgentToolResult } from "../types";
import { CONFIRM_ARG, CONFIRM_TOKEN } from "./canvas";
import { requireRiskConfirm } from "../runtime/confirmation";
import { appendRow, deleteRowsByRid, isRowTable, readRows, setCellByRid } from "../../business/table/rowEdits";
import { transformOpsOf, setTransformOps } from "../../business/transform/transformParams";
import { mergeTransformOpWithOutcome, mergeNotice, normalizeOp, transformLabel } from "../../business/transform/transformOps";
import { diagnoseTransforms, type TransformOp } from "../../business/transform/transformModel";
import { table1Of } from "../../business/bom/table1";
import { sourcesAtPortOf } from "../../business/flow/queries";
import type { NodeModel } from "../../nodes/nodeModel";
import { layoutModelOf, rowsGroupsOf, sourcesOfNode } from "../../business/flow/queries";
import { bucketParamsOf, timePresetForKey, layoutTimeLimitSec } from "../../business/layout/params";
import { resultFreshnessOf } from "../../business/layout/freshness";
import { toggleExcluded, setBucketRows, invertBucketRows } from "../../business/layout/buckets";
import { withBucketExcluded, withBucketParams, withBucketParamsReset, withRowSelection, withPartOverride, withGeometryPick } from "../../business/layout/layoutWrites";
import { withBomScheme } from "../../business/bom/bomBusiness";
import { allContours, frameOfContour, framesOf, withFramePatch } from "../../business/contour/frames";
import { calibrationOf } from "../../business/contour/export/geometry";
import { contourPartInputOf } from "../../business/contour/row-binding";
import { businessOf, type BusinessLayoutParams, type BusinessLayoutRotation } from "../../business/types";

/** 每种卡支持的操作（给模型看的能力清单；格式照标的 operations[]）*/
export const NODE_OPERATIONS: Record<string, { id: string; title: string; kind: "query" | "mutation"; risk: "none" | "low" | "high"; input: string }[]> = {
    review: [
        { id: "read_rows", title: "读取行", kind: "query", risk: "none", input: "{offset?, limit?(≤200), columns?: 列名[], match?: 关键词}" },
        { id: "set_cell", title: "修改单元格", kind: "mutation", risk: "low", input: "{rid, column: 列名, value}" },
        { id: "append_row", title: "追加一行", kind: "mutation", risk: "low", input: "{values: {列名: 值}}" },
        { id: "delete_row", title: "删除行", kind: "mutation", risk: "high", input: "{rids: string[]}" },
    ],
    transform: [
        { id: "list_ops", title: "列出变换操作", kind: "query", risk: "none", input: "{}" },
        { id: "add_op", title: "添加变换操作", kind: "mutation", risk: "low", input: "{op: 见工具说明}" },
        { id: "remove_op", title: "删除第 N 条操作", kind: "mutation", risk: "low", input: "{index: 1 基}" },
    ],
};
NODE_OPERATIONS.sheet = NODE_OPERATIONS.review;
NODE_OPERATIONS.nesting = [
    { id: "list_buckets", title: "列出排版桶（参数 / 结果 / 是否过期）", kind: "query", risk: "none", input: "{}" },
    { id: "set_params", title: "改某个桶的排版参数", kind: "mutation", risk: "low", input: "{bucket: 桶键或类别名, params: {...}}" },
    { id: "reset_params", title: "恢复某个桶的默认参数", kind: "mutation", risk: "low", input: "{bucket}" },
    { id: "set_bucket_enabled", title: "排除 / 恢复一个桶", kind: "mutation", risk: "low", input: "{bucket, enabled: boolean}" },
    { id: "set_rows", title: "设置桶里参与排版的行", kind: "mutation", risk: "low", input: "{bucket, mode: all|none|invert|only, rids?}" },
    { id: "list_parts", title: "列出桶里的零件（朝向 / 几何冲突）", kind: "query", risk: "none", input: "{bucket}" },
    { id: "set_part_orientation", title: "设置单件旋转 / 镜像", kind: "mutation", risk: "low", input: "{bucket, part: 零件 key, rotations?: free|quarter|half|none|follow, mirror?: boolean}" },
    { id: "pick_geometry", title: "几何冲突时选用哪一份", kind: "mutation", risk: "low", input: "{bucket, part: 零件 key, option: 候选 id}" },
];
NODE_OPERATIONS.bom = [
    { id: "set_scheme", title: "切换核算方案", kind: "mutation", risk: "low", input: "{scheme: A(精细工时)|B(快速估算)}" },
];
NODE_OPERATIONS.contour = [
    { id: "list_contours", title: "列出轮廓（绑定行 / 所在图 / 校准）", kind: "query", risk: "none", input: "{}" },
    { id: "calibrate", title: "按某条轮廓长边校准本图比例", kind: "mutation", risk: "low", input: "{contourId, longMm}" },
    { id: "clear_calibration", title: "清除本图校准", kind: "mutation", risk: "low", input: "{contourId 或 frameId}" },
];

/** 一张卡支持的操作（快照 / 详情里给模型看）*/
export function operationsOf(n: NodeModel) {
    return NODE_OPERATIONS[roleOfCard(n)] ?? [];
}

const after = (ctx: AgentToolContext, id: string) => {
    const n = ctx.getNodes().find((x) => x.id === id);
    return n ? { nodeId: n.id, title: titleOfCard(n), role: roleOfCard(n), summary: summarizeCard(n) } : null;
};

/** 写入（函数式、按 id，读最新值 —— 设计 v3 B16）*/
type Writer = (fn: (prev: NodeModel[]) => NodeModel[]) => void;
const needWriter = (ctx: AgentToolContext): Writer => {
    const w = ctx.patchNodes;
    if (!w) throw new Error("画布还没有准备好（编辑器未就绪），请稍后重试。");
    return w;
};

/* ══════ 表格 ══════ */
function runTableOp(n: NodeModel, op: string, input: Record<string, unknown>, ctx: AgentToolContext, rawArgs: Record<string, unknown>): AgentToolResult {
    if (op === "read_rows") {
        const r = readRows(n, input);
        return { ok: true, message: `「${titleOfCard(n)}」共 ${r.total} 行，返回第 ${r.offset + 1}–${r.offset + r.rows.length} 行。`, nodeIds: [n.id], details: r };
    }
    if (!ctx.canEdit) return { ok: false, message: "当前画布为只读，不能修改。" };
    const write = needWriter(ctx);
    const apply = (fn: (nodes: readonly NodeModel[]) => ReturnType<typeof setCellByRid>): AgentToolResult => {
        /* 先在当前值上算一次拿结果，再函数式写入（写入时在最新值上重算，保证不覆盖别人的改动）*/
        const probe = fn(ctx.getNodes());
        if (!probe.ok) return { ok: false, message: probe.message, details: { code: probe.code } };
        write((prev) => {
            const r = fn(prev);
            return r.ok ? r.nodes : prev;
        });
        return { ok: true, message: probe.message, nodeIds: [n.id], details: { rids: probe.rids, after: after(ctx, n.id) } };
    };
    if (op === "set_cell") return apply((nodes) => setCellByRid(nodes, n.id, String(input.rid ?? ""), input.column, input.value));
    if (op === "append_row") return apply((nodes) => appendRow(nodes, n.id, input.values));
    if (op === "delete_row") {
        const rids = Array.isArray(input.rids) ? input.rids.map(String) : input.rid ? [String(input.rid)] : [];
        if (!rids.length) return { ok: false, message: "rids 不能为空。" };
        const present = readRows(n, { limit: 200 }).rows.filter((r) => rids.includes(r.rid));
        const label = present.map((r) => `第${r.index}行`).join("、") || rids.join("、");
        requireRiskConfirm(
            rawArgs,
            "确认删除「" + titleOfCard(n) + "」的 " + String(rids.length) + " 行 — " + label + "（源头图纸里的同一行也会删除）",
        );
        return apply((nodes) => deleteRowsByRid(nodes, n.id, rids));
    }
    return { ok: false, message: `核对表 / 用料表没有操作 ${op}。可用：read_rows / set_cell / append_row / delete_row` };
}

/* ══════ 变换卡 ══════ */
const OP_TYPES = ["deleteSpec", "multiplySpec", "filterPart", "adjustSize", "setPrice", "setUtil"] as const;

/** 当前上游行（与变换卡 / producer 同一读法：数据口）*/
function upstreamRowsOf(ctx: AgentToolContext, id: string): string[][] {
    /* 连线形状照 BomNode / transformNode 的构造（sourcesAtPortOf 要求 fromPort/toPort/kind 齐全）*/
    const conns = ctx.getConnections().map((c, i) => ({
        id: c.id || `c-${i}`,
        from: c.from,
        to: c.to,
        fromPort: "",
        toPort: c.toPort ?? "",
        kind: (c.kind === "ref" ? "ref" : "flow") as "ref" | "flow",
    }));
    return sourcesAtPortOf(ctx.getNodes(), conns, id, "rows")
        .filter((s) => s.sourceKind === "rows")
        .map((s) => ((s.payload as { c?: string[] }).c ?? []).slice());
}

function listOps(n: NodeModel, ctx: AgentToolContext) {
    const ops = transformOpsOf(n);
    const rows = upstreamRowsOf(ctx, n.id);
    const diag = rows.length ? diagnoseTransforms(table1Of(rows.map((c, i) => ({ rid: String(i), c }))), ops).reports : null;
    return ops.map((op, i) => ({
        index: i + 1,
        label: transformLabel(op),
        op,
        ...(diag ? { effective: diag[i]?.effective ?? true, ...(diag[i]?.warning ? { warning: diag[i].warning } : {}) } : {}),
    }));
}

function runTransformOp(n: NodeModel, op: string, input: Record<string, unknown>, ctx: AgentToolContext): AgentToolResult {
    if (op === "list_ops") {
        const list = listOps(n, ctx);
        return { ok: true, message: `「${titleOfCard(n)}」有 ${list.length} 条操作（按执行顺序）。`, nodeIds: [n.id], details: { ops: list } };
    }
    if (!ctx.canEdit) return { ok: false, message: "当前画布为只读，不能修改。" };
    const write = needWriter(ctx);
    if (op === "add_op") {
        const raw = (input.op ?? input) as Record<string, unknown>;
        if (!OP_TYPES.includes(String(raw.type) as (typeof OP_TYPES)[number])) {
            return { ok: false, message: `op.type 必须是：${OP_TYPES.join(" / ")}` };
        }
        const norm = normalizeOp(raw as unknown as TransformOp);
        if (!norm) return { ok: false, message: "操作参数不完整（例如没选规格、价格不是数字、利用率 ≤ 0）。" };
        const probe = mergeTransformOpWithOutcome(transformOpsOf(n), norm);
        if (probe.kind === "added" || probe.kind === "replaced") {
            write((prev) => prev.map((x) => (x.id === n.id ? setTransformOps(x, mergeTransformOpWithOutcome(transformOpsOf(x), norm).list) : x)));
        }
        const fresh = ctx.getNodes().find((x) => x.id === n.id) ?? n;
        const note = mergeNotice(probe.kind, probe.index, norm);
        const ok = probe.kind === "added" || probe.kind === "replaced";
        return {
            ok,
            message: ok ? note || `已添加「${transformLabel(norm)}」` : note || "没有变化",
            nodeIds: [n.id],
            details: { kind: probe.kind, after: after(ctx, n.id), ops: listOps(fresh, ctx) },
        };
    }
    if (op === "remove_op") {
        const list = transformOpsOf(n);
        const idx = Math.floor(Number(input.index)) - 1;
        if (!(idx >= 0 && idx < list.length)) return { ok: false, message: `index 超出范围（1–${list.length}）。` };
        const label = transformLabel(list[idx]);
        write((prev) =>
            prev.map((x) => {
                if (x.id !== n.id) return x;
                const cur = transformOpsOf(x);
                /* 以内容匹配找回那一条（期间列表可能被用户改过），找不到就不动 */
                const at = cur.findIndex((o, i) => i === idx && JSON.stringify(o) === JSON.stringify(list[idx]));
                if (at < 0) return x;
                return setTransformOps(x, cur.filter((_o, i) => i !== at));
            }),
        );
        return { ok: true, message: `已删除第 ${idx + 1} 条「${label}」（后面的序号前移）`, nodeIds: [n.id], details: { after: after(ctx, n.id) } };
    }
    return { ok: false, message: `变换卡没有操作 ${op}。可用：list_ops / add_op / remove_op` };
}


/* ══════ 排版卡（P2b）══════
 * 读法与排版卡同一口：layoutModelOf（分桶）+ bucketParamsOf（有效参数）+ resultFreshnessOf（是否过期）。
 * 写法只走 layoutWrites（规则与卡片同一份：改范围删结果、改参数靠指纹标过期）。
 * 不开放：开始排版 / 停止（P3）、单件朝向 / 几何选择 / 容器导入（需要看画面判断，留给卡片）。
 */

/** 允许 Agent 改的参数与取值约束（与卡片控件同口径：数字 clamp，枚举只收合法值）*/
const PARAM_RULES: { [K in keyof BusinessLayoutParams]?: (v: unknown) => BusinessLayoutParams[K] | undefined } = {
    engine: (v) => (v === "sparrow" || v === "nestfab" ? v : undefined),
    containerKind: (v) => (v === "sheet" || v === "strip" || v === "outline" ? v : undefined),
    rotations: (v) => (v === "free" || v === "quarter" || v === "half" || v === "none" ? v : undefined),
    binWidth: (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.max(1, Number(v)) : undefined),
    binLength: (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.max(1, Number(v)) : undefined),
    spacing: (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined),
    margin: (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined),
    sets: (v) => (Number.isFinite(Number(v)) && Number(v) >= 1 ? Math.floor(Number(v)) : undefined),
};
const TIME_KEYS = ["fast", "standard", "deep"] as const;

function layoutConns(ctx: AgentToolContext) {
    return ctx.getConnections().map((c, i) => ({
        id: c.id || `c-${i}`,
        from: c.from,
        to: c.to,
        fromPort: "",
        toPort: c.toPort ?? "",
        kind: (c.kind === "ref" ? "ref" : "flow") as "ref" | "flow",
    }));
}

function bucketsOf(n: NodeModel, ctx: AgentToolContext) {
    const model = layoutModelOf(ctx.getNodes(), layoutConns(ctx), n.id);
    const data = businessOf(n)?.layout;
    const active = model.groups.map((g) => {
        const bp = bucketParamsOf(data, g);
        const r = data?.results?.[g.key];
        const f = r ? resultFreshnessOf(r, { params: bp.params, containers: bp.containers, group: g }) : null;
        return {
            key: g.key,
            category: g.category,
            name: g.name,
            desc: g.desc,
            enabled: true,
            parts: g.parts.length,
            totalQty: g.totalQty,
            missingGeometry: g.missingGeo,
            params: {
                engine: bp.params.engine,
                containerKind: bp.params.containerKind,
                binWidth: bp.params.binWidth,
                binLength: bp.params.binLength,
                rotations: bp.params.rotations,
                spacing: bp.params.spacing,
                margin: bp.params.margin,
                sets: bp.params.sets,
                timePreset: timePresetForKey(bp.params),
                timeLimitSec: layoutTimeLimitSec(bp.params),
            },
            paramSources: bp.sources,
            ...(bp.specMismatch ? { specMismatch: bp.specMismatch } : {}),
            result: r
                ? { sheets: r.sheets, at: new Date(r.at).toISOString(), unplaced: r.unplaced ?? 0, freshness: f?.state ?? "fresh", ...(f && f.state === "stale" ? { staleReasons: f.reasons } : {}) }
                : null,
        };
    });
    const excluded = model.excludedGroups.map((g) => ({ key: g.key, category: g.category, name: g.name, desc: g.desc, enabled: false, parts: g.parts.length }));
    return { model, list: [...active, ...excluded] };
}

/** 按桶键或类别名定位桶；多个同类别桶 → 歧义（让用户选）*/
function pickBucket(n: NodeModel, ctx: AgentToolContext, want: unknown) {
    const { model, list } = bucketsOf(n, ctx);
    const w = String(want ?? "").trim();
    if (!w) throw new Error(`请指定 bucket（桶键或类别名）。可选：${list.map((b) => b.key).join("、") || "（没有桶）"}`);
    const exact = list.filter((b) => b.key === w);
    const pool = exact.length ? exact : list.filter((b) => b.category === w || `${b.category}/${b.name}` === w || b.name === w);
    if (pool.length === 1) {
        const g = [...model.groups, ...model.excludedGroups].find((x) => x.key === pool[0].key)!;
        const picker = model.pickerGroups.find((x) => x.key === g.key) ?? g;
        return { bucket: pool[0], group: g, allRids: picker.parts.map((p) => p.rid) };
    }
    if (!pool.length) throw new Error(`没有这个桶：${w}。可选：${list.map((b) => b.key).join("、")}`);
    throw new CanvasNodeAmbiguityError(
        pool.map((b) => ({ nodeId: b.key, title: `${b.category}${b.name ? " / " + b.name : ""}${b.desc ? " / " + b.desc : ""}`, kind: "nesting", summary: `${b.parts} 件` })),
        "__bucket",
    );
}

function runLayoutOp(n: NodeModel, op: string, input: Record<string, unknown>, ctx: AgentToolContext, rawArgs: Record<string, unknown>): AgentToolResult {
    if (op === "list_buckets") {
        const { list } = bucketsOf(n, ctx);
        return { ok: true, message: `「${titleOfCard(n)}」有 ${list.length} 个桶。`, nodeIds: [n.id], details: { buckets: list } };
    }
    if (!ctx.canEdit) return { ok: false, message: "当前画布为只读，不能修改。" };
    const write = needWriter(ctx);
    /* 歧义确认回放时，候选写在 __bucket */
    const { bucket, group, allRids } = pickBucket(n, ctx, rawArgs.__bucket ?? input.bucket);
    const key = bucket.key;
    const done = (message: string): AgentToolResult => ({
        ok: true,
        message,
        nodeIds: [n.id],
        details: { bucket: bucketsOf(ctx.getNodes().find((x) => x.id === n.id) ?? n, ctx).list.find((b) => b.key === key) ?? null },
    });

    if (op === "set_params") {
        if (!bucket.enabled) return { ok: false, message: `桶「${key}」已被排除，先恢复它再改参数。` };
        const raw = (input.params ?? {}) as Record<string, unknown>;
        const patch: Partial<BusinessLayoutParams> = {};
        const bad: string[] = [];
        for (const [k, v] of Object.entries(raw)) {
            if (k === "timePreset") continue;
            const rule = PARAM_RULES[k as keyof BusinessLayoutParams];
            if (!rule) { bad.push(k); continue; }
            const val = rule(v);
            if (val === undefined) bad.push(`${k}=${JSON.stringify(v)}`);
            else (patch as Record<string, unknown>)[k] = val;
        }
        if (raw.timePreset !== undefined) {
            if (!TIME_KEYS.includes(raw.timePreset as (typeof TIME_KEYS)[number])) bad.push(`timePreset=${JSON.stringify(raw.timePreset)}`);
            else {
                /* 时档按当前（或本次要改成的）引擎记 —— 与卡片「两种引擎各自一套时档」同口径 */
                const cur = bucketParamsOf(businessOf(n)?.layout, group).params;
                const engine = (patch.engine ?? cur.engine) === "nestfab" ? "nestfab" : "sparrow";
                patch.timePresetByEngine = { ...cur.timePresetByEngine, [engine]: raw.timePreset as "fast" | "standard" | "deep" };
            }
        }
        if (bad.length) {
            return { ok: false, message: `这些参数不认识或取值不合法：${bad.join("、")}。可改：engine(sparrow|nestfab)、containerKind(sheet|strip|outline)、binWidth、binLength、rotations(free|quarter|half|none)、spacing、margin、sets、timePreset(fast|standard|deep)` };
        }
        if (!Object.keys(patch).length) return { ok: false, message: "params 是空的。" };
        write((prev) => prev.map((x) => (x.id === n.id ? withBucketParams(x, key, patch) : x)));
        const hadResult = !!bucket.result;
        return done(`已修改桶「${key}」的参数：${Object.keys(patch).join("、")}${hadResult ? "。原有排版结果已过期，需要重新排版（不会再反写利用率）" : ""}`);
    }
    if (op === "reset_params") {
        write((prev) => prev.map((x) => (x.id === n.id ? withBucketParamsReset(x, key) : x)));
        return done(`已恢复桶「${key}」的默认参数`);
    }
    if (op === "set_bucket_enabled") {
        const enabled = input.enabled !== false;
        if (enabled === bucket.enabled) return { ok: false, message: `桶「${key}」本来就${enabled ? "参与" : "已排除"}` };
        write((prev) =>
            prev.map((x) => (x.id === n.id ? withBucketExcluded(x, key, toggleExcluded(businessOf(x)?.layout?.excludedBuckets, key)) : x)),
        );
        return done(enabled ? `已恢复桶「${key}」（需要重新排版）` : `已排除桶「${key}」，它的排版结果一并删除，不再反写利用率`);
    }
    if (op === "set_rows") {
        if (!bucket.enabled) return { ok: false, message: `桶「${key}」已被排除，先恢复它。` };
        const mode = String(input.mode ?? "");
        const rids = Array.isArray(input.rids) ? input.rids.map(String) : [];
        const unknown = rids.filter((r) => !allRids.includes(r));
        if (unknown.length) return { ok: false, message: `这些 rid 不在桶「${key}」里：${unknown.join("、")}` };
        const sel = (x: NodeModel) => businessOf(x)?.layout?.rowSelection;
        const next = (x: NodeModel) =>
            mode === "all" ? setBucketRows(sel(x), key, allRids)
            : mode === "none" ? setBucketRows(sel(x), key, [])
            : mode === "invert" ? invertBucketRows(sel(x), key, allRids)
            : mode === "only" ? setBucketRows(sel(x), key, rids)
            : null;
        if (!next(n)) return { ok: false, message: "mode 必须是 all / none / invert / only（only 要给 rids）" };
        if (mode === "only" && !rids.length) return { ok: false, message: "mode=only 时 rids 不能为空" };
        write((prev) => prev.map((x) => (x.id === n.id ? withRowSelection(x, key, next(x)!) : x)));
        return done(`已更新桶「${key}」参与排版的行（${mode}）；该桶原有排版结果已删除，需要重新排版`);
    }
    return { ok: false, message: `排版卡没有操作 ${op}。可用：list_buckets / set_params / reset_params / set_bucket_enabled / set_rows` };
}


/* ══════ 排版卡：单件朝向 / 几何选择（2026-12-16）══════
 * 写法同卡片：layoutWrites.withPartOverride（不删结果，靠指纹标过期）/ withGeometryPick（删该桶结果）。
 */
const ROTATION_VALUES = ["free", "quarter", "half", "none"] as const;

function partsOfBucket(n: NodeModel, ctx: AgentToolContext, want: unknown, rawArgs: Record<string, unknown>) {
    const { group } = pickBucket(n, ctx, rawArgs.__bucket ?? want);
    const model = layoutModelOf(ctx.getNodes(), layoutConns(ctx), n.id);
    /* 列表用"行未裁"的那份（与卡片零件列表同口径：取消勾选的零件也列出来）*/
    const picker = model.pickerGroups.find((g) => g.key === group.key) ?? group;
    return { group, parts: picker.parts };
}

function runLayoutPartOp(n: NodeModel, op: string, input: Record<string, unknown>, ctx: AgentToolContext, rawArgs: Record<string, unknown>): AgentToolResult | null {
    if (op !== "list_parts" && op !== "set_part_orientation" && op !== "pick_geometry") return null;
    const { group, parts } = partsOfBucket(n, ctx, input.bucket, rawArgs);
    if (op === "list_parts") {
        const list = parts.map((p) => ({
            part: p.orientation.key,
            rid: p.rid,
            name: p.name,
            size: p.size,
            qty: p.qty,
            hasGeometry: !!p.points,
            ...(p.missingReason ? { missingReason: p.missingReason } : {}),
            orientation: { rotations: p.orientation.rotations ?? "follow", mirror: !!p.orientation.mirror },
            ...(p.conflict ? { conflict: { options: p.conflict.options, picked: p.conflict.picked ?? null } } : {}),
        }));
        /* 拆分行共用一个零件 key → 去重显示 */
        const seen = new Set<string>();
        const uniq = list.filter((x) => (seen.has(x.part) ? false : (seen.add(x.part), true)));
        return { ok: true, message: `桶「${group.key}」有 ${uniq.length} 个零件。`, nodeIds: [n.id], details: { bucket: group.key, parts: uniq } };
    }
    if (!ctx.canEdit) return { ok: false, message: "当前画布为只读，不能修改。" };
    const write = needWriter(ctx);
    const key = String(input.part ?? "");
    const hit = parts.find((p) => p.orientation.key === key || p.rid === key);
    if (!hit) return { ok: false, message: `桶「${group.key}」里没有零件 ${key || "（未给 part）"}。先用 list_parts 查 part。` };
    const partKey = hit.orientation.key;
    if (op === "set_part_orientation") {
        const patch: { rotations?: BusinessLayoutRotation; mirror?: boolean } = {};
        if (input.rotations !== undefined) {
            const r = String(input.rotations);
            if (r === "follow" || r === "") patch.rotations = undefined;
            else if ((ROTATION_VALUES as readonly string[]).includes(r)) patch.rotations = r as BusinessLayoutRotation;
            else return { ok: false, message: `rotations 只能是 free / quarter / half / none / follow（跟卡片），收到 ${JSON.stringify(input.rotations)}` };
        }
        if (input.mirror !== undefined) patch.mirror = input.mirror === true;
        if (!("rotations" in patch) && !("mirror" in patch)) return { ok: false, message: "要给 rotations 或 mirror。" };
        /* withPartOverride 合并后：rotations=undefined 表示跟卡片、mirror=false 表示不镜像 → 都删键 */
        write((prev) => prev.map((x) => (x.id === n.id ? withPartOverride(x, partKey, patch) : x)));
        return { ok: true, message: `已设置「${hit.name}」的朝向${bucketHadResult(n, group.key) ? "，该桶原结果已过期，需要重新排版" : ""}`, nodeIds: [n.id] };
    }
    /* pick_geometry */
    if (!hit.conflict) return { ok: false, message: `「${hit.name}」没有几何冲突，不需要选。` };
    const option = String(input.option ?? "");
    if (!hit.conflict.options.some((o) => o.id === option)) {
        return { ok: false, message: `option 只能是：${hit.conflict.options.map((o) => `${o.id}（${o.label}）`).join("、")}` };
    }
    write((prev) => prev.map((x) => (x.id === n.id ? withGeometryPick(x, group.key, hit.conflict!.key, option) : x)));
    return { ok: true, message: `已为「${hit.name}」选用 ${hit.conflict.options.find((o) => o.id === option)!.label}；该桶原排版结果已删除，需要重新排版`, nodeIds: [n.id] };
}
const bucketHadResult = (n: NodeModel, key: string) => !!businessOf(n)?.layout?.results?.[key];

/* ══════ BOM 卡：切换方案 ══════ */
function runBomOp(n: NodeModel, op: string, input: Record<string, unknown>, ctx: AgentToolContext): AgentToolResult {
    if (op !== "set_scheme") return { ok: false, message: `BOM 卡没有操作 ${op}。可用：set_scheme（开始核算用 canvas_run_costing）` };
    if (!ctx.canEdit) return { ok: false, message: "当前画布为只读，不能修改。" };
    const scheme = input.scheme === "A" || input.scheme === "B" ? input.scheme : null;
    if (!scheme) return { ok: false, message: "scheme 只能是 A（精细工时）或 B（快速估算）" };
    const bom = businessOf(n)?.bom;
    if ((bom?.scheme === "A" ? "A" : "B") === scheme) return { ok: false, message: `已经是方案 ${scheme}` };
    needWriter(ctx)((prev) => prev.map((x) => (x.id === n.id ? withBomScheme(x, scheme, businessOf(x)?.bom) : x)));
    return { ok: true, message: `已切到方案 ${scheme === "A" ? "A 精细工时" : "B 快速估算"}${bom?.at ? "。现有结果是旧方案算的，需要重新核算" : ""}`, nodeIds: [n.id] };
}

/* ══════ 轮廓卡：列出 / 校准 ══════
 * 写法同卡片 calibrateFrame / clearCalibration：calibrationOf → withFramePatch(frame.calibration)。
 * 逐条编辑几何不开放（要看画面）。
 */
function runContourOp(n: NodeModel, op: string, input: Record<string, unknown>, ctx: AgentToolContext): AgentToolResult {
    const frames = framesOf(businessOf(n)?.contour);
    if (op === "list_contours") {
        /* 名称跟卡片一样读绑定行的当前名称（contourPartInputOf；未绑定 = 卡上自己存的名）*/
        const conns = layoutConns(ctx);
        const rows = rowsGroupsOf(ctx.getNodes(), sourcesOfNode(ctx.getNodes(), conns, n.id)).flatMap((g) => g.rows);
        const list = frames.flatMap((f, fi) =>
            ((f.contours ?? []) as ReturnType<typeof allContours>).map((c, i) => {
                const name = contourPartInputOf(c, rows, null).label || `轮廓 ${i + 1}`;
                return {
                    contourId: c.id,
                    frameId: f.id,
                    frame: fi + 1,
                    name,
                    boundRow: c.partRowId ?? null,
                    visible: c.visible !== false,
                    locked: !!c.locked,
                };
            }),
        );
        const cal = frames.map((f, i) => ({ frame: i + 1, frameId: f.id, calibration: f.calibration ? { longMm: f.calibration.longMm, contourId: f.calibration.contourId } : null }));
        return { ok: true, message: `「${titleOfCard(n)}」有 ${frames.length} 张图、${list.length} 条轮廓。`, nodeIds: [n.id], details: { frames: cal, contours: list.slice(0, 200) } };
    }
    if (op !== "calibrate" && op !== "clear_calibration") {
        return { ok: false, message: `轮廓卡没有操作 ${op}。可用：list_contours / calibrate / clear_calibration（重新提取用 canvas_extract_contours）` };
    }
    if (!ctx.canEdit) return { ok: false, message: "当前画布为只读，不能修改。" };
    const write = needWriter(ctx);
    if (op === "clear_calibration") {
        const frame = frames.find((f) => f.id === input.frameId) ?? frameOfContour(frames, String(input.contourId ?? ""));
        if (!frame) return { ok: false, message: "找不到这张图：给 frameId 或这张图上任一条轮廓的 contourId。" };
        if (!frame.calibration) return { ok: false, message: "这张图本来就没有校准。" };
        write((prev) => prev.map((x) => (x.id === n.id ? withFramePatch(x, frame.id, { calibration: null }) : x)));
        return { ok: true, message: "已清除本图校准，改回按行尺寸长边定比例", nodeIds: [n.id] };
    }
    const contour = allContours(frames).find((c) => c.id === input.contourId);
    if (!contour) return { ok: false, message: "找不到这条轮廓：先用 list_contours 查 contourId。" };
    const longMm = Number(input.longMm);
    const mmPerPx = calibrationOf(contour, longMm);
    if (!mmPerPx) return { ok: false, message: "校准失败：longMm 要是这条轮廓长边的实际 mm（> 0）。" };
    const frame = frameOfContour(frames, contour.id)!;
    write((prev) => prev.map((x) => (x.id === n.id ? withFramePatch(x, frame.id, { calibration: { mmPerPx, contourId: contour.id, longMm } }) : x)));
    return { ok: true, message: `已按这条轮廓长边 ${longMm} mm 校准本图（本图轮廓尺寸都按这个比例算，行尺寸只做核对）`, nodeIds: [n.id] };
}

export const NODE_OP_TOOLS: readonly AgentToolDef[] = [
    {
        name: "canvas_operate_node",
        title: "操作卡片内容",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_operate_node",
            description: [
                "按卡片能力读取或修改卡片内容。先定位卡片（nodeId 优先），再选 operationId。",
                "核对表 / 用料表：read_rows {offset,limit,columns,match} → 返回每行 rid；set_cell {rid, column(中文列名), value}；append_row {values:{列名:值}}；delete_row {rids}（会同时删除源头图纸里的这一行，执行前请用户确认）。修改行必须用 rid，不要用行号。",
                "列名：类别、名称、子部件名称、尺寸、数量、包板、等份、备注、利用率、单价、拆分、工艺。",
                "变换卡：list_ops（含是否生效）；add_op {op}；remove_op {index(1 基)}。op 形如：",
                '{"type":"deleteSpec","spec":"中单"} / {"type":"multiplySpec","spec":"右单","factor":2} / {"type":"filterPart","part":"手架"} / {"type":"adjustSize","delta":-5,"spec":"左单"(可省)} / {"type":"setPrice","category":"夹板","name":"9MM"(可省),"price":2.5} / {"type":"setUtil","category":"海绵","util":0.85(小数)}。',
                "同条件的改价/改利用率/删规格/×N 会原位覆盖，加减尺寸会累加。",
                "排版卡（按桶）：list_buckets（每个桶的参数、来源、结果、是否过期）；set_params {bucket, params:{engine,containerKind,binWidth,binLength,rotations,spacing,margin,sets,timePreset}}；reset_params {bucket}；set_bucket_enabled {bucket, enabled}；set_rows {bucket, mode: all|none|invert|only, rids}。bucket 用 list_buckets 返回的 key。改参数后原结果会标过期、需重新排版；排除桶 / 改参与行会删掉该桶结果。开始排版暂不支持。",
                "排版卡零件：list_parts {bucket}（part key、朝向、几何冲突候选）；set_part_orientation {bucket, part, rotations: free|quarter|half|none|follow(跟卡片), mirror}；pick_geometry {bucket, part, option}（只有冲突的零件要选）。",
                "BOM 卡：set_scheme {scheme: A|B}（切方案后要重新核算）。",
                "轮廓卡：list_contours；calibrate {contourId, longMm}（这条轮廓摆正后长边的实际 mm，整张图一个比例）；clear_calibration {contourId 或 frameId}。",
                "变换后的行、BOM、排版结果是计算结果，不能直接改。",
            ].join("\n"),
            parameters: {
                type: "object",
                properties: {
                    nodeId: { type: "string" },
                    currentTitle: { type: "string" },
                    role: { type: "string", enum: ["review", "sheet", "transform", "nesting", "bom", "contour"] },
                    selected: { type: "boolean" },
                    operationId: {
                        type: "string",
                        enum: ["read_rows", "set_cell", "append_row", "delete_row", "list_ops", "add_op", "remove_op", "list_buckets", "set_params", "reset_params", "set_bucket_enabled", "set_rows", "list_parts", "set_part_orientation", "pick_geometry", "set_scheme", "list_contours", "calibrate", "clear_calibration"],
                    },
                    input: { type: "object", additionalProperties: true },
                },
                required: ["operationId"],
            },
        },
        run: (args, ctx) => {
            const n = resolveNode(ctx.getNodes(), ctx.getSelection(), args);
            const op = String(args.operationId ?? "");
            const input = args.input && typeof args.input === "object" && !Array.isArray(args.input) ? (args.input as Record<string, unknown>) : {};
            const role = roleOfCard(n);
            if ((role === "review" || role === "sheet") && isRowTable(n)) return runTableOp(n, op, input, ctx, args);
            if (role === "transform") return runTransformOp(n, op, input, ctx);
            if (role === "nesting") return runLayoutPartOp(n, op, input, ctx, args) ?? runLayoutOp(n, op, input, ctx, args);
            if (role === "bom") return runBomOp(n, op, input, ctx);
            if (role === "contour") return runContourOp(n, op, input, ctx);
            return { ok: false, message: `「${titleOfCard(n)}」（${role}）暂不支持用 Agent 修改内容。可修改：核对表、用料表、变换卡、排版卡、BOM 卡、轮廓卡。` };
        },
    },
];
