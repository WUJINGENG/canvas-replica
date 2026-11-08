/**
 * flow/queries.ts —— 卡片层用的**只读查询**（不写任何数据）。
 *
 * 为什么单独一个文件：
 *   卡片（contourNode / SheetBizNode / reviewNode ...）需要显示"我现在接到了什么"，
 *   但它们**不该自己扫连线**（那会变成第三套"取上游"）。所以统一问这里。
 *
 * 这里所有数据都来自 flow/source.collectInboundSources（唯一实现），
 * 卡片拿到的就是"数据流动层看到的同一份上游"。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import type { ReviewRow } from "../reviewRows";
import { businessOf } from "../types";
import { framesKeyOf } from "../contour/frames";
import type { BusinessContourSource } from "../types";
import { collectInboundSources, nodeTypeOf, type FlowSource } from "./source";
import { SOURCE_PRODUCERS } from "./producers";

/** 某节点当前的全部上游原始数据 */
export function sourcesOfNode(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
): FlowSource[] {
    return collectInboundSources(nodes, connections, nodeId, SOURCE_PRODUCERS);
}

/** 把 rows 类来源解析成"行 + 行所属的底图路径"（轮廓绑定/配对用）*/
export function rowsContextOf(
    nodes: readonly NodeModel[],
    sources: readonly FlowSource[],
): { reviewNodeId: string; rows: ReviewRow[]; imagePath: string } | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    // 取第一张带来行的核对表（与既有实现同口径：一行属于一张图）
    const rowSource = sources.find((s) => s.sourceKind === "rows");
    if (!rowSource) return null;
    const rows: ReviewRow[] = sources
        .filter((s) => s.sourceKind === "rows" && s.fromNodeId === rowSource.fromNodeId)
        .map((s) => {
            const payload = s.payload as { rid?: string; c?: string[]; box?: number[] };
            return {
                rid: String(payload.rid ?? s.identity),
                c: (payload.c ?? []).slice(),
                ...(Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box as ReviewRow["box"] } : {}),
            };
        });
    const review = byId.get(rowSource.fromNodeId);
    const imagePath = String(
        (businessOf(review ?? ({} as never)) as { sync?: { fromSha?: string } } | undefined)?.sync?.fromSha ?? "",
    );
    return { reviewNodeId: rowSource.fromNodeId, rows, imagePath };
}

/** 轮廓卡：当前帧来源（用于展示/比对）*/
export function contourSourcesOf(sources: readonly FlowSource[], nodes: readonly NodeModel[]): BusinessContourSource[] {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const out: BusinessContourSource[] = [];
    const seen = new Set<string>();
    for (const s of sources) {
        let source: BusinessContourSource | null = null;
        if (s.sourceKind === "image") {
            source = {
                nodeId: s.fromNodeId,
                path: s.identity,
                mimeType: String((s.payload as { mimeType?: string }).mimeType ?? "image/png"),
            };
        } else if (s.sourceKind === "rows") {
            const review = byId.get(s.fromNodeId);
            const path = String(
                (businessOf(review ?? ({} as never)) as { sync?: { fromSha?: string } } | undefined)?.sync?.fromSha ?? "",
            );
            if (path) {
                source = {
                    nodeId: s.fromNodeId,
                    path,
                    mimeType: String(
                        (businessOf(review ?? ({} as never)) as { attachment?: { mimeType?: string } } | undefined)
                            ?.attachment?.mimeType ?? "image/png",
                    ),
                };
            }
        }
        if (!source || seen.has(source.path)) continue;
        seen.add(source.path);
        out.push(source);
    }
    return out;
}

/**
 * 轮廓卡：上游换过底图、但轮廓还指着旧图 → 只提示不重跑（用户 2026-11-08 裁定）。
 * 判据：节点里记的帧来源指纹 ≠ 当前来源指纹。
 */
export function contourMismatchOf(
    node: NodeModel | null | undefined,
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): { storedPath: string; currentPath: string } | null {
    const storedKey = String(businessOf(node ?? ({} as never))?.contour?.framesKey ?? "");
    if (!storedKey) return null; // 从来没连过 → 不是"换了"
    const sources = contourSourcesOf(sourcesOfNode(nodes, connections, contourNodeId), nodes);
    if (!sources.length) return null; // 线被删了走另一条路径
    const nextKey = framesKeyOf(sources);
    if (nextKey === storedKey) return null;
    return {
        storedPath: storedKey.split("\u0000").join(" + "),
        currentPath: sources.map((s) => s.path).join(" + "),
    };
}

/**
 * 哪些图片节点"该去识别"（纯数据判断，界面层直接用）。
 *
 * 判据（三条同时满足）：
 *   ① 它能产出 image 形态（= 是"带附件的图片节点"，按注册表判断，不硬编码类型）
 *   ② 它还没有任何 rows 形态（= 真身里没有识别结果）
 *   ③ 它当前不在"识别中/等待中"（避免重复派发同一个任务）
 *
 * ★ 这就是"上传即识别"的声明式实现：不依赖上传代码路径 ——
 *   上传、粘贴、复制画布……只要图片拿到附件且没结果，就会被这里选中。
 */
export function imagesNeedingRecognition(
    nodes: readonly NodeModel[],
): { nodeId: string; imagePath: string }[] {
    const out: { nodeId: string; imagePath: string }[] = [];
    for (const node of nodes) {
        const produce = SOURCE_PRODUCERS.get(nodeTypeOf(node));
        if (!produce) continue;
        const sources = produce(node);
        const image = sources.find((s) => s.sourceKind === "image");
        if (!image) continue; // 没附件 → 还没东西可识别
        if (sources.some((s) => s.sourceKind === "rows")) continue; // 已经有结果
        const status = String(node.run?.status ?? "");
        const taskId = String(node.run?.taskId ?? "");
        const startedAt = Number(node.run?.startedAt ?? 0);
        /**
         * 僵尸状态兜底：pending/running **却没有 taskId**（或已经跑太久）时，
         * 说明那次派发没落地/任务已丢 —— 不能当成"正在跑"，
         * 否则它永远不会被恢复、也不会被重发 → 卡片永远停在"提取中"。
         */
        const stale = startedAt > 0 && Date.now() - startedAt > 10 * 60 * 1000;
        const reallyRunning = (status === "running" || status === "pending") && !!taskId && !stale;
        if (reallyRunning) continue; // 真的在跑 → 别再发
        /* 已经失败过 → 不再自动重试（等用户手动触发）*/
        if (status === "failed" || status === "error") continue;
        out.push({ nodeId: node.id, imagePath: image.identity });
    }
    return out;
}

/**
 * 上游节点的运行态（**状态的唯一真相在生产方**，消费方读它显示）。
 *
 * 为什么需要：识别状态只写在图片节点上（生产方），核对表不再存副本 ——
 * 否则同一件事两处收尾，漏一处就"一个转圈一个失败"（本轮踩过）。
 *
 * @returns 第一个"有运行态"的上游节点的 run；都没有则 null
 */
export function upstreamRunOf(
    nodes: readonly NodeModel[],
    connections: readonly { from: string; to: string }[],
    nodeId: string,
): NodeModel["run"] | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const conn of connections) {
        if (conn.to !== nodeId) continue;
        const upstream = byId.get(conn.from);
        const status = String(upstream?.run?.status ?? "");
        if (status && status !== "idle") return upstream!.run ?? null;
    }
    return null;
}
