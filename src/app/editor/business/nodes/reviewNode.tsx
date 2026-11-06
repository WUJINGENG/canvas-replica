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
import { TableGrid } from "../../nodes/table/TableGrid";
import { TableStaticPreview } from "../../nodes/table/TableStaticPreview";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { TABLE_ICONS } from "../../nodes/tableIcons";
import { hasReviewColumns, reviewSummaryOf, seedReviewTable } from "../reviewTable";
import { REVIEW_HEADERS } from "../reviewRows";

export function ReviewNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const cfg = tableConfigOf(node);
    const summary = reviewSummaryOf(cfg.rows.length, REVIEW_HEADERS.length);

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
            {/* 标题栏：结构照标的表格卡（图标 + 标题 + 行列摘要） */}
            <header className="table-node-meta" title="拖动表格" {...V}>
                <span dangerouslySetInnerHTML={{ __html: TABLE_ICONS.META }} {...V} />
                <b {...V}>核对表</b>
                <small {...V}>{summary}</small>
            </header>

            {editable ? (
                // 12 列固定：锁结构（不给改列名/增删列/增删行，也不显示输入通道列）
                <TableGrid node={node} structureLocked />
            ) : (
                // 低缩放：只读预览；核对表 12 列要全显示，所以把预览列上限放到 12
                <TableStaticPreview node={node} maxCols={REVIEW_HEADERS.length} />
            )}
        </div>
    );
}

/**
 * 构造「外形空内孔」尺寸串（cm，与源项目 units.js 的 formatSizeCm 同口径）。
 * 供 DXF 算空余写回核对表尺寸列时调用 —— 串形如 `41*46.5空25*24`。
 */
export function sizeWithWaste(mainSize: string, wasteWMm: number, wasteHMm: number): string {
    const cm = (mm: number) => String(Math.round((mm / 10) * 10) / 10);
    const base = String(mainSize || "").split("空")[0];
    if (!wasteWMm || !wasteHMm) return base;
    return `${base}空${cm(wasteWMm)}*${cm(wasteHMm)}`;
}
