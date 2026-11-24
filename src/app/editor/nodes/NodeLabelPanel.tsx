/**
 * 标签下拉面板（对标小云雀 CanvasNodeLabelAction 的 Popover 内容，命令 @2262790–@2263900）。
 *
 * 只做展示与收集输入：
 *   · 列表 / 三态 / 计数 / 校验文案 —— 全部来自 business/nodeLabels.ts
 *   · 写入 —— 全部走 onCommand（= EditorStage.runLabelCommand，唯一写入口），返回错误文案或 null
 * 本组件不写任何标签规则。
 *
 * 交互（v1）：
 *   · 单击行 = 打上/取消（延迟 220ms，给双击让路）
 *   · 双击名称 = 改名（Enter 提交 / Esc 取消）
 *   · 点圆点 = 改色（5 色板 + HEX）
 *   · 自定义标签 hover 出删除；被使用时先确认。预设不能删
 *   · 底部「+ 新增标签」= 内嵌表单（新标签直接打到当前卡上）
 */
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import {
    LABEL_NAME_MAX,
    LABEL_PALETTE,
    isPresetLabelId,
    labelUsageCount,
    listLabels,
    membershipOf,
    nextLabelColor,
    normalizeLabelColor,
    type CanvasNodeLabel,
    type CanvasNodeLabelCatalog,
    type LabelCommand,
} from "../business/nodeLabels";
import { ADD_ICON_SVG } from "./nodeLabelIcons";

type LabeledNode = { id: string; labelRefs?: Record<string, true> };

const stop = (e: SyntheticEvent) => e.stopPropagation();
/** 单击延迟（小云雀同值）：双击改名时取消单击切换 */
const CLICK_DELAY = 220;

/** 色板 + HEX（新增表单和改色共用这一个子组件） */
function LabelColorPicker({ value, onPick }: { value: string; onPick: (color: string) => void }) {
    const [hex, setHex] = useState(value);
    useEffect(() => setHex(value), [value]);
    const normalized = normalizeLabelColor(hex);
    return (
        <div className="node-label-colors">
            <div className="node-label-swatches">
                {LABEL_PALETTE.map((c) => (
                    <button
                        key={c}
                        type="button"
                        className="node-label-swatch"
                        data-active={normalizeLabelColor(value) === c ? "true" : "false"}
                        style={{ background: c }}
                        aria-label={c}
                        title={c}
                        onClick={() => onPick(c)}
                    />
                ))}
            </div>
            <input
                className="node-label-hex"
                value={hex}
                maxLength={7}
                spellCheck={false}
                aria-label="HEX 颜色"
                aria-invalid={normalized ? "false" : "true"}
                onChange={(e) => {
                    setHex(e.target.value);
                    const n = normalizeLabelColor(e.target.value);
                    if (n) onPick(n);
                }}
            />
        </div>
    );
}

function LabelRow({
    label,
    state,
    usage,
    onCommand,
    onToggle,
}: {
    label: CanvasNodeLabel;
    state: "checked" | "unchecked" | "indeterminate";
    usage: number;
    onCommand: (cmd: LabelCommand) => string | null;
    onToggle: () => void;
}) {
    const [renaming, setRenaming] = useState(false);
    const [draft, setDraft] = useState(label.name);
    const [coloring, setColoring] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const timer = useRef<number>(0);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    const submitRename = () => {
        const err = draft.trim() === label.name ? null : onCommand({ kind: "rename", id: label.id, name: draft });
        if (err) setError(err);
        else {
            setRenaming(false);
            setError(null);
        }
    };

    return (
        <div className="node-label-item">
            <div
                className="node-label-row"
                role="menuitemcheckbox"
                aria-checked={state === "indeterminate" ? "mixed" : state === "checked"}
                tabIndex={0}
                onClick={(e) => {
                    if (renaming) return;
                    window.clearTimeout(timer.current);
                    if (e.detail > 1) return;
                    timer.current = window.setTimeout(onToggle, CLICK_DELAY);
                }}
                onKeyDown={(e) => {
                    if (!renaming && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        onToggle();
                    }
                }}
            >
                <button
                    type="button"
                    className="node-label-dot"
                    style={{ background: label.color }}
                    aria-label="改颜色"
                    title="改颜色"
                    onClick={(e) => {
                        e.stopPropagation();
                        setColoring((v) => !v);
                    }}
                />
                {renaming ? (
                    <input
                        className="node-label-input"
                        autoFocus
                        value={draft}
                        maxLength={LABEL_NAME_MAX * 2}
                        onClick={stop}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === "Enter") submitRename();
                            else if (e.key === "Escape") {
                                setRenaming(false);
                                setDraft(label.name);
                                setError(null);
                            }
                        }}
                        onBlur={() => {
                            setRenaming(false);
                            setDraft(label.name);
                            setError(null);
                        }}
                    />
                ) : (
                    <span
                        className="node-label-name"
                        title="双击改名"
                        onDoubleClick={(e) => {
                            e.stopPropagation();
                            window.clearTimeout(timer.current);
                            setDraft(label.name);
                            setRenaming(true);
                        }}
                    >
                        {label.name}
                    </span>
                )}
                {!isPresetLabelId(label.id) ? (
                    <button
                        type="button"
                        className="node-label-delete"
                        aria-label="删除标签"
                        title="删除标签"
                        onClick={(e) => {
                            e.stopPropagation();
                            window.clearTimeout(timer.current);
                            if (usage > 0 && !window.confirm(`删除标签「${label.name}」？它被用在 ${usage} 张卡片上`)) return;
                            setError(onCommand({ kind: "delete", id: label.id }));
                        }}
                    >
                        ×
                    </button>
                ) : null}
                <span className="node-label-check" data-state={state} aria-hidden="true" />
            </div>
            {coloring ? (
                <LabelColorPicker
                    value={label.color}
                    onPick={(color) => setError(onCommand({ kind: "color", id: label.id, color }))}
                />
            ) : null}
            {error ? <div className="node-label-error">{error}</div> : null}
        </div>
    );
}

