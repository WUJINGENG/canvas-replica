/**
 * lineEngine.ts —— 「连线变化 → 业务动作」的**唯一执行体**。
 *
 * 分工（这是"线的规则统一"的落地）：
 *   · lineRules.ts  回答"这条线该不该做事、做什么"（纯数据）
 *   · lineEngine.ts 回答"怎么把这些动作落到画布上"（唯一执行体）
 *   · 卡片 / 面板 / EditorStage **都不许自己判断连线语义**，一律调这里。
 *
 * 为什么要抽成执行体：
 *   此前 EditorStage 里一段 effect 硬编码"图片→核对表触发识别、删线清空"，
 *   而 DXF→核对表是 sync.ts 另一个 effect 里又写一套，核对表→用料表是第三个 effect。
 *   三段各判一次 = 加一种线要改三处，忘一处就漏（实测已经漏过：删线重连会多建一张表）。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { diffLineActions, type LineAction } from "./lineRules";
import { clearReviewRows, syncBusinessData } from "./sync";
import { runBatchRecognition, imageInputOfNode, type CanvasOps } from "./recognition";
import { sheetSourceFingerprint, syncSheetRows } from "./sheet";
import { sheetRowSource } from "./table/sheetRowSource";
import { tableConfigOf } from "../nodes/table/tableModel";
import { getBackend } from "../../platform/backend";
// 轮廓（自动提取）：来源解析与提取执行体都在 contour/ 里，本文件只负责"按规则派发"
import { resolveContourReviewRows, resolveContourSources } from "./contour/upstream-source";
import { clearBindingsOfNode, clearContoursOfNode, contourNeedsRecovery, extractContoursIntoNode } from "./contour/extract";
import { withSources } from "./contour/frames";
import { contourParamsOf } from "./contour/params";
import { businessOf } from "./types";

const isReview = (n: NodeModel) => String(n.nodeType || "").endsWith(".review");
const rowsOfReview = (n: NodeModel) => tableConfigOf(n).rowCards as never;

export type LineEngineContext = {
    ops: CanvasOps;
    canvasId: string;
    modelNumber?: string;
    /** 前一份连线（用于 diff） */
    prevConnections: readonly ConnectionModel[];
    /** 当前连线 */
    nextConnections: readonly ConnectionModel[];
};

/**
 * 执行一次连线变化。
 * @returns 是否有动作被执行（调用方据此决定是否需要额外保存）
 */
