/**
 * 卡片容器 —— `article.node`。
 *
 * 【证据】活体 outerHTML（llm 卡）：
 *   <article data-v-11564ed9 data-card-id="…" class="node media-thumbnail-only kind-llm"
 *            style="left:467px; top:1401px; width:360px; height:375px; --node-visual-h:375px;"
>
 *     <button class="node-port port-in"  data-card-id="…" title="输入连接"><span class="node-port-plus"></span></button>
 *     <button class="node-port port-out ready" data-card-id="…" title="拖拽连接到其他节点">…</button>
 *     <div class="llm-node" data-llm-node-id="…"> …正文… </div>
 *   </article>
 *
 * 【端口一律照抄，不推断】
 *   实测 image 卡入端口是 `node-port port-in`（带 data-input-port="images"），
 *   table 的通道端口才是 `node-port port-in table-channel-port`；
 *   早先按「有 inputPortId 就当通道端口」推断，导致 image 卡类名/圆点/颜色全错。
 *   现在 class、内层 span class、title、data-input-port、是否有 data-card-id、内联 top
 *   全部来自快照原文。
 *
 * 【端口位置因 kind 而异】
 *   声明了 handlesPorts 的正文（asset）自己把端口夹在 meta 与 node-visual 之间；其余容器渲染在正文前。
 */
import { useRef, type CSSProperties, type ReactNode } from "react";
import { V } from "@/shared/scopes";
import type { NodeModel } from "./nodeModel";
import type { ArrangeLayout } from "../business/groupArrange";
import { getNodeBody, bodyHandlesPorts } from "./bodyRegistry";
import { ErrorBoundary } from "../view/ErrorBoundary";
import { RESIZE_CORNERS, resizeHandleClass } from "../resize";
import { visualHeightOf } from "./visualHeight";
import { CardQuickMenu, showsQuickMenu } from "./CardQuickMenu";
import { NewBadge, generationUnread } from "./NewBadge";
import { buildCardPorts } from "./portsForCard";
import { MidjourneyNode, showsMidjourneyBody } from "./MidjourneyNode";
import { isMidjourney } from "../connectionGeometry";
import { inputChannelsOf } from "./table/tableModel";
import { NodeLod, lodImageOf, lodLabelOf, lodTintOf } from "./NodeLod";
import { allowsResize, lodPlaceholderFor } from "./kindRegistry";
import type { CanvasNodeLabel } from "../business/nodeLabels";
import { NodeLabelFrame } from "./NodeLabelFrame";
import { NodeLabelAction } from "./NodeLabelAction";

