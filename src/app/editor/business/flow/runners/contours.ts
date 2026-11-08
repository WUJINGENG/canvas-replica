/**
 * flow/runners/contours.ts —— 执行「extract-contours」生产请求。
 *
 * 轮廓提取要解码图片（异步），所以是生产请求而不是同步 derive。
 *
 * 行数据（用于部件绑定）也在这里从**原始数据**取：
 *   轮廓接的核对表 → 它的行（sourceKind=rows）→ 用来绑 partRowId。
 *   行属于哪张图 = 该核对表记录的来源图路径（business.sync.fromSha）——
 *   这符合"数据自带归属身份"，不需要再猜。
 */
import { businessOf } from "../../types";
import { collectInboundSources } from "../source";
import { SOURCE_PRODUCERS } from "../producers";
import { registerTaskRunner } from "../tasks";
import { extractContoursIntoNode } from "../../contour/extract";
import { contourParamsOf } from "../../contour/params";
import type { FlowTask } from "../derive";

type ExtractTask = Extract<FlowTask, { kind: "extract-contours" }>;

registerTaskRunner("extract-contours", async (raw, ctx) => {
    const task = raw as ExtractTask;
    const nodes = ctx.ops.getNodes();
    const connections = ctx.ops.getConnections();
    const node = nodes.find((n) => n.id === task.targetNodeId);
    if (!node) return;

    /* 行的原始数据（来自连着的核对表）*/
    const sources = collectInboundSources(nodes, connections, node.id, SOURCE_PRODUCERS);
    const rowSources = sources.filter((s) => s.sourceKind === "rows" || s.sourceKind === "dxf");
    const rows = rowSources.map((s) => {
        const payload = s.payload as { rid?: string; c?: string[]; box?: number[] };
        return {
            rid: String(payload.rid ?? s.identity),
            c: (payload.c ?? []).slice(),
            ...(Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box } : {}),
        };
    });

    /**
     * 行所属的图：取第一个带行的核对表记录的来源图路径。
     * （多来源时各自的 fromSha 不同，配对按 frame.source.path === 该路径 精确落到那一帧）
     */
    const reviewNode = rowSources.length ? nodes.find((n) => n.id === rowSources[0].fromNodeId) : null;
    const reviewImagePath = String(
        (businessOf(reviewNode ?? ({} as never)) as { sync?: { fromSha?: string } } | undefined)?.sync?.fromSha ?? "",
    );

    await extractContoursIntoNode({
        node,
        port: { updateNode: ctx.updateNode },
        params: contourParamsOf(businessOf(node)?.contour),
        rows: rows.length ? (rows as never) : null,
        reviewImagePath,
    });
});
