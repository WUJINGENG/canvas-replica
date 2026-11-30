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
 * 【本项目新增】第 5 个分区「业务流程」—— 条目**动态来自业务节点清单**
 *   （business/nodes/index.tsx 的 BUSINESS_NODE_SPECS，只有填了 `menu` 的才进菜单）。
 *   为什么不写死在这里：菜单只是「业务节点清单」的一个视图，清单只有一份；
 *   若在菜单里再抄一遍，加一个业务节点就要改两处（第二真相）。
 *
 * 触发器状态（实测）：打开时 `button.create-trigger on expanded`。
 */
import { V } from "@/shared/scopes";
import { QUICK_MENU_ICONS } from "./quickMenuIcons";
import { BUSINESS_NODE_SPECS } from "./business/nodes";
import { allowedDownstreamOf } from "./business/businessFlow";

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

/**
 * 菜单被点中后交给上层的东西。
 * 分两类——
 *   · label：标的原有条目，上层按 MENU_TOOL / MENU_ACTION 处理（现有行为不变）
 *   · type ：业务节点（按 nodeType 建卡，走 createCardOfRegisteredType）
 */
/**
 * 菜单选择结果。
 * ★ 业务节点（kind="type"）点选后进入"粘鼠标"放置模式（照标的），
 *   不再有"点了就立刻建卡"的分支 —— 所以这里不需要 sticky 之类的修饰位。
 */
export type QuickPick = { kind: "label"; label: string } | { kind: "type"; type: string };

type Item = { label: string; icon: string };
type Section = { title: string; resource?: boolean; items: Item[] };

/**
 * 分区与条目（顺序、文案均来自活体 DOM；图标取 QUICK_MENU_ICONS 原值）
 *
 * ★ 2026-11-17 用户口径：**只保留在用的卡片，其余从 UI 列表隐藏**。
 *   保留：业务节点（核对表/用料表/轮廓/排版/变换/BOM，走 createCardOfRegisteredType 另一条入口）、
 *        **分组**、**便签**。
 *   隐藏：文本节点 / 上传文件 / 图像对比 / 修复色调节点 / 转接点 /
 *        生成卡片 / Midjourney / Agent 节点 / 多维表格节点 / 3D 导演台 / 从历史资产选择。
 *
 *   为什么用「注释掉」而不是删除：
 *     这些卡片的创建实现、渲染组件都还在（标的原样），只是当前业务用不到。
 *     将来要用时**取消注释即可**，不必重读反编译源码重建。
 *     若直接删除，以后恢复会丢失图标/标签/顺序这些已对齐过的细节。
 *
 *   ⚠ 注意：隐藏的只是**创建入口**，不影响已经存在的卡片渲染。
 */
export const QUICK_MENU_SECTIONS: Section[] = [
    {
        title: "添加卡片",
        items: [
            // { label: "文本节点", icon: QUICK_MENU_ICONS.TEXT },
            // { label: "上传文件", icon: QUICK_MENU_ICONS.UPLOAD },
            // { label: "图像对比", icon: QUICK_MENU_ICONS.IMAGE_COMPARE },
            // { label: "修复色调节点", icon: QUICK_MENU_ICONS.TONE },
            { label: "分组", icon: QUICK_MENU_ICONS.GROUP },
            // { label: "转接点", icon: QUICK_MENU_ICONS.JUNCTION },
            { label: "便签", icon: QUICK_MENU_ICONS.STICKY },
        ],
    },
    // 生成节点分区：2026-11-30 用户口径——重新开放「Agent 节点」创建入口
    //   （用于后续把 Agent/LLM 卡改造成"选任务跑一遍"的任务卡；生成卡片/Midjourney/多维表格仍隐藏）。
    {
        title: "生成节点",
        items: [
            // { label: "生成卡片", icon: QUICK_MENU_ICONS.GENERATOR },
            // { label: "Midjourney", icon: QUICK_MENU_ICONS.MIDJOURNEY },
            { label: "Agent 节点", icon: QUICK_MENU_ICONS.AGENT },
            // { label: "多维表格节点", icon: QUICK_MENU_ICONS.TABLE },
        ],
    },
    // 创作工具分区：整块隐藏（3D 导演台）
    // {
    //     title: "创作工具",
    //     items: [{ label: "3D 导演台", icon: QUICK_MENU_ICONS.DIRECTOR3D }],
    // },
    {
        title: "添加资源",
        resource: true,
        items: [{ label: "从历史资产选择", icon: QUICK_MENU_ICONS.HISTORY_ASSET }],
    },
];

