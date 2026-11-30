/**
 * configUi.tsx —— 资产库「配置区」四张表共用的界面零件。
 *
 * ★ 2026-11-30 第三阶段重设计（方案 config-tables-redesign-v3.html，用户认可方向后「细化下去」）：
 *   版式从"工具栏 + 筛选条 + 表格"换成**记录带**（Rail）——每条记录是一整行，关键数值直接浮在行内
 *   （不用先定位到某一列），点行展开，编辑输入框就地出现在展开区，不弹窗、不跳转。
 *   参照 Linear 的任务列表（行内编辑、无模态表单）与 Stripe Dashboard 的记录带（数值嵌在行里）。
 *
 *   类别配置表额外用「规则读句」：字段多的表单换成一句自然语言，可改的词是色块，点词即改
 *   （见 CategoryConfigTable.tsx 的 Sentence 相关组件）。
 *
 * 之前（2026-11-27 第二阶段）的 ConfigShell / Confirm / OpButton 等仍然保留——
 * 工具栏、删除确认、保存状态这些跟"用表格还是记录带"无关，继续复用，不重新发明。
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { V } from "@/shared/scopes";
import { ASSET_ICONS } from "./assetIcons";

/** 保存状态（工具栏右侧统一显示）*/
export type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string; retry?: () => void };

/**
 * 配置页外壳：工具栏（标题 · 数量 · ? · 弹性空白 · 搜索 · 状态 · 操作）+ 可选筛选条 + 可滚动正文。
 * @param help 原来常驻的说明文字，收进「?」，点开才显示
 */
export function ConfigShell({
    title,
    count,
    help,
    search,
    status,
    actions,
    filters,
    children,
    footer,
}: {
    title: string;
    count?: string;
    help?: ReactNode;
    search?: { value: string; onChange: (v: string) => void; placeholder: string };
    status?: SaveState;
    actions?: ReactNode;
    filters?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
}) {
    const [helpOpen, setHelpOpen] = useState(false);
    return (
        <div className="cfg-page" {...V}>
            <header className="rail-head" {...V}>
                <h3 {...V}>{title}</h3>
                {count ? <span className="meta" {...V}>{count}</span> : null}
                {help ? (
                    <button type="button" className="cfg-help-btn" aria-expanded={helpOpen} title="这张表做什么" onClick={() => setHelpOpen((v) => !v)} {...V}>
                        ?
                    </button>
                ) : null}
                <span className="sp" {...V} />
                {search ? (
                    <label className="searchline" {...V}>
                        <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SEARCH }} {...V} />
                        <input type="search" placeholder={search.placeholder} value={search.value} onChange={(e) => search.onChange(e.target.value)} aria-label={search.placeholder} {...V} />
                    </label>
                ) : null}
                {status ? <SaveStatus state={status} /> : null}
                {actions}
            </header>
            {help && helpOpen ? <div className="cfg-help" {...V}>{help}</div> : null}
            {filters ? <div className="cfg-filters" {...V}>{filters}</div> : null}
            <div className="cfg-body" {...V}>{children}</div>
            {footer}
        </div>
    );
}

export function SaveStatus({ state }: { state: SaveState }) {
    if (state.kind === "idle") return null;
    return (
        <span className={`cfg-save is-${state.kind}`} role="status" {...V}>
            <i {...V} />
            {state.kind === "saving" ? "保存中…" : state.kind === "saved" ? "已保存" : `保存失败：${state.message}`}
            {state.kind === "error" && state.retry ? (
                <button type="button" onClick={state.retry} {...V}>
                    重试
                </button>
            ) : null}
        </span>
    );
}

/** 「已保存」2 秒后自动收起（其它状态不动）*/
export function useSaveState(): [SaveState, (s: SaveState) => void] {
    const [state, setState] = useState<SaveState>({ kind: "idle" });
    useEffect(() => {
        if (state.kind !== "saved") return;
        const t = setTimeout(() => setState({ kind: "idle" }), 2000);
        return () => clearTimeout(t);
    }, [state]);
    return [state, setState];
}

