/**
 * CategoryConfigTable.tsx —— 资产库页里的「类别配置表」视图（材料配置表旁边那个）。
 *
 * 【做什么】让用户在界面上**新增类别**或**改某个类别的算法**：
 *   用量怎么算（数量 / 长×宽折算面积 / 体积…）
 *   单价怎么算（直接用表里单价 / 厚度×单价 / 展开面积×单价…）
 *   保存后立即生效（后端把规则推给进程内的计算引擎），不用重启、不用改代码。
 *
 * 【口径与边界】
 *   · 算法清单**不写死在前端**：下拉选项来自后端 /category-rules/catalog（OPERATOR_LABELS），
 *     每个选项都带一句人话（say），选完下面会拼出一句可读的规则描述。
 *   · 保存是**覆盖式**：提交整份自定义规则列表（后端 PUT /category-rules 语义如此）。
 *     所以本地维护一个 draft 列表，改动先落地到 draft，点保存才提交。
 *   · 与「材料配置表」不是一回事：那个是材料清单字典（按型号补全），这个是"某类怎么算"。
 *
 * 【样式】完全复用材料配置表的类（.material-table-wrap / .material-table-head / table.material-table），
 *   **不加外框、不加背景色** —— 用户口径 2026-11-12：「直接在底上面，不要加一个外框和另外颜色」。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import {
    getBackend,
    type CategoryRuleRow,
    type CategoryRuleSaveItem,
    type OperatorCatalog,
} from "../platform/backend";

/** 表格列（顺序即展示顺序） */
const COLS: { key: string; label: string; w: number }[] = [
    { key: "category", label: "类别", w: 120 },
    { key: "system", label: "系统", w: 100 },
    { key: "unit", label: "单位", w: 70 },
    { key: "net", label: "用量怎么算", w: 180 },
    { key: "price", label: "单价怎么算", w: 180 },
    { key: "from", label: "来源", w: 80 },
    { key: "ops", label: "操作", w: 90 },
];

/** 表单状态：编辑某条时回填；新建时 category 为空 */
type Draft = {
    category: string;
    system: string;
    unit: string;
    netUsage: string;
    unitPrice: string;
};

const EMPTY_DRAFT: Draft = { category: "", system: "未分类", unit: "件", netUsage: "", unitPrice: "asIs" };

