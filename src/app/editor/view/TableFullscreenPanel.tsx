/**
 * 全屏表格面板 —— 源码 L75340 区段（渲染函数里 `fn.value` 即全屏表格 id）。
 *
 * 【结构（逐段对应源码）】
 *   div.table-fullscreen[role=dialog][aria-modal][aria-label="放大编辑多维表格"]
 *     div.table-fullscreen-panel
 *       div.table-fullscreen-toolbar
 *         span（图标） + b「多维表格」 + small「N 行 × M 列」
 *         details.table-height-settings > summary[title=设置自动行高范围]「行高」
 *           div.table-height-settings-pop > label「最低行高」input[min32 max1200 step1] px
 *                                        + label「最高行高」input + p 说明
 *         nav > button「+ 添加列」 / button「+ 添加行」（仅编辑态）
 *       div.table-fullscreen-scroll.table-node-grid（由 TableGrid 承担）
 *
 * 【数据】行高范围读 jX(cfg)（minRowHeight/maxRowHeight，clamp 32..1200，默认 44/240）。
 * 【不可复制】无（只写本地文档数据）。
 */
import { useEffect } from "react";
import { V } from "@/shared/scopes";
import type { NodeModel } from "../nodes/nodeModel";
import { TableGrid } from "../nodes/table/TableGrid";
import { ReviewTableEditor } from "../business/table/ReviewTableEditor";
import { autoRowHeightLimits, tableConfigOf } from "../nodes/table/tableModel";
import { dispatchIntent } from "../interaction/intents";
import { useBodyDoc } from "../nodes/BodyContext";
import { isReviewTable } from "../business/reviewTable";

export function TableFullscreenPanel({ node, onClose }: { node: NodeModel; onClose: () => void }) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const cfg = tableConfigOf(node);
    /** 写操作统一走 Intent（与卡内网格同一入口，为后端同步留口） */
    const runIntent = (intent: Parameters<typeof dispatchIntent>[1]) => {
        void dispatchIntent({ getNode: (id) => (id === node.id ? node : undefined), updateNode: doc.updateNode }, intent);
    };
    const limits = autoRowHeightLimits(node);
    /** 核对表：12 列固定 → 全屏也不给增删列/行（与卡内一致的纪律） */
    const isReview = isReviewTable(node);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
        <div
            className="table-fullscreen"
            role="dialog"
            aria-modal="true"
            aria-label="放大编辑多维表格"
            onPointerDown={(e) => e.stopPropagation()}
            {...V}
        >
            <div className="table-fullscreen-panel" {...V}>
                <div className="table-fullscreen-toolbar" {...V}>
                    <span aria-hidden="true" {...V}>
                        <svg viewBox="0 0 256 256" fill="currentColor" {...V}>
                            <path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM40,112H80v32H40Zm56,0H216v32H96ZM216,64V96H40V64ZM40,160H80v32H40Zm176,32H96V160H216v32Z" />
                        </svg>
                    </span>
                    <b {...V}>{isReview ? "核对表" : "多维表格"}</b>
                    <small {...V}>{`${cfg.rows.length} 行 × ${cfg.columns.length} 列`}</small>
                    <details
                        className="table-height-settings"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        onWheel={(e) => e.stopPropagation()}
                        {...V}
                    >
                        <summary title="设置自动行高范围">行高</summary>
                        <div className="table-height-settings-pop" {...V}>
                            <label {...V}>
                                {"最低行高 "}
                                <input
                                    type="number"
                                    min={32}
                                    max={1200}
                                    step={1}
                                    disabled={!editable}
                                    value={limits.min}
                                    onChange={(e) => runIntent({ type: "table.setRowHeightLimit", id: node.id, which: "min", value: e.target.valueAsNumber })}
                                    {...V}
                                />
                                {" px"}
                            </label>
                            <label {...V}>
                                {"最高行高 "}
                                <input
                                    type="number"
                                    min={32}
                                    max={1200}
                                    step={1}
                                    disabled={!editable}
                                    value={limits.max}
                                    onChange={(e) => runIntent({ type: "table.setRowHeightLimit", id: node.id, which: "max", value: e.target.valueAsNumber })}
                                    {...V}
                                />
                                {" px"}
                            </label>
                            <p {...V}>行高随内容增长，超过最高行高才在单元格内滚动。</p>
                        </div>
                    </details>
                    <nav {...V}>
                        {editable && !isReview ? (
                            <button type="button" onClick={() => runIntent({ type: "table.addColumn", id: node.id })} {...V}>
                                + 添加列
                            </button>
                        ) : null}
                        {editable && !isReview ? (
                            <button type="button" onClick={() => runIntent({ type: "table.addRow", id: node.id })} {...V}>
                                + 添加行
                            </button>
                        ) : null}
                    </nav>
                </div>
                {isReview ? (
                    // 核对表：专属编辑内核（源项目 table-editor-view 全量移植）
                    <ReviewTableEditor node={node} variant="fullscreen" rootClassName="table-fullscreen-scroll" />
                ) : (
                    <TableGrid node={node} variant="fullscreen" rootClassName="table-fullscreen-scroll" />
                )}
            </div>
        </div>
    );
}
