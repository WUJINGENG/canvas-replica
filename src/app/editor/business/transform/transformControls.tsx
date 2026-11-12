/**
 * transform/transformControls.tsx —— 变换操作控件（6 组）
 *
 * ══════════ 设计口径（用户 2026-11-11 定稿）══════════
 *   「控件颜色要对齐项目目前样式，根据语义内在逻辑语义来设计，可以多种形式，不用就一种」
 *
 *   语义 → 颜色（全部走项目既有令牌，不写死任何色值）：
 *     · 增（×N / +尺寸）        → accent 系（前进、增加）
 *     · 减（删规格 / −尺寸）    → danger 系（移除，需谨慎）
 *     · 收窄（只留部件）        → warn 系（缩小范围，有丢失风险）
 *     · 覆盖（改单价/改利用率） → ink 系（改值，中性）
 *
 *   形式按语义选（不是一种样式套所有）：
 *     · 增/减 → 成对的小圆按钮（同一组语义相邻，一眼看出一对）
 *     · 删/只留 → 危险/警示描边按钮（视觉上"停下来想一下"）
 *     · 改值 → 输入框 + 提交键（数值型，input 是唯一合理形式）
 *     · 可累加的（尺寸）→ 数值直接显示在按钮中间，能看见"已经减了多少"
 *
 * ══════════ 为什么控件长这样 ══════════
 *   8 种操作分 6 组（adjustSize/adjustSizeBySpec 是同一个算法两种入口）：
 *     删规格 / 规格×N / 只留部件 / 加减尺寸 / 改单价 / 改利用率
 *   每组产出**一个 TransformOp**，追加到 ops 末尾（顺序即执行顺序）。
 *   胶囊上能看见、能删 —— 撤销不是靠控件，是靠删胶囊（与源码一致）。
 */
import { useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import type { NodeModel } from "../../nodes/nodeModel";
import type { TransformOp } from "./transformModel";
import { transformOpsOf } from "./transformParams";
import { splitSpecs, round2 } from "./transformSpec";
import { classifyPart } from "./transformModel";

type Props = {
    node: NodeModel;
    /** 上游行（用来填下拉选项）*/
    rows: readonly string[][];
    /** 追加一个操作（由卡片统一写入节点）*/
    onAdd: (op: TransformOp) => void;
    /** 是否可编辑（画布缩放过小 / 只读时为 false）*/
    editable: boolean;
};

/** 从上游行里取某列的候选值（去重保序，跳过表头与空值）*/
function optionsOf(rows: readonly string[][], col: number, skipEmpty = true): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (let i = 1; i < rows.length; i += 1) {
        const v = String(rows[i]?.[col] ?? "").trim();
        if (!v) continue;
        if (skipEmpty && (v === "G" || v === "g")) continue;   // 包板的 G 不是有效规格
        if (seen.has(v)) continue;
        seen.add(v);
        out.push(v);
    }
    return out;
}

/** 规格下拉的候选：所有出现过的拆分规格（左单/右单/…），不是整串 */
function specOptions(rows: readonly string[][]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = 1; i < rows.length; i += 1) {
        for (const s of splitSpecs(String(rows[i]?.[10] ?? ""))) {
            const t = s.trim();
            if (!t || seen.has(t)) continue;
            seen.add(t);
            out.push(t);
        }
    }
    return out;
}

/** 部件候选：把子部件名称归类（与 filterPart 同一套 classifyPart）*/
function partOptions(rows: readonly string[][]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = 1; i < rows.length; i += 1) {
        const p = classifyPart(rows[i]?.[2]);
        if (!p || seen.has(p)) continue;
        seen.add(p);
        out.push(p);
    }
    return out;
}

