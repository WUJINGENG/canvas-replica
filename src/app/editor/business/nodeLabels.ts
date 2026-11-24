/**
 * nodeLabels.ts —— 标签**业务规则层**（纯函数，零 React / 零 DOM）
 *
 * ══════════════ 对标本══════════════
 * 小云雀模块 65504（命令 @2262790–@2263900）；
 * 合并 l() @10315773；节点标签读取 v() @13046360；水合 @2310524。
 *
 * ══════════════ 数据模型 ═══════════
 * 文档级：doc.nodeLabels = { byId: { [labelId]: { id, name, color, order } } }
 * 节点级：node.labelRefs = { [labelId]: true }  // 只存 id
 * 预设 id 固定，不落盘；byId 里有同 id 时才覆盖默认名/色。
 *
 * 存盘/撤销/复制 — 见 plan.md §3/4 关联清单，本文件只提供规则，不涉及写入。
 */

import { businessRoleOfType } from "./businessFlow";

/* ══════════ 类型 ═══════════ */

/** 单个标签 */
export type CanvasNodeLabel = { id: string; name: string; color: string; order: number };

/** 标签目录（文档级）*/
export type CanvasNodeLabelCatalog = { byId: Record<string, CanvasNodeLabel> };

/** 三态勾选（对标小云雀 c()）*/
export type LabelMembership = "checked" | "unchecked" | "indeterminate";

/* ══════════ 常量 ═══════════ */

/** 标签名称最大码点数（对标小云雀 Xi=20）*/
export const LABEL_NAME_MAX = 20;

/** 预设标签（id 固定，不落盘）；byId 里有同 id 时覆盖默认 */
export const LABEL_PRESETS: readonly CanvasNodeLabel[] = [
    { id: "canvas_label_preset_pending_check", name: "待核对", color: "#F7A74B", order: 0 },
    { id: "canvas_label_preset_checked",       name: "已核对", color: "#52992E", order: 1 },
    { id: "canvas_label_preset_needs_changes", name: "需修改", color: "#F64E4B", order: 2 },
    { id: "canvas_label_preset_final",         name: "已定稿", color: "#2698FF", order: 3 },
    { id: "canvas_label_preset_focus",         name: "重点",   color: "#9059FF", order: 4 },
];

/** 调色板（新建取色与面板色板共用这一份）*/
export const LABEL_PALETTE: readonly string[] = LABEL_PRESETS.map((p) => p.color);

/** 预设 id 集合（快速判定）*/
const PRESET_IDS: ReadonlySet<string> = new Set(LABEL_PRESETS.map((p) => p.id));

/* ══════════ 判定 ═══════════ */

/** 是不是预设标签 id */
export function isPresetLabelId(id: string): boolean {
    return PRESET_IDS.has(id);
}

/* ══════════ 颜色规范 ═══════════ */

const HEX3_RE = /^#?([0-9a-fA-F]{3})$/;
const HEX6_RE = /^#?([0-9a-fA-F]{6})$/;

/**
 * 规范化标签颜色。
 * 只接受 #RGB / #RRGGBB（大小写均可、可选 # 前缀），返回大写 #RRGGBB；其它返回 null。
 */
export function normalizeLabelColor(input: string): string | null {
    const t = input.trim();
    if (t.length === 0) return null;

    // #RGB → #RRGGBB
    const m3 = t.match(HEX3_RE);
    if (m3) {
        return "#" + m3[1].split("").map((h) => h + h).join("").toUpperCase();
    }

    // #RRGGBB
    const m6 = t.match(HEX6_RE);
    if (m6) {
        const up = m6[1].toUpperCase();
        // 不带 # → 补上
        return t.startsWith("#") ? t.toUpperCase() : "#" + up;
    }

    return null;
}

/* ══════════ 目录查询 ═══════════ */

/**
 * 合并预设与自定义（对标小云雀 l()）。
 * `[...LABEL_PRESETS.map(p => byId[p.id] ?? p), ...自定义(非预设)按 order 升序，再按 id]`
 */
export function listLabels(catalog?: CanvasNodeLabelCatalog): CanvasNodeLabel[] {
    const byId = catalog?.byId ?? {};
    const mergedPresets = LABEL_PRESETS.map((p) => byId[p.id] ?? p);
    const customs: CanvasNodeLabel[] = [];
    for (const v of Object.values(byId)) {
        if (!PRESET_IDS.has(v.id)) customs.push(v);
    }
    customs.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return [...mergedPresets, ...customs];
}

