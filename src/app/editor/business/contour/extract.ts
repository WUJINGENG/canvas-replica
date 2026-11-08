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
import { buildContoursFromMask, buildHandoffJob, type ContourData } from "./algo/contourPipeline";
import { contourSourceKey, contourSourceOfNode } from "./upstream-source";
import { contourParamsFingerprint, defaultContourParams, type ContourParams } from "./params";
import { bindRowsToContours, bindSummaryOf, type ContourBindSummary } from "./row-binding";
import { autoAlignAndSync } from "./align";

/**
 * 本模块需要的**最小写端口**（不是整个 CanvasOps）。
 *
 * 为什么收窄（2026-11-08）：提取要能被两个地方调用 ——
 *   · lineEngine（连线变化时的批量派发，手里是 CanvasOps）
 *   · 卡片上的「重新提取」按钮（手里只有 BodyDoc.updateNode）
 * 如果这里要求 CanvasOps，卡片就得自己编一个假的 patchNodes 适配器（第二条写路径）。
 * 收窄成"按 id 更新一个节点"后，两边用同一套语义，写入口仍然只有一条。
 */
export type ContourNodePort = {
    /** 唯一写入口：按 id 更新单个节点 */
    updateNode: (id: string, updater: (node: NodeModel) => NodeModel) => void;
};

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
 * @param port   写端口（引擎给 CanvasOps 适配器，卡片给 BodyDoc.updateNode）
 * @param params 提取参数；缺省用默认值（= 与源项目逐位等价）
 * @param rows   上游核对表的行（给了就在提取后自动绑一次；不给不绑）
 */
export async function extractContoursIntoNode(args: {
    node: NodeModel;
    port: ContourNodePort;
    params?: ContourParams;
    rows?: readonly ReviewRow[] | null;
}): Promise<ContourExtractOutcome> {
    const { node, port, rows } = args;
    const params = args.params ?? defaultContourParams();

    // 规则 1：只读字段，不查连线
    const source = contourSourceOfNode(node);
    if (!source) return { kind: "no-source" };

    // 运行态：置 running（连线的流动动效、卡片上的转圈都靠它，不自造第二套状态）
    port.updateNode(node.id, (n) => setRun(n, { status: "running", done: 0, total: 1, startedAt: Date.now() }));
    markBusiness(node.id, port, { status: "extracting", params, paramsKey: contourParamsFingerprint(params), error: "" });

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
            markBusiness(node.id, port, {
                status: "done",
                contours: [],
                imageWidth,
                imageHeight,
                bindSummary: null,
                activeId: null,
                selection: [],
            });
            port.updateNode(node.id, (n) => setRun(n, { status: "ready", done: 1, total: 1 }));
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

        markBusiness(node.id, port, {
            status: "done",
            contours: nextContours,
            imageWidth,
            imageHeight,
            bindSummary: summary,
            // 默认选中第一条：面板/画布一进来就有对象，不留"空选中"
            activeId: nextContours[0]?.id ?? null,
            selection: [],
        });
        port.updateNode(node.id, (n) => setRun(n, { status: "ready", done: 1, total: 1 }));
        return { kind: "done", contours: nextContours.length, paired, preserved, skippedRows };
    } catch (reason) {
        const detail = reason instanceof Error ? reason.message : String(reason);
        markBusiness(node.id, port, { status: "failed", error: detail });
        port.updateNode(node.id, (n) => setRun(n, { status: "error", done: 1, total: 1, error: detail }));
        return { kind: "failed", reason: detail };
    } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
}

/**
 * 重绑：**只重排"行 ↔ 轮廓"的配对关系，不重新提取几何**（用户主动动作）。
 *
 * 与"重新提取"的区别（两者别混）：
 *   · 重新提取 = 从底图重新算轮廓（几何会变，用户的拉直/复制成果可能被覆盖）
 *   · 重绑       = 几何一个字节不动，只把绑定关系按当前核对表重排一遍
 *
 * 口径照源项目 `handleContourRebind`（project.tsx L1973 起）：
 *   · 底图尺寸必须是真值：定位框是归一化坐标，imageW/H 为 0 会把框压成 1×1 小点 → 一行都配不上
 *   · 上游没有核对表 / 没有行 / 行都没有定位框 → 各自一句提示，**不白写一次**
 *   · 配对时传 preserveBound:false（用户主动要求重排），但**锁定件仍不动**（算法的 lockedIds）
 */