/** 业务流程分区（动态；没有声明 menu 的业务节点时不渲染这一区） */
const BUSINESS_ITEMS = BUSINESS_NODE_SPECS.filter((spec) => spec.menu);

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
    upstreamType = null,
    upstreamIsMixedGroup = false,
}: {
    onPick?: (pick: QuickPick) => void;
    contextual?: boolean;
    arrange?: boolean;
    /** 右键且有选中 → resource-context-menu（源码 ji && xe().length） */
    resourceContext?: boolean;
    pos?: { x: number; y: number } | null;
    maxHeight?: number;
    panelRef?: (el: HTMLElement | null) => void;
    /**
     * 上游节点类型（= 从哪张卡拉线出来的）。
     *   给了 → 菜单只列**规则允许的下游**（business/businessFlow.ts 的 BUSINESS_FLOW）；
     *   不给（从空白处新建）→ 不限制。
     * 用户口径 2026-11-08：拉线到空白处弹菜单时不能把所有节点都摆出来。
     */
    upstreamType?: string | null;
    /**
     * ★ 2026-11-23：上游是**混角色组** —— 组线不可用，所以**一个下游都不给**。
     *
     * 为什么不用 upstreamType="" 表达禁止：`allowedDownstreamOf("")` 返回 null = 不过滤
     *   （那是"从空白处新建"的语义），语义相反。用一个独立布尔最不容易误读。
     *
     * 也不再走"先让用户建、建完再提示不能连"——那是误导（用户 2026-11-23 实测反馈）。
     */
    upstreamIsMixedGroup?: boolean;
}) {
    /**
     * 按上游过滤：null = 从空白处新建（不过滤）；给了上游 → 只列规则允许的下游。
     * 规则唯一实现在 business/businessFlow.ts（BUSINESS_FLOW 表），菜单不自己判断。
     */
    const allowed = allowedDownstreamOf(upstreamType);
    /* 混角色组：业务节点一个都不列（组线不可用，给了就是误导）*/
    const visibleBusinessItems = upstreamIsMixedGroup
        ? []
        : allowed
          ? BUSINESS_ITEMS.filter((spec) => allowed.has(spec.definition.type))
          : BUSINESS_ITEMS;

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
            {/* 业务流程：条目来自业务节点清单（只有声明了 menu 的才出现）。
                **放在最前面** —— 理由：这是本项目的主线工作流（标的没有这一区，位置由我们定）。
                放最后会被面板高度挤到滚动区之外，用户要先滚动才看得见。 */}
            {visibleBusinessItems.length ? (
                <div className="quick-menu-section business-section" {...V}>
                    <b {...V}>业务流程</b>
                    {visibleBusinessItems.map((spec) => (
                        <button
                            key={spec.definition.type}
                            type="button"
                            title={spec.definition.title}
                            onClick={() => onPick?.({ kind: "type", type: spec.definition.type })}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: spec.menu!.icon }} {...V} />
                            <em {...V}>{spec.menu!.label}</em>
                        </button>
                    ))}
                </div>
            ) : null}

            {QUICK_MENU_SECTIONS.map((sec) => (
                <div
                    key={sec.title}
                    className={["quick-menu-section", sec.resource ? "resource-section" : ""].filter(Boolean).join(" ")}
                    {...V}
                >
                    <b {...V}>{sec.title}</b>
                    {sec.items.map((item) => (
                        <button key={item.label} type="button" onClick={() => onPick?.({ kind: "label", label: item.label })} {...V}>
                            <span dangerouslySetInnerHTML={{ __html: item.icon }} {...V} />
                            <em {...V}>{item.label}</em>
                        </button>
                    ))}
                </div>
            ))}
        </section>
    );
}
