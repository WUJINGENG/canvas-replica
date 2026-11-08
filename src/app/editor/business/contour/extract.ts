/**
 * extract.ts —— 「一张底图 → 轮廓 + 行绑定」的**唯一执行体**
 *
 * 【职责边界】（第 4/5 问）
 *   这里只管"跑一遍提取并把结果写进节点"，**不决定何时跑**。
 *   何时跑由线规则决定（lineRules → lineEngine 派发），
 *   参数从哪来由 params.ts 决定，来源从哪来由 upstream-source.ts 决定。
 *   四件事分在四个文件，各一个 owner；本文件不判断"该不该重提"（那是防漂移规则的事）。
 *
 * 【读来源的方式】只读 `params.business.contour.source`（规则 1）——
 *   绝不回头查连线。调用方（lineEngine）负责先按连线把来源写进字段，再调这里。
 *
 * 【内存】一张 3072² 的图，蒙版画布约占 37MB。
 *   提完立刻把蒙版画布缩成 0×0（源项目同口径），否则同时开几个轮廓节点会一直涨。
 *   blob URL 也必须 revoke（attachmentPreviewUrl 造出来的，不回收就泄漏）。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ReviewRow } from "../reviewRows";
import { setRun } from "../run";
import { withBusiness, businessOf, type BusinessContourSource } from "../types";
import { attachmentPreviewUrl } from "../upload";
import type { CanvasOps } from "../recognition";
import { buildContoursFromMask, buildHandoffJob, type ContourData } from "./algo/contourPipeline";
import { contourSourceKey, contourSourceOfNode } from "./upstream-source";
import { contourParamsFingerprint, defaultContourParams, type ContourParams } from "./params";
import { bindRowsToContours, bindSummaryOf, type ContourBindSummary } from "./row-binding";

/** 提取结果（给调用方提示用；节点数据本身已经写进画布） */
export type ContourExtractOutcome =
    /** 成功：contours = 条数，paired = 新绑定行数 */
    | { kind: "done"; contours: number; paired: number; preserved: number; skippedRows: number }
    /** 没有底图来源（还没连线 / 上游不是位图）—— 不是错误，是"还没条件" */
    | { kind: "no-source" }
    /** 失败（解码/提取出错），reason 是给用户看的原文 */
    | { kind: "failed"; reason: string };

/**
 * 对**一个轮廓节点**跑一遍提取。
 *
 * @param node   轮廓节点（其 business.contour.source 必须已由调用方写好）
 * @param ops    画布写入口
 * @param params 提取参数；缺省用默认值（= 与源项目逐位等价）
 * @param rows   上游核对表的行（给了就在提取后自动绑一次；不给不绑）
 */
export async function extractContoursIntoNode(args: {
    node: NodeModel;
    ops: CanvasOps;
    params?: ContourParams;
    rows?: readonly ReviewRow[] | null;
}): Promise<ContourExtractOutcome> {
    const { node, ops, rows } = args;
    const params = args.params ?? defaultContourParams();

    // 规则 1：只读字段，不查连线
    const source = contourSourceOfNode(node);
    if (!source) return { kind: "no-source" };

    // 运行态：置 running（连线的流动动效、卡片上的转圈都靠它，不自造第二套状态）
    ops.patchNodes((prev) => prev.map((n) => (n.id === node.id ? setRun(n, { status: "running", done: 0, total: 1, startedAt: Date.now() }) : n)));
    markBusiness(node.id, ops, { status: "extracting", params, paramsKey: contourParamsFingerprint(params), error: "" });

    let objectUrl = "";
    try {
        objectUrl = await attachmentPreviewUrl(source.path, source.mimeType);
        const job = await buildHandoffJob({ image: objectUrl, name: source.path }, 0);
        // 参数在 buildHandoffJob 之后覆盖：蒙版只读 alpha，这四个旋钮都不影响蒙版，
        // 所以不必让它重算（覆盖后 buildContoursFromMask 立刻按新值走）。
        job.threshold = params.threshold;
        job.minArea = params.minArea;
        job.smoothingIterations = params.smoothingIterations;
        job.cornerDeg = params.cornerDeg;

        const contours = buildContoursFromMask(job) as ContourData[];
        const imageWidth = Number(job.imgW || 0);
        const imageHeight = Number(job.imgH || 0);

        if (contours.length === 0) {
            // 提到 0 条不是"失败"（图上可能确实没有前景块），但必须让用户知道为什么是空的
            markBusiness(node.id, ops, {
                status: "done",
                contours: [],
                imageWidth,
                imageHeight,
                bindSummary: null,
                activeId: null,
                selection: [],
            });
            ops.patchNodes((prev) => prev.map((n) => (n.id === node.id ? setRun(n, { status: "ready", done: 1, total: 1 }) : n)));
            return { kind: "done", contours: 0, paired: 0, preserved: 0, skippedRows: 0 };
        }

        // 提取后**立刻**绑行（用户口径：建出来就自动配对，不用点按钮）
        let nextContours: ContourData[] = contours;
        let summary: ContourBindSummary | null = null;
        let paired = 0;
        let preserved = 0;
        let skippedRows = 0;
        if (Array.isArray(rows) && rows.length) {
            const binding = bindRowsToContours({
                rows,
                contours,
                imageWidth,
                imageHeight,
                // 重跑不抢占：已绑定的（含复制出来的继承绑定）一律不动
                preserveBound: true,
            });
            nextContours = binding.contours;
            summary = bindSummaryOf(binding);
            paired = binding.stats.paired;
            preserved = binding.stats.preserved;
            skippedRows = binding.skippedRids.length;
        }

        markBusiness(node.id, ops, {
            status: "done",
            contours: nextContours,
            imageWidth,
            imageHeight,
            bindSummary: summary,
            // 默认选中第一条：面板/画布一进来就有对象，不留"空选中"
            activeId: nextContours[0]?.id ?? null,
            selection: [],
        });
        ops.patchNodes((prev) => prev.map((n) => (n.id === node.id ? setRun(n, { status: "ready", done: 1, total: 1 }) : n)));
        return { kind: "done", contours: nextContours.length, paired, preserved, skippedRows };
    } catch (reason) {
        const detail = reason instanceof Error ? reason.message : String(reason);
        markBusiness(node.id, ops, { status: "failed", error: detail });
        ops.patchNodes((prev) => prev.map((n) => (n.id === node.id ? setRun(n, { status: "error", done: 1, total: 1, error: detail }) : n)));
        return { kind: "failed", reason: detail };
    } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
}