export function CategoryConfigTable() {
    const [catalog, setCatalog] = useState<OperatorCatalog | null>(null);
    const [rows, setRows] = useState<CategoryRuleRow[] | null>(null);
    const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
    /** 待保存的自定义规则（只有这些会被提交） */
    const [saved, setSaved] = useState<CategoryRuleSaveItem[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    /** 拉数据：算子清单 + 生效类别 */
    const reload = useCallback(async () => {
        setError(null);
        try {
            const backend = getBackend();
            const [cat, list] = await Promise.all([backend.getCategoryRulesCatalog(), backend.listCategoryRules()]);
            setCatalog(cat);
            setRows(list);
            /* 已保存的自定义规则 = rows 里 custom 的那些，转回提交形状 */
            setSaved(
                list
                    .filter((r) => r.custom)
                    .map((r) => ({
                        category: r.category,
                        system: r.system,
                        unit: r.unit,
                        matchMode: r.matchMode === "includes" ? ("includes" as const) : ("exact" as const),
                        operators: {
                            ...(r.netUsage ? { netUsage: r.netUsage } : {}),
                            ...(r.actualUsage ? { actualUsage: r.actualUsage } : {}),
                            ...(r.unitPrice ? { unitPrice: r.unitPrice } : {}),
                            ...(r.labor === "zero" ? { labor: "zero" as const } : {}),
                        },
                    })),
            );
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }, []);

    useEffect(() => {
        void reload();
    }, [reload]);

    /* 算法 id → 人话名（下拉与表格共用一处查表） */
    const labelOf = useCallback(
        (kind: "netUsage" | "unitPrice", id: string) => {
            if (!id) return "";
            if (kind === "netUsage" && id === "crossRow") return catalog?.crossRow.name ?? "由工序汇总";
            const opt = catalog?.labels?.[kind]?.[id];
            return opt?.name ?? id;
        },
        [catalog],
    );

    /* 当前选中的两个算法的"人话解释"，用来拼一句可读规则 */
    const draftSay = useMemo(() => {
        if (!catalog) return "";
        const net = draft.netUsage === "crossRow" ? catalog.crossRow : catalog.labels.netUsage[draft.netUsage];
        const price = catalog.labels.unitPrice[draft.unitPrice];
        const parts: string[] = [];
        if (net?.say) parts.push(net.say);
        else parts.push("用量不由本行单独算");
        if (price?.say) parts.push(price.say);
        return parts.join("；") + "。";
    }, [catalog, draft.netUsage, draft.unitPrice]);

    /** 把表单内容写入 draft 列表（覆盖同名） */
    const stageDraft = useCallback(() => {
        const category = draft.category.trim();
        if (!category) {
            setError("请先填类别名");
            return;
        }
        const item: CategoryRuleSaveItem = {
            category,
            system: draft.system.trim() || "未分类",
            unit: draft.unit.trim() || "件",
            matchMode: "exact",
            operators: {
                ...(draft.netUsage ? { netUsage: draft.netUsage } : {}),
                actualUsage: "netDivUtil",
                unitPrice: draft.unitPrice || "asIs",
            },
        };
        setSaved((prev) => {
            const i = prev.findIndex((x) => x.category === category);
            if (i >= 0) {
                const next = prev.slice();
                next[i] = item;
                return next;
            }
            return [...prev, item];
        });
        setError(null);
        setNotice(`已加入待保存：${category}（点右上「保存」生效）`);
        setDraft(EMPTY_DRAFT);
    }, [draft]);

    /** 提交整份列表 */
    const commit = useCallback(async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const res = await getBackend().saveCategoryRules(saved);
            setNotice(`已保存 ${res.count} 条自定义规则，立即生效`);
            await reload();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }, [saved, reload]);

    /** 撤销某条自定义（从 draft 移除） */
    const dropStaged = useCallback((category: string) => {
        setSaved((prev) => prev.filter((x) => x.category !== category));
    }, []);

    /* ── 渲染：错误 / 加载中 ── */
    if (error && !rows) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    类别配置表读不到后端（{error}）。登录或后端可用后刷新本页即可。
                </div>
            </div>
        );
    }
    if (!rows || !catalog) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    正在读取类别规则…
                </div>
            </div>
        );
    }

    const stagedNames = new Set(saved.map((x) => x.category));

    return (
        <div className="material-table-wrap table-node-grid scrollable" {...V}>
            {/* 头部：与材料配置表同一套（不加外框/背景） */}
            <div className="material-table-head" {...V}>
                <b {...V}>类别配置表</b>
                <small {...V}>
                    共 {rows.length} 个类别 · 自定义 {saved.length} 条 · 改完点「保存」立即影响核算
                </small>
            </div>

            {/* 编辑区：一行内联控件，不加外框、不加底色 */}
            <div className="category-rule-form" {...V}>
                <label {...V}>
                    <span {...V}>类别</span>
                    <input
                        {...V}
                        name="category"
                        value={draft.category}
                        placeholder="如 乳胶棉"
                        onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
                    />
                </label>
                <label {...V}>
                    <span {...V}>系统</span>
                    <input
                        {...V}
                        name="system"
                        list="category-rule-systems"
                        value={draft.system}
                        onChange={(e) => setDraft((d) => ({ ...d, system: e.target.value }))}
                    />
                    <datalist id="category-rule-systems">
                        {catalog.systems.map((s) => (
                            <option key={s} value={s} />
                        ))}
                    </datalist>
                </label>
                <label {...V}>
                    <span {...V}>单位</span>
                    <input
                        {...V}
                        name="unit"
                        list="category-rule-units"
                        value={draft.unit}
                        onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
                    />
                    <datalist id="category-rule-units">
                        {catalog.units.map((u) => (
                            <option key={u} value={u} />
                        ))}
                    </datalist>
                </label>
                <label {...V}>
                    <span {...V}>用量怎么算</span>
                    <select {...V} value={draft.netUsage} onChange={(e) => setDraft((d) => ({ ...d, netUsage: e.target.value }))}>
                        <option value="">—— 不由本行算 ——</option>
                        <option value="crossRow">{catalog.crossRow.name}</option>
                        {Object.entries(catalog.labels.netUsage)
                            .filter(([, o]) => o.basic)
                            .map(([id, o]) => (
                                <option key={id} value={id}>
                                    {o.name}
                                </option>
                            ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>单价怎么算</span>
                    <select {...V} value={draft.unitPrice} onChange={(e) => setDraft((d) => ({ ...d, unitPrice: e.target.value }))}>
                        {Object.entries(catalog.labels.unitPrice)
                            .filter(([, o]) => o.basic)
                            .map(([id, o]) => (
                                <option key={id} value={id}>
                                    {o.name}
                                </option>
                            ))}
                    </select>
                </label>
                <div className="category-rule-actions" {...V}>
                    <button type="button" className="primary" disabled={busy} onClick={stageDraft} {...V}>
                        加入待保存
                    </button>
                    <button type="button" disabled={busy || !saved.length} onClick={() => void commit()} {...V}>
                        保存
                    </button>
                    <button type="button" disabled={busy} onClick={() => setDraft(EMPTY_DRAFT)} {...V}>
                        清空
                    </button>
                </div>
            </div>

            {/* 人话规则预览 + 提示（用现有的 note 类，不新造样式） */}
            <div className="material-table-note" {...V}>
                这条规则的读法：{draftSay}
                {notice ? `　·　${notice}` : ""}
                {error ? `　·　${error}` : ""}
            </div>

            <table className="material-table" {...V}>
                <colgroup {...V}>
                    {COLS.map((c) => (
                        <col key={c.key} style={{ width: c.w }} {...V} />
                    ))}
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
                    </tr>
                </thead>
                <tbody {...V}>
                    {rows.map((r) => {
                        const staged = stagedNames.has(r.category);
                        return (
                            <tr key={r.category} {...V}>
                                <td title={r.category} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {r.category}
                                    </span>
                                </td>
                                <td title={r.system} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {r.system || "-"}
                                    </span>
                                </td>
                                <td title={r.unit} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {r.unit || "-"}
                                    </span>
                                </td>
                                <td title={r.netUsage} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {labelOf("netUsage", r.netUsage) || <span className="review-cell-dash" {...V}>由工序汇总</span>}
                                    </span>
                                </td>
                                <td title={r.unitPrice} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {labelOf("unitPrice", r.unitPrice) || <span className="review-cell-dash" {...V}>-</span>}
                                    </span>
                                </td>
                                <td {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {staged ? "待保存" : r.custom ? "自定义" : "内置"}
                                    </span>
                                </td>
                                <td {...V}>
                                    <span className="category-rule-row-ops" {...V}>
                                        <button
                                            type="button"
                                            {...V}
                                            onClick={() =>
                                                setDraft({
                                                    category: r.category,
                                                    system: r.system,
                                                    unit: r.unit,
                                                    netUsage: r.netUsage,
                                                    unitPrice: r.unitPrice || "asIs",
                                                })
                                            }
                                        >
                                            改
                                        </button>
                                        {staged ? (
                                            <button type="button" {...V} onClick={() => dropStaged(r.category)}>
                                                撤销
                                            </button>
                                        ) : null}
                                    </span>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
