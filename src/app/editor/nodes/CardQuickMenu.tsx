import { useRef, useState } from "react";
/**
 * 卡片快捷菜单 `.card-quick-menu` + 图片设置面板 `.card-quick-settings` —— 结构与条件照抄源码。
 *
 * 【外框】L68194：`div.card-quick-menu`，style S9(l)，onPointerdown stop
 * 【显示】L8(单选) && t9(非 junction / 非 color-restore)
 * 【图片组】顺序与条件（L68227-68336）：
 *   1. `Po(l)?.kind === "image"`            → 复制图片到系统剪切板（icon ma）
 *   2. `je && Po(l)?.kind === "image"`      → 一键分层（om 里的 layer-split）
 *                                            → om 里 brush / crop 两个按钮
 *                                            → 图片设置（icon Pr，class on 当 Xc===id）
 *                                            → 打开时渲染 `.card-quick-settings`
 *                                              （om 里排除 layer-split/brush/crop：remove-bg、grid-crop、resize、filter）
 *                                            → 360° 全景预览（icon C0）
 *                                            → 分隔线 i
 * 【分组】`je && kind==="group"` → 一键整理分组内容（icon vi）
 * 【便签】`je && kind==="sticky"` → 六色行 + 分隔线
 * 【提示词】`je && kind==="prompt"` → 加入提示词库（icon p2）
 * 【删除】`je` → 删除卡片（class danger，icon Pc）
 *
 * 【状态归属】设置展开 id = 源码 `Xc`（L40888），由 `OT`（L53695）切换：
 *   `Xc.value = Xc.value === id ? null : id`；执行操作 `Yy`（L53698）会先关面板再跑 f9。
 *   我们把它放在 EditorStage（单一 owner），通过 props 下传。
 *
 * 【未实现（源码有、依赖引擎）】一键分层/抠图/画笔/裁剪/宫格/尺寸/滤镜的实际执行（f9/引擎）、
 *   360° 全景预览容器、全屏/还原（Ky/nc/HT）、视频组、表格通道、结果分组下载/合并。
 */
import type { NodeModel } from "./nodeModel";
import { QUICK_MENU_ICONS } from "./quickMenuIcons";
import { ASSET_ICONS } from "../../gallery/assetIcons";
import { businessOf } from "../business/types";
import { isGroupCollapsed, groupDisplayOf, GROUP_BACKGROUND_PALETTE } from "../business/groupRules";
import { ARRANGE_LAYOUTS, ARRANGE_LABEL, type ArrangeLayout } from "../business/groupArrange";

/** 这张卡有没有可复用的原文件（决定「重新解析」这类按钮出不出来） */
function hasBusinessAttachment(node: NodeModel): boolean {
    return !!businessOf(node)?.attachment?.path;
}
import { IMAGE_OPS } from "./imageOps";

/**
 * 按钮规则表 —— 源码没有"单一动作函数"，规则是【两级】：
 *   ① 菜单是否出现：t9(l)（L54160）= kind!==junction && !Gi(l)；再加 L8 单选
 *   ② 每个按钮自己的谓词（本表逐条转写，含源码行号）
 * 判据来源必须照搬：Po(l) = 卡片媒体（按媒体类型，不按 kind）；Xc/So = UI 状态。
 */
export type MenuCtx = {
    node: NodeModel;
    /** 源码 Po(l)?.kind —— 按媒体类型判，不是按卡片 kind */
    mediaKind: "image" | "video" | "audio" | null;
    settingsOpen: boolean;
};

