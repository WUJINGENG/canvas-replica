/**
 * 材料配置表 —— 资产库「配置」区的材料清单字典（可增删改查）。
 *
 * ★ 2026-11-30 第三阶段重设计（方案 config-tables-redesign-v3.html，用户认可方向后「细化下去」）：
 *   版式从表格换成**记录带**：名称 + 利用率/单价两个关键数值一直浮在行内（不用先定位到某一列），
 *   点行展开，子部件名称/备注/关键词这些辅助字段的输入框就地出现在展开区，不弹窗。
 *
 * 【数据与缓存（不变）】取数走 material-store（模块级缓存），核对表的「材料补全」读同一份缓存 →
 *   每次改完必须 invalidateMaterialRules()，否则界面是新字典、核对表还按旧字典补全。
 * 【键】「类别 + 名称」是字典的键，重复由后端拒绝（报错原样显示在展开区里）。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { getMaterialRules, invalidateMaterialRules } from "../editor/business/table/material-store";
import { getBackend, type MaterialRule, type MaterialRuleInput } from "../platform/backend";
import { ConfigShell, Confirm, Field, FilterChip, OP_ICON, OpButton, RailGroup, RailRow, pctText, priceText, useSaveState } from "./configUi";

/** 表单状态：全是字符串（空串 = 没填），提交时才转成后端形状 */
type Draft = {
    category: string;
    name: string;
    subPart: string;
    remarks: string;
    utilization: string;
    unitPrice: string;
    keywordsText: string;
};

const EMPTY: Draft = { category: "", name: "", subPart: "", remarks: "", utilization: "", unitPrice: "", keywordsText: "" };
const NEW_ID = "__new__";

