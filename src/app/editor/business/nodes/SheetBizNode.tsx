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
 * 所以选区/粘贴/撤销/填充/候选词/材料补全**手感天然一致**。
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDocLite } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { TableEditorCore } from "../table/TableEditorCore";
import { sheetRowSource } from "../table/sheetRowSource";
import { commitTableRows, resolveTrueOwner } from "../flow/commit";
import { useLinkedRowIds } from "../table/useLinkedRowIds";
import { importRowsFromFile, parseTableText } from "../sheet/importRows";
import { sortSheetRows, type CategorySystemMap } from "../sheet/sortRows";
import { pickFiles } from "../upload";
import { getBackend, type GeneralMaterialGroup } from "../../../platform/backend";

import { TABLE_ICONS } from "../../nodes/tableIcons";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { hasReviewColumns, seedReviewTable } from "../reviewTable";


export function SheetBizNode({ node }: NodeBodyProps) {
    /* ★ 2026-12-17 轻量上下文：渲染里不读图（读图都在回调里），别的卡改动不再牵动用料表 */
    const doc = useBodyDocLite();
    /*
     * ★ 2026-11-20 判据分工（对齐标的三判据，用户实测"按钮要放大才能点"查出）：
     *   · editable   = 缩放门（标的 x1）→ **只管表格格内编辑**（L196 的 table-passive
     *                  与 L219 下方 TableEditorCore 的渲染分支——低缩放换静态预览）
     *   · canOperate = 权限（标的 je）→ **导入 / 资产库导入 / 排序**这些操作按钮，
     *                  不看缩放（标的表格卡头部按钮 L69888 用的就是 !je.value）
     */
    const editable = doc.editable(node.id);
    const canOperate = doc.canEdit;
    const rows = useMemo(() => sheetRowSource.rowsOf(node), [node]);
    const linkedRowIds = useLinkedRowIds(doc, node, sheetRowSource);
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
     * 资产库的通用物料分组（下拉用）。
     * null = 还没取；空数组 = 取到了但库是空的（下拉要显示"还没有通用物料"）。
     * 只在用户点开下拉时取（懒加载），不占启动开销。
     */
    const [gmGroups, setGmGroups] = useState<GeneralMaterialGroup[] | null>(null);
    const loadGmGroups = useCallback(async () => {
        try {
            setGmGroups(await getBackend().listGeneralMaterials());
        } catch {
            /* 后端不可达 → 按"库是空的"处理，不阻断用户改用「导入」走文件 */
            setGmGroups([]);
        }
    }, []);

    /**
     * 从资产库导入一组：把该组 12 列拼成 TSV，**复用 importRows.parseTableText**
     * （发号成人工行、12 列补空/截断、trim 只有那一处实现，不在这里重写第二套）。
     */
    const onImportFromLibrary = useCallback(
        async (key: string) => {
            if (!canOperate || busy) return;
            const group = (gmGroups ?? []).find((g) => g.key === key);
            if (!group) return;
            setBusy("import");
            setNotice("");
            try {
                const existing = sheetRowSource.rowsOf(node).map((r) => r.rid);
                const text = group.rows
                    .map((r) => r.cells.map((c) => String(c ?? "").replace(/[\t\n]/g, " ")).join("\t"))
                    .join("\n");
                const imported = parseTableText(text, existing);
                if (!imported.length) {
                    setNotice("这组通用物料里没有可导入的行");
                    return;
                }
                doc.updateNode(node.id, (cur) => sheetRowSource.commitRows(cur, [...sheetRowSource.rowsOf(cur), ...imported]));
                setNotice(`已从资产库导入「${group.label}」${imported.length} 行`);
            } catch (reason) {
                setNotice(`导入失败：${reason instanceof Error ? reason.message : String(reason)}`);
            } finally {
                setBusy("");
            }
        },
        [busy, canOperate, doc, gmGroups, node.id],
    );

    /**
     * 导入表格 → 人工行（**与"评审报告直连用料表"同一个入口**）。
     * 走公共口 pickFiles + 后端 parseSheetFile + 前端 parseTableText。
     * 产出行无 origin → 不受连体同步影响、也不会被核对表覆盖。
     */
    const onImport = useCallback(async () => {
        if (!canOperate || busy) return;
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
    }, [busy, canOperate, doc, node.id, rows]);

    /**
 * 智能排序：只换顺序，不改内容（行身份仍是 rid，连体同步/回写都不受影响）。
     * 类别→系统来自后端 category_systems（用户可维护），拉不到就按"查不到系统"处理（段 3 排最后）。
     */
    const onSort = useCallback(async () => {
        if (!canOperate || busy) return;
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
    }, [busy, canOperate, doc, node.id]);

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
        (rowIndex: number | null) => {
            /*
             * ★ 2026-11-21 语义扩成"选中变化"（与核对表一致，用户定甲）。
             *   rowIndex = null → 选中被清空（Esc / 点空白 / 删行后）→ 退出高亮。
             *   不上报 null 的话，用料表清掉选中后画布仍挂着模板图上的文字框。
             */
            if (rowIndex === null) {
                doc.highlightRid?.("");
                return;
            }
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
                    title="导入表格（xlsx / csv / txt）：导入的行视为人工行，不跟随核对表同步"
                    disabled={busy !== "" || !canOperate}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        void onImport();
                    }}
                    {...V}
                >
                    {busy === "import" ? "导入中…" : "导入"}
                </button>
                {/* 从资产库导入：一个下拉，选某个画布的通用物料 → 立刻按人工行导入。
                    与「导入」同语义（都走 importRows 的发号），只是数据来源不同。
                    增删改查不在这里 —— 那是资产库「通用物料」页签的事（用户 2026-11-13 口径）。 */}
                {canOperate ? (
                    <select
                        className="sheet-gm-select"
                        title="从资产库的通用物料导入（按画布名称分组，只含人工行）"
                        aria-label="从资产库导入"
                        disabled={busy !== ""}
                        value=""
                        onFocus={() => void loadGmGroups()}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                            const key = e.target.value;
                            if (key) void onImportFromLibrary(key);
                        }}
                        {...V}
                    >
                        <option value="" {...V}>
                            {gmGroups === null ? "从资产库导入…" : gmGroups.length ? "从资产库导入" : "资产库还没有通用物料"}
                        </option>
                        {(gmGroups ?? []).map((g) => (
                            <option key={g.key} value={g.key} {...V}>
                                {g.label}（{g.rows.length} 行）
                            </option>
                        ))}
                    </select>
                ) : null}
                <button
                    type="button"
                    className="sheet-action-btn"
                    title="智能排序：按材料类别 / 子部件聚团 / 系统归属重排（只换顺序，不改内容）"
                    disabled={busy !== "" || !canOperate || rows.length === 0}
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

            {/* 内核直接挂在 .table-node 下（它是 position:relative 的现成定位父级），
                不再套中间层 —— 与核对表卡同一结构。 */}
            <TableEditorCore node={node} source={sheetRowSource} variant="card" onRowClick={onRowClick} onCommitRows={onCommitRows} linkedRowIds={linkedRowIds} />
        </div>
    );
}
