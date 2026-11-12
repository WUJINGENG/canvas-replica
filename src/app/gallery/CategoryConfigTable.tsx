/**
 * CategoryConfigTable.tsx —— 资产库页里的「类别配置表」视图（材料配置表旁边那个）。
 *
 * 【做什么】
 *   · **参照已有类别**新增：选一个现成类别（如"人造革"）当模板，把它那 10 个字段整套复制过来，
 *     你只需要改个名字 → 保存。这就是"新增一个和人造革一样的类别"最省事的做法。
 *   · 也能改已有类别：点某行「改」回填表单。
 *   · 下方实时拼出一句**人话规则**，把 系统/单位/工序/用量/实际用量/单价/描述 一次说全，供你核对。
 *
 * 【为什么要有"参照"而不是把字段全摊开】
 *   一个类别真正的规则有 9-10 个字段（系统/单位/工序/匹配方式/用量/实际用量/单价/描述规则/备注默认值/人工标记）。
 *   逐个填又长又容易错；而用户的口头需求就是"和某某一样"，复制才是最贴合的表达方式。
 *
 * 【口径】
 *   · 算子/描述规则的选项与**人话说明**全部来自后端 catalog（OPERATOR_LABELS / DESCRIPTION_RULE_LABELS），
 *     前端不写死任何一个选项。
 *   · 保存是**覆盖式**：提交整份自定义规则列表（后端 PUT /category-rules 语义如此），
 *     所以本地维护 draft 列表，改动先落地，点「保存」才提交。
 *   · 与「材料配置表」不是一回事：那个是材料清单字典（按型号补全），这个是"某类怎么算"。
 *
 * 【样式】全部用 asset-library.css 里的 .category-rule-* 与标的的 .primary（不新造颜色）。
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
    { key: "category", label: "类别", w: 110 },
    { key: "system", label: "系统", w: 90 },
    { key: "unit", label: "单位", w: 60 },
    { key: "process", label: "工序", w: 70 },
    { key: "net", label: "用量怎么算", w: 160 },
    { key: "actual", label: "实际用量怎么算", w: 160 },
    { key: "price", label: "单价怎么算", w: 140 },
    { key: "from", label: "来源", w: 70 },
    { key: "ops", label: "操作", w: 90 },
];

/** 表单状态（= 一个类别的全部规则字段） */
type Draft = {
    /** 参照的模板类别（只用于填充，不提交） */
    template: string;
    category: string;
    system: string;
    unit: string;
    process: string;
    netUsage: string;
    actualUsage: string;
    unitPrice: string;
    descriptionRule: string;
    /** 备注默认值键（如海绵门幅）；只复制键名，值仍在内置配置里 */
    remarkDefaultsKey: string;
    /** 'zero' = 行级人工恒 0（真实工时由工序模块算） */
    labor: string;
};

const EMPTY_DRAFT: Draft = {
    template: "",
    category: "",
    system: "未分类",
    unit: "件",
    process: "",
    netUsage: "",
    actualUsage: "netDivUtil",
    unitPrice: "asIs",
    descriptionRule: "remark",
    remarkDefaultsKey: "",
    labor: "",
};