/**
 * 读取节点已打标签（对标小云雀 v()）。
 * refs 中 value===true 的 id 映射到 listLabels 的结果；
 * 目录里不存在的 id 过滤掉（悬空引用不报错），按 order 排序。
 */
export function labelsOfNode(
    catalog: CanvasNodeLabelCatalog | undefined,
    labelRefs: Record<string, true> | undefined,
): CanvasNodeLabel[] {
    if (!labelRefs) return [];
    // 预设不落盘，catalog 为 undefined 时预设仍然存在
    const all = listLabels(catalog);
    const byId = new Map(all.map((l) => [l.id, l]));
    const result: CanvasNodeLabel[] = [];
    for (const id of Object.keys(labelRefs)) {
        if (labelRefs[id] !== true) continue;
        const l = byId.get(id);
        if (l) result.push(l);
    }
    result.sort((a, b) => a.order - b.order);
    return result;
}

/** 主标签 = 第一个，颜色非法时返回 null */
export function primaryLabelOf(labels: CanvasNodeLabel[]): CanvasNodeLabel | null {
    const first = labels[0];
    if (!first) return null;
    return normalizeLabelColor(first.color) !== null ? first : null;
}

/* ══════════ 三态（对标小云雀 c()）═══ */

/**
 * 三态勾选：选中节点里带该 ref 的有几个
 * → 0 = unchecked / 全部 = checked / 其它 = indeterminate
 */
export function membershipOf(
    nodes: readonly { id: string; labelRefs?: Record<string, true> }[],
    nodeIds: readonly string[],
    labelId: string,
): LabelMembership {
    const set = new Set(nodeIds);
    let total = 0;
    let count = 0;
    for (const n of nodes) {
        if (!set.has(n.id)) continue;
        total += 1;
        if (n.labelRefs?.[labelId] === true) count += 1;
    }
    if (total === 0) return "unchecked";
    if (count === 0) return "unchecked";
    if (count === total) return "checked";
    return "indeterminate";
}

/** 计数：有多少节点用了这个标签 */
export function labelUsageCount(
    nodes: readonly { labelRefs?: Record<string, true> }[],
    labelId: string,
): number {
    let c = 0;
    for (const n of nodes) {
        if (n.labelRefs?.[labelId] === true) c += 1;
    }
    return c;
}

/* ══════════ 判定 ═══════════ */

/** 组卡 或 业务节点 → 可打标签 */
export function isLabelableNode(node: { kind?: string; nodeType?: string | null }): boolean {
    return node.kind === "group" || businessRoleOfType(node.nodeType) != null;
}

/* ══════════ 名称校验 ═══════════ */

/**
 * 校验标签名称。
 * 返回 null = 合法；否则返回错误文案。
 */
export function validateLabelName(
    labels: CanvasNodeLabel[],
    name: string,
    selfId?: string,
): string | null {
    const trimmed = name.trim();
    if (trimmed.length === 0) return "标签名称不能为空";
    if (Array.from(trimmed).length > LABEL_NAME_MAX) return "标签名称最多 20 个字符";

    const lower = trimmed.toLowerCase();
    for (const l of labels) {
        if (selfId !== undefined && l.id === selfId) continue;
        if (l.name.trim().toLowerCase() === lower) return "当前画布已存在同名标签";
    }

    return null;
}

/* ══════════ 取色 ═══════════ */

/** 循环取色：palette[labels.length % palette.length] */
export function nextLabelColor(labels: CanvasNodeLabel[]): string {
    return LABEL_PALETTE[labels.length % LABEL_PALETTE.length];
}

/* ══════════ 规范回写 ═══════════ */

/**
 * 规范化 labelRefs（对标小云雀水合 @2310524）。
 * 只保留 key 非空且 value===true 的键；空返回 undefined。
 */
export function normalizeLabelRefs(
    raw: unknown,
): Record<string, true> | undefined {
    if (!raw || typeof raw !== "object") return undefined;
    const entries: [string, true][] = [];
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (k && v === true) entries.push([k, true]);
    }
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/**
 * 规范化 labelCatalog（形状兜底）。
 * 条目必须 id/name 为字符串、color 可规范化、order 为有限数，否则丢弃；空返回 undefined。
 */
