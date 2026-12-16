/**
 * agent/tools/run.ts —— P3 运行类工具（2026-12-16）
 *
 *   canvas_start_nesting   开始排版（进队列，立即返回；结果由 layoutService 写回排版卡）   风险：中
 *   canvas_stop_nesting    停止 / 放弃排版                                               风险：低
 *   canvas_nesting_status  查看排版进度                                                  只读
 *   canvas_run_costing     BOM 核算（会覆盖旧结果）                                     风险：高 → 先确认
 *   canvas_extract_contours 轮廓卡重新提取（会替换整帧轮廓，含手画的）                   风险：高 → 先确认
 *
 * 每个工具调用的都是卡片按钮背后的**同一个入口**，参数取法与卡片一致：
 *   排版 → StageAgentApi.startNesting / stopNesting（= layoutService.enqueue / cancel）
 *   核算 → bom/client.runCosting(table1Of(rows), scheme) + withBom（含 inputKey 过期指纹）—— BomNode.run 同口径
 *   提取 → contour/extract.extractContoursIntoNode({node, port, params: contourParamsOf(data), rowGroups}) —— contourNode.onReExtract 同口径
 *
 * 长任务（设计 v3 B14 / F5）：排版只启动、不在本轮等待，模型用 canvas_nesting_status 查；
 *   核算 / 提取是一次请求，本轮内等完（受停止按钮中止）。
 */
import type { AgentToolDef, AgentToolContext } from "./registry";
import { resolveNode } from "../locate";
import { roleOfCard, titleOfCard, summarizeCard } from "../snapshot";
import { CanvasNodeAmbiguityError, type AgentToolResult } from "../types";
import { CONFIRM_ARG, CONFIRM_TOKEN } from "./canvas";
import { requireRiskConfirm } from "../runtime/confirmation";
import { layoutModelOf, sourcesAtPortOf, sourcesOfNode, rowsGroupsOf } from "../../business/flow/queries";
import { businessOf } from "../../business/types";
import { runCosting } from "../../business/bom/client";
import { table1Of, costingInputKey } from "../../business/bom/table1";
import { withBom } from "../../business/bom/bomBusiness";
import { extractContoursIntoNode } from "../../business/contour/extract";
import { contourParamsOf } from "../../business/contour/params";
import type { NodeModel } from "../../nodes/nodeModel";
import type { ReviewRow } from "../../business/reviewRows";

const LOCATE = {
    nodeId: { type: "string" },
    currentTitle: { type: "string" },
    selected: { type: "boolean" },
} as const;

const connsOf = (ctx: AgentToolContext) =>
    ctx.getConnections().map((c, i) => ({
        id: c.id || `c-${i}`,
        from: c.from,
        to: c.to,
        fromPort: "",
        toPort: c.toPort ?? "",
        kind: (c.kind === "ref" ? "ref" : "flow") as "ref" | "flow",
    }));

const needStage = (ctx: AgentToolContext) => {
    if (!ctx.stage) throw new Error("画布还没有准备好（编辑器未就绪），请稍后重试。");
    return ctx.stage;
};
const needWriter = (ctx: AgentToolContext) => {
    if (!ctx.patchNodes) throw new Error("画布还没有准备好（编辑器未就绪），请稍后重试。");
    return ctx.patchNodes;
};
/** 确认一次（复用面板候选确认 UI；模型自写的确认标记在编排层被剥掉）*/
const located = (ctx: AgentToolContext, args: Record<string, unknown>, role: string): NodeModel => {
    const n = resolveNode(ctx.getNodes(), ctx.getSelection(), { ...args, role: args.nodeId ? undefined : role });
    if (roleOfCard(n) !== role) throw new Error(`「${titleOfCard(n)}」不是${role === "nesting" ? "排版卡" : role === "bom" ? "BOM 卡" : "轮廓卡"}。`);
    return n;
};

