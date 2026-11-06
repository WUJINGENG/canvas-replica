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
import { REVIEW_HEADERS, COL, sizeWithWaste } from "./reviewRows";
import { tableConfigOf } from "../nodes/table/tableModel";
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

/**
 * 「算空余」结果 → 下游核对表对应行的「尺寸」列。
 *
 * 【源项目口径（parse-dxf.ts L63-65 原文）】
 *   尺寸列 = 外形；「空」段（挖空/空余）由「算空余」按钮**针对那一行自己算**后补上，
 *   最终形如 `41*46.5空25*24`（外形 + 空 + 空余宽高 cm）。
 *
 * 【我们的存储分工】
 *   · 空余算出来按裁片几何身份存在 DXF 卡：`params.business.dxf.waste[pieceKey]`
 *     （按 pieceKey 不按序号：解析器升级/重导出后序号会变，几何身份不变）
 *   · `dxf.pieceKeys[i]` 与核对表第 i 行一一对齐（同源同序）
 *
 * 【本函数只做一件事，且刻意保守】
 *   对每张「连着 DXF」的核对表，逐行按 pieceKey 取空余，
 *   用 sizeWithWaste(现尺寸, w, h) 重算**尺寸列**那一个格子：
 *     · 只改尺寸列，其它列（用户手改的名称/数量/工艺…）一律不碰
 *     · 该裁片没算过空余 → 不动这一行
 *     · 结果没变化 → 不写（幂等，避免每帧 setState 自激）
 *   因为 sizeWithWaste 内部先 split("空")[0] 取外形再拼，重复跑不会产生
 *   `…空…空…` 叠加，所以每次连线/空余变化都全量重算是安全的。
 *
 * @returns 有改动时返回新的 nodes；无改动返回 null
 */
export function syncWasteIntoReviews(
    nodes: NodeModel[],
    connections: ConnectionModel[],
): NodeModel[] | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const patches = new Map<string, NodeModel>();

    for (const node of nodes) {
        if (!isReviewTable(node)) continue;

        // 上游：连到这张核对表、且算过空余的 DXF 卡（空余与 pieceKeys 都存在它身上）
        const upstream = connections
            .filter((c) => c.to === node.id)
            .map((c) => byId.get(c.from))
            .find((n): n is NodeModel => {
                if (!n || n.nodeType !== BUSINESS_NODE_TYPES.dxf) return false;
                const dxf = businessOf(n)?.dxf;
                return !!dxf?.waste && !!dxf?.pieceKeys?.length;
            });
        if (!upstream) continue;

        const dxf = businessOf(upstream)!.dxf!;
        const wasteMap = dxf.waste!;
        const pieceKeys = dxf.pieceKeys!;

        const cfg = tableConfigOf(node);
        const columns = cfg.columns;
        const sizeIdx = COL.size;
        if (sizeIdx == null) continue;

        let changed = false;
        const rows = cfg.rows.map((row, i) => {
            const pieceKey = pieceKeys[i];
            const waste = pieceKey ? wasteMap[pieceKey] : undefined;
            if (!waste) return row;
            const next = sizeWithWaste(row[sizeIdx] ?? "", waste.wMm, waste.hMm);
            if (next === row[sizeIdx]) return row;
            changed = true;
            const copy = row.slice();
            copy[sizeIdx] = next;
            return copy;
        });
        if (!changed) continue;
        patches.set(node.id, writeTable(node, columns, rows));
    }

    if (!patches.size) return null;
    return nodes.map((n) => patches.get(n.id) ?? n);
}

/**
 * 业务同步**唯一入口** —— 在同一个快照上串行跑两步：
 *   ① syncDxfRowsIntoReviews：连线在 → 把上游 DXF 的行写进核对表（连线=解析开关）
 *   ② syncWasteIntoReviews：基于 ① 之后的新快照，把空余补进尺寸列
 *
 * 【为什么要合并成一个入口，而不是两个 effect】
 *   两个 effect 各自基于**当时的 nodes** 计算，A 写回后触发重渲染，
 *   B 可能拿到旧快照算、把 A 的结果覆盖 —— 数据层互相打架。
 *   合成一处串行跑，B 一定基于 A 的结果，天然不打架；调用方也只有一处。
 *   （同一条规矩：一件事只允许一个 owner。）
 *
 * @returns 有改动返回新 nodes；无改动返回 null（调用方据此跳过 setNodes，避免自激）
 */
export function syncBusinessData(
    nodes: NodeModel[],
    connections: ConnectionModel[],
): NodeModel[] | null {
    const withRows = syncDxfRowsIntoReviews(nodes, connections);
    const base = withRows ?? nodes;
    const withWaste = syncWasteIntoReviews(base, connections);
    if (withWaste) return withWaste;
    return withRows;
}
