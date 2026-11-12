/**
 * 放置（placement）—— 默认尺寸表与预览几何，逐行对应反编译源码。
 *
 * 【尺寸表】`r8`（L40940-40999）：
 *   sticky 240×220 / prompt 300×180 / image-compare 520×340 / mosaic 380×300 /
 *   group 560×380 / junction 68×42 / generator Zp×y2 = 300×380（L39582-39583）/
 *   llm 360×310 / table 520×320 / 其余（含 image）300×220
 *
 * 【预览几何】`OP`（L41000-41014）：
 *   const scale = viewport.scale;
 *   const w = size.w * scale;
 *   const h = size.h * scale;
 *   return { left: pointer.x - w/2, top: pointer.y - h/2, width: w, height: h };
 *   （pointer 是**舞台局部坐标**）
 *
 * 【DOM】实测：`<div class="placement-preview preview-<kind>" style="left/top/width/height">
 *        <small>条目文案</small></div>`（文本节点：116.088×69.6525 @ scale 0.386958 = 300×180×scale）
 */
import type { ToolId } from "./CanvasTools";

export type Size = { w: number; h: number };

/** 工具 → 卡片种类（有的工具名与 kind 不同，比如 prompt 工具生成 prompt 卡） */
const TOOL_KIND: Partial<Record<ToolId, string>> = {
    prompt: "prompt",
    image: "image",
    "image-compare": "image-compare",
    group: "group",
    junction: "junction",
    sticky: "sticky",
    generator: "generator",
    llm: "llm",
    table: "table",
};

/** 默认尺寸表（源码 r8；generator 用 Zp/y2 常量） */
const SIZES: Record<string, Size> = {
    sticky: { w: 240, h: 220 },
    prompt: { w: 300, h: 180 },
    "image-compare": { w: 520, h: 340 },
    mosaic: { w: 380, h: 300 },
    group: { w: 560, h: 380 },
    junction: { w: 68, h: 42 },
    generator: { w: 300, h: 380 },
    llm: { w: 360, h: 310 },
    table: { w: 520, h: 320 },
};
/** 兜底尺寸（源码 r8 末尾 return { w: 300, h: 220 }） */
const FALLBACK: Size = { w: 300, h: 220 };

/** 该工具是否会进入放置模式（select / hand 不是） */
export function isPlacementTool(tool: ToolId): boolean {
    return typeof TOOL_KIND[tool] === "string";
}

/**
 * 自动落点（唯一实现）：放在已有节点的右侧，避免新卡叠在旧卡上。
 *
 * 原先这条规则内联在 AgentPanel（上传图纸/DXF/报告建卡时算一次）。
 * 现在产品主图卡也要建卡（上传评审报告），两处必须落在同一个位置规则上 ——
 * 所以提上来，调用方只传"现有节点的 x/w"。
 *
 * @param nodes 画布上已有节点（只需要 x 与 w）
 * @returns 新卡左上角坐标；空画布落在 (120, 120)
 */
export function nextFreePosition(nodes: readonly { x: number; w: number }[]): { x: number; y: number } {
    const rightmost = nodes.reduce((m, n) => Math.max(m, n.x + n.w), 0);
    return { x: rightmost ? rightmost + 120 : 120, y: 120 };
}

/** 工具对应的卡片 kind */
export function kindOfTool(tool: ToolId): string | null {
    return TOOL_KIND[tool] ?? null;
}

/** 默认尺寸（源码 r8） */
export function defaultSize(kind: string): Size {
    return SIZES[kind] ?? FALLBACK;
}

/** 预览矩形（源码 OP）：pointer 为舞台局部坐标 */
export function previewRect(point: { x: number; y: number }, size: Size, scale: number): { left: number; top: number; width: number; height: number } {
    const w = size.w * scale;
    const h = size.h * scale;
    return { left: point.x - w / 2, top: point.y - h / 2, width: w, height: h };
}

/**
 * 预览里的文案 —— 源码 L74277 的三元链（按 kind 固定，**不是**菜单条目文案）：
 *   sticky→便签 / prompt→文本节点 / image→上传 / image-compare→图像对比 / mosaic→图片拼接
 *   group→分组 / junction→转接点 / llm→LLM 节点 / table→多维表格 / 其它→生成卡片
 */
const PREVIEW_LABEL: Record<string, string> = {
    sticky: "便签",
    prompt: "文本节点",
    image: "上传",
    "image-compare": "图像对比",
    mosaic: "图片拼接",
    group: "分组",
    junction: "转接点",
    llm: "LLM 节点",
    table: "多维表格",
    generator: "生成卡片",
};

export function previewLabel(kind: string): string {
    return PREVIEW_LABEL[kind] ?? "生成卡片";
}

/**
 * 预览的**文案与尺寸**到底取自谁（2026-11-08 修正）：
 *
 *   · 标的自带的创建工具（便签/文本/分组/多维表格…）→ 按 kind 查上面两张表（照抄源码 L74277/r8）；
 *   · **本项目的业务节点**（核对表/用料表/产品主图…）→ 取**节点定义自身**的 `title` 与 `defaultSize`。
 *
 * 为什么必须分开：标的那两张表描述的是"标的的 kind"，它压根没有业务节点这个概念。
 *   实测踩过的坑：点菜单里的「核对表」→ 它的 kind 是 table → 命中表里的"多维表格"，
 *   于是预览写着"多维表格"、尺寸也是多维表格的 520×320（而核对表实际是 1000×560）。
 *   节点自己声明了什么就显示什么 —— 定义是唯一真相，不拿 kind 去反推。
 */
export function previewMetaOf(
    def: { title?: string; defaultSize?: { width: number; height: number } } | null | undefined,
    kind: string,
): { label: string; size: Size } {
    if (def?.defaultSize && def.title) {
        return { label: def.title, size: { w: def.defaultSize.width, h: def.defaultSize.height } };
    }
    return { label: previewLabel(kind), size: defaultSize(kind) };
}

/** 预览元素的 class（实测 `placement-preview preview-prompt`） */
export function previewClassName(kind: string): string {
    return `placement-preview preview-${kind}`;
}
