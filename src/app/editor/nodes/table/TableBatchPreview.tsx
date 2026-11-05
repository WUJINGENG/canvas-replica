/**
 * 批量预览 —— 源码 L71988：
 *   article.table-batch-preview-item[.is-concurrent] title={Tb(l,row)}
 *     b → row.rowNumber
 *     div.table-batch-preview-media → 遍历 A1(l,row) 的媒体
 */
import { V } from "@/shared/scopes";
import type { NodeModel } from "../nodeModel";
import { batchMediaOf, batchRowsOf, isConcurrentRow } from "./tableModel";

export function TableBatchPreview({ node }: { node: NodeModel }) {
    const rows = batchRowsOf(node);
    if (!rows.length) return null;
    return (
        <div className="table-batch-preview-track" {...V}>
            {rows.map((row) => {
                const media = batchMediaOf(node, row) as { kind?: string; thumbnail?: string; name?: string }[];
                return (
                    <article
                        key={`batch-preview-${row.rowNumber}`}
                        className={["table-batch-preview-item", isConcurrentRow(node, row.rowNumber) ? "is-concurrent" : ""]
                            .filter(Boolean)
                            .join(" ")}
                        title={row.text}
                        {...V}
                    >
                        <b {...V}>{row.rowNumber}</b>
                        <div className="table-batch-preview-media" {...V}>
                            {media.map((m, i) =>
                                m.thumbnail ? (
                                    <img key={i} src={m.thumbnail} alt={m.name || "媒体"} {...V} />
                                ) : null,
                            )}
                        </div>
                    </article>
                );
            })}
        </div>
    );
}
