/**
 * GeneralMaterialsPanel.tsx —— 用料表「导入」打开的**来源面板**（2026-11-13）。
 *
 * 用户口径：点导入时出现通用物料的下拉列表，按**画布名称**展示，
 *   内容只含人工行（不是画布全部内容），并且通用物料要能增删改查。
 *
 * 【两个来源，一个语义】产出一律是**人工行**（无 origin，不受连体同步影响）：
 *   ① 上传表格文件 → 走 importRowsFromFile（后端转 TSV + 前端 parseTableText）
 *   ② 通用物料挑一组 → 把该组 cells 拼成 TSV，**同样走 parseTableText**
 *      —— 复用同一个发号/12 列补空截断的实现，不在这里再写一遍（否则两处漂移）
 *
 * 【source 语义（后端定的，这里只显示）】
 *   pulled = 拉取来的；manual = 手工加或手工改过的。
 *   重新拉取只替换 pulled，**不会冲掉 manual** —— 所以界面上要让人看清哪条是手工的。
 *
 * 【样式】沿用 .asset-rule-* / .material-table-* 一套（标的语言）。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { getBackend, type GeneralMaterialGroup, type GeneralMaterialRow } from "../../../platform/backend";
import { REVIEW_COLUMNS } from "../reviewRows";
import { sheetRowSource } from "../table/sheetRowSource";
import { parseTableText } from "./importRows";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";

/** 12 列表头（与核对表/用料表同一份常量，不另写） */
const HEADS = REVIEW_COLUMNS.map((c) => c.zh);

/** doc/node 直接用用料表节点同一套类型（useBodyDoc 返回值 + NodeBodyProps.node），不另猜路径 */
type Doc = ReturnType<typeof useBodyDoc>;
type Node = NodeBodyProps["node"];

type Props = {
    doc: Doc;
    node: Node;
    /** 关闭面板 */
    onClose: () => void;
    /** 导入成功后回报（界面提示用） */
    onDone: (message: string) => void;
    /**
     * 「上传表格文件」由节点提供 —— 项目里选文件只有一个入口（upload.pickFiles），
     * 面板不许自己 createElement('input') 再造一个，否则两处行为必然漂移。
     */
    onImportFromFile: () => void | Promise<void>;
};

/** 一行 cells → TSV 的一行（缺列补空、多余截断由 parseTableText 负责） */
const cellsToLine = (cells: string[]) => cells.map((c) => String(c ?? "").replace(/[\t\n]/g, " ")).join("\t");