export const QUICK_MENU_RULES: {
    id: string;
    label: string;
    title: string;
    icon?: keyof typeof QUICK_MENU_ICONS;
    /**
     * 直接给一段 svg —— 用在「标的没有对应图标槽位」的业务动作上。
     * 优先复用标的已有的图形（如文件图标 LLM_EXTRA_ICONS.FILE_KIND），不新造线条。
     */
    svg?: string;
    op?: (typeof IMAGE_OPS)[number]["id"];
    /** 渲染时的额外类（如 danger） */
    cls?: string;
    source: string;
    when: (c: MenuCtx) => boolean;
    /** 动态文案（全屏按钮：打开导演台/还原/全屏查看/全屏编辑表格） */
    labelOf?: (c: MenuCtx) => string;
    /** true = 源码有该按钮，但依赖的能力未实现（谓词恒 false，不渲染） */
    unsupported?: boolean;
    titleOf?: (c: MenuCtx) => string;
}[] = [
    {
        id: "expand",
        label: "全屏",
        title: "全屏查看",
        icon: "EXPAND",
        source: "L68200",
        // 源码：Ky(l) = Nt(t) ? nc(t)（生成类看媒体） : HT(t)=pa||Nt||prompt||table||A4(t)
        // 其中 A4(t) 未读 → 先只覆盖有证据的种类；其它保持不显示（不猜）
        when: (c) => c.node.kind === "prompt" || c.node.kind === "table" || (c.node.kind === "generator" && c.mediaKind !== null),
        // 源码标题：pa(t)?"打开导演台" : So===id?"还原" : kind==="table"?"全屏编辑表格" : "全屏查看"
        labelOf: (c) => (c.node.kind === "table" ? "全屏" : "全屏"),
        titleOf: (c) => (c.node.kind === "table" ? "全屏编辑表格" : "全屏查看"),
    },
    // ── 业务线新增（用户 2026-11-06：图片卡「重取」、DXF 卡「重解」，放卡顶部，样式同全屏/删除）
    //
    // 【图标选型】查过标的全套图标：它的图标组件只认 25 个名字，**没有刷新/循环类**
    //   （arrow/back/check/close/copy/download/edit/folder/generate/github/grid/image/
    //    more/next/plus/prompt/relation/search/share/show/sort/trash/upload/video/workflow）。
    //   所以取**语义最接近**的 WORKFLOW（节点流程图 = 「按流程再跑一遍」）：
    //   线条风格、256 视框、描边粗细都与旁边的「删除」一致，放进同一排不违和。
    //   （用户 2026-11-06：一定要有图标才平衡）
    {
        id: "reparse-dxf",
        label: "重新解析",
        title: "用原文件重新解析图纸（行数据与几何一起刷新）",
        svg: ASSET_ICONS.WORKFLOW,
        source: "本项目新增（源项目对应核对表的 onReExtract）",
        // 只在「确实有原件可重解析」时出现 —— 没上传过的卡不给死按钮
        when: (c) => c.node.nodeType === "infinite-canvas.dxf" && hasBusinessAttachment(c.node),
    },
    { id: "copy", label: "复制", title: "复制图片到系统剪切板", icon: "COPY", source: "L68227", when: (c) => c.mediaKind === "image" },
    { id: "layer-split", label: "一键分层", title: "一键分层", op: "layer-split", source: "L68241", when: (c) => c.mediaKind === "image" },
    { id: "brush", label: "画笔", title: "画笔", op: "brush", source: "L68257", when: (c) => c.mediaKind === "image" },
    { id: "crop", label: "裁剪/扩图", title: "裁剪/扩图", op: "crop", source: "L68257", when: (c) => c.mediaKind === "image" },
    { id: "settings", label: "设置", title: "图片设置", icon: "SETTINGS", source: "L68277", when: (c) => c.mediaKind === "image" },
    { id: "panorama", label: "360° 全景", title: "360° 全景预览", icon: "PANORAMA", source: "L68323", when: (c) => c.mediaKind === "image" },
    { id: "arrange", label: "整理", title: "一键整理分组内容", icon: "ARRANGE", source: "L68460", when: (c) => c.node.kind === "group" },
    /*
     * ★ 2026-11-21 新增两项（用户要求，等价移植小云雀 selectionToolbar）：
     *   · 折叠/展开 —— 小云雀 data-action="group-collapse" / "group-expand"（模块 739517）
     *   · 背景色   —— 小云雀 data-action="group-background-color"，色板与便签共用
     *
     * label 为什么是函数：折叠/展开是**同一个按钮的两种状态**
     *   （小云雀也是 `isCollapsed ? 展开 : 折叠`，见模块 739517 的 d() 函数），
     *   写死成"折叠"会让已折叠的组显示"折叠"，用户点了以为是再折一次。
     */
    {
        id: "collapse",
        label: "折叠",
        title: "折叠或展开分组",
        icon: "EXPAND",
        source: "小云雀 selectionToolbar group-collapse/expand",
        when: (c) => c.node.kind === "group",
        /* 动态文案走既有 labelOf 机制（与全屏按钮同一套），不改表结构 */
        labelOf: (c) => (isGroupCollapsed(c.node) ? "展开" : "折叠"),
    },
    { id: "group-bg", label: "背景色", title: "分组背景色", icon: "SETTINGS", source: "小云雀 selectionToolbar group-background-color", when: (c) => c.node.kind === "group" },
    { id: "prompt-lib", label: "加入提示词库", title: "加入提示词库", icon: "PROMPT_LIB", source: "L68502", when: (c) => c.node.kind === "prompt" },
    // —— 以下为源码存在、我们能力未实现的行（谓词恒 false，保留在表中，不漏） ——
    { id: "export-director", label: "导出项目", title: "导出导演台项目", icon: "EXPAND", source: "L68213", unsupported: true, when: () => false },
    { id: "video-trim", label: "视频裁剪", title: "选取视频片段，生成独立视频并保留原文件", icon: "SETTINGS", source: "L68334", unsupported: true, when: () => false },
    { id: "video-clip", label: "视频裁剪", title: "视频裁剪", icon: "SETTINGS", source: "L68347", unsupported: true, when: () => false },
    { id: "video-mp4", label: "转为 MP4", title: "转为兼容 MP4，生成独立文件并保留原视频", icon: "COPY", source: "L68355", unsupported: true, when: () => false },
    { id: "audio-split", label: "分离音频", title: "分离音频", icon: "COPY", source: "L68370", unsupported: true, when: () => false },
    { id: "audio-crop", label: "裁切音频", title: "裁切音频", icon: "SETTINGS", source: "L68384", unsupported: true, when: () => false },
    { id: "asset-library", label: "加入资产库", title: "加入资产库", icon: "COPY", source: "L68398", unsupported: true, when: () => false },
    { id: "download", label: "下载", title: "下载", icon: "COPY", source: "L68410", unsupported: true, when: () => false },
    // ★ 2026-11-17（S5）移除 group-download「下载分组内所有图片」：
    //   标的有这条（L68430）是因为它的组成员是图片资产；我们的组只收业务节点
    //   （核对表/用料表/轮廓/排版…），没有"下载组内图片"这回事。留一个 unsupported 项 = 空头承诺。
    { id: "merge-grid", label: "合并宫格", title: "合并多宫格", icon: "GRID", source: "L68446", unsupported: true, when: () => false },
    /*
     * ★ 2026-11-21 新增：解组（小云雀 ungroup）。
     *   与「删除」的区别：解组只拆容器、成员留在画布；删除会把组卡和成员一起清掉。
     */
    {
        id: "ungroup",
        label: "解组",
        title: "解散分组（成员保留）",
        source: "小云雀 selectionToolbar ungroup",
        when: (c) => c.node.kind === "group",
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none"><path d="M1.667 0c.46 0 .833.373.833.833v.001H10V.833c0-.46.373-.833.833-.833h.834c.46 0 .833.373.833.833v.834a.834.834 0 0 1-.748.829l-.085.004V5h2.5c0-.46.373-.833.833-.833h.833c.46 0 .834.373.834.833v.833a.834.834 0 0 1-.748.829l-.086.005v7.5l.086.004c.42.043.748.397.748.829v.833a.834.834 0 0 1-.834.834H15a.834.834 0 0 1-.829-.748l-.004-.086h-7.5l-.005.086a.834.834 0 0 1-.829.748H5a.834.834 0 0 1-.833-.834V15c0-.432.328-.786.748-.829L5 14.167v-2.5H2.5l-.004.085a.834.834 0 0 1-.829.748H.833A.834.834 0 0 1 0 11.667v-.834C0 10.373.373 10 .833 10h.001V2.5H.833A.834.834 0 0 1 0 1.667V.833C0 .373.373 0 .833 0h.834Zm10 10 .085.004c.42.043.748.398.748.829v.834a.834.834 0 0 1-.833.833h-.834a.834.834 0 0 1-.829-.748L10 11.667H6.666v2.499h7.5v-7.5h-2.499V10ZM2.5 10H10V2.5H2.5V10Z" fill="currentColor"/></svg>',
    },
    { id: "delete", label: "删除", title: "删除卡片", icon: "DELETE", cls: "danger", source: "L68517", when: () => true },
];

