/**
 * ReviewNode —— 「核对表」卡正文（12 列业务表）。
 *
 * 【为什么不是「多维表格」】两者共用 `kind: "table"` 的**渲染**，但语义不同（用户已确认）：
 *   多维表格：列可自定义、有输入通道聚合上游、无行身份
 *   核对表  ：**12 列固定**（类别/名称/子部件名称/尺寸/数量/包板/等份/备注/利用率/单价/拆分/工艺）、
 *             行带 `rid`、尺寸列要能写「空」段、行要能联动 DXF 裁片
 *   所以核对表的行是**业务数据**（`params.business.rows`），不存 `params.protocolParams.table`。
 *
 * 【方案 A（用户 2026-11-06 定）】复用 `TableGrid` 的渲染与交互，通过它新加的三个可选 props 接入：
 *   · `cfgOverride`     —— 把 business.rows 映射成表格配置喂进去
 *   · `onSubmitIntent`  —— 表格的写操作回写到 business.rows
 *   · `structureLocked` —— 锁住「改列名/增删列/增删行」（12 列固定、行来自解析）
 *   三个 props 不传时 TableGrid 行为与本改动前**逐字一致**（有多维表格卡回归对拍）。
 *
 * 【行身份】照源项目：`rid` 由解析时发（`ridOfTaskRow(fileKey, i)` = `r{i}-p{taskKey}x{i}`），
 *   本文件**只搬运、不重新发明**；`edited` 标记也原样保留（源项目口径：这格被人改过）。
 *
 * 【列宽】12 列要在 1000 宽卡内排开，所以按列给固定宽（源项目核对表也是 1000×560）。
 */
import { useMemo } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { TableGrid } from "../../nodes/table/TableGrid";
import type { TableConfig } from "../../nodes/table/tableModel";
import type { Intent } from "../../interaction/intents";
import { businessOf, withBusiness } from "../types";
import { REVIEW_HEADERS } from "../reviewRows";

/**
 * 12 列的默认列宽（px）—— 与 REVIEW_HEADERS 顺序一一对应。
 * 依据：源项目核对表卡 1000×560，12 列 + 行尾 44 要排得下；
 *   文字长的列（子部件名称/尺寸/备注）给宽些，短的（数量/等份/拆分）给窄些。
 */
const COLUMN_WIDTHS = [64, 96, 132, 116, 52, 64, 52, 128, 64, 64, 56, 96];

/** 把 business.rows 映射成 TableGrid 需要的配置（**一次映射，不另存第二份**） */
function configOfRows(rows: { c: string[] }[]): TableConfig {
    return {
        kind: "table",
        version: 1,
        columns: REVIEW_HEADERS.slice(),
        rows: rows.map((row) => row.c.slice()),
        columnWidths: COLUMN_WIDTHS.slice(),
        rowHeights: [],
        selectedRows: [],
        mergedGroups: [],
    };
}

export function ReviewNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const biz = businessOf(node);
    const rows = biz?.rows ?? [];
    const cfg = useMemo(() => configOfRows(rows), [rows]);

    /** 表格写操作 → 回写 business.rows（核对表的**唯一写入点**） */
    const onSubmit = (intent: Intent) => {
        if (!editable) return;
        // 结构已锁：只认「改单元格」，其它意图不落账
        if (intent.type !== "table.setCell") return;
        const { row, col, value } = intent;
        doc.updateNode(node.id, (cur) => {
            const data = businessOf(cur);
            if (!data?.rows) return cur;
            const next = data.rows.map((r, i) =>
                i === row
                    ? {
                          ...r,
                          c: r.c.map((cell, j) => (j === col ? value : cell)),
                          // 源项目口径：edited = 这格被人改过（后续用料表要保护这些列）
                          edited: true,
                      }
                    : r,
            );
            return withBusiness(cur, { rows: next });
        });
    };

    // ── 空态 ──────────────────────────────────────────────
    if (!rows.length) {
        return (
            <div className="biz-review-empty" {...V}>
                还没有核对数据 · 从上游 DXF 图纸或图片接进来
            </div>
        );
    }

    return <TableGrid node={node} cfgOverride={cfg} onSubmitIntent={onSubmit} structureLocked />;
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
