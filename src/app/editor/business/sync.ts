/**
 * 「DXF → 核对表」数据同步 —— 连线就是解析开关。
 *
 * 【标的机制（已读原文，不是推测）】
 *   · `Xi` 建线成功后调 `Op`（L60796）→ 目标是 table 时跑 `Tf`（L59741）按**连线派生**输入
 *   · `Vb` 删线后同样走 `Op/Io` 递归清理 → **线没了，来自上游的数据就没了**
 *   · BodyContext 注释 `br L60450`：按连线判断「输入项是否仍由上游提供」
 *
 * 【因此本模块的规则】
 *   1. **有连线**且上游 DXF 已解析出行 → 把行写进核对表（标准表格模型，与手改同一条链）
 *   2. **同一份图纸不重写**（记 `business.sync.fromSha`）—— 否则会把用户手改的格子反复冲掉
 *   3. **连线被删** → 这张表里当初同步来的行**清空**（数据跟随连线，用户口径）
 *   4. 只有「当初是同步来的」才清；用户自己手敲的空表**不动**（sync 为空即不碰）
 *
 * 【为什么不在视图层每帧补线】
 *   连线是「创建那一刻的事件」（源项目 attachment-connections / dxf-import 都是建卡同批
 *   connect 一次）。做成每帧维持 = 用户删不掉线（删了下一帧又被补回来）。实测踩过。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { REVIEW_HEADERS } from "./reviewRows";
import { REVIEW_COLUMN_WIDTHS, isReviewTable } from "./reviewTable";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { businessOf, withBusiness } from "./types";

/** 同步凭据：记在核对表上，用来判断「这份上游数据是不是已经写过了」 */
export type ReviewSync = {
    /** 数据来源卡片 id */
    fromCardId: string;
    /** 来源图纸指纹（DXF 的 sourceSha256） */
    fromSha: string;
    /** 写盘时间（仅记录，不参与判断） */
    at: number;
};

/** 把表格数据写进标准模型（protocolParams.table + node.data 两处同步，与 tableOps 一致） */
function writeTable(node: NodeModel, columns: string[], rows: string[][]): NodeModel {
    const params = (node.params ?? {}) as Record<string, unknown>;
    const pp = (params.protocolParams ?? {}) as Record<string, unknown>;
    const table = (pp.table ?? {}) as Record<string, unknown>;
    const next: NodeModel = {
        ...node,
        params: {
            ...params,
            protocolParams: {
                ...pp,
                table: { ...table, kind: "table", version: 1, columns, rows, columnWidths: REVIEW_COLUMN_WIDTHS.slice() },
            },
        },
        data: { ...(node.data as object | undefined), columns, rows } as NodeModel["data"],
    };
    return next;
}

/**
 * 把 rows 写进核对表的标准表格模型，并记下同步凭据。
 * （Agent 上传路径也用它：建卡同批把行落好，等价源项目 dxf-import 的 metadata.reviewRows）
 */
export function writeRowsIntoReviewNode(node: NodeModel, rows: string[][], sync: ReviewSync): NodeModel {
    const columns = REVIEW_HEADERS.slice();
    // 行一律按 12 列归一化（多截少补），避免上游列数与业务列数不一致时错位
    const normalized = rows.map((row) => columns.map((_c, i) => String(row[i] ?? "")));
    return withBusiness(writeTable(node, columns, normalized), { role: "review", sync });
}

/**
 * 连线断了：把当初同步来的行清空（保留 12 列表头），并抹掉同步凭据。
 * 抹掉凭据是为了「重连时能再写一次」，也避免后续误清用户手敲的数据。
 */
function clearSyncedRows(node: NodeModel): NodeModel {
    const columns = REVIEW_HEADERS.slice();
    const biz = { ...(businessOf(node) ?? {}) } as Record<string, unknown>;
    delete biz.sync;
    const cleared = writeTable(node, columns, []);
    return {
        ...cleared,
        params: { ...((cleared.params ?? {}) as Record<string, unknown>), business: biz },
    };
}

/**
 * 扫一遍节点与连线，按「连线 = 解析开关」同步所有核对表。
 *
 * @returns 有改动时返回新的 nodes 数组；无改动返回 null（调用方据此跳过 setState，避免自激）
 */
export function syncDxfRowsIntoReviews(nodes: NodeModel[], connections: ConnectionModel[]): NodeModel[] | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const patches = new Map<string, NodeModel>();

    for (const node of nodes) {
        if (!isReviewTable(node)) continue;
        const sync = businessOf(node)?.sync;

        // 上游：连到这张核对表、且是已解析出行的 DXF 卡
        const upstream = connections
            .filter((c) => c.to === node.id)
            .map((c) => byId.get(c.from))
            .find((n): n is NodeModel => {
                if (!n || n.nodeType !== BUSINESS_NODE_TYPES.dxf) return false;
                const biz = businessOf(n);
                return !!biz?.rows?.length && !!biz?.dxf?.sourceSha256;
            });

        if (upstream) {
            const biz = businessOf(upstream)!;
            const sourceSha = biz.dxf!.sourceSha256!;
            // 已经同步过同一份图纸 → 不重写（保护用户手改）
            if (sync && sync.fromSha === sourceSha && sync.fromCardId === upstream.id) continue;
            patches.set(
                node.id,
                writeRowsIntoReviewNode(node, (biz.rows ?? []).map((r) => r.c), {
                    fromCardId: upstream.id,
                    fromSha: sourceSha,
                    at: Date.now(),
                }),
            );
            continue;
        }

        // 没有可用上游连线：只有「当初是同步来的」才清（用户手敲的表不动）
        if (sync?.fromCardId) {
            patches.set(node.id, clearSyncedRows(node));
        }
    }

    if (!patches.size) return null;
    return nodes.map((n) => patches.get(n.id) ?? n);
}