/** 便签颜色（源码 eb，L54163） */
export const STICKY_COLORS = [
    { id: "yellow", label: "黄色", background: "#fff1a8", foreground: "#4b4018" },
    { id: "rose", label: "粉色", background: "#ffd1dc", foreground: "#5c2634" },
    { id: "orange", label: "橙色", background: "#ffd8b5", foreground: "#5a3420" },
    { id: "green", label: "绿色", background: "#cceecb", foreground: "#244a2b" },
    { id: "blue", label: "蓝色", background: "#cde7ff", foreground: "#24445f" },
    { id: "purple", label: "紫色", background: "#dfd4ff", foreground: "#3f315f" },
] as const;

/**
 * 是否显示快捷菜单 —— 源码条件：`L8.value?.id === l.id && t9(l) && (je || Ky(l) || gr(l))`
 *   L8 = 选中集合只有 1 张时的那张卡（L45352）→ **必须是"这张卡"且是唯一选中**
 *   t9 = kind !== "junction" && !Gi(t)（L54160）
 */
export function showsQuickMenu(
    isThisCardSelected: boolean,
    selectionCount: number,
    node: Pick<NodeModel, "kind" | "nodeType">,
): boolean {
    return isThisCardSelected && selectionCount === 1 && node.kind !== "junction" && node.nodeType !== "builtin.color-restore";
}