/** "a,b、c d" → ["a","b","c","d"]（逗号/顿号/空格都当分隔，用户从 Excel 粘过来不用改） */
export const parseKeywords = (text: string): string[] =>
    String(text)
        .split(/[,，、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

const draftOf = (r: MaterialRule): Draft => ({
    category: r.category || "",
    name: r.name || "",
    subPart: r.subPart || "",
    remarks: r.remarks || "",
    utilization: r.utilization || "",
    unitPrice: r.unitPrice || "",
    keywordsText: (r.keywords ?? []).join("，"),
});

const inputOf = (d: Draft): MaterialRuleInput => ({
    category: d.category.trim(),
    name: d.name.trim(),
    subPart: d.subPart.trim(),
    remarks: d.remarks.trim(),
    utilization: d.utilization.trim(),
    unitPrice: d.unitPrice.trim(),
    keywords: parseKeywords(d.keywordsText),
});

const ALL = "__all__";

export function MaterialConfigTable() {
    const [rules, setRules] = useState<MaterialRule[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [save, setSave] = useSaveState();
    /** 当前展开的记录 id（NEW_ID = 新增行）；为空 = 全部收起 */
    const [openId, setOpenId] = useState<string | null>(null);
    /** 展开行的草稿 + 本行错误（只在展开时存在）*/
    const [draft, setDraft] = useState<Draft>(EMPTY);
    const [rowError, setRowError] = useState("");
    const [busy, setBusy] = useState(false);
    const [confirmId, setConfirmId] = useState<string | null>(null);
    const [filter, setFilter] = useState("");
    const [category, setCategory] = useState<string>(ALL);

    const reload = useCallback(async () => {
        invalidateMaterialRules();
        setRules(await getMaterialRules());
    }, []);

    useEffect(() => {
        let alive = true;
        getMaterialRules()
            .then((list) => alive && setRules(list))
            .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
        return () => {
            alive = false;
        };
    }, []);

    /* 类别 → 条数（筛选标签用，按条数从多到少）*/
    const categories = useMemo(() => {
        const m = new Map<string, number>();
        for (const r of rules ?? []) m.set(r.category || "未分类", (m.get(r.category || "未分类") ?? 0) + 1);
        return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"));
    }, [rules]);

    const shown = useMemo(() => {
        const q = filter.trim().toLowerCase();
        return (rules ?? []).filter((r) => {
            if (category !== ALL && (r.category || "未分类") !== category) return false;
            if (!q) return true;
            return [r.category, r.name, r.subPart, r.remarks, ...(r.keywords ?? [])].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
        });
    }, [rules, filter, category]);

    /* 按类别分组（组内按名称）*/
    const groups = useMemo(() => {
        const m = new Map<string, MaterialRule[]>();
        for (const r of shown) {
            const k = r.category || "未分类";
            const list = m.get(k);
            if (list) list.push(r);
            else m.set(k, [r]);
        }
        return [...m].map(([k, list]) => [k, list.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))] as const);
    }, [shown]);

    const openRow = useCallback((row: MaterialRule) => {
        setOpenId((cur) => {
            if (cur === row.id) return null; // 再点一次收起
            setDraft(draftOf(row));
            setRowError("");
            return row.id;
        });
    }, []);
    const startNew = useCallback(() => {
        setOpenId(NEW_ID);
        setDraft({ ...EMPTY, category: category !== ALL ? category : "" });
        setRowError("");
    }, [category]);
    const closeRow = useCallback(() => setOpenId(null), []);

    const submit = useCallback(async () => {
        const input = inputOf(draft);
        if (!input.category || !input.name) {
            setRowError("类别和名称必填 —— 它们是核对表查这张字典的键");
            return;
        }
        setBusy(true);
        setSave({ kind: "saving" });
        try {
            const backend = getBackend();
            if (openId === NEW_ID) await backend.createMaterial(input);
            else if (openId) await backend.updateMaterial(openId, input);
            setOpenId(null);
            await reload();
            setSave({ kind: "saved" });
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            setRowError(message);
            setSave({ kind: "error", message });
        } finally {
            setBusy(false);
        }
    }, [draft, openId, reload, setSave]);

    const remove = useCallback(
        async (row: MaterialRule) => {
            setBusy(true);
            setSave({ kind: "saving" });
            try {
                await getBackend().deleteMaterial(row.id);
                if (openId === row.id) setOpenId(null);
                setConfirmId(null);
                await reload();
                setSave({ kind: "saved" });
            } catch (e) {
                setConfirmId(null);
                setSave({ kind: "error", message: e instanceof Error ? e.message : String(e) });
            } finally {
                setBusy(false);
            }
        },
        [openId, reload, setSave],
    );

    const setField = (patch: Partial<Draft>) => {
        setDraft((d) => ({ ...d, ...patch }));
        setRowError("");
    };

    const help = (
        <>
            全局共享的材料字典：核对表改「类别 / 名称」时按这张表补全子部件、备注、利用率、单价。
            「类别 + 名称」是键，不能重复；改完立即对核对表生效。关键词用于模糊匹配，逗号、顿号、空格都可以分隔。
        </>
    );

    if (error) {
        return (
            <ConfigShell title="材料配置表" help={help}>
                <div className="cfg-empty" {...V}>{`读不到后端（${error}）。登录或后端可用后刷新本页。`}</div>
            </ConfigShell>
        );
    }

    /** 展开区（新增 / 修改共用）*/
    const expandOf = () => (
        <>
            <div className="expand-in" {...V}>
                {openId === NEW_ID ? (
                    <>
                        <Field label="类别 *">
                            <input className="v" autoFocus value={draft.category} list="cfg-material-categories" onChange={(e) => setField({ category: e.target.value })} {...V} />
                        </Field>
                        <Field label="名称 *">
                            <input className="v" value={draft.name} placeholder="如 SG201西皮" onChange={(e) => setField({ name: e.target.value })} {...V} />
                        </Field>
                    </>
                ) : null}
                <Field label="子部件名称">
                    <input className="v" autoFocus={openId !== NEW_ID} value={draft.subPart} onChange={(e) => setField({ subPart: e.target.value })} {...V} />
                </Field>
                <Field label="备注">
                    <input className="v" value={draft.remarks} placeholder="如 幅宽（1.6）M" onChange={(e) => setField({ remarks: e.target.value })} {...V} />
                </Field>
                <Field label="利用率">
                    <input className="v" value={draft.utilization} placeholder="0.92" inputMode="decimal" onChange={(e) => setField({ utilization: e.target.value })} {...V} />
                </Field>
                <Field label="单价">
                    <input className="v" value={draft.unitPrice} placeholder="18" inputMode="decimal" onChange={(e) => setField({ unitPrice: e.target.value })} {...V} />
                </Field>
                <Field label="关键词" span={2}>
                    <input className="v" value={draft.keywordsText} placeholder="逗号分隔" onChange={(e) => setField({ keywordsText: e.target.value })} {...V} />
                </Field>
                <div className="expand-acts" {...V}>
                    {openId !== NEW_ID && openId ? (
                        <Confirm
                            open={confirmId === openId}
                            title="删除这条材料？"
                            body="删除后，核对表改类别 / 名称时不再按这条补全；已经补全过的行不受影响。"
                            busy={busy}
                            onConfirm={() => {
                                const row = (rules ?? []).find((r) => r.id === openId);
                                if (row) void remove(row);
                            }}
                            onCancel={() => setConfirmId(null)}
                        >
                            <button type="button" className="btn danger-quiet" disabled={busy} onClick={() => setConfirmId(openId)} {...V}>
                                删除
                            </button>
                        </Confirm>
                    ) : null}
                    <button type="button" className="btn" onClick={closeRow} {...V}>
                        取消
                    </button>
                    <button type="button" className="btn primary" disabled={busy} onClick={() => void submit()} {...V}>
                        保存
                    </button>
                </div>
            </div>
            {rowError ? <div className="cfg-row-error" {...V}>{rowError}</div> : null}
        </>
    );

    return (
        <ConfigShell
            title="材料配置表"
            count={rules ? `${rules.length} 条${filter.trim() || category !== ALL ? ` · 显示 ${shown.length}` : ""}` : "读取中…"}
            help={help}
            search={{ value: filter, onChange: setFilter, placeholder: "搜索类别、名称、关键词" }}
            status={save}
            actions={
                <button type="button" className="addbtn" disabled={!rules || openId === NEW_ID} onClick={startNew} {...V}>
                    ＋ 新增
                </button>
            }
            filters={
                rules && categories.length > 1 ? (
                    <>
                        <FilterChip on={category === ALL} label="全部" count={rules.length} onClick={() => setCategory(ALL)} />
                        {categories.map(([k, n]) => (
                            <FilterChip key={k} on={category === k} label={k} count={n} onClick={() => setCategory(category === k ? ALL : k)} />
                        ))}
                    </>
                ) : undefined
            }
        >
            <datalist id="cfg-material-categories" {...V}>
                {categories.map(([k]) => (
                    <option key={k} value={k} {...V} />
                ))}
            </datalist>
            {rules === null ? (
                <div className="cfg-empty" {...V}>正在读取材料清单…</div>
            ) : !groups.length && openId !== NEW_ID ? (
                <div className="cfg-empty" {...V}>{rules.length === 0 ? "材料清单还是空的 —— 点右上角「新增」录第一条。" : "没有匹配的材料。"}</div>
            ) : (
                <div className="rail" {...V}>
                    {openId === NEW_ID ? (
                        <RailRow open primary="（新增材料）" onToggle={closeRow} expand={expandOf()} />
                    ) : null}
                    {groups.map(([cat, list]) => (
                        <div key={cat} {...V}>
                            <RailGroup label={cat} count={list.length} />
                            {list.map((r) => (
                                <RailRow
                                    key={r.id}
                                    open={openId === r.id}
                                    primary={r.name}
                                    secondary={r.remarks || r.subPart || undefined}
                                    values={[
                                        { n: pctText(r.utilization) || "—", l: "利用率" },
                                        { n: priceText(r.unitPrice) || "—", l: "单价" },
                                    ]}
                                    rightSlot={
                                        openId !== r.id ? (
                                            <span className="cfg-rowops" {...V}>
                                                <OpButton title="修改" disabled={busy} onClick={() => openRow(r)}>{OP_ICON.edit}</OpButton>
                                            </span>
                                        ) : undefined
                                    }
                                    onToggle={() => openRow(r)}
                                    expand={openId === r.id ? expandOf() : undefined}
                                />
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </ConfigShell>
    );
}
