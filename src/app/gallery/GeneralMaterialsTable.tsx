/**
 * 通用物料 —— 资产库页里的管理视图（2026-11-13）。
 *
 * 【它是什么】用户级"用料行库"：把各画布用料表里的**人工行**收进来，
 *   按**画布名称**分组；用料表卡上的「从资产库导入」下拉挑一组就灌进去。
 *
 * 【增删改查为什么在这里】用户口径：「增删改查放在首页资产库那里，
 *   用料表导入就是正常人工行」。所以用料表卡只保留"选一组导入"这一个动作，
 *   管理界面与材料配置表、类别配置表同一处（资产库页签），别塞进业务卡里。
 *
 * 【source 两条线（后端定的，这里只显示与解释）】
 *   pulled = 拉取来的（重新拉取只替换这类）
 *   manual = 手工加或手工改过的（**拉取永远不动** —— 手工修正优先）
 *   所以"改一行"之后它会变 manual，界面必须让人看见这个变化，否则会困惑
 *   "为什么重新拉取没把我改的冲掉"。
 *
 * 【12 列】列头来自 REVIEW_COLUMNS（与核对表/用料表同一份常量，不另写一份）。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { getBackend, type GeneralMaterialGroup, type GeneralMaterialRow } from "../platform/backend";
import { REVIEW_COLUMNS } from "../editor/business/reviewRows";

/** 12 列表头（与核对表/用料表同源） */
const HEADS = REVIEW_COLUMNS.map((c) => c.zh);
const COL_COUNT = HEADS.length;

const emptyCells = () => Array.from({ length: COL_COUNT }, () => "");