export function normalizeLabelCatalog(raw: unknown): CanvasNodeLabelCatalog | undefined {
    if (!raw || typeof raw !== "object") return undefined;
    const src = (raw as { byId?: unknown }).byId;
    if (!src || typeof src !== "object" || Array.isArray(src)) return undefined;
    const byId: Record<string, CanvasNodeLabel> = {};
    for (const [id, item] of Object.entries(src as Record<string, unknown>)) {
        if (!id || !item || typeof item !== "object") continue;
        const i = item as Record<string, unknown>;
        const name = i.name;
        const colorRaw = i.color;
        const order = i.order;
        if (typeof name !== "string") continue;
        if (name.trim().length === 0) continue;
        const color = typeof colorRaw === "string" ? normalizeLabelColor(colorRaw) : null;
        if (color === null) continue;
        if (typeof order !== "number" || !isFinite(order)) continue;
        byId[id] = { id, name, color, order };
    }
    return Object.keys(byId).length > 0 ? { byId } : undefined;
}

/* ══════════ 命令（纯函数，返回新值、不改入参）═══ */

type LabelState<N> = { catalog: CanvasNodeLabelCatalog | undefined; nodes: N[] };
// N 约束：{ id: string; labelRefs?: Record<string, true>; updatedAt?: number }

function stamp<N extends { id: string; updatedAt?: number }>(n: N, changed: boolean): N {
    if (!changed) return n;
    return { ...n, updatedAt: Date.now() };
}

function ensureCatalog<N extends { id: string; labelRefs?: Record<string, true>; updatedAt?: number }>(
    state: LabelState<N>,
): { catalog: CanvasNodeLabelCatalog; labels: CanvasNodeLabel[] } {
    const catalog = state.catalog ?? { byId: {} };
    return { catalog, labels: listLabels(catalog) };
}

/** 新建标签 */
export function createLabel<N extends { id: string; labelRefs?: Record<string, true>; updatedAt?: number }>(
    state: LabelState<N>,
    params: { id: string; name: string; color?: string; nodeIds?: string[] },
): LabelState<N> {
    const { catalog, labels } = ensureCatalog(state);
    const err = validateLabelName(labels, params.name);
    if (err) throw new Error(err);

    const color = params.color != null ? normalizeLabelColor(params.color) : null;
    if (params.color != null && color === null) throw new Error("无效的颜色格式");
    const resolved = color ?? nextLabelColor(labels);

    const maxOrder = labels.reduce((m, l) => Math.max(m, l.order), 0);
    const order = maxOrder + 1;

    const newLabel: CanvasNodeLabel = { id: params.id, name: params.name.trim(), color: resolved, order };
    const newCatalog: CanvasNodeLabelCatalog = { byId: { ...catalog.byId, [params.id]: newLabel } };

    if (!params.nodeIds || params.nodeIds.length === 0) {
        return { catalog: newCatalog, nodes: state.nodes };
    }

    const set = new Set(params.nodeIds);
    const newNodes = state.nodes.map((n) => {
        if (!set.has(n.id)) return n;
        const refs: Record<string, true> = { ...n.labelRefs, [params.id]: true };
        return stamp({ ...n, labelRefs: refs } as N, true) as N;
    });
    return { catalog: newCatalog, nodes: newNodes };
}

/** 重命名标签 */
export function renameLabel<N extends { id: string; labelRefs?: Record<string, true>; updatedAt?: number }>(
    state: LabelState<N>,
    id: string,
    name: string,
): LabelState<N> {
    // 预设若还不在 byId → 先以预设为底写入
    let catalog = state.catalog ?? { byId: {} };
    if (isPresetLabelId(id) && !catalog.byId[id]) {
        const preset = LABEL_PRESETS.find((p) => p.id === id)!;
        catalog = { byId: { ...catalog.byId, [id]: { ...preset } } };
    }
    const entry = catalog.byId[id];
    if (!entry) throw new Error("标签不存在");

    const labels = listLabels(catalog);
    const err = validateLabelName(labels, name, id);
    if (err) throw new Error(err);

    const trimmed = name.trim();
    const newEntry: CanvasNodeLabel = { ...entry, name: trimmed };
    const newCatalog: CanvasNodeLabelCatalog = { byId: { ...catalog.byId, [id]: newEntry } };

    return { catalog: newCatalog, nodes: state.nodes };
}

