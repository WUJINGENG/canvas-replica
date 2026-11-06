/**
 * 表格静态预览 —— 源码分支 SL(l)=ir(l)&&!x1(l)（L58294）：
 *   x1(l) = 全屏 或 viewport.scale >= n$（n$ = 0.72）
 * 结构（L70157）：div.table-static-preview > table > thead/tbody（空值显示「—」）
 * 提示（L70188）：small.table-static-preview-hint「双击打开表格，或放大到 72% 后编辑」
 */
import { V } from "@/shared/scopes";
import type { NodeModel } from "../nodeModel";
import { tableConfigOf } from "./tableModel";
import { EDITABLE_SCALE_THRESHOLD } from "../../state/editability";

/** 预览上限（源码 w2=10 / k2=8，L39607/39608）：超出只预览前 N 行 × M 列 */
export const PREVIEW_MAX_ROWS = 10;
export const PREVIEW_MAX_COLS = 8;

export function TableStaticPreview({
    node,
    onOpen,
    maxCols,
}: {
    node: NodeModel;
    onOpen?: () => void;
    /**
     * 预览列数上限覆盖（**只影响预览显示，不影响数据**）。
     * 核对表 12 列是业务列，缺一列就是错的，所以传 12；
     * 不传 → 用源码的 8 列上限（多维表格行为逐字不变，已对拍验证）。
     */
    maxCols?: number;
}) {
    const cfg = tableConfigOf(node);
    const colCap = maxCols ?? PREVIEW_MAX_COLS;
    const rows = cfg.rows.slice(0, PREVIEW_MAX_ROWS);
    const columns = cfg.columns.slice(0, colCap);
    const truncated = cfg.rows.length > PREVIEW_MAX_ROWS || cfg.columns.length > colCap;
    return (
        <div className="table-static-preview" onDoubleClick={() => onOpen?.()} {...V}>
            <table {...V}>
                <thead {...V}>
                    <tr {...V}>
                        {columns.map((c, i) => (
                            <th key={i} {...V}>{c}</th>
                        ))}
                    </tr>
                </thead>
                <tbody {...V}>
                    {rows.map((row, ri) => (
                        <tr key={ri} {...V}>
                            {row.slice(0, colCap).map((cell, ci) => (
                                <td key={ci} {...V}>
                                    <span {...V}>{cell || "—"}</span>
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
            <small className="table-static-preview-hint" {...V}>
                {`双击打开表格，或放大到 ${Math.round(EDITABLE_SCALE_THRESHOLD * 100)}% 后编辑`}
                {truncated
                    ? ` · 当前仅预览前 ${Math.min(PREVIEW_MAX_ROWS, cfg.rows.length)} 行 × ${Math.min(colCap, cfg.columns.length)} 列`
                    : ""}
            </small>
        </div>
    );
}
