/**
 * extract.ts —— 「上游 N 张图 → 每张图一帧的轮廓 + 行绑定」的**唯一执行体**
 *
 * 【职责边界】
 *   这里只管"跑一遍提取并把结果写进节点"，**不决定何时跑**（那是线规则的事）。
 *   来源从哪来由 business/flow/source.ts 统一提供，参数由 params.ts 决定，帧结构由 frames.ts 决定。
 *
 * 【契约层两条铁律的落点】
 *   · 铁律一（线只传数据 / 全收）：上游几张图就提几帧，**不跳过任何一张**。
 *   · 铁律二（数据自带归属身份）：核对表的行只属于 `sync.fromSha` 那一张图，
 *     所以**只有 path 等于 reviewImagePath 的那一帧参与配对**；其它帧只提轮廓不配对
 *     （拿别的图的尺寸去套这行 = 坐标系不同还硬算 = 必错）。
 *
 * 【内存】一张 3072² 的图，蒙版画布约占 37MB。提完立刻缩成 0×0（源项目同口径），
 *   blob URL 也必须 revoke，否则同时开几个轮廓节点会一直涨。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ReviewRow } from "../reviewRows";
import { setRun } from "../run";
import { withBusiness, businessOf } from "../types";
import { attachmentPreviewUrl } from "../upload";
import { buildContoursFromMask, buildHandoffJob, type ContourData } from "./algo/contourPipeline";
import { framesOf, withFrameContours, withFramePatch } from "./frames";
import { contourParamsFingerprint, defaultContourParams, type ContourParams } from "./params";
import { bindRowsToContours, bindSummaryOf, type ContourBindSummary } from "./row-binding";
import { autoAlignAndSync } from "./align";

/**
 * 本模块需要的**最小写端口**（不是整个 CanvasOps）。
 *
 * 为什么收窄：提取要能被两个地方调用 ——
 *   · lineEngine（连线变化时的批量派发，手里是 CanvasOps）
 *   · 卡片上的「重新提取」按钮（手里只有 BodyDoc.updateNode）
 * 如果要求 CanvasOps，卡片就得自己编一个假的适配器（第二条写路径）。
 */
export type ContourNodePort = {
    /** 唯一写入口：按 id 更新单个节点 */
    updateNode: (id: string, updater: (node: NodeModel) => NodeModel) => void;
};

/** 提取结果（给调用方提示用；节点数据本身已经写进画布） */
export type ContourExtractOutcome =
    /** 成功：frames = 处理了几帧，contours = 总条数，paired = 新绑定行数 */
    | { kind: "done"; frames: number; contours: number; paired: number; preserved: number; skippedRows: number }
    /** 没有底图来源（还没连线 / 上游不是位图）—— 不是错误，是"还没条件" */
    | { kind: "no-source" }
    /** 失败（解码/提取出错），reason 是给用户看的原文 */
    | { kind: "failed"; reason: string };

/**
 * 对**一个轮廓节点**跑一遍提取：遍历它的每一帧，逐帧提取（+ 该帧该得的那份配对）。
 *
 * @param node   轮廓节点（其 business.contour.frames 必须已由调用方按连线写好）
 * @param port   写端口（引擎给 CanvasOps 适配器，卡片给 BodyDoc.updateNode）
 * @param params 提取参数；缺省用默认值（= 与源项目逐位等价），全帧共用
 * @param rows   上游核对表的行（给了就在**归属帧**里自动绑一次）
 * @param reviewImagePath 这批行所属的图（`sync.fromSha`）——只有这一帧参与配对
 */
