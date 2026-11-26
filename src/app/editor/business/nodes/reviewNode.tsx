/**
 * ReviewNode —— 「核对表」卡正文。
 *
 * 【定位】核对表 = **普通表格 + 12 列固定**（用户 2026-11-06 定：把逻辑改成普通表格）。
 *   数据仍然存标准表格模型（`params.protocolParams.table`，`tableConfigOf` 会回退 `node.data`），
 *   与多维表格**同一条链**。为什么必须这样：
 *     表格数据在本项目有 8 处在读 —— 卡内网格 / 低缩放预览 / **全屏面板** /
 *     EditorStage 端口几何 / **BodyContext.tableRowsOf（LLM 读上游行）** / measure 行高 /
 *     tableOps 全部写入 / LlmNode 拼提示词，它们**一律读 tableConfigOf**。
 *     行数据一旦离开标准模型，全屏就空、下游就读不到（那就是半成品）。
 *
 * 【与多维表格的差异只有两条】
 *   ① 12 列固定（`structureLocked`：不给改列名/增删列/增删行，也不显示输入通道列）
 *   ② 标题与摘要是核对表口径；低缩放预览要显示满 12 列（`maxCols`）
 *
 * 【12 列从哪来】卡**挂载时种一次**（`seedReviewTable`，幂等）。
 *   为什么不建卡时种：节点可能来自菜单 / 拉线菜单 / Agent 三个入口，建卡路径不唯一；
 *   把「这张表该长什么样」放在表自己的正文里，任何入口建出来的核对表都一致。
 *
 * 【行身份 rid】暂不进数据（用户 2026-11-06：先不定）。
 *   将来按下标派生即可（源项目 `ridOfTaskRow(fileKey, i)` 就是这么来的）。
 */
import { useEffect } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
// 编辑内核：核对表专属（源项目 table-editor-view 全量移植）—— 不再套多维表格 TableGrid
import { TableEditorCore } from "../table/TableEditorCore";
import { commitTableRows, resolveTrueOwner } from "../flow/commit";
import { useLinkedRowIds } from "../table/useLinkedRowIds";
import { reviewRowSource } from "../table/reviewRowSource";
import { upstreamImageIdOf } from "../flow/queries";
import { TableStaticPreview } from "../../nodes/table/TableStaticPreview";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { TABLE_ICONS } from "../../nodes/tableIcons";
import { hasReviewColumns, reviewSummaryOf, seedReviewTable } from "../reviewTable";
import { REVIEW_HEADERS } from "../reviewRows";
import { runViewOf } from "../run";
import { RunBadge, RunOverlay } from "../panel/RunChrome";