/** 桶：不给 = 全部参与的桶；给了按桶键或类别名匹配（与 nodeOps.pickBucket 同口径的简化版）*/
function bucketKeysOf(ctx: AgentToolContext, n: NodeModel, want: unknown): { keys: string[]; labels: string[]; missingGeo: string[] } {
    const model = layoutModelOf(ctx.getNodes(), connsOf(ctx), n.id);
    const list = Array.isArray(want) ? want.map(String) : want ? [String(want)] : [];
    const pick = list.length
        ? model.groups.filter((g) => list.some((w) => g.key === w || g.category === w || g.name === w || `${g.category}/${g.name}` === w))
        : model.groups;
    if (list.length && !pick.length) {
        throw new Error(`没有这些桶：${list.join("、")}。可选：${model.groups.map((g) => g.key).join("、") || "（没有参与的桶）"}`);
    }
    return {
        keys: pick.map((g) => g.key),
        labels: pick.map((g) => `${g.category}${g.name ? "/" + g.name : ""}`),
        missingGeo: pick.filter((g) => g.missingGeo > 0).map((g) => `${g.category}${g.name ? "/" + g.name : ""}（缺 ${g.missingGeo} 件几何）`),
    };
}

export const RUN_TOOLS: readonly AgentToolDef[] = [
    {
        name: "canvas_start_nesting",
        title: "开始排版",
        readOnly: false,
        risk: "medium",
        spec: {
            name: "canvas_start_nesting",
            description:
                "让排版卡开始排版（进入后台队列，一个桶接一个跑）。buckets 不给 = 本卡全部参与的桶；可给桶键或类别名。排版在后台进行，本工具立即返回；用 canvas_nesting_status 查看进度。缺几何的零件会被跳过。",
            parameters: { type: "object", properties: { ...LOCATE, buckets: { type: "array", items: { type: "string" } } } },
        },
        run: (args, ctx): AgentToolResult => {
            const st = needStage(ctx);
            const n = located(ctx, args, "nesting");
            const { keys, labels, missingGeo } = bucketKeysOf(ctx, n, args.buckets);
            if (!keys.length) return { ok: false, message: "这张排版卡没有可排的桶（没接核对表 / 几何，或桶都被排除了）。" };
            const r = st.startNesting(n.id, keys);
            return {
                ok: r.ok,
                message: `${r.message}${missingGeo.length ? `。注意：${missingGeo.join("、")}，这些零件会被跳过` : ""}`,
                nodeIds: [n.id],
                details: { buckets: keys.map((k, i) => ({ key: k, label: labels[i] })) },
            };
        },
    },
    {
        name: "canvas_nesting_status",
        title: "查看排版进度",
        readOnly: true,
        risk: "none",
        spec: {
            name: "canvas_nesting_status",
            description: "查看排版卡各桶的排版状态：排队中 / 运行中（阶段）/ 失败原因 / 已有结果（张数、是否过期）。",
            parameters: { type: "object", properties: { ...LOCATE } },
        },
        run: (args, ctx): AgentToolResult => {
            const n = located(ctx, args, "nesting");
            const model = layoutModelOf(ctx.getNodes(), connsOf(ctx), n.id);
            const results = businessOf(n)?.layout?.results ?? {};
            const list = model.groups.map((g) => {
                const run = ctx.stage?.nestingStatus(n.id, g.key) ?? null;
                const r = results[g.key];
                return {
                    key: g.key,
                    label: `${g.category}${g.name ? "/" + g.name : ""}`,
                    running: run,
                    result: r ? { sheets: r.sheets, unplaced: r.unplaced ?? 0, at: new Date(r.at).toISOString() } : null,
                };
            });
            const busy = list.filter((b) => b.running && (b.running.status === "queued" || b.running.status === "running")).length;
            return { ok: true, message: busy ? `${busy} 个桶还在排队或运行。` : "没有正在运行的排版。", nodeIds: [n.id], details: { buckets: list } };
        },
    },
    {
        name: "canvas_stop_nesting",
        title: "停止排版",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_stop_nesting",
            description: "停止某个桶的排版。mode=keepBest 采纳截至目前的最优可行解（仅 sparrow 引擎）；mode=discard 放弃本次（旧结果保留）。NestFab 引擎只能 discard。",
            parameters: {
                type: "object",
                properties: { ...LOCATE, bucket: { type: "string" }, mode: { type: "string", enum: ["keepBest", "discard"] } },
                required: ["bucket"],
            },
        },
        run: (args, ctx): AgentToolResult => {
            const st = needStage(ctx);
            const n = located(ctx, args, "nesting");
            const { keys } = bucketKeysOf(ctx, n, args.bucket);
            if (keys.length !== 1) return { ok: false, message: `bucket 要指定唯一一个桶（匹配到 ${keys.length} 个）。` };
            const mode = args.mode === "discard" ? "discard" : "keepBest";
            return st.stopNesting(n.id, keys[0], mode);
        },
    },
    {
        name: "canvas_run_costing",
        title: "开始核算",
        readOnly: false,
        risk: "high",
        spec: {
            name: "canvas_run_costing",
            description: "让 BOM 卡按当前上游数据重新核算（调用后端核算引擎，会覆盖这张 BOM 卡的旧结果）。执行前系统会请用户确认。",
            parameters: { type: "object", properties: { ...LOCATE } },
        },
        run: async (args, ctx): Promise<AgentToolResult> => {
            const write = needWriter(ctx);
            const n = located(ctx, args, "bom");
            /* 行：只读「数据」口，与 BomNode 同一读法 */
            const rows: ReviewRow[] = sourcesAtPortOf(ctx.getNodes(), connsOf(ctx), n.id, "rows")
                .filter((s) => s.sourceKind === "rows")
                .map((s) => {
                    const p = s.payload as { rid?: string; c?: string[] };
                    return { rid: String(p.rid ?? s.identity), c: (p.c ?? []).slice() };
                });
            if (!rows.length) return { ok: false, message: "这张 BOM 卡还没有上游数据：先连一张用料表或变换卡到它的数据口。" };
            const bom = businessOf(n)?.bom;
            const scheme = bom?.scheme === "A" ? "A" : "B";
            requireRiskConfirm(args, "确认核算「" + titleOfCard(n) + "」 — " + String(rows.length) + " 行 · 方案 " + (scheme === "A" ? "精细工时" : "快速估算") + (bom?.at ? " · 会覆盖上次结果" : ""));
            const inputKey = costingInputKey(rows);
            const outcome = await runCosting(table1Of(rows), scheme);
            if (ctx.signal?.aborted) throw new DOMException("Agent run aborted", "AbortError");
            write((prev) =>
                prev.map((x) =>
                    x.id === n.id
                        ? withBom(x, {
                              bom: { scheme, at: Date.now(), sourceCount: rows.length, inputKey, items: outcome.bomData, anomalies: outcome.anomalies, errors: outcome.errors, stats: outcome.stats },
                          })
                        : x,
                ),
            );
            const got = Array.isArray(outcome.bomData) ? outcome.bomData.length : 0;
            const total = got ? outcome.bomData.reduce((s, i) => s + (Number(i.amount) || 0), 0) : 0;
            return {
                ok: true,
                message: got ? `核算完成：${got} 条明细，合计 ${total.toFixed(2)}` : "核算完成但返回 0 条 —— 检查用料表是否有「类别+名称+数量」齐全的行",
                nodeIds: [n.id],
                details: { items: got, total: Math.round(total * 100) / 100, anomalies: (outcome.anomalies ?? []).length, errors: (outcome.errors ?? []).length },
            };
        },
    },
    {
        name: "canvas_extract_contours",
        title: "提取轮廓",
        readOnly: false,
        risk: "high",
        spec: {
            name: "canvas_extract_contours",
            description: "让轮廓卡对全部底图重新提取轮廓并自动配对核对表行。会替换每一帧现有的轮廓（包括手画的），执行前系统会请用户确认。",
            parameters: { type: "object", properties: { ...LOCATE } },
        },
        run: async (args, ctx): Promise<AgentToolResult> => {
            const write = needWriter(ctx);
            const n = located(ctx, args, "contour");
            requireRiskConfirm(args, "确认重新提取「" + titleOfCard(n) + "」 — " + summarizeCard(n) + " · 现有轮廓（含手画）会被替换");
            /* 与 contourNode.onReExtract 同一组参数 */
            const sources = sourcesOfNode(ctx.getNodes(), connsOf(ctx), n.id);
            const rowGroups = rowsGroupsOf(ctx.getNodes(), sources);
            const res = await extractContoursIntoNode({
                node: n,
                port: { updateNode: (id, fn) => write((prev) => prev.map((x) => (x.id === id ? fn(x) : x))) },
                params: contourParamsOf(businessOf(n)?.contour),
                rowGroups,
            });
            if (res.kind === "no-source") return { ok: false, message: "还没有底图：请从模板图片、核对表或用料表连线过来。" };
            if (res.kind === "failed") return { ok: false, message: `提取失败：${res.reason}` };
            return {
                ok: true,
                message: res.contours ? `已提取 ${res.frames} 张图共 ${res.contours} 条轮廓，自动配对 ${res.paired} 行` : "这些图上没找到闭合轮廓（可在轮廓卡调「最小碎片 / 前景判定」后重试）",
                nodeIds: [n.id],
                details: res,
            };
        },
    },
];