export function GeneralMaterialsPanel({ doc, node, onClose, onDone, onImportFromFile }: Props) {
    const [groups, setGroups] = useState<GeneralMaterialGroup[] | null>(null);
    const [pick, setPick] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState("");
    /** 正在编辑的行：id（'new' = 新增）+ cells */
    const [editing, setEditing] = useState<{ id: string; cells: string[] } | null>(null);

    const reload = useCallback(async () => {
        setError(null);
        try {
            const list = await getBackend().listGeneralMaterials();
            setGroups(list);
            /* 默认选中第一个组；原来的选择还在就保留 */
            setPick((cur) => (list.some((g) => g.key === cur) ? cur : list[0]?.key ?? ""));
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            setGroups([]);
        }
    }, []);

    useEffect(() => {
        void reload();
    }, [reload]);

    const group = useMemo(() => (groups ?? []).find((g) => g.key === pick) ?? null, [groups, pick]);

    /** ② 导入选中的那一组（走同一个 parseTableText → 人工行） */
    const onImportGroup = useCallback(() => {
        if (!group?.rows.length) return;
        const existing = sheetRowSource.rowsOf(node).map((r) => r.rid);
        const text = group.rows.map((r) => cellsToLine(r.cells)).join("\n");
        const imported = parseTableText(text, existing);
        doc.updateNode(node.id, (cur) => sheetRowSource.commitRows(cur, [...sheetRowSource.rowsOf(cur), ...imported]));
        onDone(`已导入「${group.label}」的 ${imported.length} 行人工行`);
        onClose();
    }, [group, doc, node, onDone, onClose]);

    /** 重新拉取（后端只替换 pulled；一行都没收到会 400 且不动库） */
    const onPull = useCallback(async () => {
        setBusy("pull");
        setError(null);
        try {
            const r = await getBackend().pullGeneralMaterials();
            await reload();
            onDone(`已重新拉取：${r.inserted} 行，来自 ${r.canvasesWithRows} 个画布${r.skippedNoIdentity ? `（${r.skippedNoIdentity} 个用料表因画布没供应商跳过）` : ""}`);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy("");
        }
    }, [reload, onDone]);

    /** 保存编辑（新增 or 修改）。改过的行后端会转成 manual */
    const onSaveEdit = useCallback(async () => {
        if (!editing) return;
        if (!group) return;
        const input = {
            canvasTitle: group.label,
            canvasId: group.canvasId || undefined,
            supplier: group.supplier,
            productSpec: group.productSpec,
            sizeM: group.sizeM,
            category: group.category,
            cells: editing.cells,
        };
        setBusy("save");
        try {
            if (editing.id === "new") await getBackend().createGeneralMaterial(input);
            else await getBackend().updateGeneralMaterial(editing.id, input);
            setEditing(null);
            await reload();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy("");
        }
    }, [editing, group, reload]);

    const onDeleteRow = useCallback(
        async (row: GeneralMaterialRow) => {
            setBusy("del");
            try {
                await getBackend().deleteGeneralMaterial(row.id);
                await reload();
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusy("");
            }
        },
        [reload],
    );

    /** 整组删除：两次点击确认（不弹原生对话框） */
    const [confirmDelGroup, setConfirmDelGroup] = useState(false);
    const onDeleteGroup = useCallback(async () => {
        if (!group) return;
        if (!confirmDelGroup) {
            setConfirmDelGroup(true);
            return;
        }
        setBusy("delgroup");
        try {
            const r = await getBackend().deleteGeneralMaterialGroup(group.label);
            setConfirmDelGroup(false);
            await reload();
            onDone(`已删除「${group.label}」整组 ${r.deleted} 行`);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy("");
        }
    }, [group, confirmDelGroup, reload, onDone]);

    return (
        <div className="gm-panel" onPointerDown={(e) => e.stopPropagation()} {...V}>
            <div className="gm-panel-head" {...V}>
                <b {...V}>导入来源</b>
                <small {...V}>
                    {groups === null
                        ? "正在读取通用物料…"
                        : groups.length === 0
                          ? "通用物料还是空的 —— 点「重新拉取」从各画布收人工行"
                          : `通用物料 ${groups.length} 组 · 共 ${groups.reduce((n, g) => n + g.rows.length, 0)} 行`}
                </small>
                <span className="gm-panel-actions" {...V}>
                    <button type="button" disabled={busy !== ""} onClick={() => void onImportFromFile()} {...V}>
                        上传表格文件
                    </button>
                    <button type="button" disabled={busy !== ""} onClick={() => void onPull()} {...V}>
                        {busy === "pull" ? "拉取中…" : "重新拉取"}
                    </button>
                    <button type="button" {...V} onClick={onClose}>
                        关闭
                    </button>
                </span>
            </div>

            {error ? <div className="gm-panel-error" {...V}>⚠ {error}</div> : null}

            {groups && groups.length > 0 ? (
                <div className="asset-rule-form" style={{ padding: "10px 16px" }} {...V}>
                    <label {...V}>
                        <span {...V}>通用物料（按画布名称）</span>
                        <select {...V} name="colFilter" value={pick} onChange={(e) => { setPick(e.target.value); setEditing(null); setConfirmDelGroup(false); }}>
                            {groups.map((g) => (
                                <option key={g.key} value={g.key} {...V}>
                                    {g.label}（{g.rows.length} 行{g.supplier ? ` · ${g.supplier}` : ""}）
                                </option>
                            ))}
                        </select>
                    </label>
                    <button type="button" className="primary" disabled={!group?.rows.length || busy !== ""} onClick={onImportGroup} {...V}>
                        导入这 {group?.rows.length ?? 0} 行
                    </button>
                    <button
                        type="button"
                        disabled={busy !== ""}
                        onClick={() => setEditing({ id: "new", cells: HEADS.map(() => "") })}
                        {...V}
                    >
                        新增行
                    </button>
                    <button type="button" disabled={!group || busy !== ""} onClick={() => void onDeleteGroup()} {...V}>
                        {confirmDelGroup ? `确认删除整组 ${group?.rows.length ?? 0} 行` : "删除整组"}
                    </button>
                </div>
            ) : null}

            {group ? (
                <table className="material-table gm-table" {...V}>
                    <thead {...V}>
                        <tr {...V}>
                            {HEADS.map((h) => (
                                <th key={h} {...V}>
                                    <span className="table-head-label" {...V}>
                                        {h}
                                    </span>
                                </th>
                            ))}
                            <th {...V}>
                                <span className="table-head-label" {...V}>
                                    来源
                                </span>
                            </th>
                            <th {...V}>
                                <span className="table-head-label" {...V}>
                                    操作
                                </span>
                            </th>
                        </tr>
                    </thead>
                    <tbody {...V}>
                        {editing?.id === "new" ? (
                            <tr {...V}>
                                {HEADS.map((h, i) => (
                                    <td key={h} {...V}>
                                        <input
                                            {...V}
                                            name="name"
                                            value={editing.cells[i] ?? ""}
                                            onChange={(e) =>
                                                setEditing((cur) => (cur ? { ...cur, cells: cur.cells.map((x, j) => (j === i ? e.target.value : x)) } : cur))
                                            }
                                        />
                                    </td>
                                ))}
                                <td {...V}>
                                    <span className="review-cell-value" {...V}>手工</span>
                                </td>
                                <td {...V}>
                                    <span className="asset-rule-row-ops" {...V}>
                                        <button type="button" className="primary" disabled={busy !== ""} onClick={() => void onSaveEdit()} {...V}>
                                            存库
                                        </button>
                                        <button type="button" {...V} onClick={() => setEditing(null)}>
                                            取消
                                        </button>
                                    </span>
                                </td>
                            </tr>
                        ) : null}
                        {group.rows.map((row) => {
                            const isEditing = editing?.id === row.id;
                            return (
                                <tr key={row.id} {...V}>
                                    {HEADS.map((_, i) => (
                                        <td key={i} title={row.cells[i] ?? ""} {...V}>
                                            {isEditing ? (
                                                <input
                                                    {...V}
                                                    name="name"
                                                    value={editing?.cells[i] ?? ""}
                                                    onChange={(e) =>
                                                        setEditing((cur) => (cur ? { ...cur, cells: cur.cells.map((x, j) => (j === i ? e.target.value : x)) } : cur))
                                                    }
                                                />
                                            ) : (
                                                <span className="review-cell-value" {...V}>
                                                    {row.cells[i] || <span className="review-cell-dash" {...V}>-</span>}
                                                </span>
                                            )}
                                        </td>
                                    ))}
                                    <td {...V}>
                                        <span className="review-cell-value" {...V}>
                                            {row.source === "manual" ? "手工" : "拉取"}
                                        </span>
                                    </td>
                                    <td {...V}>
                                        <span className="asset-rule-row-ops" {...V}>
                                            {isEditing ? (
                                                <>
                                                    <button type="button" className="primary" disabled={busy !== ""} onClick={() => void onSaveEdit()} {...V}>
                                                        保存
                                                    </button>
                                                    <button type="button" {...V} onClick={() => setEditing(null)}>
                                                        取消
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        {...V}
                                                        onClick={() => setEditing({ id: row.id, cells: [...row.cells, ...Array(Math.max(0, HEADS.length - row.cells.length)).fill("")] })}
                                                    >
                                                        改
                                                    </button>
                                                    <button type="button" {...V} onClick={() => void onDeleteRow(row)}>
                                                        删
                                                    </button>
                                                </>
                                            )}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            ) : null}
        </div>
    );
}
