/**
 * 「DXF → 核对表」数据同步 —— 源项目 BUSINESS_FLOW 的 `Dxf → [Review, Contour]` 那一段。
 *
 * 做什么：把上游 DXF 卡解析出的 12 列行，写进**下游核对表**的标准表格模型
 *   （`protocolParams.table.columns/rows` + `node.data`，与手改格子走同一条链）。
 *
 * 三条纪律：
 *   ① **只写一次**：核对表上记 `business.sync = { fromCardId, fromSha, at }`，
 *      同一份图纸（sha 相同）不重复写 —— 否则会把用户手改的内容反复冲掉。
 *   ② **用户手改优先**：只有「还没同步过」或「换了图纸」才写行。
 *      同一张图纸的「重新解析」不覆盖（因为行内容若变了，用户改过的格子不该被抹）。
 *      需要强制刷新时把核对表上的 sync 清掉即可。
 *   ③ 列一律用 `REVIEW_HEADERS`（12 列固定），列宽用业务列宽 —— 与 `reviewTable.ts` 同一口径。
 *
 * 什么时候跑：画布层在 nodes/connections 变化后调用一次；返回 null 表示「无需改动」。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { REVIEW_HEADERS } from "./reviewRows";
import { REVIEW_COLUMN_WIDTHS, isReviewTable } from "./reviewTable";
import { businessOf, withBusiness } from "./types";

/** 同步凭据：记在核对表上，用来判断「这份图纸的数据是不是已经写过了」 */
export type ReviewSync = {
    /** 数据来源卡片 id */
    fromCardId: string;
    /** 来源图纸指纹（DXF 的 sourceSha256） */
    fromSha: string;
    /** 写盘时间（仅记录，不参与判断） */
    at: number;
};

/**
 * 把 rows 写进核对表的标准表格模型。
 * 同时写 `protocolParams.table` 与 `node.data`（与 `tableOps.writeShape` 一致，
 * 保证「服务端同步 / 读回 / 手改」三条路看到的是同一份数据）。
 */
export function writeRowsIntoReviewNode(node: NodeModel, rows: string[][], sync: ReviewSync): NodeModel {
    const params = (node.params ?? {}) as Record<string, unknown>;
    const pp = (params.protocolParams ?? {}) as Record<string, unknown>;
    const table = (pp.table ?? {}) as Record<string, unknown>;
    const columns = REVIEW_HEADERS.slice();
    // 行一律按 12 列归一化（多截少补），避免上游列数与业务列数不一致时错位
    const normalized = rows.map((row) => columns.map((_c, i) => String(row[i] ?? "")));

    const next: NodeModel = {
        ...node,
        params: {
            ...params,
            protocolParams: {
                ...pp,
                table: { ...table, kind: "table", version: 1, columns, rows: normalized, columnWidths: REVIEW_COLUMN_WIDTHS.slice() },
            },
        },
        data: { ...(node.data as object | undefined), columns, rows: normalized } as NodeModel["data"],
    };
    return withBusiness(next, { role: "review", sync });
}

/**
 * 扫一遍连线，把「DXF 卡 → 核对表」需要同步的数据写进去。
 *
 * @returns 有改动时返回新的 nodes 数组；无改动返回 null（调用方据此决定是否 setNodes，避免自激）
 */
export function syncDxfRowsIntoReviews(nodes: NodeModel[], connections: ConnectionModel[]): NodeModel[] | null {
    // 先建索引：卡片 id → 节点
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const patches = new Map<string, NodeModel>();

    for (const conn of connections) {
        const from = byId.get(conn.from);
        const to = byId.get(conn.to);
        if (!from || !to) continue;
        // 上游必须是 DXF 且已解析出行；下游必须是核对表
        const fromBiz = businessOf(from);
        const sourceRows = fromBiz?.rows ?? [];
        const sourceSha = fromBiz?.dxf?.sourceSha256 ?? "";
        if (!sourceRows.length || !sourceSha) continue;
        if (!isReviewTable(to)) continue;

        // 已经同步过同一份图纸 → 不重写（保护用户手改）
        const already = (businessOf(to) as { sync?: ReviewSync } | null)?.sync;
        if (already && already.fromSha === sourceSha && already.fromCardId === from.id) continue;

        patches.set(
            to.id,
            writeRowsIntoReviewNode(to, sourceRows.map((r) => r.c), { fromCardId: from.id, fromSha: sourceSha, at: Date.now() }),
        );
    }

    if (!patches.size) return null;
    return nodes.map((n) => patches.get(n.id) ?? n);
}