export function CardQuickMenu({
    node,
    settingsOpen,
    onToggleSettings,
    hasImageMedia,
    onDelete,
    onExpand,
    onReParse,
    onToggleCollapse,
    onPickGroupBackground,
    onArrangeByLayout,
    onUngroup,
    onPickStickyColor,
    canEdit = true,
}: {
    node: NodeModel;
    settingsOpen: boolean;
    onToggleSettings: () => void;
    hasImageMedia: boolean;
    onDelete?: () => void;
    /** 全屏/打开（表格卡） */
    onExpand?: () => void;
    /** 「重新解析」（DXF 卡）：用原文件重跑解析，行数据与几何一起刷新 */
    onReParse?: () => void;
    /** ★ 2026-11-17（S5）：一键整理分组内容（标的 L68460）。之前这个按钮**没有 handler**，点了什么都不发生。 */
    onArrange?: () => void;
    /** ★ 2026-11-21 折叠/展开分组（小云雀 group-collapse/expand）*/
    onToggleCollapse?: () => void;
    /** ★ 2026-11-21 打开分组背景色选择（小云雀 group-background-color）*/
    onPickGroupBackground?: (color: string) => void;
    /** ★ 2026-11-21 「整理」下拉：按选定布局排列（小云雀 arrangeNodes 的 5 种策略）*/
    onArrangeByLayout?: (layout: ArrangeLayout) => void;
    /** ★ 2026-11-21 解组（小云雀 ungroup）：散开容器、成员保留 */
    onUngroup?: () => void;
    /** 选便签颜色（标的 o9 L54211）；走回调，与本组件其它动作同一模式 */
    onPickStickyColor?: (colorId: string) => void;
    /** 文档是否可写（标的 je.value）；只读时色块不响应 */
    canEdit?: boolean;
}) {
    const extra = node.kind === "prompt" || node.kind === "table" ? 28 : 0;
    const style = {
        top: `calc(-38px - var(--canvas-menu-ui-offset, 8px) - ${extra}px)`,
        transform: "translateX(-50%) scale(var(--canvas-menu-ui-scale, 1))",
    } as const;

    /**
     * 判据：媒体类型（源码 Po(l)?.kind）。空上传卡 mediaKind=null → 只有删除。
     *
     * ★ 2026-11-08 用户裁定：**产品主图 / 模板图片只保留「删除」**。
     *   它们虽然也是图片，但语义是"业务输入"（图纸/产品照），不是标的原生图片资产：
     *   一键分层 / 画笔 / 裁剪扩图 / 360°全景 / 图片设置 这些编辑能力对它们没有意义
     *   （图是从评审报告或用户上传来的原件，改了就与原件不符，识别/核对会失真）。
     *   所以这里按 **节点类型** 判：业务图片卡不进 mediaKind="image" 分支 → 只留删除。
     */
    const isBusinessImage =
        node.nodeType === "infinite-canvas.product-image" || node.nodeType === "infinite-canvas.template-image";
    const mediaKind = hasImageMedia && !isBusinessImage ? "image" : null;
    const ctx: MenuCtx = { node, mediaKind, settingsOpen };

    /*
     * ★ 2026-11-21 两个下拉/弹窗的状态（用户纠正：背景色要弹窗、整理要下拉）。
     *
     * 上一版背景色是**平铺**一排色块 —— 用户否掉：「做成小云雀一样交互弹窗，现状是平铺」。
     * 上一版整理是直接执行 —— 用户否掉：「排列直接用现状整理按钮下拉不同模式」。
     *
     * 同一时间只开一个（等价小云雀 menu coordinator）。
     */
    const [openMenu, setOpenMenu] = useState<"arrange" | "background" | null>(null);
    /* 组切换 / 折叠状态变化 → 关菜单（等价小云雀 useEffect(()=>close(),[key])）*/
    const menuKey = `${node.id}:${groupDisplayOf(node).background ?? "default"}:${isGroupCollapsed(node) ? 1 : 0}`;
    const lastKeyRef = useRef(menuKey);
    if (lastKeyRef.current !== menuKey) {
        lastKeyRef.current = menuKey;
        if (openMenu) setOpenMenu(null);
    }

    const renderBtn = (rule: (typeof QUICK_MENU_RULES)[number]) => {
        if (rule.unsupported) return null;
        if (!rule.when(ctx)) return null;
        const op = rule.op ? IMAGE_OPS.find((o) => o.id === rule.op) : undefined;
        const svg = op ? op.icon : rule.svg ? rule.svg : rule.icon ? QUICK_MENU_ICONS[rule.icon] : "";
        return (
            <button
                key={rule.id}
                type="button"
                className={[rule.cls ?? "", rule.id === "settings" && settingsOpen ? "on" : ""].filter(Boolean).join(" ")}
                title={rule.titleOf ? rule.titleOf(ctx) : rule.title}
                aria-label={rule.titleOf ? rule.titleOf(ctx) : rule.title}
                onClick={() => {
                    if (rule.id === "expand") onExpand?.();
                    if (rule.id === "settings") onToggleSettings();
                    if (rule.id === "delete") onDelete?.();
                    if (rule.id === "reparse-dxf") onReParse?.();
                    /* ★ 2026-11-21 用户纠正：整理改成**下拉**（不是直接执行）*/
                    if (rule.id === "arrange") setOpenMenu((cur) => (cur === "arrange" ? null : "arrange"));
                    if (rule.id === "collapse") onToggleCollapse?.();
                    if (rule.id === "ungroup") onUngroup?.();
                    /* ★ 2026-11-21 用户纠正：背景色改成**弹窗**（不是平铺色块）*/
                    if (rule.id === "group-bg") setOpenMenu((cur) => (cur === "background" ? null : "background"));
                }}
                data-v-11564ed9=""
            >
                {svg ? <span dangerouslySetInnerHTML={{ __html: svg }} data-v-11564ed9="" /> : null}
                <b data-v-11564ed9="">{rule.labelOf ? rule.labelOf(ctx) : rule.label}</b>
            </button>
        );
    };

    // 便签色块（源码 eb，L54163；只对 sticky）
    const stickyRow =
        node.kind === "sticky" ? (
            <>
                <div className="sticky-color-options" aria-label="便签颜色" data-v-11564ed9="">
                    {STICKY_COLORS.map((c) => {
                        const current = String((node.params as Record<string, unknown> | undefined)?.stickyColor ?? "yellow");
                        return (
                            <button
                                key={c.id}
                                type="button"
                                /* 标的 CSS 用 .active 表示当前色，原来没加类 → 看不出选中哪个 */
                                className={`sticky-color-option${current === c.id ? " active" : ""}`}
                                title={c.label}
                                aria-label={`${c.label}便签`}
                                /* 标的 `aria-pressed` 反映当前选中色（原来恒 false，看不出选的是哪个）*/
                                aria-pressed={current === c.id}
                                /*
                                 * ★ 2026-11-17 补 onClick —— 原来这个按钮**没有 onClick**，
                                 *   点了完全没反应（用户实测"点上面颜色没有反应"）。
                                 *
                                 * 标的 `o9`（L54211-54213）：
                                 *   if (!(!je.value || t.kind !== "sticky" || t.params.stickyColor === e)) {
                                 *       t.params.stickyColor = e;
                                 *       ...
                                 *   }
                                 * 判据：文档可写 + 是便签 + 颜色确实变了 → 写回 params.stickyColor。
                                 */
                                onClick={(ev) => {
                                    ev.stopPropagation();
                                    if (!canEdit) return; // 只读文档不可改（标的 je.value）
                                    if (current === c.id) return; // 颜色没变，不写（标的同款判据）
                                    onPickStickyColor?.(c.id);
                                }}
                                data-v-11564ed9=""
                            >
                                <span style={{ background: c.background }} data-v-11564ed9="" />
                            </button>
                        );
                    })}
                </div>
                <i data-v-11564ed9="" />
            </>
        ) : null;

    /**
    /**
     * ★ 2026-11-21 分组背景色色板（等价小云雀 selectionToolbarGroupBackgroundMenu）。
     *
     * 用户决策：「用小云雀的」+「背景色需要弹窗」。
     *   · 8 项色板（GROUP_BACKGROUND_PALETTE），与便签的 6 个浅色纸色**不是一套**
     *   · default 项没有 color → 传空字符串 = 清除
     *   · 选中项显示对勾（与小云雀一致）
     *
     * ⚠ 过渡实现：第 5 步会迁到浮出工具条的弹窗。现在先保证色板对、语义对、写入对。
     */

    return (
        <div className="card-quick-menu" style={style} onPointerDown={(e) => e.stopPropagation()} data-v-11564ed9="">
            {QUICK_MENU_RULES.filter((r) => !["arrange", "ungroup", "prompt-lib", "delete"].includes(r.id)).map(renderBtn)}
            {settingsOpen ? (
                <div className="card-quick-settings" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} data-v-11564ed9="">
                    {IMAGE_OPS.filter((op) => !["layer-split", "brush", "crop"].includes(op.id)).map((op) => (
                        <button key={op.id} type="button" title={op.label} aria-label={op.label} data-v-11564ed9="">
                            <span dangerouslySetInnerHTML={{ __html: op.icon }} data-v-11564ed9="" />
                            <b data-v-11564ed9="">{op.label}</b>
                        </button>
                    ))}
                </div>
            ) : null}
            {renderBtn(QUICK_MENU_RULES.find((r) => r.id === "arrange")!)}
            {stickyRow}
            {/* ★ 2026-11-21 解组：排在「整理」之后（与用户给的按钮顺序一致）*/}
            {renderBtn(QUICK_MENU_RULES.find((r) => r.id === "ungroup")!)}

            {/* ══════════ 整理下拉（5 种布局，等价小云雀 layout-menu）══════════ */}
            {openMenu === "arrange" ? (
                <div className="card-quick-submenu" role="menu" aria-label="整理方式" data-v-11564ed9="">
                    {ARRANGE_LAYOUTS.map((layout) => (
                        <button
                            key={layout}
                            type="button"
                            role="menuitem"
                            data-arrange-action={layout}
                            onClick={() => {
                                if (!canEdit) return;
                                onArrangeByLayout?.(layout);
                                setOpenMenu(null);
                            }}
                            data-v-11564ed9=""
                        >
                            <b data-v-11564ed9="">{ARRANGE_LABEL[layout]}</b>
                        </button>
                    ))}
                </div>
            ) : null}

            {/* ══════════ 背景色弹窗（8 色 + 打勾，等价小云雀 eF/e$）══════════ */}
            {openMenu === "background" ? (
                <div
                    className="card-quick-submenu card-quick-submenu-row"
                    role="menu"
                    aria-label="背景色"
                    data-v-11564ed9=""
                >
                    {GROUP_BACKGROUND_PALETTE.map((c) => {
                        const opt = groupDisplayOf(node).background;
                        /* 存的是色值 → 按色值比对；default 没有 color → 无背景时选中 */
                        const active = "color" in c ? opt === c.color : !opt;
                        return (
                            <button
                                key={c.id}
                                type="button"
                                role="menuitem"
                                className="group-bg-option"
                                data-option-id={c.id}
                                data-selected={active ? "true" : undefined}
                                title={c.label}
                                aria-label={c.label}
                                aria-pressed={active}
                                onClick={() => {
                                    if (!canEdit) return;
                                    /* 写色值；default 无 color → 空串 = 清除 */
                                    onPickGroupBackground?.("color" in c ? c.color : "");
                                    setOpenMenu(null);
                                }}
                                data-v-11564ed9=""
                            >
                                <span style={{ background: c.swatchColor }} data-v-11564ed9="" />
                                {active ? (
                                    <i className="group-bg-check" aria-hidden="true" data-v-11564ed9="">
                                        ✓
                                    </i>
                                ) : null}
                            </button>
                        );
                    })}
                </div>
            ) : null}
            {renderBtn(QUICK_MENU_RULES.find((r) => r.id === "prompt-lib")!)}
            {renderBtn(QUICK_MENU_RULES.find((r) => r.id === "delete")!)}
        </div>
    );
}