function NewLabelForm({
    catalog,
    nodeId,
    onCommand,
    onDone,
}: {
    catalog: CanvasNodeLabelCatalog | undefined;
    nodeId: string;
    onCommand: (cmd: LabelCommand) => string | null;
    onDone: () => void;
}) {
    const [name, setName] = useState("");
    const [color, setColor] = useState(() => nextLabelColor(listLabels(catalog)));
    const [error, setError] = useState<string | null>(null);
    const submit = () => {
        const err = onCommand({ kind: "create", name, color, nodeIds: [nodeId] });
        if (err) setError(err);
        else onDone();
    };
    return (
        <div className="node-label-form">
            <input
                className="node-label-input"
                autoFocus
                placeholder="标签名称"
                value={name}
                maxLength={LABEL_NAME_MAX * 2}
                onChange={(e) => {
                    setName(e.target.value);
                    setError(null);
                }}
                onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") submit();
                    else if (e.key === "Escape") onDone();
                }}
            />
            <LabelColorPicker value={color} onPick={setColor} />
            {error ? <div className="node-label-error">{error}</div> : null}
            <div className="node-label-form-actions">
                <button type="button" className="node-label-btn" onClick={onDone}>
                    取消
                </button>
                <button type="button" className="node-label-btn primary" onClick={submit}>
                    确定
                </button>
            </div>
        </div>
    );
}

export function NodeLabelPanel({
    nodeId,
    catalog,
    nodes,
    onCommand,
    onClose,
}: {
    nodeId: string;
    catalog: CanvasNodeLabelCatalog | undefined;
    nodes: readonly LabeledNode[];
    onCommand: (cmd: LabelCommand) => string | null;
    onClose: () => void;
}) {
    const [adding, setAdding] = useState(false);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const labels = listLabels(catalog);
    const ids = [nodeId];

    /* 点面板和图标以外的地方 = 关闭（点空白/Esc/右键由 EditorStage 统一关） */
    useEffect(() => {
        const onDown = (e: PointerEvent) => {
            const t = e.target as Element | null;
            if (t?.closest?.(".node-label-panel, .node-label-action")) return;
            onClose();
        };
        document.addEventListener("pointerdown", onDown, true);
        return () => document.removeEventListener("pointerdown", onDown, true);
    }, [onClose]);

    return (
        <div
            ref={rootRef}
            className="node-label-panel"
            role="menu"
            aria-label="标签"
            data-canvas-interaction-ignore="true"
            data-no-card-drag=""
            onPointerDown={stop}
            onPointerUp={stop}
            onClick={stop}
            onDoubleClick={stop}
            onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
            onWheel={stop}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") onClose();
            }}
        >
            <div className="node-label-list">
                {labels.map((l) => {
                    const state = membershipOf(nodes, ids, l.id);
                    return (
                        <LabelRow
                            key={l.id}
                            label={l}
                            state={state}
                            usage={labelUsageCount(nodes, l.id)}
                            onCommand={onCommand}
                            onToggle={() =>
                                onCommand({ kind: "membership", labelId: l.id, nodeIds: ids, assigned: state !== "checked" })
                            }
                        />
                    );
                })}
            </div>
            {adding ? (
                <NewLabelForm catalog={catalog} nodeId={nodeId} onCommand={onCommand} onDone={() => setAdding(false)} />
            ) : (
                <button type="button" className="node-label-add" onClick={() => setAdding(true)}>
                    <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: ADD_ICON_SVG }} />
                    新增标签
                </button>
            )}
        </div>
    );
}
