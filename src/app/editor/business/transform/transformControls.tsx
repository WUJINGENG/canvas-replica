/**
 * 变换控件（2026-12-10 重构：页签 → 添加器 + 操作列表）
 *
 * ══════════ 为什么改 ══════════
 *
 * 【旧结构的问题】6 组控件放在**互斥页签**里（一次只显示一组）。
 *   而真实工作流是连续的：删规格 → 某规格×2 → 加减尺寸 → 改单价 → 改利用率。
 *   页签结构下每加一步都要切走再切回来，且加完就只剩一颗小胶囊，
 *   要删/要核对顺序都得靠回忆。
 *
 * 【新结构】两段：
 *   ① **已应用操作**：按执行顺序列全部操作（带序号），每行可直接删
 *   ② **添加器**：6 个按钮，点哪个展开哪个的输入行；加完留在原位，不挤掉别的
 *
 *   操作真身仍是节点里的 `ops`（`transformOpsOf` 读、`onAdd`/`onRemove` 写），
 *   本文件**不新增任何状态层** —— 只把"一次只看一组"改成"全看得见"。
 *
 * ══════════ 算法侧零改动 ══════════
 *   执行语义仍是「添加顺序 = 执行顺序」（transformModel.applyTransforms 按数组顺序跑），
 *   所以列表的序号就是真实的执行次序，不是装饰。
 *
 * ══════════ 顺带修掉的真缺陷 ══════════
 *   旧版尺寸按钮写死 `add({ type: "adjustSize", delta })`，**没传 spec**
 *   → 永远作用于全部规格，无法单独加减某一个。
 *   算法本来就支持（transformModel.ts:357 `t.spec ? 1 : specList.length`），
 *   只是 UI 没把规格传下去。现在尺寸行有规格下拉：默认「全部规格」，可选某个规格。
 */
import { useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import type { NodeModel } from "../../nodes/nodeModel";
import type { TransformOp, OpReport } from "./transformModel";
import { transformOpsOf } from "./transformParams";
import { transformLabel } from "./transformOps";
import { splitSpecs, round2 } from "./transformSpec";
import { classifyPart } from "./transformModel";
import { COL } from "../reviewRows";
import { BizBlock } from "../nodes/BizBlock";
import { CONTOUR_ICONS } from "../nodes/contourIcons";

type Props = {
    node: NodeModel;
    /** 上游行（用来填下拉选项）*/
    rows: readonly string[][];
    /** 追加一个操作（由卡片统一写入节点）；返回一句反馈（空串 = 普通追加）*/
    onAdd: (op: TransformOp) => string | void;
    /** 删除第 i 条操作（索引基于节点里存的 ops，与列表显示一致）*/
    onRemove: (index: number) => void;
    /** 是否可编辑（画布缩放过小 / 只读时为 false）*/
    editable: boolean;
    /**
     * 逐条执行报告（与 ops 下标一一对应；null = 没接行数据，不判）。
     * ★ 2026-12-11：没起作用的操作要标出来，不能静默。
     */
    reports?: readonly OpReport[] | null;
};

/**
 * 从上游行里取某列的候选值（去重保序，跳过空值）。
 * ★ 2026-12-11：rows 是**纯数据行**（transformNode 传 upstream.map(r => r.c)，不带表头）。
 *   原来从下标 1 起取 → 第一行的规格/类别/名称永远进不了下拉。
 */
function optionsOf(rows: readonly string[][], col: number, skipEmpty = true): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i += 1) {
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
    for (let i = 0; i < rows.length; i += 1) {
        for (const s of splitSpecs(String(rows[i]?.[COL.split] ?? ""))) {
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
    for (let i = 0; i < rows.length; i += 1) {
        const p = classifyPart(rows[i]?.[COL.subPart]);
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
    placeholder?: string;
    options: readonly string[];
    disabled?: boolean;
}) {
    const { value, onChange, placeholder, options, disabled } = props;
    return (
        <select
            className="transform-select"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            {...V}
        >
            <option value="">{placeholder ?? "请选择"}</option>
            {options.map((o) => (
                <option key={o} value={o}>
                    {o}
                </option>
            ))}
        </select>
    );
}

/**
 * 六个添加器。
 *
 * 顺序 = 界面上从左到右，**不代表执行顺序** —— 执行顺序由「已应用操作」列表决定。
 * 为什么不用图标：这 6 个动作是业务语义（删规格 / 只留部件…），
 *   标的同位置也是文字按钮，用图标反而要猜。
 */
const ADDERS = [
    { id: "deleteSpec", label: "删规格" },
    { id: "multiplySpec", label: "规格×N" },
    { id: "filterPart", label: "只留部件" },
    { id: "adjustSize", label: "加减尺寸" },
    { id: "setPrice", label: "改单价" },
    { id: "setUtil", label: "改利用率" },
] as const;

type AdderId = (typeof ADDERS)[number]["id"];

export function TransformControls({ node, rows, onAdd, onRemove, editable, reports }: Props) {
    const specs = useMemo(() => specOptions(rows), [rows]);
    const parts = useMemo(() => partOptions(rows), [rows]);
    const categories = useMemo(() => optionsOf(rows, COL.category), [rows]);


    /** 操作真身（唯一真相：节点里的 ops，不在本组件另存一份）*/
    const ops = useMemo(() => transformOpsOf(node), [node]);
    /** 未生效条数（标题栏提示用）*/
    const idle = reports ? reports.filter((r) => !r.effective).length : 0;

    /*
     * 当前展开的添加器。null = 全部收起（默认）。
     * 为什么不是"总是展开一组"：用户常常只是想看一眼列表，不该被迫看一组控件。
     */
    const [adder, setAdder] = useState<AdderId | null>(null);

    /**
     * 「已应用操作」折叠开关（用户 2026-12-10：参考截图那个开关控件收起来）。
     * 默认展开：用户刚加完操作要能立刻看到结果。操作多时自己折起来腾空间。
     */
    const [openOps, setOpenOps] = useState(true);

    const [spec, setSpec] = useState("");
    const [factor, setFactor] = useState("2");
    const [part, setPart] = useState("");
    const [category, setCategoryRaw] = useState("");
    const [name, setName] = useState("");
    /**
     * ★ 2026-12-11 名称下拉跟着类别走：选了类别只列该类别下出现过的名称；没选类别 = 全部。
     * 列下标走 COL（与 setPrice 判定同一口径：类别列 + 名称列）。
     */
    const names = useMemo(() => {
        const cat = category.trim();
        const scoped = cat ? rows.filter((r) => String(r?.[COL.category] ?? "").trim() === cat) : rows;
        return optionsOf(scoped, COL.name);
    }, [rows, category]);
    /** 换类别时，已选名称若不属于新类别就清掉（否则会提交一个永远匹配不上的「类别+名称」）*/
    const setCategory = (next: string) => {
        setCategoryRaw(next);
        const cat = next.trim();
        if (!cat || !name) return;
        const stillThere = rows.some(
            (r) => String(r?.[COL.category] ?? "").trim() === cat && String(r?.[COL.name] ?? "").trim() === name,
        );
        if (!stillThere) setName("");
    };
    /** 上一次添加的反馈（覆盖 / 跳过 / 无效）；空串 = 不显示 */
    const [notice, setNotice] = useState("");
    /** 所有添加都从这里过：拿到反馈就显示 */
    const add = (op: TransformOp) => setNotice(String(onAdd(op) ?? ""));
    const [price, setPrice] = useState("");
    const [util, setUtil] = useState("");
    /*
     * 尺寸步长（用户 2026-11-12：加减尺寸不能只会 ±10，实际有 +7、-3.5 这种）。
     * 存字符串：输入中途（空、"-"）不会把数字吞掉。
     */
    const [sizeStep, setSizeStep] = useState("10");
    /**
     * ★ 2026-12-10 尺寸作用于**哪个规格**（空 = 全部）。
     *   这就是旧版缺的那个参数 —— 算法早就支持按规格加减，UI 没传。
     */
    const [sizeSpec, setSizeSpec] = useState("");

    /* ★ 2026-12-11：rows 不带表头 → 有 1 行数据就能操作（原来 <=1 把单行上游整个锁死）*/
    const disabled = !editable || rows.length === 0;
    const noSpec = !spec;

    /**
     * 步长取**绝对值**：方向由 − / + 决定。
     * 若允许负步长，"负步长 × 减号"就变成加 —— 反直觉，且列表里会出现两条互相抵消的操作。
     */
    const sizeStepNum = round2(Math.abs(Number(sizeStep)));
    const sizeStepOk = Number.isFinite(sizeStepNum) && sizeStepNum > 0;

    /** 改价 / 改率 共用的类别选择器（两处都用到，抽一个 const 避免写两遍）*/
    const categorySelect = (
        <Select value={category} onChange={setCategory} placeholder="选类别" options={categories} disabled={disabled} />
    );

    /** 点添加器：同一个再点一次 = 收起 */
    const toggle = (id: AdderId) => {
        setNotice("");
        setAdder((cur) => (cur === id ? null : id));
    };

    /** 追加尺寸操作（唯一的产出点：− / + 都走这里，保证 spec 一定带上）*/
    const addSize = (sign: -1 | 1) => {
        if (!sizeStepOk) return;
        add({
            type: "adjustSize",
            delta: round2(sign * sizeStepNum),
            ...(sizeSpec ? { spec: sizeSpec } : {}),
        });
    };

    return (
        <>
            {/* ══════ ① 已应用操作（可折叠，按执行顺序列出，可直接删）══════
                用 BizBlock（轮廓卡/排版卡同一套折叠区块，带开关控件）：
                操作多时折叠起来，把空间让给下面的添加器。 */}
            <BizBlock
                /* 三根滑杆 = 调参数，语义正好对应"变换操作列表"（不是虚框/图片）*/
                icon={CONTOUR_ICONS.PARAMS}
                title="已应用操作"
                extra={
                    ops.length
                        ? `按顺序执行 · ${ops.length} 条${idle ? ` · ${idle} 条未生效` : ""}`
                        : "暂无"
                }
                open={openOps}
                onToggle={() => setOpenOps((v) => !v)}
            >
                {ops.length ? (
                    /* 内部滚动（用户 2026-12-10）：操作变多时卡片高度不变，列表自己滚 */
                    <div className="transform-op-list scrollable" {...V}>
                        {ops.map((t, i) => {
                            const rep = reports?.[i];
                            /* 没报告（没接行数据）→ 按正常显示，不误报 */
                            const idleOp = !!rep && !rep.effective;
                            const tip = rep?.warning
                                ? `${transformLabel(t)}\n${idleOp ? "⚠ 未生效：" : "⚠ "}${rep.warning}`
                                : transformLabel(t);
                            return (
                            <div className={`transform-op${idleOp ? " idle" : rep?.warning ? " warn" : ""}`} key={`${t.type}-${i}`} {...V}>
                                <span className="transform-op-idx" {...V}>
                                    {i + 1}
                                </span>
                                <span className="transform-op-text" title={tip} {...V}>
                                    {transformLabel(t)}
                                </span>
                                {rep?.warning ? (
                                    <span className="transform-op-flag" title={tip} {...V}>
                                        {idleOp ? "未生效" : "注意"}
                                    </span>
                                ) : null}
                                <button
                                    type="button"
                                    className="transform-chip-x"
                                    title="删除这条操作（后面的序号自动前移）"
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onRemove(i);
                                    }}
                                    {...V}
                                >
                                    ×
                                </button>
                            </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="tf-note" {...V}>
                        还没有变换操作。下面点一个按钮添加。
                    </div>
                )}
            </BizBlock>

            {/* ══════ ② 添加器（点开哪个加哪个，互不挤占）══════ */}
            <div className="transform-controls" {...V}>
                <div className="transform-row transform-adders" {...V}>
                    {ADDERS.map((a) => (
                        <button
                            key={a.id}
                            type="button"
                            className={`transform-btn${adder === a.id ? " on" : ""}`}
                            aria-expanded={adder === a.id}
                            disabled={disabled}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => toggle(a.id)}
                            {...V}
                        >
                            {a.label}
                        </button>
                    ))}
                </div>

                {notice ? (
                    <div className="tf-note" style={{ color: "var(--warning, #b7791f)" }} {...V}>
                        {notice}
                    </div>
                ) : null}

                {/* ── 删规格 ── */}
                {adder === "deleteSpec" ? (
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
                                    add({ type: "deleteSpec", spec });
                                }}
                                {...V}
                            >
                                确认删除
                            </button>
                        </div>
                    </div>
                ) : null}

                {/* ── 规格×N ── */}
                {adder === "multiplySpec" ? (
                    <div className="transform-row" {...V}>
                        <div className="transform-group" {...V}>
                            <Select value={spec} onChange={setSpec} placeholder="选规格" options={specs} disabled={disabled} />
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
                                    if (noSpec) return;
                                    const f = Math.max(2, Math.min(9, Math.round(Number(factor) || 2)));
                                    add({ type: "multiplySpec", spec, factor: f });
                                }}
                                {...V}
                            >
                                复制
                            </button>
                        </div>
                    </div>
                ) : null}

                {/* ── 只留部件 ── */}
                {adder === "filterPart" ? (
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
                                    if (part) add({ type: "filterPart", part });
                                }}
                                {...V}
                            >
                                只留这个
                            </button>
                        </div>
                    </div>
                ) : null}

                {/* ── 加减尺寸（★ 可按规格）── */}
                {adder === "adjustSize" ? (
                    <div className="transform-row" {...V}>
                        <div className="transform-group" {...V}>
                            {/* 空 = 全部规格；选某个 = 只动那个（算法侧 transformModel.ts:357）*/}
                            <Select
                                value={sizeSpec}
                                onChange={setSizeSpec}
                                placeholder="全部规格"
                                options={specs}
                                disabled={disabled}
                            />
                            <input
                                className="transform-input num"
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
                                title={sizeStepOk ? `「${sizeSpec || "全部规格"}」长度减 ${sizeStepNum}` : "步长无效"}
                                disabled={disabled || !sizeStepOk}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => addSize(-1)}
                                {...V}
                            >
                                −
                            </button>
                            <button
                                type="button"
                                className="transform-btn accent sq"
                                title={sizeStepOk ? `「${sizeSpec || "全部规格"}」长度加 ${sizeStepNum}` : "步长无效"}
                                disabled={disabled || !sizeStepOk}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => addSize(1)}
                                {...V}
                            >
                                +
                            </button>
                        </div>
                        <span className="transform-unit" {...V}>
                            {sizeSpec ? `只改「${sizeSpec}」` : "改全部规格"}
                        </span>
                    </div>
                ) : null}

                {/* ── 改单价 ── */}
                {adder === "setPrice" ? (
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
                                    add({ type: "setPrice", category, ...(name ? { name } : {}), price: p });
                                    setPrice("");
                                }}
                                {...V}
                            >
                                改价
                            </button>
                        </div>
                    </div>
                ) : null}

                {/* ── 改利用率 ── */}
                {adder === "setUtil" ? (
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
                                    add({ type: "setUtil", category, util: u / 100 });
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
