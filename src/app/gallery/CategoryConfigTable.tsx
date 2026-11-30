/**
 * CategoryConfigTable.tsx —— 资产库「配置」区的类别配置表。
 *
 * ★ 2026-11-30 第三阶段重设计（方案 config-tables-redesign-v3.html，用户认可方向后「细化下去」）：
 *   字段多的表单换成**规则读句**：一句自然语言描述这个类别怎么算，句子里每个可改的词是一个色块
 *   （Slot 组件），点词就地弹出选项、选完句子立刻变。不再需要先理解 8 个字段名再脑内拼回一句话。
 *   类别列表从左栏改成顶部的横滑胶囊条（与材料表的类别筛选同一视觉语言）。
 *
 * 【口径不变】
 *   · 选项与人话说明全部来自后端 catalog（OPERATOR_LABELS / DESCRIPTION_RULE_LABELS），前端不写死
 *   · 提交的 = 全部自定义规则（含覆盖内置）；列表里没有了 = 删除（回到内置）
 *   · 「待保存」按**与服务器是否有实质差异**判（isRuleDirty），不是「在不在 saved 里」
 *     （2026-11-13 用户反馈「点了保存还是待保存」的根因）
 *   · catalog 全部可选链：后端旧版缺字段只少显示一段，绝不白屏（2026-11-12 踩过）
 *   · 所有 hook 在提前 return 之前（2026-11-13 踩过 Rendered more hooks）
 *   · 用户定（2026-11-27）：保留「暂存 + 统一保存」—— 后端 PUT /asset-rules 是整份覆盖提交，没有单条接口
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { getBackend, type CategoryRuleRow, type CategoryRuleSaveItem, type OperatorCatalog } from "../platform/backend";
import { ConfigShell, Confirm, Slot, useSaveState } from "./configUi";

/** 服务器上的一行 → 提交形状（reload 与「撤销」共用）*/
export function rowToSaveItem(r: CategoryRuleRow): CategoryRuleSaveItem {
    return {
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
    };
}

type FieldKey = "system" | "unit" | "process" | "netUsage" | "actualUsage" | "unitPrice" | "descriptionRule" | "labor";

export function fieldOf(item: CategoryRuleSaveItem | undefined, k: FieldKey): string {
    if (!item) return "";
    if (k === "netUsage" || k === "actualUsage" || k === "unitPrice" || k === "labor") return String(item.operators?.[k] ?? "");
    return String(item[k] ?? "");
}
export function withField(item: CategoryRuleSaveItem, k: FieldKey, v: string): CategoryRuleSaveItem {
    if (k === "netUsage" || k === "actualUsage" || k === "unitPrice" || k === "labor") {
        const ops = { ...item.operators } as Record<string, string>;
        if (v) ops[k] = v;
        else delete ops[k];
        return { ...item, operators: ops as CategoryRuleSaveItem["operators"] };
    }
    return { ...item, [k]: v };
}

const FIELDS: FieldKey[] = ["system", "unit", "process", "netUsage", "actualUsage", "unitPrice", "descriptionRule", "labor"];

/** 与服务器版有没有实质差异（只比我们管的字段）*/
export function isRuleDirty(pending: CategoryRuleSaveItem, server?: CategoryRuleRow): boolean {
    if (!server) return true;
    const base = rowToSaveItem(server);
    if (FIELDS.some((k) => fieldOf(pending, k) !== fieldOf(base, k))) return true;
    return (pending.remarkDefaultsKey || "") !== (server.remarkDefaultsKey || "");
}

type Status = "builtin" | "custom" | "dirty" | "new" | "deleted";
const STATUS_TEXT: Record<Status, string> = { builtin: "内置", custom: "自定义", dirty: "待保存", new: "新增", deleted: "待删除" };