/**
 * 把"按连线解析出来的来源"**写进节点字段**（规则 1 的落地处，唯一一处）。
 *
 * 为什么单独成函数并放在这里：连线 → 字段 的翻译只允许发生一次、一个地方。
 * 卡片、执行体、参数面板之后全都只读这个字段（这就是"上游数据流不漂移"的支点）。
 * 指纹相同就**不写也不重提**（返回 false），避免每次连线事件都白刷一遍几何。
 *
 * @returns 是否发生了变化（true = 写了新来源，调用方应当重新提取）
 */
export function adoptContourSource(
    nodeId: string,
    ops: CanvasOps,
    source: BusinessContourSource,
): boolean {
    let changed = false;
    ops.patchNodes((prev) =>
        prev.map((n) => {
            if (n.id !== nodeId) return n;
            const biz = businessOf(n);
            const prevContour = biz?.contour;
            const key = contourSourceKey(source);
            if (prevContour?.sourceKey === key && prevContour?.source) return n; // 同一张图，不动
            changed = true;
            return withBusiness(n, {
                contour: {
                    contours: [],
                    imageWidth: 0,
                    imageHeight: 0,
                    status: "idle",
                    ...prevContour,
                    source,
                    sourceKey: key,
                    // 换图 = 旧几何与旧绑定全部作废（几何与身份都属那一张图）
                    ...(prevContour?.sourceKey && prevContour.sourceKey !== key
                        ? { bindSummary: null, activeId: null, selection: [] }
                        : {}),
                },
            });
        }),
    );
    return changed;
}

/**
 * 只清"行绑定"，**保留几何**（断开 核对表→轮廓 那条线时用）。
 *
 * 为什么不能顺手把 contours 也清掉：那条线投递的是"行"，几何来自底图那条线。
 * 一起清就是"删表线误删几何"，违反"线断只消失该线投递的东西"。
 */
export function clearBindingsOfNode(nodeId: string, ops: CanvasOps): void {
    ops.patchNodes((prev) =>
        prev.map((n) => {
            if (n.id !== nodeId) return n;
            const contour = businessOf(n)?.contour;
            if (!contour?.contours.length) return n;
            const cleared = (contour.contours as Array<Record<string, unknown>>).map((c) => ({
                ...c,
                partRowId: "",
            }));
            return withBusiness(n, {
                contour: { ...contour, contours: cleared as never, bindSummary: null },
            });
        }),
    );
}

/**
 * 清空轮廓几何（连线被删时用：线断数据消失）。
 *
 * 只清"这条线带来的东西"：几何、绑定、选中、状态；
 * **保留 params** —— 参数是用户对这一张卡的设定，不该因为拔线就被抹掉。
 */
export function clearContoursOfNode(nodeId: string, ops: CanvasOps): void {
    ops.patchNodes((prev) =>
        prev.map((n) => {
            if (n.id !== nodeId) return n;
            const biz = businessOf(n);
            const prevContour = biz?.contour;
            return withBusiness(n, {
                contour: {
                    contours: [],
                    imageWidth: 0,
                    imageHeight: 0,
                    status: "idle",
                    // 来源一并清掉：线没了就没有来源（下次连上由 upstream-source 重新写）
                    source: undefined,
                    sourceKey: "",
                    activeId: null,
                    selection: [],
                    bindSummary: null,
                    alignSummary: null,
                    params: prevContour?.params,
                    paramsKey: prevContour?.paramsKey,
                },
            });
        }),
    );
}

/**
 * 写业务字段（本文件唯一的轮廓业务写入口）。
 *
 * 为什么单独抽出来：状态、几何、参数、绑定摘要都散着写就会有多处真相；
 * 所有轮廓数据变更都经过这里一次浅合并（withBusiness 本身就是唯一写入口）。
 */
function markBusiness(nodeId: string, ops: CanvasOps, patch: Partial<NonNullable<ReturnType<typeof businessOf>>["contour"]> & Record<string, unknown>): void {
    ops.patchNodes((prev) =>
        prev.map((n) => {
            if (n.id !== nodeId) return n;
            const biz = businessOf(n);
            const prevContour = biz?.contour ?? { contours: [], imageWidth: 0, imageHeight: 0, status: "idle" as const };
            return withBusiness(n, { contour: { ...prevContour, ...patch } as never });
        }),
    );
}