export async function extractContoursIntoNode(args: {
    node: NodeModel;
    port: ContourNodePort;
    params?: ContourParams;
    rows?: readonly ReviewRow[] | null;
    reviewImagePath?: string;
}): Promise<ContourExtractOutcome> {
    const { node, port, rows, reviewImagePath } = args;
    const params = args.params ?? defaultContourParams();

    // 规则 1：只读字段，不查连线
    const data = businessOf(node)?.contour;
    const frames = framesOf(data);
    if (!frames.length) return { kind: "no-source" };

    const pairPath = String(reviewImagePath ?? "").trim();
    /**
     * 配对归属帧（铁律二：按身份归属）：
     *   · 有 fromSha → 只配 path 等于它的那一帧；
     *   · 没有 fromSha（老数据 / 手工行）但**只有一帧** → 归属不可判定但没有歧义，照绑；
     *   · 没有 fromSha 且有多帧 → 判不出来就如实不配（宁可"未配对"，也不跨图瞎配）。
     */
    const pairFrameIds = new Set(
        pairPath
            ? frames.filter((f) => f.source?.path === pairPath).map((f) => f.id)
            : frames.length === 1
              ? [frames[0].id]
              : [],
    );
    const alignMode = String((data as { alignMode?: string } | undefined)?.alignMode ?? "auto") === "manual" ? "manual" : "auto";

    // 运行态：总步数 = 帧数（连线的流动动效、卡片转圈都靠它，不自造第二套状态）
    port.updateNode(node.id, (n) => setRun(n, { status: "running", done: 0, total: frames.length, startedAt: Date.now() }));
    port.updateNode(node.id, (n) =>
        withBusiness(n, {
            contour: { ...(businessOf(n)?.contour ?? {}), params, paramsKey: contourParamsFingerprint(params) } as never,
        }),
    );

    let totalContours = 0;
    let totalPaired = 0;
    let totalPreserved = 0;
    let totalSkipped = 0;
    let doneFrames = 0;
    let lastError = "";
    let firstActiveId: string | null = null;

    for (const frame of frames) {
        const frameId = frame.id;
        port.updateNode(node.id, (n) => withFramePatch(n, frameId, { status: "extracting", error: "" }));

        let objectUrl = "";
        try {
            objectUrl = await attachmentPreviewUrl(frame.source.path, frame.source.mimeType);
            const job = await buildHandoffJob({ image: objectUrl, name: frame.source.path }, 0);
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
                // 提到 0 条不是"失败"（图上可能确实没有前景块），但状态要如实记 done
                port.updateNode(node.id, (n) =>
                    withFrameContours(n, frameId, [], { status: "done", error: "", imageWidth, imageHeight, bindSummary: null, alignSummary: null }),
                );
                doneFrames += 1;
                continue;
            }

            /**
             * 配对只做给**归属帧**：行属于哪张图（sync.fromSha）就只配那张图上的轮廓。
             * 其它帧照提轮廓、照样落库，只是不绑行 —— 这不是"漏做"，是坐标系决定的。
             */
            let nextContours: ContourData[] = contours;
            let summary: ContourBindSummary | null = null;
            const isPairFrame = pairFrameIds.has(frameId);
            if (isPairFrame && Array.isArray(rows) && rows.length) {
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
                totalPaired += binding.stats.paired;
                totalPreserved += binding.stats.preserved;
                totalSkipped += binding.skippedRids.length;
            }

            /**
             * 自动拉直并入提取（用户 2026-11-08：把「自动 / 手动」合成一个模式开关）。
             * 口径照源项目：**配对回填之后**才拉直 —— 拉直会绕中心转轮廓，
             * 先拉直再配对，图上原位的文字框就对不上了。
             */
            let alignSummary: { aligned: number; rotated: number; skipped: number } | null = null;
            if (alignMode === "auto" && nextContours.length) {
                const aligned = autoAlignAndSync(nextContours);
                nextContours = aligned.contours;
                alignSummary = { aligned: aligned.aligned, rotated: aligned.rotated, skipped: aligned.skipped };
            }

            port.updateNode(node.id, (n) =>
                withFrameContours(n, frameId, nextContours, { status: "done", error: "", imageWidth, imageHeight, bindSummary: summary, alignSummary }),
            );
            totalContours += nextContours.length;
            doneFrames += 1;
            if (!firstActiveId) firstActiveId = nextContours[0]?.id ?? null;
        } catch (reason) {
            const detail = reason instanceof Error ? reason.message : String(reason);
            lastError = detail;
            port.updateNode(node.id, (n) => withFramePatch(n, frameId, { status: "failed", error: detail }));
            port.updateNode(node.id, (n) => setRun(n, { status: "error", done: doneFrames, total: frames.length, error: detail }));
        } finally {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        }
    }

    // 选中：优先沿用现有选中（还在的话），否则落到第一条
    port.updateNode(node.id, (n) => {
        const cur = businessOf(n)?.contour;
        const alive = framesOf(cur).some((f) => ((f.contours ?? []) as ContourData[]).some((c) => c.id === cur?.activeId));
        return withBusiness(n, {
            contour: {
                ...(cur ?? {}),
                activeId: alive ? cur?.activeId ?? null : firstActiveId,
                activeFrameId:
                    framesOf(cur).some((f) => f.id === cur?.activeFrameId) ? cur?.activeFrameId ?? null : (frames[0]?.id ?? null),
            } as never,
        });
    });

    if (lastError && doneFrames === 0) {
        port.updateNode(node.id, (n) => setRun(n, { status: "error", done: 0, total: frames.length, error: lastError }));
        return { kind: "failed", reason: lastError };
    }
    port.updateNode(node.id, (n) => setRun(n, { status: "ready", done: doneFrames, total: frames.length }));
    return { kind: "done", frames: doneFrames, contours: totalContours, paired: totalPaired, preserved: totalPreserved, skippedRows: totalSkipped };
}

