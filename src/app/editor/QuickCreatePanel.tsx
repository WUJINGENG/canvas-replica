/**
 * 创建菜单 —— `section.quick-create-panel`。
 *
 * 【证据】活体 `35-创建菜单.html`（7,824 字符，实测点击「创建卡片」后出现）：
 *   section.quick-create-panel > div.quick-menu-section ×4（最后一个是 resource-section）
 *   每个 section：b（标题）+ button（span>svg 图标 + em 文案）
 *
 * 四个分区与条目（逐字照抄活体文案）：
 *   添加卡片：文本节点 / 上传文件 / 图像对比 / 修复色调节点 / 分组 / 转接点 / 便签
 *   生成节点：生成卡片 / Midjourney / Agent 节点 / 多维表格节点
 *   创作工具：3D 导演台
 *   添加资源（resource-section）：从历史资产选择
 *
 * 触发器状态（实测）：打开时 `button.create-trigger on expanded`。
 */
import { V } from "@/shared/scopes";
import { QUICK_MENU_ICONS } from "./quickMenuIcons";

/** 条目 → 工具，13 条全部来自活体真实点击实测（36-创建菜单到工具映射.txt） */
export const MENU_TOOL: Record<string, string> = {
    文本节点: "prompt",
    上传文件: "image",
    图像对比: "image-compare",
    分组: "group",
    转接点: "junction",
    便签: "sticky",
    生成卡片: "generator",
    "Agent 节点": "llm",
    多维表格节点: "table",
    修复色调节点: "select",
    Midjourney: "select",
    "3D 导演台": "select",
    从历史资产选择: "select",
};

type Item = { key: keyof typeof QUICK_MENU_ICONS; label: string };
type Section = { title: string; resource?: boolean; items: Item[] };

/** 分区与条目（顺序、文案均来自活体 DOM） */
export const QUICK_MENU_SECTIONS: Section[] = [
    {
        title: "添加卡片",
        items: [
            { key: "TEXT", label: "文本节点" },
            { key: "UPLOAD", label: "上传文件" },
            { key: "IMAGE_COMPARE", label: "图像对比" },
            { key: "TONE", label: "修复色调节点" },
            { key: "GROUP", label: "分组" },
            { key: "JUNCTION", label: "转接点" },
            { key: "STICKY", label: "便签" },
        ],
    },
    {
        title: "生成节点",
        items: [
            { key: "GENERATOR", label: "生成卡片" },
            { key: "MIDJOURNEY", label: "Midjourney" },
            { key: "AGENT", label: "Agent 节点" },
            { key: "TABLE", label: "多维表格节点" },
        ],
    },
    {
        title: "创作工具",
        items: [{ key: "DIRECTOR3D", label: "3D 导演台" }],
    },
    {
        title: "添加资源",
        resource: true,
        items: [{ key: "HISTORY_ASSET", label: "从历史资产选择" }],
    },
];

/**
 * 面板定位 —— 源码 `xh`（L40428 之后的 computed）：
 *   有 wo（右键位置）→ { left: wo.x, top: wo.y, bottom: "auto", maxHeight: ... }
 *   否则走 CSS（底部工具栏上方）
 * 类名 —— 源码 L74328：contextual（!!wo）、selection-arrange-menu（ji）、
 *   resource-context-menu（ji && 有资源）
 */
export function QuickCreatePanel({
    onPick,
    contextual = false,
    arrange = false,
    resourceContext = false,
    pos = null,
    maxHeight,
    panelRef,
}: {
    onPick?: (label: string) => void;
    contextual?: boolean;
    arrange?: boolean;
    /** 右键且有选中 → resource-context-menu（源码 ji && xe().length） */
    resourceContext?: boolean;
    pos?: { x: number; y: number } | null;
    maxHeight?: number;
    panelRef?: (el: HTMLElement | null) => void;
}) {
    const style = pos
        ? { left: `${pos.x}px`, top: `${pos.y}px`, bottom: "auto" as const, maxHeight: maxHeight ? `${maxHeight}px` : undefined }
        : undefined;
    return (
        <section
            ref={panelRef}
            className={["quick-create-panel", contextual ? "contextual" : "", arrange ? "selection-arrange-menu" : "", resourceContext ? "resource-context-menu" : ""]
                .filter(Boolean)
                .join(" ")}
            style={style}
            // 源码 L74328：面板上 pointerdown / contextmenu 都要 stop（右键不弹浏览器菜单）
            onPointerDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
                e.stopPropagation();
                e.preventDefault();
            }}
            {...V}
        >
            {QUICK_MENU_SECTIONS.map((sec) => (
                <div
                    key={sec.title}
                    className={["quick-menu-section", sec.resource ? "resource-section" : ""].filter(Boolean).join(" ")}
                    {...V}
                >
                    <b {...V}>{sec.title}</b>
                    {sec.items.map((item) => (
                        <button key={item.label} type="button" onClick={() => onPick?.(item.label)} {...V}>
                            <span dangerouslySetInnerHTML={{ __html: QUICK_MENU_ICONS[item.key] }} {...V} />
                            <em {...V}>{item.label}</em>
                        </button>
                    ))}
                </div>
            ))}
        </section>
    );
}