/** 顶部横滑筛选条的一个胶囊（画布分组/类别系统/候选词列筛选共用外观）*/
export function FilterChip({ on, label, count, onClick, muted }: { on: boolean; label: string; count?: number; onClick: () => void; muted?: boolean }) {
    return (
        <button type="button" className={[on ? "on" : "", muted ? "muted" : ""].filter(Boolean).join(" ")} aria-pressed={on} onClick={onClick} {...V}>
            {label}
            {count !== undefined ? <small {...V}>{count}</small> : null}
        </button>
    );
}

/**
 * 删除确认气泡：贴在触发按钮旁边，说清删掉会影响什么；Esc / 点外面取消。
 * 用法：<Confirm open title body confirmLabel onConfirm onCancel> 包住触发按钮。
 */
export function Confirm({
    open,
    title,
    body,
    confirmLabel = "删除",
    busy,
    onConfirm,
    onCancel,
    children,
}: {
    open: boolean;
    title: string;
    body?: ReactNode;
    confirmLabel?: string;
    busy?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    children: ReactNode;
}) {
    const ref = useRef<HTMLSpanElement | null>(null);
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onCancel();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onCancel();
        };
        window.addEventListener("pointerdown", onDown, true);
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("pointerdown", onDown, true);
            window.removeEventListener("keydown", onKey);
        };
    }, [open, onCancel]);
    return (
        <span className="cfg-confirm-anchor" ref={ref} {...V}>
            {children}
            {open ? (
                <span className="cfg-confirm" role="alertdialog" aria-label={title} {...V}>
                    <b {...V}>{title}</b>
                    {body ? <span className="cfg-confirm-body" {...V}>{body}</span> : null}
                    <span className="cfg-confirm-row" {...V}>
                        <button type="button" className="btn" onClick={onCancel} {...V}>
                            取消
                        </button>
                        <button type="button" className="btn danger" disabled={busy} onClick={onConfirm} {...V}>
                            {busy ? "删除中…" : confirmLabel}
                        </button>
                    </span>
                </span>
            ) : null}
        </span>
    );
}

/* ══════════════════════════════════════════════════════════
   记录带（Rail）—— 材料配置表 / 通用物料共用的行结构
   ══════════════════════════════════════════════════════════ */

/** 分组印记（不是表格 colspan 行，是一条带呼吸感的标签 + 延伸的分隔线）*/
export function RailGroup({ label, count }: { label: string; count: number }) {
    return (
        <div className="railgroup" {...V}>
            {label} <span className="n" {...V}>{`· ${count}`}</span>
        </div>
    );
}

/**
 * 一条记录带：左侧箭头 + 识别信息（名称 + 次要信息），右侧浮动的关键数值。
 * 点击整行切换展开态；展开区的内容由调用方在 `expand` 里给。
 */
export function RailRow({
    open,
    primary,
    secondary,
    values,
    onToggle,
    expand,
    rightSlot,
}: {
    open: boolean;
    primary: string;
    secondary?: string;
    /** 浮在行内的关键数值（如利用率、单价）*/
    values?: Array<{ n: string; l: string }>;
    onToggle: () => void;
    expand?: ReactNode;
    /** 数值右边额外插的东西（如来源标签）*/
    rightSlot?: ReactNode;
}) {
    return (
        <>
            <div className={open ? "rec open" : "rec"} onClick={onToggle} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onToggle()} {...V}>
                <span className="chev" {...V}>▸</span>
                <span className="idline" {...V}>
                    <b title={primary} {...V}>{primary}</b>
                    {secondary ? <span className="sub" title={secondary} {...V}>{secondary}</span> : null}
                </span>
                <span className="vals" {...V}>
                    {(values ?? []).map((v, i) => (
                        <span className="val" key={i} {...V}>
                            <span className="n" {...V}>{v.n}</span>
                            <span className="l" {...V}>{v.l}</span>
                        </span>
                    ))}
                    {rightSlot}
                </span>
            </div>
            {open && expand ? <div className="expand" onClick={(e) => e.stopPropagation()} {...V}>{expand}</div> : null}
        </>
    );
}

