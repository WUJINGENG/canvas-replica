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
import { REVIEW_HEADERS, type ReviewRow } from "./reviewRows";
import { newTaskRow, type TableRowCard } from "../nodes/table/tableModel";
import { setTableShape } from "../nodes/table/tableOps";
import { isReviewTable } from "./reviewTable";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { businessOf, withBusiness } from "./types";

/** 同步凭据：记在核对表上，用来判断「这份上游数据是不是已经写过了」 */
export type ReviewSync = {
    /** 数据来源卡片 id */
    fromCardId: string;
    /** 来源标识（DXF 的 sourceSha256 / 图片的附件路径） */
    fromSha: string;
    /**
     * 来源类型。★ 必须有它：DXF 是**持续同步源**（连线=开关，断线即清空），
     * 图片识别是**一次性事件**（断线不清空表）。没这个字段时两者共用一个凭据，
     * 图片表会被 DXF 的"断线清空"误伤成 0 行（端到端实测踩过）。
     */
    kind?: "dxf" | "image";

    /** 写盘时间（仅记录，不参与判断） */
    at: number;
};


/**
 * 把 rows 写进核对表的标准表格模型，并记下同步凭据。
 * （Agent 上传路径也用它：建卡同批把行落好，等价源项目 dxf-import 的 metadata.reviewRows）
 *
 * 【2026-11-07 卡片化：**出生地发号**】
 *   以前这里只写 rows（纯文本），行压根没有身份 → 读的时候只能按"第几行"派生座位号，
 *   一旦插行/删行就认错人。
 *   现在：每行在**写入这一刻**就用 `newTaskRow` 发号（号里带图纸指纹 fromSha，
 *   所以同一份图纸重复同步得到的号**完全相同**，下游引用不会断），
 *   再交给 tableOps.setTableShape 落成卡片（存储唯一真相）。
 */
export function writeRowsIntoReviewNode(node: NodeModel, rows: string[][], sync: ReviewSync): NodeModel {
    const columns = REVIEW_HEADERS.slice();
    // 行一律按 12 列归一化（多截少补），避免上游列数与业务列数不一致时错位
    const normalized = rows.map((row) => columns.map((_c, i) => String(row[i] ?? "")));
    /**
     * 出生地发号：种子 = **图纸指纹**（不含画布 id）。
     *
     * 为什么确定性号在这里是安全的：DXF 是**前端纯函数解析**，同一份文件 + 同一解析器版本
     * → 输出逐字一致 → 重复解析得到同一批号，不会"换主人"。
     * （对比：图片识别是模型产内容，每次结果可能不同 → 那条链路必须用后端一次性 uuid。）
     *
     * 为什么不需要画布 id：两份画布提取同一份图纸得到同一批号，但它们各自活在自己画布的
     * graph 里（物理隔离），复制画布时后端还会把所有 rid 重映射（第二层）→ 不会串。
     */
    const cards = normalized.map((cells, rowIndex) => ({
        ...newTaskRow(columns, sync.fromSha, rowIndex, cells),
        // 行级来源：这份图纸的哪一份原始数据（断线撤销/高亮回溯都靠它）
        src: { nodeId: String(sync.fromCardId ?? ""), identity: String(sync.fromSha ?? "") },
    }));
    return withBusiness(setTableShape(node, columns, cards), { role: "review", sync });
}

/**
 * 把**识别产出的行**写进核对表（保留行身份与文字框）。
 *
 * 与 writeRowsIntoReviewNode 的区别：
 *   · 那个是 DXF 路径（纯文本行，前端自己发确定性号，没有文字框）；
 *   · 这个是图片识别路径（行 = { rid(后端uuid), c, box? }，一个字段都不能丢）。
 * 两者都走同一个写出口 setTableShape，所以"存储形状"仍然只有一处定义。
 */
export function writeRecognitionRowsIntoReviewNode(node: NodeModel, rows: readonly ReviewRow[], sync: ReviewSync): NodeModel {
    const columns = REVIEW_HEADERS.slice();
    const cards: TableRowCard[] = rows.map((row) => ({
        rid: row.rid,                                   // 后端发的 uuid，原样用
        c: columns.map((_c, i) => String(row.c[i] ?? "")),
        ...(row.box ? { box: row.box } : {}),           // 文字框一并落盘
        /**
         * 行级来源：这行是**哪张图**识别出来的。
         * fromCardId 必须是图片节点 id（以前传的是核对表自己的 id —— 那等于"来源是自己"，
         * 断线撤销、高亮回溯全都会指错）。
         */
        src: { nodeId: String(sync.fromCardId ?? ""), identity: String(sync.fromSha ?? "") },
    }));
    return withBusiness(setTableShape(node, columns, cards), { role: "review", sync });
}
/**
 * 连线断了：把当初同步来的行清空（保留 12 列表头），并抹掉同步凭据。
 * 抹掉凭据是为了「重连时能再写一次」，也避免后续误清用户手敲的数据。
 */
function clearSyncedRows(node: NodeModel): NodeModel {
    const columns = REVIEW_HEADERS.slice();
    const biz = { ...(businessOf(node) ?? {}) } as Record<string, unknown>;
    delete biz.sync;
    const cleared = setTableShape(node, columns, []);
    return {
        ...cleared,
        params: { ...((cleared.params ?? {}) as Record<string, unknown>), business: biz },
    };
}

/**
 * 清空某张核对表的行（**连线被删**时用：连线=提取开关，删线即清空）。
 * 与 DXF 的 clearSyncedRows 同一套动作：抹凭据 + 清行，保留 12 列表头。
 */
export function clearReviewRows(node: NodeModel): NodeModel {
    return clearSyncedRows(node);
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
                    kind: "dxf",
                }),
            );
            continue;
        }

        /**
         * 没有可用上游连线：
         *   · 只有「当初是 DXF 同步来的」才清 —— 连线是 DXF 的持续同步开关（用户口径 2026-11-07）；
         *   · **图片识别的表不清**：识别是一次性事件，删掉线不该让已识别出来的行消失；
         *   · 用户手敲的表（无凭据）一律不动。
         */
        if (sync?.fromCardId && sync.kind === "dxf") {
            patches.set(node.id, clearSyncedRows(node));
        }
    }

    if (!patches.size) return null;
    return nodes.map((n) => patches.get(n.id) ?? n);
}

/*
 * ★ 2026-11-25 删除 `syncWasteIntoReviews` 与 `syncBusinessData`。
 *
 * 证据：全项目**没有调用方**（rg 只有本文件与 EditorStage:1437 一行过时注释）—— 数据流引擎取代后就是死代码。
 * 且它的认行方式是「核对表第 i 行 ↔ dxf.pieceKeys[i]」按下标对齐：删行 / 插行 / 多源合表后必然错行。
 * 现在「算空余 → 尺寸列」由动作本身一次提交完成，按**行身份 rid** 写真身 + 全部投影：
 *   business/nodes/dxfNode.tsx onComputeWaste → business/flow/commit.ts writeRowCellFromRoot。
 *
 * ⚠ 上面的 `syncDxfRowsIntoReviews` 同样已无调用方（行由 flow/derivers/review.ts 派生），
 *   保留未删只因不在本次范围；不要再接回去，否则会与数据流引擎形成第二个写行的 owner。
 */
