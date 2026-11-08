/**
 * upstream-source.ts —— 轮廓节点的**上游解析唯一 owner**
 *
 * ══ 契约层两条铁律在这里的落点（docs/节点体系-契约层.md 第五节）══
 *
 * 【铁律一 · 线只传数据：全收】
 *   `image` 端口已声明 `media.image[] + multiple:true` → 上游来 N 张图就收 N 张。
 *   本文件返回**全部**来源，**不再有"直连优先于穿透"这种优先级规则** ——
 *   那种规则让结果取决于用户拖线先后，是节点级补丁，已删除。
 *
 * 【铁律二 · 数据自带归属身份】
 *   核对表的行只属于**一张确定的图**：`business.sync.fromSha`（识别时写入的附件路径）。
 *   行框 `row.box` 是那张图的归一化坐标 → 配对只能在"path === fromSha"那一帧里做。
 *   所以本文件除了给出来源，还要给出 `reviewImagePath`（行所属的图），交给提取器过滤。
 *
 * ══ 主路径（用户口径：正常操作大部分时间）══
 *   模板图片/产品主图 → 核对表 → 轮廓
 *   轮廓 ← 核对表：拿行（rows），图靠**穿透一层**核对表拿它自己的那张图。
 */
import { businessOf, type BusinessContourSource, type BusinessContour } from "../types";
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "../plugin";
import type { ReviewRow } from "../reviewRows";
import { framesKeyOf } from "./frames";

/** 能当底图的节点类型：模板图片 / 产品主图（都是位图） */
const BITMAP_SOURCE_TYPES: readonly string[] = [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.productImage];

/**
 * 从一个"位图节点"取出它的附件。
 * 取不到返回 null —— **不猜、不兜底成别的图**（宁可提示"没来源"，也不要描错图）。
 *
 * ⚠ DXF 有意返回 null：它是矢量文件不是位图，不能当底色解码。
 *   源项目 BUSINESS_FLOW 允许 `Dxf → Contour`，但它的 upstream-source 里 DXF 拿不到底图
 *   （注释原文「它的裁片几何本身就是轮廓，走另一条路」）—— 照搬事实，不擅自"帮它圆场"。
 */
export function bitmapSourceOf(node: NodeModel | undefined): BusinessContourSource | null {
    if (!node) return null;
    if (!BITMAP_SOURCE_TYPES.includes(node.nodeType ?? "")) return null;
    const path = String(businessOf(node)?.attachment?.path ?? "").trim();
    if (!path) return null;
    return {
        nodeId: node.id,
        path,
        mimeType: String(businessOf(node)?.attachment?.mimeType ?? "image/png"),
    };
}

/**
 * 核对表的行**属于哪张图**（强绑定凭据）。
 *
 * `business.sync.fromSha` = 识别这批行时用的那张图的附件路径（recognition.ts 写入）。
 * 配对的坐标系归它就是它，不靠猜、不靠顺序。
 */
export function reviewImagePathOf(review: NodeModel | undefined | null): string {
    if (!review) return "";
    return String(businessOf(review)?.sync?.fromSha ?? "").trim();
}

/** 轮廓节点的全部直属入线（按连线顺序，稳定） */
function inboundNodes(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): NodeModel[] {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return connections
        .filter((c) => c.to === contourNodeId)
        .map((c) => byId.get(c.from))
        .filter(Boolean) as NodeModel[];
}

/**
 * 解析轮廓节点的**全部底图来源**（铁律一：全收，无优先级）。
 *
 * 规则（两层，都不涉及"谁优先"）：
 *   ① 直属入线里的位图节点 → 每张图一条来源（N 张就有 N 条）
 *   ② 若直属一张位图都没有 → 穿透一层：每个入线的核对表，用它自己的那张图
 *      （`sync.fromSha`）作为来源；核对表没有 fromSha 时再看它上游的位图
 *
 * @returns 来源数组（可能为空 = 还没接底图）；顺序 = 连线顺序（稳定，不决定优先级）
 */
export function resolveContourSources(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): BusinessContourSource[] {
    if (!contourNodeId) return [];
    const inbound = inboundNodes(nodes, connections, contourNodeId);
    if (!inbound.length) return [];

    // ① 直属位图：全部收下（同一节点重复连线只算一次）
    const seenNode = new Set<string>();
    const direct: BusinessContourSource[] = [];
    for (const upstream of inbound) {
        const src = bitmapSourceOf(upstream);
        if (!src || seenNode.has(src.nodeId)) continue;
        seenNode.add(src.nodeId);
        direct.push(src);
    }
    if (direct.length) return direct;

    // ② 穿透一层核对表：它自己的那张图（fromSha）才是行数据的宿主图
    const seenPath = new Set<string>();
    const throughReview: BusinessContourSource[] = [];
    for (const upstream of inbound) {
        if (upstream.nodeType !== BUSINESS_NODE_TYPES.review) continue;
        const path = reviewImagePathOf(upstream);
        if (path && !seenPath.has(path)) {
            seenPath.add(path);
            throughReview.push({
                // nodeId 用核对表节点 id：同一张核对表重连，帧 id 不变，轮廓不丢
                nodeId: upstream.id,
                path,
                mimeType: String(businessOf(upstream)?.attachment?.mimeType || "image/png"),
            });
        }
        // 核对表没有 fromSha（还没识别过）→ 看它上游的位图
        for (const inner of inboundNodes(nodes, connections, upstream.id)) {
            const src = bitmapSourceOf(inner);
            if (!src || seenPath.has(src.path)) continue;
            seenPath.add(src.path);
            throughReview.push(src);
        }
    }
    return throughReview;
}

