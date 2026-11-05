/**
 * 节点类型契约（kind registry）—— 接缝设计：
 *   新增节点类型 = 新增一个 kinds/<name>.ts 并注册，核心文件（NodeCard/端口/交互）不用改。
 *   接后端 = 只改 platform/backend.ts 的 Backend 实现，与本文件无关。
 *
 * 本文件只承载"按 kind 的**能力**"（端口/LOD/手柄/菜单/状态类），
 * 正文仍由 bodyRegistry 提供（后续可迁进 spec.body，二者兼容）。
 */
import type { NodeModel } from "./nodeModel";
import type { CardPort } from "./portsForCard";

export interface QuickMenuRule {
    /** 菜单项 id（与源码按钮一一对应） */
    id: string;
    /** 显示条件（纯判据，禁止读 DOM） */
    when(node: NodeModel): boolean;
    /** 文案（源码 title/label 三态在这里算） */
    title(node: NodeModel): string;
    /** 图标 html（源码 innerHTML） */
    icon?: string;
    /** 危险项（删除/清空） */
    danger?: boolean;
}

export interface NodeKindSpec {
    /** 源码里 kind 的值（"table" | "llm" | ...） */
    kind: string;
    /**
     * 端口提供者（接缝形状照本文件已有的 `lodPlaceholder`：返回渲染数据，不返回 JSX）。
     * 端口生成的**规则**归 `portsForCard`（源码 L68530–68750 的 7 分支）；
     * 这里只留"某类型自定义端口"的扩展位，缺省 = 用通用输入/输出口。
     */
    ports?: (node: NodeModel) => CardPort[];
    /** 正文是否自管端口（asset 为 true） */
    handlesPorts?: boolean;
    /** 是否允许缩放手柄（源码 kind !== "junction"，组卡另有 group-resize 类） */
    resizeAllowed?: boolean;
    /** LOD 占位图标（源码按媒体类型取） */
    lodPlaceholder?: (node: NodeModel) => string;
    /** 该类型特有状态类 */
    flags?: (node: NodeModel) => Record<string, boolean>;
    /** 快捷菜单规则（后续迁移到各 manifest） */
    quickMenu?: QuickMenuRule[];
}

const registry = new Map<string, NodeKindSpec>();

export function registerKind(spec: NodeKindSpec): void {
    registry.set(spec.kind, spec);
}

/** 查 kind；未注册返回 undefined（调用方按"通用卡"处理，不得抛错） */
export function kindSpec(kind: string | undefined | null): NodeKindSpec | undefined {
    return kind ? registry.get(kind) : undefined;
}

export function allowsResize(node: NodeModel): boolean {
    if (node.kind === "junction") return false;
    const spec = kindSpec(node.kind);
    return spec?.resizeAllowed ?? true;
}

export function lodPlaceholderFor(node: NodeModel): string {
    return kindSpec(node.kind)?.lodPlaceholder?.(node) ?? "";
}

export function kindFlags(node: NodeModel): Record<string, boolean> {
    const spec = kindSpec(node.kind);
    const base = spec?.flags?.(node) ?? {};
    return base;
}

export function registeredKinds(): string[] {
    return [...registry.keys()];
}