export function rebindContoursIntoNode(args: {
    node: NodeModel;
    port: ContourNodePort;
    rows: readonly ReviewRow[] | null | undefined;
}): { kind: "done"; paired: number; unpaired: number; locked: number } | { kind: "no-contour" } | { kind: "no-size" } | { kind: "no-rows" } | { kind: "no-box" } {
    const { node, port, rows } = args;
    const contour = businessOf(node)?.contour;
    const contours = (contour?.contours ?? []) as ContourData[];
    if (!contours.length) return { kind: "no-contour" };

    const imageWidth = Number(contour?.imageWidth ?? 0);
    const imageHeight = Number(contour?.imageHeight ?? 0);
    if (!(imageWidth > 0 && imageHeight > 0)) return { kind: "no-size" };
    if (!Array.isArray(rows) || rows.length === 0) return { kind: "no-rows" };

    const binding = bindRowsToContours({
        rows,
        contours,
        imageWidth,
        imageHeight,
        // 用户主动重排 → 允许改已绑的（但仍保护 locked）
        preserveBound: false,
    });
    const summary = bindSummaryOf(binding);
    if (summary.withBox === 0) return { kind: "no-box" };

    markBusiness(node.id, port, { contours: binding.contours, bindSummary: summary });
    return { kind: "done", paired: summary.paired, unpaired: summary.unpaired, locked: summary.locked };
}

/**
 * 自动拉直：对全部轮廓跑一遍"吸附成矩形 / 只转正"，几何变了就写回。
 *
 * 调用时机（源项目强调）：**必须在配对回填之后** —— 拉直会绕中心转轮廓，
 * 先拉直再配对，图上原位的文字框就对不上了。所以卡片上这个按钮与"重绑/重新提取"互斥使用，
 * 不做自动串联（顺序交给用户）。
 */
export function autoAlignContoursOfNode(args: {
    node: NodeModel;
    port: ContourNodePort;
}): { kind: "done"; aligned: number; rotated: number; skipped: number } | { kind: "no-contour" } {
    const { node, port } = args;
    const contour = businessOf(node)?.contour;
    const contours = (contour?.contours ?? []) as ContourData[];
    if (!contours.length) return { kind: "no-contour" };

    const result = autoAlignAndSync(contours);
    markBusiness(node.id, port, {
        contours: result.contours,
        alignSummary: { aligned: result.aligned, rotated: result.rotated, skipped: result.skipped },
    });
    return { kind: "done", aligned: result.aligned, rotated: result.rotated, skipped: result.skipped };
}

/**
 * "已认领来源、但几何从没提出来过" —— 需要补一次提取。
 *
 * ★ 为什么必须单独判这一类（2026-11-08 实测的真残局）：
 *   旧 bug 会在节点上留下这样一个状态：sourceKey 已写入、status 还是 idle、contours 为空。
 *   而 `withAdoptedSource` 的规则是"指纹相同就不写也不重提" —— 于是用户**删线重连也没用**
 *   （指纹没变 → 引擎跳过），只有点「重提」能救。这是把"从未提取"误当成"已提取、别覆盖"。
 *
 * 判据刻意收得很窄（三条同时成立才算）：
 *   · 有来源（sourceKey 非空）
 *   · 一条几何都没有
 *   · 状态是 idle / 空（**不是** done / failed / extracting）
 *   这样"提到 0 条但状态 done"（图上真没东西）不会被反复重跑。
 */
export function contourNeedsRecovery(node: NodeModel | null | undefined): boolean {
    const contour = businessOf(node ?? (undefined as never))?.contour;
    if (!contour) return false;
    const key = String(contour.sourceKey ?? "");
    if (!key) return false;
    const list = (contour.contours ?? []) as unknown[];
    if (list.length > 0) return false;
    const status = String(contour.status ?? "");
    return status === "" || status === "idle";
}

