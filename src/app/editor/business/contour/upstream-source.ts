/**
 * upstream-source.ts —— 「轮廓节点该描哪张图」的**唯一解析实现**（纯函数，零 React 零 IO）
 *
 * ══ 三条防漂移硬规则（用户 2026-11-08 要求：架构做稳固，尤其上游数据流不要漂移）══
 *
 *  规则 1：**来源只有一个真相** = `params.business.contour.source`
 *     · 只有"连线变化"这一件事发生时才查连线并写入该字段；
 *     · 卡片渲染、提取执行体**一律只读该字段**，绝不回头查连线。
 *     为什么：两处都查连线 = 两套真相。连线在删除那一瞬是"不存在"状态，
 *     谁在这个瞬间去查连线，谁就会得出错误的下游结论（实测踩过：识别链路自己查连线
 *     → 删线重连时多建一张核对表）。同样的错不能在轮廓上重犯。
 *
 *  规则 2：**来源指纹**决定要不要重提取（`contourSourceKey`）
 *     · 指纹相同 → 什么都不做（不重提、更不清用户手改的轮廓）
 *     · 指纹变了 → 换图了 → 清几何 + 重新提取
 *     · 来源没了 → 连线被删 → 清几何（线断数据消失，与核对表同一语义）
 *
 *  规则 3：**参数指纹**与来源指纹分开判（params.ts 的 contourParamsFingerprint）
 *     换图要重提（几何必然不同）；改参数**不自动**重提（用户裁定：点按钮才重跑），
 *     两个判据混成一个就会出现"改个滑块把用户手工成果冲掉"。
 *
 * ══ 与源项目的差异（有意为之）══
 *   · 源项目有两个存储口径（后端附件 path / 浏览器 IndexedDB storageKey），
 *     我们只有后端附件一种 → 不做 `kind:"local"` 分支（留永远走不到的分支就是留死代码）。
 *   · 源项目把来源平铺在 metadata.contourImage / contourImageStorageKey，
 *     我们收在 params.business.contour.source（本工程业务数据只有一个命名空间）。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { businessOf, type BusinessContourSource } from "../types";
import type { ReviewRow } from "../reviewRows";

/** 能当底图的节点类型：模板图片 / 产品主图（都是位图） */
const BITMAP_SOURCE_TYPES: readonly string[] = [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.productImage];

/**
 * 从一个"输入类节点"取出它的位图附件。
 * 取不到返回 null —— **不猜、不兜底成别的图**（宁可提示"没来源"，也不要描错图）。
 *
 * ⚠ DXF 有意返回 null：它是矢量文件不是位图，不能当底色解码。
 *   源项目 BUSINESS_FLOW 允许 `Dxf → Contour`，但它的 upstream-source 里 DXF 拿不到底图
 *   （注释原文「它的裁片几何本身就是轮廓，走另一条路」）—— 这是源项目既有状态，
 *   我们照搬事实，不擅自"帮它圆场"。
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
 * 解析轮廓节点的底图来源（沿连线找，**穿透一层核对表**）。
 *
 * 数据链（用户口径）：
 *   轮廓 ← 模板图片/产品主图                （直连底图）
 *   轮廓 ← 核对表 ← 模板图片/产品主图        （主路径：一张核对表一个轮廓节点）
 *
 * ★ 扫描**全部入线**，不是取第一条：
 *   轮廓合法地有两个输入孔（底图 + 行），所以"模板图片→轮廓"和"核对表→轮廓"
 *   两条线可以同时存在。只取 connections 里的第一条 = 结果取决于数组顺序，
 *   用户拖动连线先后不同就会拿到不同的底图 —— 这是不稳定，不是解析。
 *   优先级（确定、与顺序无关）：**直连的位图 > 经核对表穿透找到的位图**。
 *
 * @param nodes       当前画布全部节点
 * @param connections 当前画布全部连线
 * @param contourNodeId 轮廓节点 id
 * @returns 找到的底图来源；找不到返回 null（调用方据此提示，不猜）
 */
export function resolveContourSource(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): BusinessContourSource | null {
    if (!contourNodeId) return null;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const inbound = connections.filter((c) => c.to === contourNodeId).map((c) => byId.get(c.from)).filter(Boolean) as NodeModel[];
    if (!inbound.length) return null;

    // ① 优先：直接连过来的位图节点
    for (const upstream of inbound) {
        const direct = bitmapSourceOf(upstream);
        if (direct) return direct;
    }

    // ② 再：上游是核对表 → 穿透一层找它的输入节点（一张核对表只该有一条入线，
    //    但这里同样不假设顺序：逐条试，找到位图为止）
    for (const upstream of inbound) {
        if (upstream.nodeType !== BUSINESS_NODE_TYPES.review) continue;
        const inner = connections
            .filter((c) => c.to === upstream.id)
            .map((c) => byId.get(c.from))
            .filter(Boolean) as NodeModel[];
        for (const candidate of inner) {
            const found = bitmapSourceOf(candidate);
            if (found) return found;
        }
    }
    return null;
}