/**
 * "已认领来源、但几何从没提出来过" —— 需要补一次提取。
 *
 * ★ 为什么必须单独判这一类（2026-11-08 实测的真残局）：
 *   旧 bug 会在节点上留下"来源已写入、status 还是 idle、几何为空"的状态，
 *   而"指纹相同就不重提"的规则会让用户**删线重连也没用**，只能点「重新提取」救。
 *   这是把"从未提取"误当成"已提取、别覆盖"。
 *
 * 判据收得很窄（同时成立才算）：有来源 + 一条几何都没有 + 状态是 idle/空
 *   （**不是** done / failed / extracting）。这样"提到 0 条但状态 done"不会被反复重跑。
 */
export function contourNeedsRecovery(node: NodeModel | null | undefined): boolean {
    const data = businessOf(node ?? (undefined as never))?.contour;
    const frames = framesOf(data);
    if (!frames.length) return false;
    return frames.some((frame) => {
        const status = String(frame.status ?? "");
        const empty = ((frame.contours ?? []) as unknown[]).length === 0;
        const key = String(frame.source?.path ?? "");
        return !!key && empty && (status === "" || status === "idle");
    });
}

/**
 * 只清"行绑定"，**保留几何**（断开 核对表→轮廓 那条线时用）。
 *
 * 为什么不能顺手把几何也清掉：那条线投递的是"行"，几何来自底图那条线。
 * 一起清就是"删表线误删几何"，违反"线断只消失该线投递的东西"。
 */
export function clearBindingsOfNode(nodeId: string, port: ContourNodePort): void {
    port.updateNode(nodeId, (n) => {
        const contour = businessOf(n)?.contour;
        const frames = framesOf(contour);
        if (!frames.length) return n;
        const nextFrames = frames.map((frame) => ({
            ...frame,
            contours: ((frame.contours ?? []) as Array<Record<string, unknown>>).map((c) => ({ ...c, partRowId: "" })),
            bindSummary: null,
        }));
        return withBusiness(n, { contour: { ...(contour ?? {}), frames: nextFrames } as never });
    });
}

/**
 * 清空轮廓几何（底图那条线被删时用：线断数据消失）。
 *
 * 只清"这条线带来的东西"：帧（含几何/绑定/选中/状态）；
 * **保留 params** —— 参数是用户对这一张卡的设定，不该因为拔线就被抹掉。
 */
export function clearContoursOfNode(nodeId: string, port: ContourNodePort): void {
    port.updateNode(nodeId, (n) => {
        const prev = businessOf(n)?.contour;
        return withBusiness(n, {
            contour: {
                frames: [],
                framesKey: "",
                activeId: null,
                activeFrameId: null,
                selection: [],
                params: prev?.params,
                paramsKey: prev?.paramsKey,
                alignMode: prev?.alignMode,
            } as never,
        });
    });
}