/** 下拉（原生 select，跟随项目 input 样式）*/
function Select(props: {
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    options: readonly string[];
    disabled?: boolean;
}) {
    return (
        <select
            className="transform-select"
            value={props.value}
            disabled={props.disabled}
            onChange={(e) => props.onChange(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            {...V}
        >
            <option value="">{props.placeholder}</option>
            {props.options.map((o) => (
                <option key={o} value={o}>
                    {o}
                </option>
            ))}
        </select>
    );
}

export function TransformControls({ node, rows, onAdd, editable }: Props) {
    const specs = useMemo(() => specOptions(rows), [rows]);
    const parts = useMemo(() => partOptions(rows), [rows]);
    const categories = useMemo(() => optionsOf(rows, 0), [rows]);
    const names = useMemo(() => optionsOf(rows, 1), [rows]);

    const [spec, setSpec] = useState("");
    const [factor, setFactor] = useState("2");
    const [part, setPart] = useState("");
    const [category, setCategory] = useState("");
    const [name, setName] = useState("");
    const [price, setPrice] = useState("");
    const [util, setUtil] = useState("");
    /*
     * 尺寸步长（用户 2026-11-12：加减尺寸不能只会 ±10，实际有 +7、-3.5 这种）。
     * 存字符串：与 factor 同一写法，输入中途（空、"-"）不会把数字吞掉。
     */
    const [sizeStep, setSizeStep] = useState("10");

    /**
     * 已加减的尺寸量：从现有 ops 里累加（adjustSize/BySpec 是**可累加**的）。
     * 为什么不自己存 state：ops 才是唯一真相，存 state 会和节点不同步。
     */
    const sizeDelta = useMemo(() => {
        let sum = 0;
        for (const op of transformOpsOf(node)) {
            if (op.type === "adjustSize" || op.type === "adjustSizeBySpec") sum += Number(op.delta) || 0;
        }
        return sum;
    }, [node]);

    const disabled = !editable || rows.length <= 1;
    const noSpec = !spec;

    /**
     * 步长取**绝对值**：方向由 − / + 决定。
     * 若允许负步长，"负步长 × 减号"就变成加 —— 反直觉，且胶囊里会出现两条互相抵消的操作。
     */
    const sizeStepNum = round2(Math.abs(Number(sizeStep)));
    const sizeStepOk = Number.isFinite(sizeStepNum) && sizeStepNum > 0;

    /* 类别页签（照标的 .mj-mode-tabs）：一次只显示一组控件。
       360 宽下 6 组全展开会挤成一片 —— 标的用同一手法收纳 Imagine/Edit/Blend。 */
    const TABS = [
        { id: "spec", label: "规格" },
        { id: "part", label: "部件" },
        { id: "size", label: "尺寸" },
        { id: "price", label: "价格" },
        { id: "util", label: "利用率" },
    ] as const;
    type TabId = (typeof TABS)[number]["id"];
    const [tab, setTab] = useState<TabId>("spec");

    /** 改价 / 改率 共用的类别选择器（两个页签各放一个，state 共享）*/
    const categorySelect = (
        <Select value={category} onChange={setCategory} placeholder="选类别" options={categories} disabled={disabled} />
    );

    return (
        <>
            <div className="mj-mode-tabs tf-tabs" {...V}>
                {TABS.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        className={tab === t.id ? "on" : ""}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => setTab(t.id)}
                        {...V}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            <div className="transform-controls" {...V}>
                {/* ── 规格：删规格 / ×N ── */}
                {tab === "spec" ? (
                    <div className="transform-row" {...V}>
                        <div className="transform-group" {...V}>
                            <Select value={spec} onChange={setSpec} placeholder="选规格" options={specs} disabled={disabled} />
                            <button
                                type="button"
                                className="transform-btn danger"
                                title={noSpec ? "先选要删除的规格" : `删除「${spec}」这个规格（整行只为它服务时整行删掉）`}
                                disabled={disabled || noSpec}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                    if (noSpec) return;
                                    onAdd({ type: "deleteSpec", spec });
                                }}
                                {...V}
                            >
                                删规格
                            </button>
                        </div>

                        <div className="transform-group" {...V}>
                            <input
                                className="transform-input num"
                                type="number"
                                min={2}
                                max={9}
                                value={factor}
                                disabled={disabled}
                                onChange={(e) => setFactor(e.target.value)}
                                onPointerDown={(e) => e.stopPropagation()}
                                {...V}
                            />
                            <button
                                type="button"
                                className="transform-btn accent"
                                title={noSpec ? "先选要复制的规格" : `把「${spec}」复制成 ${factor} 份`}
                                disabled={disabled || noSpec}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                    const f = Math.max(2, Math.min(9, Math.round(Number(factor) || 2)));
                                    if (noSpec) return;
                                    onAdd({ type: "multiplySpec", spec, factor: f });
                                }}
                                {...V}
                            >
                                ×{factor}
                            </button>
                        </div>
                    </div>
                ) : null}

                {/* ── 部件：只留 ── */}
                {tab === "part" ? (
                    <div className="transform-row" {...V}>
                        <div className="transform-group" {...V}>
                            <Select value={part} onChange={setPart} placeholder="选部件" options={parts} disabled={disabled} />
                            <button
                                type="button"
                                className="transform-btn warn"
                                title={part ? `只保留「${part}」类部件，其余行删除` : "先选要保留的部件"}
                                disabled={disabled || !part}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                    if (part) onAdd({ type: "filterPart", part });
                                }}
                                {...V}
                            >
                                只留
                            </button>
                        </div>
                    </div>
                ) : null}

                {/* ── 尺寸：按输入步长 ± 累加（步长可小数；用户 2026-11-12 要求可手动输入）── */}
                {tab === "size" ? (
                    <div className="transform-row" {...V}>
                        <div className="transform-group size" {...V}>
                            <span className="transform-label" {...V}>
                                尺寸
                            </span>
                            {/* 手动步长：允许小数（0.1），方向由 − / + 决定 */}
                            <input
                                className="transform-input"
                                type="number"
                                min={0.1}
                                step="0.1"
                                value={sizeStep}
                                disabled={disabled}
                                title="每步加减多少（可小数，如 7 或 0.5）"
                                onChange={(e) => setSizeStep(e.target.value)}
                                onPointerDown={(e) => e.stopPropagation()}
                                {...V}
                            />
                            <button
                                type="button"
                                className="transform-btn danger sq"
                                title={`所有包板非 G 的行，长度减 ${sizeStepOk ? sizeStepNum : "?"}`}
                                disabled={disabled || !sizeStepOk}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => onAdd({ type: "adjustSize", delta: -sizeStepNum })}
                                {...V}
                            >
                                −
                            </button>
                            <span className={`transform-delta${sizeDelta === 0 ? "" : sizeDelta > 0 ? " up" : " down"}`} {...V}>
                                {sizeDelta === 0 ? "0" : `${sizeDelta > 0 ? "+" : ""}${sizeDelta}`}
                            </span>
                            <button
                                type="button"
                                className="transform-btn accent sq"
                                title={`所有包板非 G 的行，长度加 ${sizeStepOk ? sizeStepNum : "?"}`}
                                disabled={disabled || !sizeStepOk}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => onAdd({ type: "adjustSize", delta: sizeStepNum })}
                                {...V}
                            >
                                +
                            </button>
                            <span className="transform-unit" {...V}>
                                {sizeStepOk ? `每步 ${sizeStepNum}` : "步长无效"}
                            </span>
                        </div>
                    </div>
                ) : null}

                {/* ── 价格：类别 + 名称 + 单价 + 改价 ── */}
                {tab === "price" ? (
                    <div className="transform-row" {...V}>
                        <div className="transform-group" {...V}>
                            {categorySelect}
                            <Select value={name} onChange={setName} placeholder="全部名称" options={names} disabled={disabled} />
                            <input
                                className="transform-input"
                                type="number"
                                min={0}
                                step="0.01"
                                placeholder="单价"
                                value={price}
                                disabled={disabled}
                                onChange={(e) => setPrice(e.target.value)}
                                onPointerDown={(e) => e.stopPropagation()}
                                {...V}
                            />
                            <button
                                type="button"
                                className="transform-btn"
                                title={category ? `把「${category}${name ? " / " + name : ""}」的单价改成 ${price || "?"}` : "先选类别"}
                                disabled={disabled || !category || price === ""}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                    const p = Number(price);
                                    if (!category || !Number.isFinite(p)) return;
                                    onAdd({ type: "setPrice", category, ...(name ? { name } : {}), price: p });
                                    setPrice("");
                                }}
                                {...V}
                            >
                                改价
                            </button>
                        </div>
                    </div>
                ) : null}

                {/* ── 利用率：类别 + 利用率 + 改率 ── */}
                {tab === "util" ? (
                    <div className="transform-row" {...V}>
                        <div className="transform-group" {...V}>
                            {categorySelect}
                            <input
                                className="transform-input"
                                type="number"
                                min={1}
                                max={100}
                                step="1"
                                placeholder="利用率%"
                                value={util}
                                disabled={disabled}
                                onChange={(e) => setUtil(e.target.value)}
                                onPointerDown={(e) => e.stopPropagation()}
                                {...V}
                            />
                            <button
                                type="button"
                                className="transform-btn"
                                title={category ? `把「${category}」的利用率改成 ${util || "?"}%` : "先选类别"}
                                disabled={disabled || !category || util === ""}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                    const u = Number(util);
                                    if (!category || !Number.isFinite(u) || u <= 0) return;
                                    onAdd({ type: "setUtil", category, util: u / 100 });
                                    setUtil("");
                                }}
                                {...V}
                            >
                                改率
                            </button>
                        </div>
                    </div>
                ) : null}
            </div>
        </>
    );
}