/**
 * 解析轮廓节点的**上游核对表**（行绑定的输入；与找底图刻意分开）。
 *
 * 为什么不合并成一个函数：找底图要"穿透核对表继续往上"，找行要"停在核对表上"，
 * 终点不同；合在一起两边都难读（源项目同样拆成两个函数，同口径）。
 *
 * 三种返回情况的区分是刻意的（界面要能分别提示）：
 *   · null                      → 上游没有核对表 → 提示"从核对表连线"
 *   · { reviewNodeId, rows: [] } → 有表但一行都没有 → 提示"核对表还没识别出行"
 *   · { reviewNodeId, rows }     → 正常
 */
export function resolveContourReviewRows(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): { reviewNodeId: string; rows: ReviewRow[]; imagePath: string } | null {
    if (!contourNodeId) return null;
    const review = inboundNodes(nodes, connections, contourNodeId).find(
        (n) => n.nodeType === BUSINESS_NODE_TYPES.review,
    );
    if (!review) return null;
    const biz = businessOf(review);
    const rows = biz?.rows;
    return {
        reviewNodeId: review.id,
        rows: Array.isArray(rows) ? rows : [],
        // 行所属的图（强绑定）—— 配对时只认这一帧
        imagePath: reviewImagePathOf(review),
    };
}

/** 帧来源指纹（= frames.framesKeyOf，单一实现在 frames.ts） */
export function contourSourcesKey(sources: readonly BusinessContourSource[]): string {
    return framesKeyOf(sources);
}

/**
 * 连线变化时该对轮廓做什么（**唯一决策处**）。
 *
 *   · keep     上游帧集合没变 → 什么都不做（不重提、不清用户手改）
 *   · rebuild  帧集合变了（增减图 / 换图）→ 按新来源重建帧，新帧等提取
 *   · clear    来源没了（线全被删）→ 清帧（线断数据消失）
 *
 * 与旧版的区别：旧版是"单张图 + 优先级"，现在只比较**帧来源指纹**，
 * 谁的顺序都不影响结果（指纹按连线顺序拼接，输入稳定）。
 */
export type ContourSourcesDecision =
    | { kind: "keep" }
    | { kind: "rebuild"; sources: BusinessContourSource[] }
    | { kind: "clear" };

export function decideContourSources(storedKey: string | undefined, sources: readonly BusinessContourSource[]): ContourSourcesDecision {
    const had = (storedKey ?? "").length > 0;
    if (!sources.length) return had ? { kind: "clear" } : { kind: "keep" };
    const nextKey = contourSourcesKey(sources);
    if (!had) return { kind: "rebuild", sources: [...sources] };
    if (nextKey === storedKey) return { kind: "keep" };
    return { kind: "rebuild", sources: [...sources] };
}

/** 卡片渲染只读节点自身的帧来源指纹（规则 1：不回头查连线） */
export function storedSourcesKeyOf(data: BusinessContour | undefined | null): string {
    return String(data?.framesKey ?? "");
}

/**
 * 上游换过图、但轮廓还指着旧图 —— **只检测，不自动重提**（用户 2026-11-08 裁定）。
 *
 * 场景：在模板图片卡上重新上传了另一张图（附件路径变了），但**线没动**。
 * 因为"只有连线变化才是事件源"，轮廓不会自己重跑，于是它描的还是旧图。
 * 用户原话：「这个属于边界很少见，提示即可，不要做了」→
 *   所以这里**只返回一条提示**，由卡片状态行显示"底图已更换，请重新提取"，
 *   绝不偷偷重跑（偷偷重跑会覆盖用户可能已经手工调整过的轮廓）。
 */
export function contourSourceMismatch(
    node: NodeModel | null | undefined,
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): { storedPath: string; currentPath: string } | null {
    const storedKey = storedSourcesKeyOf(businessOf(node ?? (undefined as never))?.contour);
    if (!storedKey) return null; // 从来没有来源 → 不是"换了"，是"还没连"，不提示
    const sources = resolveContourSources(nodes, connections, contourNodeId);
    const decision = decideContourSources(storedKey, sources);
    if (decision.kind !== "rebuild") return null; // 同图 / 没来源(删线另有路径处理) 都不提示
    return { storedPath: storedKey.split("\u0000").join(" + "), currentPath: sources.map((s) => s.path).join(" + ") };
}