/** 展开区里的一个字段（标签 + 只读值或输入框）*/
export function Field({ label, span, children }: { label: string; span?: number; children: ReactNode }) {
    return (
        <div className="field" style={span ? { gridColumn: `span ${span}` } : undefined} {...V}>
            <span className="l" {...V}>{label}</span>
            {children}
        </div>
    );
}

/** 行尾图标按钮（悬停整行才出现）*/
export function OpButton({ title, onClick, danger, disabled, children }: { title: string; onClick: () => void; danger?: boolean; disabled?: boolean; children: ReactNode }) {
    return (
        <button
            type="button"
            className={danger ? "cfg-op danger" : "cfg-op"}
            title={title}
            aria-label={title}
            disabled={disabled}
            onClick={(e) => {
                e.stopPropagation();
                onClick();
            }}
            {...V}
        >
            {children}
        </button>
    );
}

export const OP_ICON = {
    edit: (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" {...V}>
            <path d="M10.5 2.5l3 3L6 13H3v-3z" {...V} />
        </svg>
    ),
    trash: (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" {...V}>
            <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" {...V} />
        </svg>
    ),
    copy: (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" {...V}>
            <rect x="5" y="5" width="8.5" height="8.5" rx="1.5" {...V} />
            <path d="M3 11V3.5A1 1 0 0 1 4 2.5h7" {...V} />
        </svg>
    ),
    block: (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" {...V}>
            <circle cx="8" cy="8" r="5.5" {...V} />
            <path d="M4.2 11.8l7.6-7.6" {...V} />
        </svg>
    ),
    undo: (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" {...V}>
            <path d="M5 3L2 6l3 3M2 6h7.5a4 4 0 0 1 0 8H7" {...V} />
        </svg>
    ),
};

/* ══════════════════════════════════════════════════════════
   规则读句（Sentence）—— 类别配置表专用：字段多的表单换成一句话，
   可改的词是色块，点词展开一个小选择器，不单独开一块表单区。
   ══════════════════════════════════════════════════════════ */

/** 句子里一个可点的词（下拉选择，就地弹出选项列表）*/
export function Slot({
    value,
    changed,
    disabled,
    options,
    onChange,
}: {
    value: string;
    changed?: boolean;
    disabled?: boolean;
    options: Array<{ v: string; label: string }>;
    onChange: (v: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLSpanElement | null>(null);
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        window.addEventListener("pointerdown", onDown, true);
        return () => window.removeEventListener("pointerdown", onDown, true);
    }, [open]);
    const label = options.find((o) => o.v === value)?.label ?? value ?? "";
    return (
        <span className="slot-anchor" ref={ref} {...V}>
            <button
                type="button"
                className={changed ? "slot changed" : "slot"}
                disabled={disabled}
                onClick={() => setOpen((v) => !v)}
                {...V}
            >
                {label || "（空）"} <span aria-hidden="true" {...V}>▾</span>
            </button>
            {open ? (
                <span className="slot-menu" role="listbox" {...V}>
                    {options.map((o) => (
                        <button
                            type="button"
                            key={o.v}
                            className={o.v === value ? "on" : ""}
                            onClick={() => {
                                onChange(o.v);
                                setOpen(false);
                            }}
                            {...V}
                        >
                            {o.label}
                        </button>
                    ))}
                </span>
            ) : null}
        </span>
    );
}

/** 「0.92」→「92%」；不是 0~1 的小数（如老数据写了 92）原样显示，不猜 */
export function pctText(v: string | undefined | null): string {
    const s = String(v ?? "").trim();
    if (!s) return "";
    const n = Number(s);
    if (!Number.isFinite(n)) return s;
    return n > 0 && n <= 1 ? `${Math.round(n * 1000) / 10}%` : s;
}

/** 单价两位小数；不是数字原样显示 */
export function priceText(v: string | undefined | null): string {
    const s = String(v ?? "").trim();
    if (!s) return "";
    const n = Number(s);
    return Number.isFinite(n) ? n.toFixed(2) : s;
}