/**
 * 把"按连线解析出来的来源"写进节点字段 —— **纯函数版**（不写，只算）。
 *
 * ★ 为什么必须有这一版（2026-11-08 实测根因）：
 *   `port.updateNode` 在真实运行里落到 `setNodes((p) => fn(p))`（React 函数式 setState），
 *   **不会立即生效**。谁要是"写完再 getNodes() 读回来"，读到的是旧数组 ——
 *   我第一版 lineEngine 就这么写的，导致 `contourSourceOfNode(node)` 永远拿到 null，
 *   提取直接返回 no-source，界面上表现为"连了线但一直未接底图"。
 *   所以调用方必须：**先用本函数算出新节点 → 写下去 → 用算出来的那个节点继续干活**，
 *   全程不回读。
 *
 * @returns node = 处理后的节点（同一张图则原样返回）；changed = 是否真的换了来源
 */
export function withAdoptedSource(
    node: NodeModel,
    source: BusinessContourSource,
): { node: NodeModel; changed: boolean } {
    const prevContour = businessOf(node)?.contour;
    const key = contourSourceKey(source);
    if (prevContour?.sourceKey === key && prevContour?.source) return { node, changed: false }; // 同一张图，不动
    const next = withBusiness(node, {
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
    return { node: next, changed: true };
}

/**
 * 把来源写进节点（写入版：纯函数算 + 交给端口落盘）。
 *
 * @returns 是否发生了变化（true = 写了新来源，调用方应当重新提取）
 * @deprecated 新代码请直接用 `withAdoptedSource` 算出节点后再写 —— 因为端口写入在本环境是
 *   **异步**的，本函数的调用方若紧接着 `getNodes()` 回读会拿到旧值（真实踩过）。
 */
export function adoptContourSource(
    nodeId: string,
    port: ContourNodePort,
    source: BusinessContourSource,
): boolean {
    let changed = false;
    port.updateNode(nodeId, (n) => {
        const out = withAdoptedSource(n, source);
        changed = out.changed;
        return out.node;
    });
    return changed;
}

/**
 * 只清"行绑定"，**保留几何**（断开 核对表→轮廓 那条线时用）。
 *
 * 为什么不能顺手把 contours 也清掉：那条线投递的是"行"，几何来自底图那条线。
 * 一起清就是"删表线误删几何"，违反"线断只消失该线投递的东西"。
 */
export function clearBindingsOfNode(nodeId: string, port: ContourNodePort): void {
    port.updateNode(nodeId, (n) => {
        const contour = businessOf(n)?.contour;
        if (!contour?.contours.length) return n;
        const cleared = (contour.contours as Array<Record<string, unknown>>).map((c) => ({
            ...c,
            partRowId: "",
        }));
        return withBusiness(n, {
            contour: { ...contour, contours: cleared as never, bindSummary: null },
        });
    });
}

/**
 * 清空轮廓几何（连线被删时用：线断数据消失）。
 *
 * 只清"这条线带来的东西"：几何、绑定、选中、状态；
 * **保留 params** —— 参数是用户对这一张卡的设定，不该因为拔线就被抹掉。
 */
export function clearContoursOfNode(nodeId: string, port: ContourNodePort): void {
    port.updateNode(nodeId, (n) => {
        const prevContour = businessOf(n)?.contour;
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
    });
}

/**
 * 写业务字段（本文件唯一的轮廓业务写入口）。
 *
 * 为什么单独抽出来：状态、几何、参数、绑定摘要都散着写就会有多处真相；
 * 所有轮廓数据变更都经过这里一次浅合并（withBusiness 本身就是唯一写入口）。
 */
function markBusiness(
    nodeId: string,
    port: ContourNodePort,
    patch: Partial<NonNullable<ReturnType<typeof businessOf>>["contour"]> & Record<string, unknown>,
): void {
    port.updateNode(nodeId, (n) => {
        const prevContour = businessOf(n)?.contour ?? { contours: [], imageWidth: 0, imageHeight: 0, status: "idle" as const };
        return withBusiness(n, { contour: { ...prevContour, ...patch } as never });
    });
}