export function CategoryConfigTable() {
    const [catalog, setCatalog] = useState<OperatorCatalog | null>(null);
    const [rows, setRows] = useState<CategoryRuleRow[] | null>(null);
    /** 待提交的全部自定义规则（= 提交给后端的整份列表）*/
    const [saved, setSaved] = useState<CategoryRuleSaveItem[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [save, setSave] = useSaveState();
    const [busy, setBusy] = useState(false);
    const [selected, setSelected] = useState<string>("");
    const [filter, setFilter] = useState("");
    const [confirmDelete, setConfirmDelete] = useState(false);
    /** 新类别改名中的草稿（只有服务器上还没有的类别能改名）*/
    const [renameDraft, setRenameDraft] = useState<string | null>(null);
    const [nameError, setNameError] = useState("");

    const reload = useCallback(async () => {
        setLoadError(null);
        try {
            const backend = getBackend();
            const [cat, list] = await Promise.all([backend.getCategoryRulesCatalog(), backend.listCategoryRules()]);
            setCatalog(cat);
            setRows(list);
            setSaved(list.filter((r) => r.custom).map(rowToSaveItem));
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : String(e));
        }
    }, []);
    useEffect(() => {
        void reload();
    }, [reload]);

    const serverByCat = useMemo(() => new Map((rows ?? []).map((r) => [r.category, r])), [rows]);
    const pendingByCat = useMemo(() => new Map(saved.map((s) => [s.category, s])), [saved]);

    /** 某类别当前生效的规则（待提交版优先，其次服务器版）*/
    const effOf = useCallback(
        (cat: string): CategoryRuleSaveItem | undefined => {
            const p = pendingByCat.get(cat);
            if (p) return p;
            const s = serverByCat.get(cat);
            return s ? rowToSaveItem(s) : undefined;
        },
        [pendingByCat, serverByCat],
    );

    const statusOf = useCallback(
        (cat: string): Status => {
            const server = serverByCat.get(cat);
            const pending = pendingByCat.get(cat);
            if (!server) return "new";
            if (server.custom && !pending) return "deleted";
            if (pending && isRuleDirty(pending, server)) return "dirty";
            return server.custom ? "custom" : "builtin";
        },
        [serverByCat, pendingByCat],
    );

    const allCats = useMemo(() => {
        const names = [...saved.filter((s) => !serverByCat.has(s.category)).map((s) => s.category), ...(rows ?? []).map((r) => r.category)];
        return [...new Set(names)];
    }, [saved, serverByCat, rows]);
    const shownCats = useMemo(() => {
        const q = filter.trim().toLowerCase();
        return allCats.filter((c) => !q || c.toLowerCase().includes(q));
    }, [allCats, filter]);

    useEffect(() => {
        if (!allCats.length) return;
        if (!selected || !allCats.includes(selected)) setSelected(allCats[0]);
    }, [allCats, selected]);
    useEffect(() => {
        setConfirmDelete(false);
        setRenameDraft(null);
        setNameError("");
    }, [selected]);

    const changes = useMemo(() => allCats.filter((c) => statusOf(c) === "dirty" || statusOf(c) === "new" || statusOf(c) === "deleted"), [allCats, statusOf]);

    const setField = useCallback(
        (k: FieldKey, v: string) => {
            const base = effOf(selected);
            if (!base) return;
            const next = withField(base, k, v);
            setSaved((prev) => {
                const i = prev.findIndex((x) => x.category === selected);
                if (i < 0) return [...prev, next];
                const out = prev.slice();
                out[i] = next;
                return out;
            });
        },
        [effOf, selected],
    );

    const revert = useCallback(
        (cat: string) => {
            const server = serverByCat.get(cat);
            setSaved((prev) => {
                const rest = prev.filter((x) => x.category !== cat);
                return server?.custom ? [...rest, rowToSaveItem(server)] : rest;
            });
        },
        [serverByCat],
    );
    const revertAll = useCallback(() => setSaved((rows ?? []).filter((r) => r.custom).map(rowToSaveItem)), [rows]);

    const commit = useCallback(async () => {
        setBusy(true);
        setSave({ kind: "saving" });
        try {
            await getBackend().saveCategoryRules(saved);
            await reload();
            setSave({ kind: "saved" });
        } catch (e) {
            setSave({ kind: "error", message: e instanceof Error ? e.message : String(e), retry: () => void commit() });
        } finally {
            setBusy(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved, reload, setSave]);

    const createFrom = useCallback(
        (base: CategoryRuleSaveItem | undefined, wanted: string) => {
            let name = wanted;
            for (let i = 2; allCats.includes(name); i++) name = `${wanted} ${i}`;
            const item: CategoryRuleSaveItem = base
                ? { ...base, category: name, operators: { ...base.operators } }
                : { category: name, system: "未分类", unit: "件", process: "", matchMode: "exact", descriptionRule: "remark", remarkDefaultsKey: "", operators: { actualUsage: "netDivUtil", unitPrice: "asIs" } };
            setSaved((prev) => [...prev, item]);
            setSelected(name);
            setTimeout(() => setRenameDraft(name), 0);
        },
        [allCats],
    );

    const applyRename = useCallback(() => {
        if (renameDraft === null) return;
        const name = renameDraft.trim();
        if (!name) return setNameError("类别名不能为空");
        if (name !== selected && allCats.includes(name)) return setNameError(`已有「${name}」`);
        setSaved((prev) => prev.map((x) => (x.category === selected ? { ...x, category: name } : x)));
        setSelected(name);
        setRenameDraft(null);
        setNameError("");
    }, [renameDraft, selected, allCats]);

    const help = (
        <>
            每个类别「怎么算」：属于哪个系统、单位、工序，用量 / 实际用量 / 单价 / 物料描述各按什么规则。内置类别可以改（保存后变成覆盖），
            自定义类别可以删除（删除后回到内置，没有内置就不再识别）。句子里的每个词都能点开改；改完先暂存，点底部「保存」才一次性生效。
        </>
    );

    if (loadError && !rows) {
        return (
            <ConfigShell title="类别配置表" help={help}>
                <div className="cfg-empty" {...V}>{`读不到后端（${loadError}）。登录或后端可用后刷新本页。`}</div>
            </ConfigShell>
        );
    }
    if (!rows || !catalog) {
        return (
            <ConfigShell title="类别配置表" help={help}>
                <div className="cfg-empty" {...V}>正在读取类别规则…</div>
            </ConfigShell>
        );
    }

    const item = effOf(selected);
    const server = serverByCat.get(selected);
    const st = selected ? statusOf(selected) : "builtin";
    const deleted = st === "deleted";
    const isNew = st === "new";

    const optionsOf = (k: FieldKey): Array<{ v: string; label: string }> => {
        const cur = fieldOf(item, k);
        const uniq = (list: Array<{ v: string; label: string }>) => {
            const seen = new Set<string>();
            const out = list.filter((o) => (seen.has(o.v) ? false : (seen.add(o.v), true)));
            return cur && !seen.has(cur) ? [...out, { v: cur, label: cur }] : out;
        };
        switch (k) {
            case "system":
                return uniq((catalog.systems ?? []).map((s) => ({ v: s, label: s })));
            case "unit":
                return uniq((catalog.units ?? []).map((s) => ({ v: s, label: s })));
            case "process":
                return uniq([{ v: "", label: "不指定" }, ...(catalog.processes ?? []).map((s) => ({ v: s, label: s }))]);
            case "netUsage":
                return uniq([
                    { v: "", label: "不由本行算" },
                    { v: "crossRow", label: catalog.crossRow?.name ?? "由工序汇总" },
                    ...Object.entries(catalog.labels?.netUsage ?? {}).filter(([id, o]) => o.basic || id === cur).map(([id, o]) => ({ v: id, label: o.name })),
                ]);
            case "actualUsage":
                return uniq(Object.entries(catalog.labels?.actualUsage ?? {}).map(([id, o]) => ({ v: id, label: o.name })));
            case "unitPrice":
                return uniq(Object.entries(catalog.labels?.unitPrice ?? {}).filter(([id, o]) => o.basic || id === cur).map(([id, o]) => ({ v: id, label: o.name })));
            case "descriptionRule":
                return uniq(Object.entries(catalog.descriptionRules ?? {}).map(([id, o]) => ({ v: id, label: o.name })));
            case "labor":
                return uniq([
                    { v: "", label: "按常规算" },
                    { v: "zero", label: "本行不计人工" },
                ]);
        }
    };
    const changedFlag = (k: FieldKey) => {
        if (!server) return false;
        return fieldOf(item, k) !== fieldOf(rowToSaveItem(server), k);
    };
    const slot = (k: FieldKey) => (
        <Slot key={k} value={fieldOf(item, k)} changed={changedFlag(k)} disabled={deleted || busy} options={optionsOf(k)} onChange={(v) => setField(k, v)} />
    );

    const footer = changes.length ? (
        <div className="cfg-savebar" {...V}>
            <span className="cfg-savebar-text" title={changes.map((c) => `${c}（${STATUS_TEXT[statusOf(c)]}）`).join("、")} {...V}>
                {`${changes.length} 处改动未保存 · ${changes.slice(0, 3).map((c) => `${c}（${STATUS_TEXT[statusOf(c)]}）`).join("、")}${changes.length > 3 ? " 等" : ""}`}
            </span>
            <button type="button" className="btn" disabled={busy} onClick={revertAll} {...V}>
                撤销全部
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void commit()} {...V}>
                {busy ? "保存中…" : "保存"}
            </button>
        </div>
    ) : undefined;

    return (
        <ConfigShell
            title="类别配置表"
            count={`${allCats.length} 个类别`}
            help={help}
            search={{ value: filter, onChange: setFilter, placeholder: "筛选类别" }}
            status={save}
            actions={
                <button type="button" className="addbtn" disabled={busy} onClick={() => createFrom(undefined, "新类别")} {...V}>
                    ＋ 新建类别
                </button>
            }
            filters={shownCats.map((c) => {
                const s = statusOf(c);
                return (
                    <button
                        key={c}
                        type="button"
                        className={`catpill${c === selected ? " on" : ""}`}
                        onClick={() => setSelected(c)}
                        {...V}
                    >
                        <span className={s === "builtin" ? "dot builtin" : "dot custom"} {...V} />
                        <span className={s === "deleted" ? "struck" : undefined} {...V}>{c}</span>
                    </button>
                );
            })}
            footer={footer}
        >
            {!item ? (
                <div className="cfg-empty" {...V}>{shownCats.length ? "选一个类别" : "没有匹配的类别"}</div>
            ) : (
                <div className="ruleboard" {...V}>
                    <div className="cfg-dh" {...V}>
                        {renameDraft !== null ? (
                            <span className="cfg-rename" {...V}>
                                <input
                                    autoFocus
                                    value={renameDraft}
                                    onChange={(e) => {
                                        setRenameDraft(e.target.value);
                                        setNameError("");
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") applyRename();
                                        if (e.key === "Escape") setRenameDraft(null);
                                    }}
                                    onBlur={applyRename}
                                    aria-label="类别名"
                                    {...V}
                                />
                                {nameError ? <small {...V}>{nameError}</small> : null}
                            </span>
                        ) : null}
                        <span className={`cfg-tag is-${st}`} {...V}>{STATUS_TEXT[st]}</span>
                        <span className="sp" {...V} />
                        {isNew && renameDraft === null ? (
                            <button type="button" className="btn" onClick={() => setRenameDraft(selected)} {...V}>
                                改名
                            </button>
                        ) : null}
                        {!deleted ? (
                            <button type="button" className="btn" disabled={busy} onClick={() => createFrom(item, selected)} {...V}>
                                复制为新类别
                            </button>
                        ) : null}
                        {st === "dirty" || st === "deleted" ? (
                            <button type="button" className="btn" onClick={() => revert(selected)} {...V}>
                                {deleted ? "恢复" : "撤销改动"}
                            </button>
                        ) : null}
                        {(server?.custom || isNew) && !deleted ? (
                            <Confirm
                                open={confirmDelete}
                                title={isNew ? `丢弃新类别「${selected}」？` : `删除「${selected}」的自定义规则？`}
                                body={isNew ? "它还没保存过，丢弃后不会留下任何记录。" : "点底部「保存」后生效：有内置规则的回到内置，没有的将不再被识别。保存前可以「恢复」。"}
                                confirmLabel={isNew ? "丢弃" : "删除"}
                                onConfirm={() => {
                                    setConfirmDelete(false);
                                    setSaved((prev) => prev.filter((x) => x.category !== selected));
                                }}
                                onCancel={() => setConfirmDelete(false)}
                            >
                                <button type="button" className="btn danger-quiet" onClick={() => setConfirmDelete(true)} {...V}>
                                    {isNew ? "丢弃" : "删除"}
                                </button>
                            </Confirm>
                        ) : null}
                    </div>

                    <p className={deleted ? "ruleline struck" : "ruleline"} {...V}>
                        {"「"}{selected}{"」属于 "}
                        {slot("system")}
                        {"，单位 "}
                        {slot("unit")}
                        {"，工序 "}
                        {slot("process")}
                        {"。用量按 "}
                        {slot("netUsage")}
                        {" 算，实际用量再 "}
                        {slot("actualUsage")}
                        {"，单价 "}
                        {slot("unitPrice")}
                        {"，物料描述 "}
                        {slot("descriptionRule")}
                        {"。"}
                        {fieldOf(item, "labor") === "zero" ? "本行不计人工（由工序模块统一算）。" : null}
                    </p>

                    <div className="cfg-moreline" {...V}>
                        <label {...V}>
                            人工：
                            <select value={fieldOf(item, "labor")} disabled={deleted || busy} onChange={(e) => setField("labor", e.target.value)} {...V}>
                                <option value="">按常规算</option>
                                <option value="zero">本行不计人工</option>
                            </select>
                        </label>
                        {item.remarkDefaultsKey ? <span className="cfg-muted" {...V}>{`备注默认值：沿用「${item.remarkDefaultsKey}」的内置参数，这里不能改。`}</span> : null}
                    </div>
                </div>
            )}
        </ConfigShell>
    );
}