/** 改标签颜色 */
export function setLabelColor<N extends { id: string; labelRefs?: Record<string, true>; updatedAt?: number }>(
    state: LabelState<N>,
    id: string,
    color: string,
): LabelState<N> {
    const normalized = normalizeLabelColor(color);
    if (!normalized) throw new Error("无效的颜色格式");

    // 预设处理同上
    let catalog = state.catalog ?? { byId: {} };
    if (isPresetLabelId(id) && !catalog.byId[id]) {
        const preset = LABEL_PRESETS.find((p) => p.id === id)!;
        catalog = { byId: { ...catalog.byId, [id]: { ...preset } } };
    }
    const entry = catalog.byId[id];
    if (!entry) throw new Error("标签不存在");

    const newEntry: CanvasNodeLabel = { ...entry, color: normalized };
    const newCatalog: CanvasNodeLabelCatalog = { byId: { ...catalog.byId, [id]: newEntry } };
    return { catalog: newCatalog, nodes: state.nodes };
}

/** 设置节点标签成员关系 */
export function setLabelMembership<N extends { id: string; labelRefs?: Record<string, true>; updatedAt?: number }>(
    state: LabelState<N>,
    params: { labelId: string; nodeIds: string[]; assigned: boolean },
): LabelState<N> {
    const set = new Set(params.nodeIds);
    const newNodes = state.nodes.map((n) => {
        if (!set.has(n.id)) return n;
        if (params.assigned) {
            if (n.labelRefs?.[params.labelId] === true) return n;
            const refs: Record<string, true> = { ...n.labelRefs, [params.labelId]: true };
            return stamp({ ...n, labelRefs: refs } as N, true) as N;
        } else {
            if (!n.labelRefs?.[params.labelId]) return n;
            const { [params.labelId]: _, ...rest } = n.labelRefs;
            const newRefs = Object.keys(rest).length > 0 ? rest : undefined;
            return stamp({ ...n, labelRefs: newRefs } as N, true) as N;
        }
    });
    return { catalog: state.catalog, nodes: newNodes };
}

/** 删除标签（预设不可删）*/
export function deleteLabel<N extends { id: string; labelRefs?: Record<string, true>; updatedAt?: number }>(
    state: LabelState<N>,
    id: string,
): LabelState<N> {
    if (isPresetLabelId(id)) throw new Error("预设标签不能删除");

    const catalog = state.catalog;
    if (!catalog || !catalog.byId[id]) throw new Error("标签不存在");

    const { [id]: _, ...rest } = catalog.byId;
    const newCatalog: CanvasNodeLabelCatalog | undefined =
        Object.keys(rest).length > 0 ? { byId: rest } : undefined;

    const newNodes = state.nodes.map((n) => {
        if (!n.labelRefs?.[id]) return n;
        const { [id]: __, ...left } = n.labelRefs;
        const newRefs = Object.keys(left).length > 0 ? left : undefined;
        return stamp({ ...n, labelRefs: newRefs } as N, true) as N;
    });

    return { catalog: newCatalog, nodes: newNodes };
}
/* ══════════ 命令分发（S5：EditorStage.runLabelCommand 与面板共用这一份命令形状）═══ */

/** 面板发出的标签命令（对标小云雀模块 65504 的命令集） */
export type LabelCommand =
    | { kind: "create"; name: string; color?: string; nodeIds?: string[] }
    | { kind: "rename"; id: string; name: string }
    | { kind: "color"; id: string; color: string }
    | { kind: "membership"; labelId: string; nodeIds: string[]; assigned: boolean }
    | { kind: "delete"; id: string };

/** 自定义标签 id（预设 id 固定；自定义用 uuid，前缀便于在数据里认出来） */
export function newLabelId(): string {
    const uuid = globalThis.crypto?.randomUUID?.();
    return `canvas_label_${uuid || `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`}`;
}

/**
 * 按命令调用上面对应的纯函数（唯一分发点，不含任何新规则）。
 * 校验失败照原样抛 Error（文案来自各命令），由调用方转成提示。
 */
export function applyLabelCommand<N extends { id: string; labelRefs?: Record<string, true>; updatedAt?: number }>(
    state: { catalog: CanvasNodeLabelCatalog | undefined; nodes: N[] },
    cmd: LabelCommand,
): { catalog: CanvasNodeLabelCatalog | undefined; nodes: N[] } {
    switch (cmd.kind) {
        case "create":
            return createLabel(state, { id: newLabelId(), name: cmd.name, color: cmd.color, nodeIds: cmd.nodeIds });
        case "rename":
            return renameLabel(state, cmd.id, cmd.name);
        case "color":
            return setLabelColor(state, cmd.id, cmd.color);
        case "membership":
            return setLabelMembership(state, { labelId: cmd.labelId, nodeIds: cmd.nodeIds, assigned: cmd.assigned });
        case "delete":
            return deleteLabel(state, cmd.id);
    }
}
