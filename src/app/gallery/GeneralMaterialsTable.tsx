/**
 * 通用物料 —— 资产库「配置」区的用料行库（按画布名称分组；用料表卡「从资产库导入」从这里挑一组）。
 *
 * ★ 2026-11-30 第三阶段重设计（方案 config-tables-redesign-v3.html，用户认可方向后「细化下去」）：
 *   分组选择器从左栏改成顶部横滑胶囊（与材料表的类别筛选同一视觉语言）；行列表换成记录带：
 *   名称 + 数量浮在行内，来源标签紧跟在名称后面（它是「能不能直接改」这个判断的直接依据，
 *   不该排在数量等纯展示字段之后）。12 列太多，点行仍在右侧详情里编辑全部字段（不适合塞进行内）。
 *
 * 【source 两条线（后端定的，不变）】pulled = 拉取来的（重新拉取只替换这类）；manual = 手工加或改过（拉取永远不动）。
 *   所以改一行后它会变手工 —— 详情里明确写出来，免得用户困惑「为什么重新拉取没冲掉我改的」。
 * 【12 列】列头来自 REVIEW_COLUMNS（与核对表 / 用料表同一份常量）。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { getBackend, type GeneralMaterialGroup } from "../platform/backend";
import { COL, REVIEW_COLUMNS } from "../editor/business/reviewRows";
import { ConfigShell, Confirm, FilterChip, useSaveState } from "./configUi";

const HEADS = REVIEW_COLUMNS.map((c) => c.zh);
const COL_COUNT = HEADS.length;
const emptyCells = () => Array.from({ length: COL_COUNT }, () => "");

const sourceText = (s: string) => (s === "manual" ? "手工" : "拉取");

export function GeneralMaterialsTable() {
    const [groups, setGroups] = useState<GeneralMaterialGroup[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [save, setSave] = useSaveState();
    const [busy, setBusy] = useState("");
    const [groupKey, setGroupKey] = useState("");
    const [query, setQuery] = useState("");
    /** 正在编辑的行（'new' = 新增）*/
    const [editing, setEditing] = useState<{ id: string; cells: string[] } | null>(null);
    const [confirm, setConfirm] = useState<"" | "row" | "group">("");
    const [lastPull, setLastPull] = useState("");

    const reload = useCallback(async () => {
        try {
            setGroups(await getBackend().listGeneralMaterials());
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            setGroups([]);
        }
    }, []);
    useEffect(() => {
        void reload();
    }, [reload]);

    useEffect(() => {
        if (!groups?.length) return;
        if (!groupKey || !groups.some((g) => g.key === groupKey)) setGroupKey(groups[0].key);
    }, [groups, groupKey]);
    useEffect(() => {
        setEditing(null);
        setConfirm("");
    }, [groupKey]);

    const total = useMemo(() => (groups ?? []).reduce((n, g) => n + g.rows.length, 0), [groups]);
    const group = groups?.find((g) => g.key === groupKey) ?? null;
    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return (group?.rows ?? []).filter((r) => !q || r.cells.some((c) => String(c ?? "").toLowerCase().includes(q)));
    }, [group, query]);
    const editingRow = editing && editing.id !== "new" ? group?.rows.find((r) => r.id === editing.id) ?? null : null;

    const onPull = useCallback(async () => {
        setBusy("pull");
        setSave({ kind: "saving" });
        try {
            const r = await getBackend().pullGeneralMaterials();
            await reload();
            setLastPull(
                `上次拉取：${new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })} · ${r.inserted} 行 / ${r.canvasesWithRows} 个画布` +
                    (r.skippedNoIdentity ? ` · ${r.skippedNoIdentity} 个用料表因画布没供应商跳过` : ""),
            );
            setSave({ kind: "saved" });
        } catch (e) {
            setSave({ kind: "error", message: e instanceof Error ? e.message : String(e) });
        } finally {
            setBusy("");
        }
    }, [reload, setSave]);

    const onSave = useCallback(async () => {
        if (!editing || !group) return;
        setBusy("save");
        setSave({ kind: "saving" });
        try {
            const input = {
                canvasTitle: group.label,
                canvasId: group.canvasId || undefined,
                supplier: group.supplier,
                productSpec: group.productSpec,
                sizeM: group.sizeM,
                category: group.category,
                cells: editing.cells,
            };
            if (editing.id === "new") await getBackend().createGeneralMaterial(input);
            else await getBackend().updateGeneralMaterial(editing.id, input);
            setEditing(null);
            await reload();
            setSave({ kind: "saved" });
        } catch (e) {
            setSave({ kind: "error", message: e instanceof Error ? e.message : String(e) });
        } finally {
            setBusy("");
        }
    }, [editing, group, reload, setSave]);

    const onDeleteRow = useCallback(async () => {
        if (!editingRow) return;
        setBusy("del");
        setSave({ kind: "saving" });
        try {
            await getBackend().deleteGeneralMaterial(editingRow.id);
            setConfirm("");
            setEditing(null);
            await reload();
            setSave({ kind: "saved" });
        } catch (e) {
            setSave({ kind: "error", message: e instanceof Error ? e.message : String(e) });
        } finally {
            setBusy("");
        }
    }, [editingRow, reload, setSave]);

    const onDeleteGroup = useCallback(async () => {
        if (!group) return;
        setBusy("delgroup");
        setSave({ kind: "saving" });
        try {
            await getBackend().deleteGeneralMaterialGroup(group.label);
            setConfirm("");
            await reload();
            setSave({ kind: "saved" });
        } catch (e) {
            setSave({ kind: "error", message: e instanceof Error ? e.message : String(e) });
        } finally {
            setBusy("");
        }
    }, [group, reload, setSave]);

    const help = (
        <>
            把各画布用料表里的<b>人工行</b>收进来，按画布名称分组；用料表卡上的「从资产库导入」就是从这里挑一组导入。
            「拉取」来的行会被下次重新拉取更新；你手工加或改过的行（来源显示「手工」）重新拉取永远不动。
        </>
    );

    if (error && !groups?.length) {
        return (
            <ConfigShell title="通用物料" help={help}>
                <div className="cfg-empty" {...V}>{`读不到后端（${error}）。登录或后端可用后刷新本页。`}</div>
            </ConfigShell>
        );
    }

    return (
        <ConfigShell
            title="通用物料"
            count={groups ? `${groups.length} 组 · ${total} 行` : "读取中…"}
            help={help}
            search={group ? { value: query, onChange: setQuery, placeholder: "搜索这一组" } : undefined}
            status={save}
            actions={
                <>
                    {lastPull ? <span className="meta" {...V}>{lastPull}</span> : null}
                    <button type="button" className="btn" disabled={busy !== ""} onClick={() => void onPull()} title={lastPull || "重新从各画布用料表收集人工行（手工行不动）"} {...V}>
                        {busy === "pull" ? "拉取中…" : "重新拉取"}
                    </button>
                    {group ? (
                        <>
                            <button type="button" className="addbtn" disabled={busy !== ""} onClick={() => setEditing({ id: "new", cells: emptyCells() })} {...V}>
                                ＋ 新增行
                            </button>
                            <Confirm
                                open={confirm === "group"}
                                title={`删除「${group.label}」整组？`}
                                body="拉取和手工的行都会删掉；用料表卡上的导入下拉里也不再有这一组。已经导入到画布里的行不受影响。"
                                confirmLabel={`删除 ${group.rows.length} 行`}
                                busy={busy === "delgroup"}
                                onConfirm={() => void onDeleteGroup()}
                                onCancel={() => setConfirm("")}
                            >
                                <button type="button" className="btn danger-quiet" disabled={busy !== ""} onClick={() => setConfirm("group")} {...V}>
                                    删除整组
                                </button>
                            </Confirm>
                        </>
                    ) : null}
                </>
            }
            filters={
                groups && groups.length > 1
                    ? groups.map((g) => <FilterChip key={g.key} on={g.key === groupKey} label={g.label || "未命名"} count={g.rows.length} onClick={() => setGroupKey(g.key)} />)
                    : undefined
            }
        >
            {groups === null ? (
                <div className="cfg-empty" {...V}>正在读取通用物料…</div>
            ) : !groups.length ? (
                <div className="cfg-empty" {...V}>还没有通用物料 —— 在画布的用料表里录几行人工行并保存画布，再点「重新拉取」。</div>
            ) : (
                <div className={editing ? "gm-wrap has-drawer" : "gm-wrap"} {...V}>
                    <div className="gm-list" {...V}>
                        {rows.map((r) => (
                            <div
                                key={r.id}
                                className={editing?.id === r.id ? "rec open" : "rec"}
                                onClick={() => {
                                    setConfirm("");
                                    setEditing({ id: r.id, cells: Array.from({ length: COL_COUNT }, (_, i) => String(r.cells[i] ?? "")) });
                                }}
                                role="button"
                                tabIndex={0}
                                {...V}
                            >
                                <span className="chev" {...V}>▸</span>
                                <span className="idline" {...V}>
                                    <b {...V}>{r.cells[COL.name] || r.cells[COL.category] || "（未命名）"}</b>
                                    <span className="sub" {...V}>{r.cells[COL.subPart] || ""}</span>
                                </span>
                                <span className="vals" {...V}>
                                    <span className="val" {...V}><span className="n" {...V}>{r.cells[COL.qty] || "—"}</span><span className="l" {...V}>数量</span></span>
                                    <em className={`cfg-tag is-${r.source === "manual" ? "custom" : "builtin"}`} {...V}>{sourceText(r.source)}</em>
                                </span>
                            </div>
                        ))}
                        {!rows.length ? <div className="cfg-empty" {...V}>{query ? "没有匹配的行" : "这一组还没有行"}</div> : null}
                    </div>

                    {editing && group ? (
                        <aside className="al-drawer cfg-drawer" aria-label="编辑行" {...V}>
                            <header {...V}>
                                <b {...V}>{editing.id === "new" ? "新增行" : editing.cells[COL.name] || editing.cells[COL.category] || "编辑行"}</b>
                                {editingRow ? <em className={`cfg-tag is-${editingRow.source === "manual" ? "custom" : "builtin"}`} {...V}>{sourceText(editingRow.source)}</em> : null}
                                <button type="button" className="iconbtn" title="关闭 Esc" onClick={() => setEditing(null)} {...V}>
                                    ×
                                </button>
                            </header>
                            <div className="cfg-drawer-body" {...V}>
                                {editingRow?.source !== "manual" && editing.id !== "new" ? (
                                    <p className="cfg-muted" {...V}>这一行是拉取来的；保存修改后会变成「手工」，以后重新拉取不会冲掉它。</p>
                                ) : null}
                                {HEADS.map((h, i) => (
                                    <label key={h} className="field" {...V}>
                                        <span className="l" {...V}>{h}</span>
                                        <input
                                            className="v"
                                            value={editing.cells[i] ?? ""}
                                            onChange={(e) => setEditing((cur) => (cur ? { ...cur, cells: cur.cells.map((x, j) => (j === i ? e.target.value : x)) } : cur))}
                                            onKeyDown={(e) => {
                                                if (e.key === "Escape") setEditing(null);
                                                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void onSave();
                                            }}
                                            {...V}
                                        />
                                    </label>
                                ))}
                            </div>
                            <footer {...V}>
                                <button type="button" className="btn primary" disabled={busy !== ""} onClick={() => void onSave()} title="Ctrl+Enter" {...V}>
                                    {busy === "save" ? "保存中…" : editing.id === "new" ? "存库" : "保存"}
                                </button>
                                <button type="button" className="btn" onClick={() => setEditing(null)} {...V}>
                                    取消
                                </button>
                                <span className="sp" {...V} />
                                {editingRow ? (
                                    <Confirm
                                        open={confirm === "row"}
                                        title="删除这一行？"
                                        body="删掉后用料表卡导入这一组时不再带上它。如果它是拉取来的，下次重新拉取还会回来。"
                                        busy={busy === "del"}
                                        onConfirm={() => void onDeleteRow()}
                                        onCancel={() => setConfirm("")}
                                    >
                                        <button type="button" className="btn danger-quiet" disabled={busy !== ""} onClick={() => setConfirm("row")} {...V}>
                                            删除
                                        </button>
                                    </Confirm>
                                ) : null}
                            </footer>
                        </aside>
                    ) : null}
                </div>
            )}
        </ConfigShell>
    );
}