export function CategoryConfigTable() {
    const [catalog, setCatalog] = useState<OperatorCatalog | null>(null);
    const [rows, setRows] = useState<CategoryRuleRow[] | null>(null);
    const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
    /** 待保存的自定义规则（只提交这些） */
    const [saved, setSaved] = useState<CategoryRuleSaveItem[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    /** 拉数据：选项清单 + 生效类别 */
    const reload = useCallback(async () => {
        setError(null);
        try {
            const backend = getBackend();
            const [cat, list] = await Promise.all([backend.getCategoryRulesCatalog(), backend.listCategoryRules()]);
            setCatalog(cat);
            setRows(list);
            setSaved(
                list
                    .filter((r) => r.custom)
                    .map((r) => ({
                        category: r.category,
                        system: r.system,
                        unit: r.unit,
                        process: r.process,
                        matchMode: r.matchMode === "includes" ? ("includes" as const) : ("exact" as const),
                        descriptionRule: r.descriptionRule,
                        remarkDefaultsKey: r.remarkDefaultsKey,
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

    /** 把一个类别的整行规则填进表单（参照复制的核心） */
    const fillFromRow = useCallback((row: CategoryRuleRow, asTemplate: boolean) => {
        setDraft({
            template: asTemplate ? row.category : "",
            /* 参照时默认带出原名字，用户改成新名字即可；点「改」时保留原名 */
            category: row.category,
            system: row.system,
            unit: row.unit,
            process: row.process,
            netUsage: row.netUsage,
            actualUsage: row.actualUsage || "netDivUtil",
            unitPrice: row.unitPrice || "asIs",
            descriptionRule: row.descriptionRule || "remark",
            remarkDefaultsKey: row.remarkDefaultsKey,
            labor: row.labor,
        });
        setNotice(
            asTemplate
                ? `已复制「${row.category}」的全部规则，把类别名改成新的即可`
                : `已载入「${row.category}」的规则，改完点「加入待保存」`,
        );
        setError(null);
    }, []);

    /* 算法 id → 人话名 */
    const labelOf = useCallback(
        (kind: "netUsage" | "actualUsage" | "unitPrice", id: string) => {
            if (!id) return "";
            if (kind === "netUsage" && id === "crossRow") return catalog?.crossRow.name ?? "由工序汇总";
            return catalog?.labels?.[kind]?.[id]?.name ?? id;
        },
        [catalog],
    );

    /** 说全的人话规则：系统/单位/工序 + 用量 + 实际用量 + 单价 + 描述 + 人工
     *
     * ⚠ 全部走可选链：后端若是旧版本（没有 descriptionRules / processes 等新字段），
     *   这里只应少显示一段文案，**绝不能整页白屏**（2026-11-12 踩过：展开 undefined 直接崩）。 */
    const draftSay = useMemo(() => {
        if (!catalog) return "";
        const net =
            draft.netUsage === "crossRow"
                ? catalog.crossRow?.say
                : catalog.labels?.netUsage?.[draft.netUsage]?.say;
        const actual = catalog.labels?.actualUsage?.[draft.actualUsage]?.say;
        const price = catalog.labels?.unitPrice?.[draft.unitPrice]?.say;
        const desc = catalog.descriptionRules?.[draft.descriptionRule]?.say;
        const parts = [
            `属于「${draft.system || "未分类"}」，单位「${draft.unit || "件"}」${draft.process ? `，工序「${draft.process}」` : ""}`,
            net ? `用量：${net}` : "用量：不由本行单独算",
            actual ? `实际用量：${actual}` : "",
            price ? `单价：${price}` : "",
            desc ? `描述：${desc}` : "",
            draft.labor === "zero" ? "人工：本行不计人工（由工序模块统一算）" : "",
        ].filter(Boolean);
        return parts.join("；") + "。";
    }, [catalog, draft]);

    /** 把表单写入待保存列表（同名覆盖） */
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
            process: draft.process.trim(),
            matchMode: "exact",
            descriptionRule: draft.descriptionRule,
            remarkDefaultsKey: draft.remarkDefaultsKey,
            operators: {
                ...(draft.netUsage ? { netUsage: draft.netUsage } : {}),
                actualUsage: draft.actualUsage || "netDivUtil",
                unitPrice: draft.unitPrice || "asIs",
                ...(draft.labor === "zero" ? { labor: "zero" as const } : {}),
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
        setNotice(`已加入待保存：${category}（点「保存」后才真正生效；表单保留原值，可继续微调）`);
        /* ⚠ 这里**不再清空表单**：清空后小字提示会变成默认值（未分类/件），
           和刚加入待保存的条目对不上（用户 2026-11-13 反馈"我输的是套，提示却写件"）。
           要重置请点「清空」按钮。 */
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

    const dropStaged = useCallback((category: string) => {
        setSaved((prev) => prev.filter((x) => x.category !== category));
    }, []);

    /**
     * 点「改」时回填**待保存的那份**，没有再回填服务器版。
     * 原来一律回填服务器值 → 用户以为在改待保存的版本，其实改的是已保存的版本（踩过）。
     *
     * ⚠ 这个 useCallback **必须放在下面两个提前 return 之前**：
     *   React 要求 hook 每次渲染无条件、按同一顺序调用。上一版把它写在提前 return 之后，
     *   首帧 rows 为 null 时提前 return（少一个 hook），数据到手后又多跑一个 →
     *   报 "Rendered more hooks than during the previous render" → 整个页签白屏（2026-11-13 踩过）。
     */
    const editRow = useCallback(
        (row: CategoryRuleRow) => {
            const stagedItem = saved.find((s) => s.category === row.category);
            if (stagedItem) {
                setDraft({
                    template: "",
                    category: stagedItem.category,
                    system: stagedItem.system || row.system,
                    unit: stagedItem.unit || row.unit,
                    process: stagedItem.process || "",
                    netUsage: stagedItem.operators.netUsage || "",
                    actualUsage: stagedItem.operators.actualUsage || "netDivUtil",
                    unitPrice: stagedItem.operators.unitPrice || "asIs",
                    descriptionRule: stagedItem.descriptionRule || "remark",
                    remarkDefaultsKey: stagedItem.remarkDefaultsKey || "",
                    labor: stagedItem.operators.labor || "",
                });
                setNotice(`已载入「${row.category}」的待保存版本（改完记得再点「加入待保存」）`);
            } else {
                fillFromRow(row, false);
            }
            setError(null);
        },
        [saved, fillFromRow],
    );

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
    const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

    /**
     * 表格要显示的行 = **待保存里的新类别（虚拟行）** + 服务器上的全部类别。
     *
     * 为什么要虚拟行：新增的类别在服务器上还不存在，原来只渲染 rows → 它加入待保存后
     * 在表格里完全看不见，也没有「改 / 撤销」入口，只能硬保存或刷新丢弃（用户 2026-11-12 反馈）。
     */
    const stagedOnlyRows: CategoryRuleRow[] = saved
        .filter((s) => !rows.some((r) => r.category === s.category))
        .map((s) => ({
            category: s.category,
            system: s.system || "",
            unit: s.unit || "",
            process: s.process || "",
            matchMode: s.matchMode || "exact",
            netUsage: s.operators.netUsage || "",
            actualUsage: s.operators.actualUsage || "",
            unitPrice: s.operators.unitPrice || "",
            labor: s.operators.labor || "",
            descriptionRule: s.descriptionRule || "",
            remarkDefaultsKey: s.remarkDefaultsKey || "",
            custom: true,
            note: "新增待保存",
        }));
    const displayRows: CategoryRuleRow[] = [...stagedOnlyRows, ...rows];

    return (
        <div className="material-table-wrap table-node-grid scrollable" {...V}>
            <div className="material-table-head" {...V}>
                <b {...V}>类别配置表</b>
                <small {...V}>
                    共 {rows.length} 个类别 · 待保存 {saved.length} 条
                    {stagedOnlyRows.length ? `（其中新增 ${stagedOnlyRows.length}）` : ""} · 点「保存」才生效
                </small>
            </div>

            {/* 编辑区：一行内联控件，样式全用 asset-library.css 的 .category-rule-* */}
            <div className="category-rule-form" {...V}>
                <label {...V}>
                    <span {...V}>参照类别（可选）</span>
                    <select
                        {...V}
                        name="template"
                        value={draft.template}
                        onChange={(e) => {
                            const row = rows.find((r) => r.category === e.target.value);
                            if (row) fillFromRow(row, true);
                            else set({ template: "" });
                        }}
                    >
                        <option value="">—— 不用参照，自己填 ——</option>
                        {rows.map((r) => (
                            <option key={r.category} value={r.category}>
                                {r.category}（{r.system || "未分类"}）
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>类别名</span>
                    <input
                        {...V}
                        name="category"
                        value={draft.category}
                        placeholder="如 超纤皮"
                        onChange={(e) => set({ category: e.target.value })}
                    />
                </label>
                <label {...V}>
                    <span {...V}>系统</span>
                    <select {...V} name="system" value={draft.system} onChange={(e) => set({ system: e.target.value })}>
                        {[...new Set([draft.system, ...(catalog.systems || [])])].filter(Boolean).map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>单位</span>
                    <select {...V} name="unit" value={draft.unit} onChange={(e) => set({ unit: e.target.value })}>
                        {[...new Set([draft.unit, ...(catalog.units || [])])].filter(Boolean).map((u) => (
                            <option key={u} value={u}>
                                {u}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>工序</span>
                    <select {...V} name="process" value={draft.process} onChange={(e) => set({ process: e.target.value })}>
                        <option value="">—— 不指定 ——</option>
                        {[...new Set([draft.process, ...(catalog.processes || [])])].filter(Boolean).map((p) => (
                            <option key={p} value={p}>
                                {p}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>用量怎么算</span>
                    <select {...V} name="netUsage" value={draft.netUsage} onChange={(e) => set({ netUsage: e.target.value })}>
                        <option value="">—— 不由本行算 ——</option>
                        <option value="crossRow">{catalog.crossRow?.name ?? "由工序汇总"}</option>
                        {Object.entries(catalog.labels?.netUsage || {})
                            .filter(([, o]) => o.basic)
                            .map(([id, o]) => (
                                <option key={id} value={id}>
                                    {o.name}
                                </option>
                            ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>实际用量怎么算</span>
                    <select
                        {...V}
                        name="actualUsage"
                        value={draft.actualUsage}
                        onChange={(e) => set({ actualUsage: e.target.value })}
                    >
                        {Object.entries(catalog.labels?.actualUsage || {}).map(([id, o]) => (
                            <option key={id} value={id}>
                                {o.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>单价怎么算</span>
                    <select {...V} name="unitPrice" value={draft.unitPrice} onChange={(e) => set({ unitPrice: e.target.value })}>
                        {Object.entries(catalog.labels?.unitPrice || {})
                            .filter(([, o]) => o.basic)
                            .map(([id, o]) => (
                                <option key={id} value={id}>
                                    {o.name}
                                </option>
                            ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>描述怎么生成</span>
                    <select
                        {...V}
                        name="descriptionRule"
                        value={draft.descriptionRule}
                        onChange={(e) => set({ descriptionRule: e.target.value })}
                    >
                        {Object.entries(catalog.descriptionRules || {}).map(([id, o]) => (
                            <option key={id} value={id}>
                                {o.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>人工</span>
                    <select {...V} name="labor" value={draft.labor} onChange={(e) => set({ labor: e.target.value })}>
                        <option value="">按常规算</option>
                        <option value="zero">本行不计人工</option>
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

            {/* 人话规则预览（说全 9 个字段） */}
            <div className="material-table-note" {...V}>
                {draft.category.trim()
                    ? `当前表单「${draft.category.trim()}」的读法：${draftSay}`
                    : "上面表单还是空的 —— 点某行的「改」载入规则，或选「参照类别」整套复制。"}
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
                    {displayRows.map((r) => {
                        const staged = stagedNames.has(r.category);
                        const isNewStaged = r.note === "新增待保存";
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
                                <td title={r.process} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {r.process || "-"}
                                    </span>
                                </td>
                                <td title={r.netUsage} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {labelOf("netUsage", r.netUsage) || (
                                            <span className="review-cell-dash" {...V}>
                                                工序汇总
                                            </span>
                                        )}
                                    </span>
                                </td>
                                <td title={r.actualUsage} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {labelOf("actualUsage", r.actualUsage) || "-"}
                                    </span>
                                </td>
                                <td title={r.unitPrice} {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {labelOf("unitPrice", r.unitPrice) || "-"}
                                    </span>
                                </td>
                                <td {...V}>
                                    <span className="review-cell-value" {...V}>
                                        {isNewStaged ? "新增待保存" : staged ? "待保存" : r.custom ? "自定义" : "内置"}
                                    </span>
                                </td>
                                <td {...V}>
                                    <span className="category-rule-row-ops" {...V}>
                                        <button type="button" {...V} onClick={() => editRow(r)}>
                                            改
                                        </button>
                                        <button type="button" {...V} onClick={() => fillFromRow(r, true)}>
                                            参照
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