export async function runLineEngine(ctx: LineEngineContext): Promise<boolean> {
    const { ops, canvasId, modelNumber, prevConnections, nextConnections } = ctx;
    const nodes = ops.getNodes();
    /**
     * 轮廓模块的写端口：把"按 id 改一个节点"这套语义接到本引擎的 patchNodes 上。
     * 为什么需要它：extract.ts 只声明自己真正需要的写能力（updateNode），
     *   这样卡片上的「重新提取」按钮也能直接用它，不必自己编一套 patchNodes（第二条写路径）。
     */
    const contourPort = {
        updateNode: (id: string, updater: (node: NodeModel) => NodeModel) =>
            ops.patchNodes((prev) => prev.map((n) => (n.id === id ? updater(n) : n))),
    };
    const actions: LineAction[] = diffLineActions(prevConnections, nextConnections, nodes);
    if (!actions.length) return false;

    /** 本次要触发的识别：图片节点 → 目标表（**由线决定，不再猜**） */
    const recognitionTargets: { imageNodeId: string; reviewNodeId: string }[] = [];
    /** 本次要清空的核对表（按来源精确清；没有来源信息的走整表清） */
    const clearTargets: { reviewNodeId: string; fromNodeId: string }[] = [];
    /** 本次要终止的上游生产 */
    const cancelSources: string[] = [];
    /** 本次要提取轮廓的节点（去重：同一张轮廓卡被两条线同时改动也只跑一次） */
    const contourTargets: string[] = [];
    /** 本次要清空几何的轮廓节点（断开底图那条线） */
    const contourClearGeometry: string[] = [];
    /** 本次只清绑定的轮廓节点（断开核对表那条线，**几何保留**） */
    const contourClearBindings: string[] = [];

    for (const action of actions) {
        if (action.kind === "produce") {
            const fromNode = nodes.find((n) => n.id === action.fromNodeId);
            if (!fromNode) continue;
            // 图片 → 核对表：登记为识别目标（执行体只按线走）
            if (fromNode.nodeType === BUSINESS_NODE_TYPES.templateImage) {
                recognitionTargets.push({ imageNodeId: action.fromNodeId, reviewNodeId: action.toNodeId });
            }
            // DXF → 核对表：由 syncBusinessData 负责写行（它是持续同步源），这里不重复
            // 核对表 → 用料表：由下面的连体同步负责
        } else if (action.kind === "clearSource") {
            clearTargets.push({ reviewNodeId: action.toNodeId, fromNodeId: action.fromNodeId });
        } else if (action.kind === "cancelProduction") {
            cancelSources.push(action.fromNodeId);
        } else if (action.kind === "extractContours") {
            if (!contourTargets.includes(action.toNodeId)) contourTargets.push(action.toNodeId);
        } else if (action.kind === "clearContours") {
            if (!contourClearGeometry.includes(action.toNodeId)) contourClearGeometry.push(action.toNodeId);
        } else if (action.kind === "clearBindings") {
            if (!contourClearBindings.includes(action.toNodeId)) contourClearBindings.push(action.toNodeId);
        }
    }

    // ① 清空（**只清下游，不动上游** —— 用户裁定 A，符合常规语义）
    //    · 图片/DXF → 核对表 删线：清**核对表**的行（图片/DXF 自己的文件仍在）
    //    · 核对表 → 用料表 删线：清**用料表**里该来源的行（核对表自己的数据保留）
    for (const target of clearTargets) {
        const node = ops.getNodes().find((n) => n.id === target.reviewNodeId);
        if (!node) continue;
        // 核对表：清空它的行（= 这条线投递过来的数据消失）
        if (isReview(node)) {
            ops.patchNodes((prev) => prev.map((n) => (n.id === target.reviewNodeId ? clearReviewRows(n) : n)));
        }
        // 用料表：由下面的 ④ 连体同步负责（syncSheetRows 会移除该来源贡献的行）
    }

    // ①½ 轮廓：断开的那两条线各自清**自己投递的东西**（先清再提，避免新结果被旧清除抹掉）
    //   · 底图线没了 → 清几何（含绑定，因为绑定依附在几何上）
    //   · 表线没了   → 只清绑定，几何保留（它来自底图那条线，与本条线无关）
    for (const contourId of contourClearGeometry) clearContoursOfNode(contourId, contourPort);
    for (const contourId of contourClearBindings) clearBindingsOfNode(contourId, contourPort);

    // ② 终止上游生产（删线 → 这张图不用提取了）
    for (const fromNodeId of cancelSources) {
        const stillConnected = ops.getConnections().some((c) => c.from === fromNodeId || c.to === fromNodeId);
        if (stillConnected) continue; // 还有别的线连着它 → 不终止
        const upstream = ops.getNodes().find((n) => n.id === fromNodeId);
        const taskId = String(upstream?.run?.taskId || "");
        if (!taskId) continue;
        const ref = imageInputOfNode(upstream ?? ({} as NodeModel))?.ref ?? "";
        try {
            // 只取消"这一张图"（后端 cancel-item）；没有 ref 就整体取消
            if (ref) await getBackend().cancelRecognitionItem(taskId, `p|${ref.replace(/^\/uploads\//, "")}`);
            else await getBackend().cancelRecognition(taskId);
        } catch {
            // 取消失败不影响本地清理（后端任务会自己跑完并被丢弃）
        }
    }

    // ③ 触发识别（严格按线给的目标表）
    if (recognitionTargets.length) {
        const images = recognitionTargets
            .map((t) => {
                const node = ops.getNodes().find((n) => n.id === t.imageNodeId);
                const input = node ? imageInputOfNode(node) : null;
                return input ? { input, imageNodeId: t.imageNodeId } : null;
            })
            .filter((x): x is { input: ReturnType<typeof imageInputOfNode> & object; imageNodeId: string } => Boolean(x));
        if (images.length) {
            void runBatchRecognition({
                images: images.map((x) => x.input),
                ops,
                canvasId,
                modelNumber,
                targets: recognitionTargets.filter((t) => images.some((x) => x.imageNodeId === t.imageNodeId)),
            });
        }
    }

    // ③½ DXF → 核对表：写行 + 空余尺寸
    //   原来这是 EditorStage 里一个**每帧跑**的独立 effect（syncBusinessData）——
    //   它不管线在不在，删线后下一帧又会把行写回来（用户实测"删了线数据还在"的真身）。
    //   现在改成**只在连线变化时**执行一次，且由规则表驱动（DXF→核对表 就是一条线规则）。
    {
        const currentNodes = ops.getNodes();
        const synced = syncBusinessData(currentNodes, ops.getConnections());
        if (synced) ops.patchNodes(() => synced);
    }

    // ④ 用料表连体同步（连线变了 → 汇总/移除来源行）
    const sheets = ops.getNodes().filter((n) => String(n.nodeType || "").endsWith(".sheet"));
    for (const sheet of sheets) {
        const base = ops.getNodes();
        const current = sheetRowSource.rowsOf(sheet);
        const synced = syncSheetRows(base, ops.getConnections(), sheet.id, current, isReview, rowsOfReview);
        if (synced === current) continue;
        ops.patchNodes((prev) => prev.map((n) => (n.id === sheet.id ? sheetRowSource.commitRows(n, synced) : n)));
    }
    // ⑤ 提取轮廓（连上 模板图片→轮廓 / 核对表→轮廓 时）
    //
    //   顺序讲究：**先把"连线解析出来的来源"算进节点**，再让执行体从字段读 ——
    //   执行体永远不去查连线，这样删除中的瞬间不会有二套真相。
    //
    //   ★ 这里**绝对不能**"写完再 getNodes() 读回来"（2026-11-08 实测过的真 bug）：
    //     ops.patchNodes 在真实运行时是 setNodes((p) => fn(p))，**不会立即生效**，
    //     回读拿到的是 effect 闭包里的旧数组（没有刚写的 source）→ 执行体判定 no-source
    //     → 界面上就是"连了线但一直未接底图"。
    //     正确做法：纯函数算出新节点 → 写下去 → **用算出来的那个节点**继续干活。
    for (const contourId of contourTargets) {
        const nodesNow = ops.getNodes();
        const connsNow = ops.getConnections();
        /**
         * 铁律一（线只传数据 / 全收）：**取全部上游位图**，不再有"只取第一张"和优先级规则。
         * 两张图连进来就是两次提取，各成一帧。
         */
        const sources = resolveContourSources(nodesNow, connsNow, contourId);
        const current = nodesNow.find((n) => n.id === contourId);
        if (!current) continue;

        /**
         * 帧集合按来源重建（纯函数）：同路径的帧保留原几何/状态，新来源建空帧、消失的来源丢帧。
         * 必须**先用返回值继续干活**，不能写完再 getNodes() 回读 ——
         * 跨 React 异步 setState 读到的是旧值（2026-11-08 踩过：卡片永远"未接底图"）。
         */
        const adopted = withSources(current, sources);
        // 指纹没变、也不欠补提 → 跳过（用户可能刚手工改过几何，白跑一次等于覆盖他的成果）
        if (!adopted.changed && !contourNeedsRecovery(current)) continue;
        const adoptedNode = adopted.node;
        if (adopted.changed) contourPort.updateNode(contourId, () => adoptedNode);

        const rowsInfo = resolveContourReviewRows(nodesNow, connsNow, contourId);
        await extractContoursIntoNode({
            node: adoptedNode,
            port: contourPort,
            params: contourParamsOf(businessOf(adoptedNode)?.contour),
            rows: rowsInfo?.rows ?? null,
            // 行只属于一张图（sync.fromSha）→ 只有这一帧参与配对，其它帧只提轮廓
            reviewImagePath: rowsInfo?.imagePath ?? "",
        });
    }

    // 指纹用作下一次"内容是否变"的判据（由 EditorStage 的同步 effect 维护，这里只刷新一次）
    void sheetSourceFingerprint;

    return true;
}