export function GeneralMaterialsTable() {
    const [groups, setGroups] = useState<GeneralMaterialGroup[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState("");
    /** 正在编辑的行：id（'new' = 新增）；cells 是 12 列草稿 */
    const [editing, setEditing] = useState<{ id: string; cells: string[] } | null>(null);
    /** 删除整组的两步确认（不弹原生对话框）*/
    const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
    /**
     * 折叠状态：默认**只展开第一组**。
     * 为什么默认收起：通用物料一次可能有四五组、每组几十行，全平铺观感很差（用户 2026-11-13）。
     * 用 Set 存"展开中的组"，而不是每组建一个 state —— 组数会变，Set 天然跟得上。
     */
    const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());

    const toggleGroup = useCallback((key: string) => {
        setOpenGroups((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }, []);

    const reload = useCallback(async () => {
        try {
            const list = await getBackend().listGeneralMaterials();
            setGroups(list);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            setGroups([]);
        }
    }, []);

    useEffect(() => {
        void reload();
    }, [reload]);

    /** 第一次拿到数据时，默认展开第一组（用户一进来就能看到内容，不用先点一下）*/
    useEffect(() => {
        if (!groups?.length) return;
        setOpenGroups((prev) => (prev.size ? prev : new Set([groups[0].key])));
    }, [groups]);

    const total = useMemo(() => (groups ?? []).reduce((n, g) => n + g.rows.length, 0), [groups]);

    /** 重新拉取（后端只替换 pulled；一行没收到会 400 且不动库）*/
    const onPull = useCallback(async () => {
        setBusy("pull");
        setNotice(null);
        try {
            const r = await getBackend().pullGeneralMaterials();
            await reload();
            setNotice(
                `已重新拉取：${r.inserted} 行，来自 ${r.canvasesWithRows} 个画布` +
                    (r.skippedNoIdentity ? `（${r.skippedNoIdentity} 个用料表因画布没供应商跳过）` : ""),
            );
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy("");
        }
    }, [reload]);

    /** 保存编辑（新增 = 归到该组；修改 = 后端会把它转成 manual）*/
    const onSave = useCallback(
        async (group: GeneralMaterialGroup) => {
            if (!editing) return;
            setBusy("save");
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
                setNotice(editing.id === "new" ? "已新增一行（手工）" : "已保存修改（该行已转为手工，重新拉取不会冲掉）");
                await reload();
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusy("");
            }
        },
        [editing, reload],
    );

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

    const onDeleteGroup = useCallback(
        async (group: GeneralMaterialGroup) => {
            if (confirmDelete !== group.key) {
                setConfirmDelete(group.key);
                setNotice(`再点一次才会删掉「${group.label}」整组 ${group.rows.length} 行`);
                return;
            }
            setBusy("delgroup");
            try {
                const r = await getBackend().deleteGeneralMaterialGroup(group.label);
                setConfirmDelete(null);
                setNotice(`已删除「${group.label}」整组 ${r.deleted} 行`);
                await reload();
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            } finally {
                setBusy("");
            }
        },
        [confirmDelete, reload],
    );

    if (error) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    通用物料读不到后端（{error}）。登录或后端可用后刷新本页即可。
                </div>
            </div>
        );
    }

    if (groups === null) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    正在读取通用物料…
                </div>
            </div>
        );
    }

    return (
        <div className="material-table-wrap table-node-grid scrollable" {...V}>
            <div className="material-table-head" {...V}>
                <b {...V}>通用物料</b>
                <small {...V}>
                    {groups.length} 组 · 共 {total} 行 · 只含各画布用料表里的人工行，按画布名称分组
                </small>
            </div>

            {/* 操作行放进 .asset-rule-form：按钮的尺寸/圆角/底色全由既有令牌类承担，
                不再像上一版那样裸 <button>（那样会退回浏览器默认样式，和本页其他按钮不一致）
                ⚠ 记住这条：本页按钮的"长相"全在 `.asset-rule-form button` 这个后代选择器里，
                  按钮一旦移出这个容器就会变回浏览器默认样式（2026-11-13 踩过两次）。 */}
            <div className="asset-rule-form" style={{ padding: "0 16px 10px" }} {...V}>
                <button type="button" className="primary" disabled={busy !== ""} onClick={() => void onPull()} {...V}>
                    {busy === "pull" ? "拉取中…" : "重新拉取"}
                </button>
            </div>

            <div className="material-table-note" style={{ padding: "0 16px 10px", textAlign: "left" }} {...V}>
                「拉取」来的行会被下次拉取更新；你手工加或改过的行（来源列显示"手工"）拉取永远不动。
                用料表卡上的「从资产库导入」下拉就是从这里挑一组。
                {notice ? `　·　${notice}` : ""}
            </div>

            {groups.length === 0 ? (
                <div className="material-table-note" {...V}>
                    还没有通用物料 —— 在画布的用料表里录几行并保存画布，再点「重新拉取」。
                </div>
            ) : (
                groups.map((group) => {
                    const open = openGroups.has(group.key);
                    return (
                        <div key={group.key} className="gm-group" {...V}>
                            {/* 分组头 = 折叠开关：aria-expanded 驱动状态，与侧栏「我的分组」同一个 idiom */}
                            <div className="material-table-head" {...V}>
                                <button
                                    type="button"
                                    className="gm-group-toggle"
                                    aria-expanded={open}
                                    title={open ? "收起这一组" : "展开这一组"}
                                    onClick={() => toggleGroup(group.key)}
                                    {...V}
                                >
                                    <span className={["tree-chevron", open ? "expanded" : ""].filter(Boolean).join(" ")} {...V}>
                                        ▸
                                    </span>
                                    <b {...V}>{group.label}</b>
                                </button>
                                <small {...V}>
                                    {group.rows.length} 行
                                    {group.supplier ? ` · ${group.supplier}` : ""}
                                    {group.productSpec ? ` · ${group.productSpec}` : ""}
                                    {group.sizeM != null ? ` · ${group.sizeM}米` : ""}
                                </small>
                                {/* 组操作按钮：**必须同时带 asset-rule-form**
                                    —— 因为按钮外观（30px 高 / 圆角 8 / 底色 / 描边 / primary 用 accent）
                                    全定义在 `.asset-rule-form button` 这个后代选择器里；
                                    `.asset-rule-actions` 只负责排布（flex + gap），不带任何外观。
                                    上一版只挂 asset-rule-actions → 按钮退回浏览器默认样式（用户截图指出）。 */}
                                <span className="asset-rule-actions asset-rule-form" {...V}>
                                    <button
                                        type="button"
                                        disabled={busy !== ""}
                                        onClick={() => (open ? setEditing({ id: "new", cells: emptyCells() }) : toggleGroup(group.key))}
                                        {...V}
                                    >
                                        新增行
                                    </button>
                                    <button type="button" disabled={busy !== ""} onClick={() => void onDeleteGroup(group)} {...V}>
                                        {confirmDelete === group.key ? `确认删除整组 ${group.rows.length} 行` : "删除整组"}
                                    </button>
                                </span>
                            </div>
                            {open ? (
                                <table className="material-table" {...V}>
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
                                                        setEditing((cur) =>
                                                            cur ? { ...cur, cells: cur.cells.map((x, j) => (j === i ? e.target.value : x)) } : cur,
                                                        )
                                                    }
                                                />
                                            </td>
                                        ))}
                                        <td {...V}>
                                            <span className="review-cell-value" {...V}>手工</span>
                                        </td>
                                        <td {...V}>
                                            <span className="asset-rule-row-ops" {...V}>
                                                <button type="button" className="primary" disabled={busy !== ""} onClick={() => void onSave(group)} {...V}>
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
                                                                setEditing((cur) =>
                                                                    cur ? { ...cur, cells: cur.cells.map((x, j) => (j === i ? e.target.value : x)) } : cur,
                                                                )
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
                                                            <button type="button" className="primary" disabled={busy !== ""} onClick={() => void onSave(group)} {...V}>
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
                                                                onClick={() =>
                                                                    setEditing({
                                                                        id: row.id,
                                                                        cells: [
                                                                            ...row.cells,
                                                                            ...Array(Math.max(0, COL_COUNT - row.cells.length)).fill(""),
                                                                        ].slice(0, COL_COUNT),
                                                                    })
                                                                }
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
                })
            )}
        </div>
    );
}
