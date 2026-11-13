/**
 * 材料配置表 —— 资产库页里的「材料清单字典」视图（可增删改查）。
 *
 * 【口径变化】
 *   2026-11-07：「后端都有表的，不用重复建表，前端表就这个页面改造」→ 当时只做只读展示。
 *   2026-11-13：字典改成**全局共享一份**（后端 materialsController），并要求能在页面维护
 *              → 补上 新增 / 修改 / 删除；后端接口本来就有，前端只是没做界面。
 *
 * 【数据与缓存】
 *   取数走 material-store（一次取、模块级缓存），核对表的「材料补全」读同一份缓存。
 *   所以每次改完必须 invalidateMaterialRules()，否则界面显示新字典、
 *   核对表还按旧字典补全 —— 那是"改了不生效"的老坑。
 *
 * 【样式】与「类别配置表」共用 .asset-rule-* 一套（同一件事一个 owner），
 *   表格骨架沿用 .material-table-wrap / table-node-grid（标的语言，无圆角外框）。
 *
 * 【为什么有筛选框】字典现在 61 条，没有筛选根本找不到要改的那条。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { getMaterialRules, invalidateMaterialRules } from "../editor/business/table/material-store";
import { getBackend, type MaterialRule, type MaterialRuleInput } from "../platform/backend";

/** 列口径与核对表一致（类别/名称是查表键；其余是补全目标） */
const COLS: { key: keyof MaterialRule; label: string; w: number }[] = [
    { key: "category", label: "类别", w: 110 },
    { key: "name", label: "名称", w: 160 },
    { key: "subPart", label: "子部件名称", w: 140 },
    { key: "remarks", label: "备注", w: 200 },
    { key: "utilization", label: "利用率", w: 74 },
    { key: "unitPrice", label: "单价", w: 74 },
    { key: "keywords", label: "关键词", w: 170 },
];

/**
 * 表单状态：所有字段都是**必填字符串**（空串 = 没填），
 * 提交时才转成后端的 MaterialRuleInput（那边字段是可选的）。
 * 这样表单绑定不用到处判 undefined，也不会出现"半个值被丢掉"。
 */
type Draft = {
    category: string;
    name: string;
    subPart: string;
    remarks: string;
    utilization: string;
    unitPrice: string;
    keywords: string[];
    keywordsText: string;
};

const EMPTY: Draft = {
    category: "",
    name: "",
    subPart: "",
    remarks: "",
    utilization: "",
    unitPrice: "",
    keywords: [],
    keywordsText: "",
};