export function ReviewNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const cfg = tableConfigOf(node);
    const linkedRowIds = useLinkedRowIds(doc, node, reviewRowSource);
    const summary = reviewSummaryOf(cfg.rows.length, REVIEW_HEADERS.length);
    /**
     * 运行态（标的原生 run.status）：运行中/失败但**还没有行**时铺蒙层，
     * 有行了就不挡内容，只在卡头出徽标 —— 用户能看见"在干什么、干了多久"。
     */
    /**
     * 运行态：**读上游生产方（图片节点）的进度**，本节点不存副本。
     *
     * 进度是界面内存态（doc.recognizeState，按图片节点 id 存）——
     * 不写节点、不落库，所以不会出现"图片转圈、核对表已失败"这种两处对不上（本轮踩过）。
     */
    const upstreamImageId = upstreamImageIdOf(doc.allNodes(), doc.connections(), node.id);
    const recog = upstreamImageId ? doc.recognizeState?.[upstreamImageId] : undefined;
    const run = runViewOf(
        recog
            ? ({
                  ...node,
                  run: {
                      status: recog.status,
                      done: recog.done,
                      total: recog.total,
                      ...(recog.error ? { error: recog.error } : {}),
                  },
              } as typeof node)
            : node,
    );
    const hasRows = cfg.rows.length > 0;

    /**
     * 挂载/数据变化时把节点种成核对表（12 列 + 业务列宽）。幂等：
     * `seedReviewTable` 发现已经是 12 列就原样返回，不会触发再次写入（因此不会自激）。
     */
    useEffect(() => {
        if (hasReviewColumns(cfg.columns)) return;
        doc.updateNode(node.id, (cur) => {
            const seeded = seedReviewTable(cur);
            // 竟然没变化就别写（防止 updater 里的无谓更新）
            return seeded === cur ? cur : seeded;
        });
    }, [cfg.columns, doc, node.id]);

    return (
        <div className={["table-node", editable ? "" : "table-passive"].filter(Boolean).join(" ")} {...V}>
            {/* 标题栏：结构照标的表格卡（图标 + 标题 + 行列摘要）；右侧「放大」= 全屏显式入口
                （2026-11-07：双击不再弹全屏 —— 双击留给格内编辑/聚焦放大，全屏改点这个按钮） */}
            <header className="table-node-meta" title="拖动表格" {...V}>
                <span dangerouslySetInnerHTML={{ __html: TABLE_ICONS.META }} {...V} />
                <b {...V}>核对表</b>
                <small {...V}>{summary}</small>
                <RunBadge view={run} />
                <button
                    type="button"
                    className="review-fullscreen-btn"
                    title="放大编辑（全屏）"
                    aria-label="放大编辑"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        doc.openTableFullscreen(node.id);
                    }}
                    {...V}
                >
                    ⤢
                </button>
            </header>

            {/*
              内核与蒙层**都直接挂在 .table-node 下**，不再套包裹层：
              · .table-node 本身就是 position:relative（宽高 100%），是现成的定位父级；
              · 内核根元素 .table-node-grid 是 absolute + inset:0（既有布局语言）；
              · 蒙层 .run-overlay 同样 absolute + inset:0。
              两者同级，谁都不需要中间层 —— 多套一层只会让高度依赖外层撑开（曾因此卡片里看不到数据）。
            */}
            {editable ? (
                // 编辑态：表格编辑内核（选区/粘贴/撤销/候选词/材料补全/右键菜单）
                <TableEditorCore
                node={node}
                variant="card"
                linkedRowIds={linkedRowIds}
                /**
                 * 提交（方案 C）：内核把编辑后的整表行上报，这里用**纯函数**一次算出整张画布
                 * （本节点 + 上游真身），再 setNodes 一次 —— 没有"先写本地再补真身"的中间态。
                 */
                onCommitRows={(rows, patch) =>
                    doc.patchNodes?.((prev) => commitTableRows(prev, node.id, rows, patch))
                }
                /**
                 * 行选中变化 → 让画布高亮"这行的来源"（图片卡据此在图上亮出文字框）。
                 *
                 * ★ 2026-11-21 语义扩成"选中变化"（用户定甲：highlightedRid 为唯一真相）：
                 *   · rowIndex = 数字 → 选中了这一行（进入核对模式）
                 *   · rowIndex = null → 选中被清空/多选（**退出核对模式**）
                 *
                 * 为什么 null 也要处理：表格里取消选中（Esc / 点别处 / 删行后清空）时，
                 *   若不上报 null，画布会一直挂着高亮 + 放大窗 —— 表格里早就没选中了。
                 *   这就是用户问的「选中行取消后，是不是也就退出核对模式」的正解。
                 *
                 * ⚠ 用 highlightRid 的"设值"语义，不要用 toggle：
                 *   highlightRid 内部是 `prev === rid ? null : rid`（画布侧 toggle），
                 *   这里传 null 表示清空，与"再点同一行"是两条不同路径，不会互相抵消。
                 */
                onRowClick={(rowIndex) => {
                    /* null = 退出核对（清空画布高亮）*/
                    if (rowIndex === null) {
                        doc.highlightRid?.("");
                        return;
                    }
                    const card = tableConfigOf(node).rowCards[rowIndex];
                    if (!card) return;
                    /* 溯源到真身（可能上面还有别的表）：真身行 id 就是高亮身份 */
                    const owner = resolveTrueOwner(doc.allNodes(), { nodeId: node.id, rowId: card.rid });
                    doc.highlightRid?.(owner.rowId);
                }}
            />
            ) : (
                // 低缩放：只读预览；核对表 12 列要全显示，所以把预览列上限放到 12
                <TableStaticPreview node={node} maxCols={REVIEW_HEADERS.length} />
            )}
            {/*
              蒙层只在"运行中/失败且还没有行"时出现：
              有行了就不能盖 —— 源项目口径「识别中也能边出边核对」。
            */}
            {!hasRows ? <RunOverlay view={run} /> : null}
        </div>
    );
}