export function NodeCard({
    node,
    selected = false,
    showResize = false,
    measuredH = null,
    selectionCount = 0,
    settingsOpen = false,
    onToggleSettings,
    onDelete,
    onExpand,
    onReParse,
    onArrange,
    onToggleCollapse,
    onPickGroupBackground,
    onArrangeByLayout,
    onUngroup,
    onPickStickyColor,
    onOpenCard,
    onCardPointerDown,
    onCardContextMenu,
    onPortPointerDown,
    editable = true,
    linkTargetPort = null,
    linkTargetCard = false,
    onPointerDownCapture,
    lod = false,
    lodPlaceholderHtml = "",
    dropTarget = false,
    captureMenuOpen = false,
    assetMenuOpen = false,
    labels,
    labelAction = false,
    labelPanelOpen = false,
    onToggleLabelPanel,
    labelPanel,
}: {
    node: NodeModel;
    selected?: boolean;
    /** 是否显示缩放手柄（源码：单选 且 kind !== "junction"） */
    showResize?: boolean;
    /** llm 卡的实测高度（源码 Ro[id]）；其它 kind 不用 */
    measuredH?: number | null;
    /** 量到新高度后上报（由 EditorStage 统一持有，避免两份真相） */
    /** 当前选中数量（快捷菜单只在单选时出现，源码 L8 条件） */
    selectionCount?: number;
    /** 图片设置面板是否展开（源码 Xc === id） */
    settingsOpen?: boolean;
    onToggleSettings?: () => void;
    /** 删除本卡（源码 K9，快捷菜单 danger 按钮） */
    onDelete?: () => void;
    /** 全屏/打开（表格卡用） */
    onExpand?: () => void;
    /** 「重新解析」（DXF 卡） */
    onReParse?: () => void;
    /** 一键整理分组内容（转给 CardQuickMenu；实现只在 EditorStage.runOrganize 一处）*/
    onArrange?: () => void;
    /** ★ 2026-11-21 折叠/展开分组 */
    onToggleCollapse?: () => void;
    /** ★ 2026-11-21 分组背景色（colorId）*/
    onPickGroupBackground?: (color: string) => void;
    /** ★ 2026-11-21 「整理」下拉：按选定布局排列（转发给 CardQuickMenu）*/
    onArrangeByLayout?: (layout: ArrangeLayout) => void;
    /** ★ 2026-11-21 解组 */
    onUngroup?: () => void;
    /** 选便签颜色（转发给 CardQuickMenu，走 EditorStage 的统一写入口） */
    onPickStickyColor?: (colorId: string) => void;
    /** 卡片双击（源码 yf(l)：表格→打开全屏；媒体→查看器） */
    onOpenCard?: () => void;
    /** 源码 Ai L64744 的入口（卡片按下 = 拖卡/选中）：由视图层注入，卡片自身不处理指针 */
    onCardPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
    /** 右键卡片（源码 _T：选中该卡 + 在鼠标处打开创建面板） */
    onCardContextMenu?: (e: React.MouseEvent) => void;
    /**
     * 端口按下（源码 mx L61372 输出口 / Hf L61411 输入口）。
     * 由舞台层实现，卡片只上报（拖线状态与磁吸归交互层单一 owner）。
     */
    onPortPointerDown?: (info: { cardId: string; portId?: string; dir: "in" | "out"; el: HTMLElement }, e: React.PointerEvent) => void;
    /** 源码 je.value（权限，非缩放）：只读时不生成任何端口 */
    editable?: boolean;
    /** 磁吸命中的目标端口（源码 es.value）；通用端口只看 linkTargetCard（源码 ka.value === l.id） */
    linkTargetPort?: string | null;
    /** 该卡是否为磁吸命中的目标卡（源码 ka.value === l.id） */
    linkTargetCard?: boolean;
    /** 捕获阶段指针入口（源码 article onPointerdownCapture: VT(_, l)） */
    onPointerDownCapture?: (e: React.PointerEvent) => void;
    /** LOD 远景分支（源码 t_(l)）：为 true 时只渲染占位，不渲染端口/正文 */
    lod?: boolean;
    /** LOD 占位图标（源码按媒体类型取） */
    lodPlaceholderHtml?: string;
    /** 拖放悬停目标（源码 Cn.value === l.id） */
    dropTarget?: boolean;
    /** 捕获菜单打开（源码 ta.value === l.id） */
    captureMenuOpen?: boolean;
    /** 资产菜单打开（源码 eo.value?.cardId === l.id） */
    assetMenuOpen?: boolean;
    /** 已解析的标签（EditorStage 用 labelsOfNode 算好传入；主标签决定外框颜色） */
    labels?: readonly CanvasNodeLabel[];
    /** 是否显示右上角标签图标（可编辑 且 组卡/业务节点） */
    labelAction?: boolean;
    /** 标签面板是否打开（画布级单例 labelPanelCardId === id） */
    labelPanelOpen?: boolean;
    onToggleLabelPanel?: () => void;
    /** 标签面板（EditorStage 组装；卡片只负责放位置，和图标是兄弟节点） */
    labelPanel?: ReactNode;
}) {
    /** 结构类来自快照；`selected` 等运行时状态在这里叠加 */
    /**
     * 运行时状态类（源码 L68065 卡片 class 列表）：
     *   manual-size: kind==="llm" && params.protocolParams.llmManualSize（我们对应 manual.llm，由 a6 置位）
     */
    const manualSize = node.kind === "llm" && ((node.params as { protocolParams?: Record<string, unknown> } | undefined)?.protocolParams?.llmManualSize === true); // 源码 L68074
    /**
     * 类名 = 快照基础类（去掉 media-*）+ **谓词计算**的媒体类（源码 L68079）：
     *   media-<kind>        = Po(l)?.kind（卡片媒体类型）
     *   media-thumbnail-only = Un(l)?.kind==="image" && !ef(l)（缩略图媒体 + 未展开）
     * 这两个来源不同：llm 有缩略图（Un=image）但没有卡片媒体（Po=null），所以只出 thumbnail-only。
     * ef(l)（展开态）未建模 → expanded=false 显式近似。
     */
    const cardMediaKind = node.result?.kind ?? (node.classes.includes("media-image") ? "image" : null);
    const thumbnailKind = node.classes.includes("media-thumbnail-only") ? "image" : null;
    const expanded = false;
    const cls = [
        ...node.classes.filter((c) => !/^media-/.test(c)),
        cardMediaKind ? `media-${cardMediaKind}` : "",
        thumbnailKind === "image" && !expanded ? "media-thumbnail-only" : "",
        selected ? "selected" : "",
        dropTarget ? "drop-target" : "",
        captureMenuOpen ? "capture-menu-open" : "",
        assetMenuOpen ? "asset-menu-open" : "",
        manualSize ? "manual-size" : "",
        // 生成中/有未读且非媒体（源码 L68079 谓词）
        // 生成态判据（源码 L68079）：有 run 且 running，且非媒体卡
        !cardMediaKind && node.run?.status === "running" ? "generation-pending" : "",
        node.classes.includes("plugin-node-active") ? "plugin-node-active" : "",
        node.classes.includes("plugin-node-missing") ? "plugin-node-missing" : "",
    ]
        .filter(Boolean)
        .join(" ");

    const articleRef = useRef<HTMLElement | null>(null);

    // ⚠ 此处原来还有一份「用 ResizeObserver + scrollHeight 量 .llm-node」的测量 effect。
    //   本轮已删除：源码 i_(L46444) 的等价实现放在 LlmNode 正文内部（同一元素的**唯一 owner**，
    //   量的是 offsetHeight）。两处同时测同一个元素 → 两个不同口径的值反复 setState
    //   → 实测出现 4 次 "Maximum update depth exceeded"。保留正文那份（与源码位置一致）。

    /** 视觉高度 = rn(t)：llm 测量高、image 媒体比例、junction 42、color-restore ≥360 */
    const visualH = visualHeightOf(node, measuredH);


    // 五项内联样式 = 源码 d7（L59871）原文：
    //   const e = rn(t);
    //   return { left: t.x, top: t.y, width: t.w, height: e, "--node-visual-h": e }
    // ⚠ height 与 --node-visual-h **同源 rn(t)**，不是 t.h。
    //   多数卡 rn === t.h（真实文档 26 张里 24 张如此），但 MJ 卡不同：
    //   文档 750a2583/20d04939 的 t.h=534，而 rn 按分支 6 返回 470（无 mjTaskId）。
    const style = {
        left: `${node.x}px`,
        top: `${node.y}px`,
        width: `${node.w}px`,
        height: `${visualH}px`,
        "--node-visual-h": `${visualH}px`,
    } as CSSProperties;

    /**
     * 端口：按源码分支规则生成（portsForCard，L68500–68800 整块读出的 7 分支）。
     * 快照 node.ports 只作旁证，不再是渲染依据（机制二：快照不是真相）。
     * 读取口径全部来自既有单点：inputChannelsOf（Kn）、cardOutput（to）。
     */
    const portVariants = buildCardPorts(node, {
        editable,
        channelsOf: inputChannelsOf,
        linkTargetCard,
        linkTargetPort,
        visualH,
    });
    /**
     * 端口渲染：数据来自 portsForCard（源码分支规则），不再来自快照。
     * 每个端口的 class / title / data-* / style 都是生成结果。
     */
    const portsNode: ReactNode = portVariants.map((p: any) => (
        <button
            key={p.key}
            type="button"
            className={[...p.cls, ...Object.entries(p.flags).filter(([, v]) => v).map(([k]) => k)].join(" ")}
            title={p.title}
            style={p.style}
            {...p.data}
            onPointerDown={(e) => {
                onPortPointerDown?.(
                    { cardId: node.id, ...(p.action?.portId ? { portId: p.action.portId } : {}), dir: p.dir, el: e.currentTarget as HTMLElement },
                    e,
                );
            }}
            {...V}
        >
            <span
                className={p.innerClass ?? "node-port-plus"}
                aria-hidden="true"
                {...V}
            >
                {p.innerText || ""}
            </span>
            {p.label ? <b {...V}>{p.label}</b> : null}
        </button>
    ));
    /**
     * 结构（源码 L68063–71779 整块读完后的权威顺序）：
     *   article
     *     1. TE(l) ? span.generated-new-badge"NEW"
     *     2. t_(l) ? div.canvas-node-overview-lod            ← 与下面整棵 Fragment 互斥
     *        else Fragment:
     *          2.1  asset-card-meta 三分支（由 kind 正文组件负责其内部，见备注）
     *          2.2  div.card-quick-menu
     *          2.3–2.9 端口 7 分支（portsForCard 生成，顺序即源码顺序）
     *          2.10 kind 正文容器（bodyRegistry：llm/table/image/prompt/sticky/node-visual…）
     *          2.11 node-resize 四角（o6 = ["nw","ne","sw","se"]，L46746）
     *          2.12 div.composer-backdrop（So.value === l.id）
     *          2.13 div.midjourney-card-body
     */
    return (
        <article
            ref={articleRef as never}
            className={cls}
            data-card-id={node.id}
            style={style}
            // 源码 L68089–68099：捕获阶段入口 + 按下清待删态 + 双击 + 右键
            onPointerDownCapture={onPointerDownCapture}
            onPointerDown={(e) => {
                // 源码 L68105：article 上 `onPointerdown: (_) => Ai(_, l)` —— 拖卡入口就在这里。
                // Ai L64748 第一句是 stopPropagation，所以卡片按下不会冒泡到 stage；
                // 复刻版把 Ai 的等价逻辑放在 useViewportInteraction（stage capture 之外的唯一 owner），
                // 这里只把事件交给上层，不再由卡片自己吞掉。
                onCardPointerDown?.(e);
            }}
            onDoubleClick={(e) => {
                e.stopPropagation();
                onOpenCard?.();
            }}
            onContextMenu={(e) => {
                if (!onCardContextMenu) return;
                e.preventDefault();
                e.stopPropagation();
                onCardContextMenu(e);
            }}
            {...V}
        >
            <NewBadge shown={generationUnread(node as never)} />
            {/* 标签外框在 LOD 分支之外：远景也显示 */}
            <NodeLabelFrame labels={labels} />
            {!lod && labelAction ? (
                <>
                    <NodeLabelAction open={labelPanelOpen} onToggle={onToggleLabelPanel ?? (() => {})} />
                    {labelPanelOpen ? labelPanel : null}
                </>
            ) : null}
            {lod ? (
                // 源码 t_(l)：LOD 态只渲染占位，端口与正文整棵不渲染（互斥）
                <NodeLod shown placeholderHtml={lodPlaceholderHtml || lodPlaceholderFor(node)} imageUrl={lodImageOf(node)} label={lodLabelOf(node)} tint={lodTintOf(node)} {...V} />
            ) : (
                <>
                    {showsQuickMenu(selected, selectionCount, node) ? (
                        <CardQuickMenu
                            node={node}
                            settingsOpen={settingsOpen}
                            onToggleSettings={onToggleSettings ?? (() => {})}
                            hasImageMedia={/media-image/.test(cls)}
                            onDelete={onDelete}
                            onExpand={onExpand}
                            onReParse={onReParse}
                    onArrange={onArrange}
                onToggleCollapse={onToggleCollapse}
                onPickGroupBackground={onPickGroupBackground}
                onArrangeByLayout={onArrangeByLayout}
                onUngroup={onUngroup}
                            onPickStickyColor={onPickStickyColor}
                            {...V}
                        />
                    ) : null}
                    {portsNode}
                    {(() => {
                        // 源码正文链最后一项（L70587）：`isMidjourney(l) ? g("", true) : div.node-visual`
                        // → MJ 卡**不走 kind 正文**，它的正文是 Fragment 第 13 项（下面单独渲染）
                        if (isMidjourney(node as never)) return null;
                        const Body = getNodeBody(node.kind, node.nodeType);
                        if (!Body) return null;
                        // 声明 handlesPorts 的正文自己摆放端口（源码 asset 卡 meta 与 node-visual 之间）
                        const owns = bodyHandlesPorts(node.kind);
                        /**
                         * ★卡片正文包一层错误边界（2026-11-14）。
                         *   原来全项目没有任何 ErrorBoundary → 一张卡渲染抛错 = 整页白屏，
                         *   线索全断（这次查 LayoutStage 的 hooks 错就因此绕了好几轮）。
                         *   接在这里而不是每张卡各包一遍：所有业务卡正文都从这一处渲染，
                         *   一个 owner。
                         */
                        return (
                            <ErrorBoundary label={`${node.title ?? node.nodeType ?? "卡片"} 正文`}>
                                <Body node={node} ports={owns ? portsNode : undefined} />
                            </ErrorBoundary>
                        );
                    })()}
                    {showResize && allowsResize(node) ? (
                        // 源码 o6 = ["nw","ne","sw","se"]（L46746）；条件 L71484
                        RESIZE_CORNERS.map((corner) => (
                            <div
                                key={corner}
                                className={resizeHandleClass(node.kind, corner)}
                                title="拖拽调整卡片大小"
                                {...V}
                            />
                        ))
                    ) : null}
                    {/* 源码 L71527（Fragment 第 13 项，key 27，在手柄之后）：
                        je && isMidjourney(l) && ir(l) → div.midjourney-card-body */}
                    {showsMidjourneyBody(node, editable) ? <MidjourneyNode node={node} /> : null}
                </>
            )}
        </article>
    );
}
