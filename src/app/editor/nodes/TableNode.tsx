/**
 * table 卡正文 —— `div.table-node`。
 *
 * 【证据】活体 `26-table.html` + 深度 9 快照：
 *   div.table-node.table-passive
 *     header.table-node-meta[title="拖动表格"]
 *       span(svg) + b「多维表格」+ small「N × M · K 个输入」
 *       details.table-height-settings > summary「行高」
 *         > div.table-height-settings-pop
 *             > label「最低行高 <input number 44> px」
 *             > label「最高行高 <input number 240> px」
 *             > p「行高随内容增长，超过最高行高才在单元格内滚动。」
 *     div.table-static-preview > table
 *       thead > tr > th …（快照实测：一张表 1 列「字段 3」，另一张 2 列「字段 2/字段 3」）
 *       tbody > tr > td > span …（快照实测：9 行 / 3 行，文本「哈哈啊」或「—」）
 *       small.table-static-preview-hint「双击打开表格，或放大到 72% 后编辑」
 *
 * 【数据驱动】表头与单元格一律来自 `node.data.columns / rows`（生成器从快照提取），
 * 组件内**不写死行数**——写死必然与活体不一致（实测两张表行数就不同）。
 */
import { V } from "@/shared/scopes";
import { TABLE_ICONS } from "./tableIcons";
import { TableGrid } from "./table/TableGrid";
import { TableStaticPreview } from "./table/TableStaticPreview";
import { useBodyDocLite } from "./BodyContext";
import type { NodeModel } from "./nodeModel";
import { tableConfigOf } from "./table/tableModel";

export function TableNode({ node }: { node: NodeModel }) {
    const doc = useBodyDocLite();
    /** 可编辑判定统一走状态层（源码 x1），本组件不再自己算阈值 */
    const editable = doc.editable(node.id);
    /**
     * 行列一律走 tableConfigOf（2026-11-07 卡片化）：它是表格数据的**唯一读取入口**。
     * 以前这里直接读 node.data.columns/rows —— 那是"第二份真相"的副本，已下线。
     */
    const cfg = tableConfigOf(node);
    const cols = cfg.columns;
    const body = cfg.rows;
    /** 「N × M · K 个输入」里的 N/M 由实际行列算，不写死 */
    const summary = `${body.length} × ${cols.length} · 1 个输入`;

    return (
        <div className={["table-node", editable ? "" : "table-passive"].filter(Boolean).join(" ")} {...V}>
            <header className="table-node-meta" title="拖动表格" {...V}>
                <span dangerouslySetInnerHTML={{ __html: TABLE_ICONS.META }} {...V} />
                <b {...V}>多维表格</b>
                <small {...V}>{summary}</small>
                <details className="table-height-settings" {...V}>
                    <summary title="设置自动行高范围" {...V}>
                        行高
                    </summary>
                    <div className="table-height-settings-pop" {...V}>
                        <label {...V}>
                            最低行高 <input type="number" min={32} max={1200} step={1} defaultValue={44} {...V} /> px
                        </label>
                        <label {...V}>
                            最高行高 <input type="number" min={32} max={1200} step={1} defaultValue={240} {...V} /> px
                        </label>
                        <p {...V}>行高随内容增长，超过最高行高才在单元格内滚动。</p>
                    </div>
                </details>
            </header>

            {editable ? <TableGrid node={node} /> : <TableStaticPreview node={node} onOpen={() => doc.openTableFullscreen(node.id)} />}
        </div>
    );
}
