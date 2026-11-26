/**
 * ★ GB-16 P6 联动高亮 · 表格侧：本表哪些行的真身 = 画布高亮身份（doc.highlightedRid）。
 *
 * 核对表、用料表共用（两张卡把结果交给 TableEditorCore.linkedRowIds，内核只画样式不碰选区）。
 * 比对口径唯一：flow/commit.linkedRidsOf —— 排版卡点零件、轮廓卡选轮廓、本表点行，设的都是同一个真身 id。
 */
import { useMemo } from "react";
import type { NodeModel } from "../../nodes/nodeModel";
import type { BodyDoc } from "../../nodes/BodyContext";
import { linkedRidsOf } from "../flow/commit";
import type { TableRowSource } from "./tableRowSource";

const NONE: ReadonlySet<string> = new Set();

export function useLinkedRowIds(doc: BodyDoc, node: NodeModel, source: TableRowSource): ReadonlySet<string> {
    const highlightedRid = doc.highlightedRid ?? null;
    return useMemo(
        () => (highlightedRid ? linkedRidsOf(doc.allNodes(), highlightedRid, source.rowsOf(node).map((r) => r.rid)) : NONE),
        // 只随高亮身份与本节点变化重算（doc 每帧换引用，挂上去等于每帧算）
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [highlightedRid, node, source],
    );
}
