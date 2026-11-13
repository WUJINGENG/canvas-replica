/**
 * SheetBizNode —— 「用料表」卡正文。
 *
 * 定位（源项目 business-sheet-node.tsx + collect-rows.ts 亲读）：
 *   · 用料表 = **组内/连线上多张核对表的汇总**（拼接，一行对一行，不合并）
 *   · 每行带 `origin`（来自哪张核对表哪一行）→ 点行高亮模板图、改数据回写核对表
 *   · 连体契约：派生行与核对表"改一起改、删一起删"；人工行/复制行互不影响
 *   · **用料表不识别**（没有运行态）：状态行显示「N 张核对表 · M 行」
 *
 * 与核对表共用同一个编辑内核（TableEditorCore）—— 只是数据源不同（sheetRowSource），
 * 所以选区/粘贴/撤销/填充/锁定/候选词/材料补全**手感天然一致**。
 */
import { useCallback, useEffect, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { TableEditorCore } from "../table/TableEditorCore";
import { sheetRowSource } from "../table/sheetRowSource";
import { commitTableRows, resolveTrueOwner } from "../flow/commit";
import { importRowsFromFile } from "../sheet/importRows";
import { GeneralMaterialsPanel } from "../sheet/GeneralMaterialsPanel";
import { sortSheetRows, type CategorySystemMap } from "../sheet/sortRows";
import { pickFiles } from "../upload";
import { getBackend } from "../../../platform/backend";

import { TABLE_ICONS } from "../../nodes/tableIcons";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { hasReviewColumns, seedReviewTable } from "../reviewTable";


export function SheetBizNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const rows = sheetRowSource.rowsOf(node);
    const cfg = tableConfigOf(node);

    /**
     * 挂载/数据变化时把节点"种"成标准 12 列表（幂等）—— 与核对表 ReviewNode:76-83 对称。
     *
     * 为什么用料表也要种：用料表的 12 列是**数据源常量**（REVIEW_COLUMNS），
     * 但节点里若没有列定义（新建节点时就是空的），
     *   · 全屏面板摘要会显示「0 行 × 0 列」（用户 2026-11-10 实测截图）
     *   · 任何写回都会走"列缺失"的兜底路径，行内容可能被裁成空
     * seedReviewTable 就是同一份 12 列 + 列宽定义（幂等，已是 12 列就原样返回，不会自激）。
     */
    useEffect(() => {
        if (hasReviewColumns(cfg.columns)) return;
        doc.updateNode(node.id, (cur) => {
            const seeded = seedReviewTable(cur);
            return seeded === cur ? cur : seeded;
        });
    }, [cfg.columns, doc, node.id]);
    /** 来源核对表数量（origin 去重；人工行不计） */
    const sourceCount = new Set(rows.map((r) => r.origin?.reviewNodeId).filter(Boolean)).size;
    const summary = `${sourceCount} 张核对表 · ${rows.length} 行`;

    /** 动作进行中提示（导入/排序共用；空串 = 空闲） */
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState<"" | "import" | "sort">("");
    /**
     * 「导入」不再直接开文件选择框，而是先打开**来源面板**（用户 2026-11-13 口径：
     * 点导入要出现通用物料下拉，按画布名称选，并能增删改查）。
     * 面板里同时保留「上传表格文件」—— 两个来源产出都是人工行，语义一致。
     */
    const [showImport, setShowImport] = useState(false);

    /**
     * 导入表格 → 人工行（**与"评审报告直连用料表"同一个入口**）。
     * 走公共口 pickFiles + 后端 parseSheetFile + 前端 parseTableText。
     * 产出行无 origin → 不受连体同步影响、也不会被核对表覆盖。
     */
    const onImport = useCallback(async () => {
        if (!editable || busy) return;
        const [file] = await pickFiles(".xlsx,.xls,.csv,.txt,.tsv");
        if (!file) return;
        setBusy("import");
        setNotice("");
        try {
            const imported = await importRowsFromFile(file, rows.map((r) => r.rid));
            if (!imported.length) {
                setNotice("这个文件里没有可导入的行");
                return;
            }
            // 追加到末尾（导入行不插队，不打乱既有顺序）
            doc.updateNode(node.id, (cur) => sheetRowSource.commitRows(cur, [...sheetRowSource.rowsOf(cur), ...imported]));
            setNotice(`已导入 ${imported.length} 行（${file.name}）`);
        } catch (reason) {
            setNotice(`导入失败：${reason instanceof Error ? reason.message : String(reason)}`);
        } finally {
            setBusy("");
        }
    }, [busy, doc, editable, node.id, rows]);

    /**
     * 智能排序：只换顺序，不改内容（行身份仍是 rid，连体同步/锁定/回写都不受影响）。
     * 类别→系统来自后端 category_systems（用户可维护），拉不到就按"查不到系统"处理（段 3 排最后）。
     */
    const onSort = useCallback(async () => {
        if (!editable || busy) return;
        setBusy("sort");
        setNotice("");
        try {
            let categorySystem: CategorySystemMap = new Map();
            try {
                const list = await getBackend().listCategorySystems();
                categorySystem = new Map(list.map((item) => [String(item.category || "").trim(), String(item.system || "").trim()]));
            } catch {
                // 配置表取不到 → 段 3 全排最后（不阻断排序，不猜）
            }
            const sorted = sortSheetRows(sheetRowSource.rowsOf(node), categorySystem);
            doc.updateNode(node.id, (cur) => sheetRowSource.commitRows(cur, sorted));
            setNotice("已按材料类别排序");
        } finally {
            setBusy("");
        }
    }, [busy, doc, editable, node.id]);

    /**
     * 回写（连体契约：改一起改）：用料表改完 → 把变了的格写回来源核对表。
     * 规则全在 sheetWriteBacks（纯函数）：只回**有来源(src)**的行、只回已存在的行、只回真的变了的格。
     * 这样用户改用料表，核对表跟着变；点行再看模板图，两边的值是同一份。
     */
    /**
     * 提交（方案 C，用户 2026-11-08）：内核上报编辑后的整表行 →
     * 纯函数 commitTableRows 一次算出整张画布（本表 + 上游真身）→ setNodes 一次。
     *
     * 以前这里是"算出要回写哪些格 → 逐个 doc.updateNode"，属于两步式命令写入；
     * 现在写入只有一个入口（flow/commit.ts），行归属由 src 决定，将来排版表/核算表接上同样适用。
     */
    const onCommitRows = useCallback(
        (next: Parameters<typeof commitTableRows>[2], patch?: Record<string, unknown>) => {
            doc.patchNodes?.((prev) => commitTableRows(prev, node.id, next, patch));
        },
        [doc, node.id],
    );


    /**
     * 点行 → 按 origin 回溯到核对表那一行，让画布高亮模板图上对应的位置。
     * 用户口径 2026-11-07：这个交互**必须保留**（用料对照复核全靠它）。
     * 实现交给画布层（它才持有全部节点与高亮状态），正文只上报"哪张表哪一行"。
     */
    const onRowClick = useCallback(
        (rowIndex: number) => {
            const row = rows[rowIndex];
            // 来源只从 sheetSourceOf 解（唯一实现）；人工行/格式不对 → 不高亮（不猜）
            if (!row) return;
            /* 溯源到真身（用料表的行是派生 id，必须往上走到真身那一行）*/
            const owner = resolveTrueOwner(doc.allNodes(), { nodeId: node.id, rowId: row.rid });
            doc.highlightRid?.(owner.rowId);
        },
        [doc, rows],
    );

    return (
        <div className={["table-node", editable ? "" : "table-passive"].filter(Boolean).join(" ")} {...V}>
            <header className="table-node-meta" title="拖动表格" {...V}>
                <span dangerouslySetInnerHTML={{ __html: TABLE_ICONS.META }} {...V} />
                <b {...V}>用料表</b>
                <small {...V}>{summary}</small>
                {notice ? <small className="sheet-notice" {...V}>{notice}</small> : null}
                <button
                    type="button"
                    className="sheet-action-btn"
                    title="导入：从通用物料挑一组（按画布名称），或上传表格文件。导入的行都是人工行，不跟随核对表同步"
                    disabled={busy !== "" || !editable}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        /* 2026-11-13：先出「来源面板」（通用物料下拉 + 上传文件），不再直接开文件框 */
                        setShowImport((v) => !v);
                    }}
                    {...V}
                >
                    {showImport ? "收起导入" : "导入"}
                </button>
                <button
                    type="button"
                    className="sheet-action-btn"
                    title="智能排序：按材料类别 / 子部件聚团 / 系统归属重排（只换顺序，不改内容）"
                    disabled={busy !== "" || !editable || rows.length === 0}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        void onSort();
                    }}
                    {...V}
                >
                    {busy === "sort" ? "排序中…" : "排序"}
                </button>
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

            {/* 导入来源面板：通用物料（按画布名称分组，可增删改查）+ 上传表格文件。
                两个来源产出都是人工行 —— 语义一致，实现也共用 importRows 那一处。 */}
            {showImport ? (
                <GeneralMaterialsPanel
                    doc={doc}
                    node={node}
                    onClose={() => setShowImport(false)}
                    onDone={(message) => setNotice(message)}
                    onImportFromFile={() => void onImport()}
                />
            ) : null}

            {/* 内核直接挂在 .table-node 下（它是 position:relative 的现成定位父级），
                不再套中间层 —— 与核对表卡同一结构。 */}
            <TableEditorCore node={node} source={sheetRowSource} variant="card" onRowClick={onRowClick} onCommitRows={onCommitRows} />
        </div>
    );
}