/** "a,b、c d" → ["a","b","c","d"]（逗号/顿号/空格都当分隔，用户从 Excel 粘过来不用改） */
const parseKeywords = (text: string): string[] =>
    String(text)
        .split(/[,，、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

/** 把后端行填回表单（keywords 数组回显成逗号串） */
const draftOf = (r: MaterialRule): Draft => ({
    category: r.category || "",
    name: r.name || "",
    subPart: r.subPart || "",
    remarks: r.remarks || "",
    utilization: r.utilization || "",
    unitPrice: r.unitPrice || "",
    keywords: r.keywords ?? [],
    keywordsText: (r.keywords ?? []).join("，"),
});

/** 表单 → 提交形状（keywords 用解析结果，不用原始文本） */
const inputOf = (d: Draft): MaterialRuleInput => ({
    category: d.category.trim(),
    name: d.name.trim(),
    subPart: d.subPart.trim(),
    remarks: d.remarks.trim(),
    utilization: d.utilization.trim(),
    unitPrice: d.unitPrice.trim(),
    keywords: parseKeywords(d.keywordsText),
});

export function MaterialConfigTable() {
    const [rules, setRules] = useState<MaterialRule[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [draft, setDraft] = useState<Draft>(EMPTY);
    /** 正在编辑哪条（null = 新增模式）*/
    const [editingId, setEditingId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    /** 删除的两步确认：第一次点只标记，第二次才真删（不弹原生对话框）*/
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [filter, setFilter] = useState("");

    /** 重新拉字典；先失效缓存，确保拿到的是后端最新一份（核对表也据此补全）*/
    const reload = useCallback(async () => {
        invalidateMaterialRules();
        const list = await getMaterialRules();
        setRules(list);
    }, []);

    useEffect(() => {
        let alive = true;
        getMaterialRules()
            .then((list) => {
                if (alive) setRules(list);
            })
            .catch((e) => {
                if (alive) setError(e instanceof Error ? e.message : String(e));
            });
        return () => {
            alive = false;
        };
    }, []);

    const set = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), []);

    /** 提交：新增或保存修改 */
    const submit = useCallback(async () => {
        const input = inputOf(draft);
        if (!input.category || !input.name) {
            setFormError("类别和名称必填 —— 它们是核对表查这张字典的键");
            return;
        }
        setBusy(true);
        setFormError(null);
        try {
            const backend = getBackend();
            if (editingId) {
                await backend.updateMaterial(editingId, input);
                setNotice(`已保存修改：${input.category} / ${input.name}`);
            } else {
                await backend.createMaterial(input);
                setNotice(`已新增：${input.category} / ${input.name}`);
            }
            setEditingId(null);
            setDraft(EMPTY);
            await reload();
        } catch (e) {
            /* 后端消息可直接展示（如"这个类别 + 名称字典里已经有了一条，请直接编辑那条"）*/
            setFormError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }, [draft, editingId, reload]);

    const startEdit = useCallback((row: MaterialRule) => {
        setEditingId(row.id);
        setDraft(draftOf(row));
        setFormError(null);
        setNotice(`正在编辑「${row.category} / ${row.name}」，改完点「保存修改」`);
    }, []);

    const cancelEdit = useCallback(() => {
        setEditingId(null);
        setDraft(EMPTY);
        setFormError(null);
        setNotice(null);
    }, []);

    /** 删除：第一次点进入"确认删除"状态，再点才真删 */
    const remove = useCallback(
        async (row: MaterialRule) => {
            if (pendingDelete !== row.id) {
                setPendingDelete(row.id);
                setNotice(`再点一次「确认删除」才会删掉「${row.category} / ${row.name}」`);
                return;
            }
            setBusy(true);
            try {
                await getBackend().deleteMaterial(row.id);
                if (editingId === row.id) cancelEdit();
                setNotice(`已删除：${row.category} / ${row.name}`);
                setPendingDelete(null);
                await reload();
            } catch (e) {
                setFormError(e instanceof Error ? e.message : String(e));
                setPendingDelete(null);
            } finally {
                setBusy(false);
            }
        },
        [pendingDelete, editingId, cancelEdit, reload],
    );

    const shown = useMemo(() => {
        if (!rules) return [];
        const q = filter.trim().toLowerCase();
        if (!q) return rules;
        return rules.filter((r) =>
            [r.category, r.name, r.subPart, r.remarks, ...(r.keywords ?? [])]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q)),
        );
    }, [rules, filter]);

    if (error) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    材料配置表读不到后端（{error}）。登录或后端可用后刷新本页即可。
                </div>
            </div>
        );
    }

    if (rules === null) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    正在读取材料清单…
                </div>
            </div>
        );
    }

    return (
        <div className="material-table-wrap table-node-grid scrollable" {...V}>
            <div className="material-table-head" {...V}>
                <b {...V}>材料配置表</b>
                <small {...V}>
                    全局共享字典 · 共 {rules.length} 条
                    {filter.trim() ? ` · 筛选出 ${shown.length} 条` : ""} · 核对表改「类别/名称」时按这张表补全
                </small>
            </div>

            {/* 编辑区：与「类别配置表」共用 .asset-rule-* 一套样式 */}
            <div className="asset-rule-form" {...V}>
                <label {...V}>
                    <span {...V}>类别 *</span>
                    <input
                        {...V}
                        name="category"
                        value={draft.category}
                        placeholder="如 人造革"
                        onChange={(e) => set({ category: e.target.value })}
                    />
                </label>
                <label {...V}>
                    <span {...V}>名称 *</span>
                    <input
                        {...V}
                        name="name"
                        value={draft.name}
                        placeholder="如 SG201西皮"
                        onChange={(e) => set({ name: e.target.value })}
                    />
                </label>
                <label {...V}>
                    <span {...V}>子部件名称</span>
                    <input
                        {...V}
                        name="subPart"
                        value={draft.subPart}
                        onChange={(e) => set({ subPart: e.target.value })}
                    />
                </label>
                <label {...V}>
                    <span {...V}>备注</span>
                    <input
                        {...V}
                        name="remarks"
                        value={draft.remarks}
                        placeholder="如 幅宽（1.6）M/米色/1.0MM"
                        onChange={(e) => set({ remarks: e.target.value })}
                    />
                </label>
                <label {...V}>
                    <span {...V}>利用率</span>
                    <input
                        {...V}
                        name="utilization"
                        value={draft.utilization}
                        placeholder="0.92"
                        onChange={(e) => set({ utilization: e.target.value })}
                    />
                </label>
                <label {...V}>
                    <span {...V}>单价</span>
                    <input
                        {...V}
                        name="unitPrice"
                        value={draft.unitPrice}
                        placeholder="18"
                        onChange={(e) => set({ unitPrice: e.target.value })}
                    />
                </label>
                <label {...V}>
                    <span {...V}>关键词（逗号分隔）</span>
                    <input
                        {...V}
                        name="keywords"
                        value={draft.keywordsText}
                        placeholder="SG201，西皮"
                        onChange={(e) => set({ keywordsText: e.target.value })}
                    />
                </label>
                <span className="asset-rule-actions" {...V}>
                    <button type="button" className="primary" disabled={busy} onClick={() => void submit()} {...V}>
                        {editingId ? "保存修改" : "新增"}
                    </button>
                    {editingId ? (
                        <button type="button" disabled={busy} onClick={cancelEdit} {...V}>
                            取消编辑
                        </button>
                    ) : null}
                    <input
                        {...V}
                        name="filter"
                        placeholder="筛选：类别/名称/关键词…"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                    />
                </span>
            </div>

            <div className="material-table-note" {...V}>
                {formError ? `⚠ ${formError}` : notice ? notice : "「类别 + 名称」是这张字典的键，重复会被后端拒绝；改完立即对核对表补全生效。"}
            </div>

            {shown.length === 0 ? (
                <div className="material-table-note" {...V}>
                    {rules.length === 0 ? "材料清单还是空的 —— 用上面表单录第一条。" : "没有匹配这条筛选的材料。"}
                </div>
            ) : (
                <table className="material-table" {...V}>
                    <colgroup {...V}>
                        {COLS.map((c) => (
                            <col key={c.key} style={{ width: c.w }} {...V} />
                        ))}
                        <col style={{ width: 118 }} {...V} />
                    </colgroup>
                    <thead {...V}>
                        <tr {...V}>
                            {COLS.map((c) => (
                                <th key={c.key} {...V}>
                                    <span className="table-head-label" {...V}>
                                        {c.label}
                                    </span>
                                </th>
                            ))}
                            <th {...V}>
                                <span className="table-head-label" {...V}>
                                    操作
                                </span>
                            </th>
                        </tr>
                    </thead>
                    <tbody {...V}>
                        {shown.map((rule) => {
                            const editing = editingId === rule.id;
                            const confirming = pendingDelete === rule.id;
                            return (
                                <tr key={rule.id} {...V}>
                                    {COLS.map((c) => (
                                        <td key={c.key} title={String(rule[c.key] ?? "")} {...V}>
                                            <span className="review-cell-value" {...V}>
                                                {c.key === "keywords"
                                                    ? (rule.keywords ?? []).join("，") || <span className="review-cell-dash" {...V}>-</span>
                                                    : String(rule[c.key] ?? "") || <span className="review-cell-dash" {...V}>-</span>}
                                            </span>
                                        </td>
                                    ))}
                                    <td {...V}>
                                        <span className="asset-rule-row-ops" {...V}>
                                            <button
                                                type="button"
                                                {...V}
                                                onClick={() => (editing ? cancelEdit() : startEdit(rule))}
                                            >
                                                {editing ? "收起" : "改"}
                                            </button>
                                            {confirming ? (
                                                <button type="button" disabled={busy} {...V} onClick={() => void remove(rule)}>
                                                    确认删除
                                                </button>
                                            ) : (
                                                <button type="button" disabled={busy} {...V} onClick={() => void remove(rule)}>
                                                    删
                                                </button>
                                            )}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
        </div>
    );
}