/**
 * 解析轮廓节点的**上游核对表**（行绑定的输入；与找底图刻意分开）。
 *
 * 为什么不合并成一个函数：找底图要"穿透核对表继续往上"，找行要"停在核对表上"，
 * 终点不同；合在一起两边都难读（源项目同样拆成两个函数，同口径）。
 *
 * 三种返回情况的区分是刻意的（用户界面要能分别提示）：
 *   · null                    → 上游不是核对表（直连图片 / 没连线）→ 提示"从核对表连线"
 *   · { reviewNodeId, rows: [] } → 有表但一行都没有 → 提示"核对表还没识别出行"
 *   · { reviewNodeId, rows: [...] } → 正常
 */
export function resolveContourReviewRows(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): { reviewNodeId: string; rows: ReviewRow[] } | null {
    if (!contourNodeId) return null;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    // 与 resolveContourSource 同样：扫全部入线找核对表，不取"第一条"（顺序不稳）
    const review = connections
        .filter((c) => c.to === contourNodeId)
        .map((c) => byId.get(c.from))
        .find((n) => n?.nodeType === BUSINESS_NODE_TYPES.review);
    if (!review) return null;
    const rows = businessOf(review)?.rows;
    return { reviewNodeId: review.id, rows: Array.isArray(rows) ? rows : [] };
}

/**
 * 来源指纹（规则 2 的判据）。
 * 只用附件路径 —— 路径变了就是换图；同一附件被两个节点引用也是同一份图（合理）。
 */
export function contourSourceKey(source: BusinessContourSource | null | undefined): string {
    return source?.path ?? "";
}

/**
 * 从节点自身还原底图来源（**卡片渲染唯一入口**，规则 1）。
 * 只读 params.business.contour.source，不查连线。
 */
export function contourSourceOfNode(node: NodeModel | null | undefined): BusinessContourSource | null {
    const stored = businessOf(node ?? undefined as never)?.contour?.source;
    if (!stored || typeof stored.path !== "string" || !stored.path) return null;
    return {
        nodeId: String(stored.nodeId ?? ""),
        path: stored.path,
        mimeType: String(stored.mimeType || "image/png"),
    };
}

/**
 * 连线变化时该对轮廓做什么（规则 2 + 规则 3 的判定表，**唯一决策处**）。
 *
 * 输入"卡片上已存的来源指纹"与"按连线新解析出来的来源"，输出该做哪件事：
 *   · keep        上游没变（含"解析不到但本来也没有"）→ 什么都不做
 *   · adopt       卡片还没有来源，现在解析到了 → 记下来源，可以提取
 *   · re-extract  来源换了另一张图 → 清几何 + 重新提取
 *   · clear       来源没了（连线被删）→ 清几何（线断数据消失）
 *
 * 为什么单独成函数而不是写在 effect 里：这是"数据流会不会漂"的**判定核心**，
 * 必须能被纯函数断言覆盖（否则只能靠人眼看，改一次就要重新人肉验一遍）。
 */
export type ContourSourceDecision =
    | { kind: "keep" }
    | { kind: "adopt"; source: BusinessContourSource }
    | { kind: "re-extract"; source: BusinessContourSource }
    | { kind: "clear" };

export function decideContourSource(
    storedKey: string | undefined,
    resolved: BusinessContourSource | null,
): ContourSourceDecision {
    const had = (storedKey ?? "").length > 0;
    if (!resolved) {
        // 现在解析不到来源：之前有 → 连线被删 → 清；之前也没有 → 无事可做
        return had ? { kind: "clear" } : { kind: "keep" };
    }
    const nextKey = contourSourceKey(resolved);
    if (!had) return { kind: "adopt", source: resolved };
    if (nextKey === storedKey) return { kind: "keep" };
    return { kind: "re-extract", source: resolved };
}

/**
 * 上游换过图、但轮廓还指着旧图 —— **只检测，不自动重提**（用户 2026-11-08 裁定）。
 *
 * 场景：你在一张模板图片卡上重新上传了另一张图（附件路径变了），但**线没动**。
 * 因为"只有连线变化才是事件源"，轮廓不会自己重跑，于是它描的还是旧图。
 * 用户原话：「这个属于边界很少见，提示即可，不要做了」→
 *   所以这里**只返回一条提示信息**，由卡片状态行显示"底图已更换，请重新提取"，
 *   绝不偷偷重跑（偷偷重跑会覆盖用户可能已经手工调整过的轮廓，代价比不提示大）。
 *
 * 判定复用决定表（decideContourSource），不另写一套比较逻辑 —— 单一 owner。
 *
 * @returns 需要提示时返回新旧路径；一切正常/没有来源时返回 null（不打扰）
 */
export function contourSourceMismatch(
    node: NodeModel | null | undefined,
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): { storedPath: string; currentPath: string } | null {
    const stored = businessOf(node ?? undefined as never)?.contour;
    const storedKey = String(stored?.sourceKey ?? "");
    if (!storedKey) return null; // 从来没有来源 → 不是"换了"，是"还没连"，不提示
    const resolved = resolveContourSource(nodes, connections, contourNodeId);
    const decision = decideContourSource(storedKey, resolved);
    if (decision.kind !== "re-extract") return null; // 同图 / 没来源(删线已有别的路径处理) 都不提示
    return { storedPath: storedKey, currentPath: decision.source.path };
}