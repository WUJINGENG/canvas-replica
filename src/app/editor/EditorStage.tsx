/**
 * 画布舞台 —— `.editor > div.stage`。
 *
 * 【结构证据】
 *   活体：`.stage.tool-select(1689.5×926)` 内依次为
 *     `.camera-viewport > .camera-layer > (canvas.connection-canvas,
 *                                          canvas.connection-canvas.connection-overlay-canvas,
 *                                          .viewport-layer > .world > svg.conn-layer)`
 *     `nav.canvas-tools` / `.minimap-cluster` / `.stage-hint`
 *   反编译 L67832-67866：class 数组 = ["stage", [{drag-over, space-pan, card-dragging,
 *     composer-expanded, agent-node-picking, canvas-far-overview}, `tool-${ss.value}`]]
 *     style = Rt(g_)，g_ 在 L47062：`--canvas-grid-step: round(16*dpr)/dpr px`
 *   反编译 L67873-67900：两块 canvas 与 conn-layer 的位置关系
 *
 * 【尺寸证据】canvas 的 CSS 尺寸 / 偏移 / 后备缓冲全部由 canvasSize.ts 的
 *   `canvasBox()` 按标的公式算出（margin = V8()，见该文件头注释）。
 *   实测：stage 1689.5×926 → canvas 2366×1602 @-338,-338，与公式一致。
 *
 * 【交互】滚轮缩放 + 中键/手型平移 + 框选已接入（useViewportInteraction，唯一入口）；
 *   拖卡 / 连线拖动 / 磁吸仍待做。
 */
import { useCallback, useMemo, useRef, useState, useEffect, useLayoutEffect, memo, useSyncExternalStore } from "react";
import { CanvasTools } from "./CanvasTools";
import { useOverlayState } from "./state/useOverlayState";
import { useCanvasToolState } from "./state/useCanvasToolState";
import type { CanvasDocState } from "./state/useCanvasDoc";
import { CanvasHistory, type HistorySnapshot } from "./state/canvasHistory";
import { useStageEnvironment } from "./state/useStageEnvironment";
import { isEditable, EDITABLE_SCALE_THRESHOLD } from "./state/editability";
import { deriveMultiBounds, derivePositions, deriveSelectedItems } from "./state/derive";
import { V, cssVars } from "@/shared/scopes";
import { canvasBox, canvasMargin } from "./canvasSize";
import { useConnectionPainter } from "./useConnectionPainter";
import { useConnectionDrag } from "./useConnectionDrag";
import type { GeoCard } from "./connectionGeometry";
import { deriveTableInputs } from "./deriveTableInputs";
import { tableConfigOf, inputChannelsOf } from "./nodes/table/tableModel";
import { isImageCompare, isMosaic, isColorRestore, isGenerator, Un } from "./connectionGeometry";
import { toGeoCard, toSnapCard, toMinimapNode } from "./cardProjections";
/* ★ 2026-12-09 端口基数判据要读"当前定义"（不是节点快照）—— 见 addConnection 的 isSingleInput */
import { definitionOfNode } from "./nodeDefinition";
import { worldUiVars } from "./fixedUi";
import { NodeCard } from "./nodes/NodeCard";
import { CardCullingStore, CONN_CULL_MIN, MARGIN_PX, countNearby, nextOverview, visibleWorldRect, type CullItem } from "./culling/cardCulling";
import { inflateRect } from "./culling/spatialIndex";
import { CulledCards } from "./culling/CulledCards";
import { SelectionMenu } from "./SelectionMenu";
import { arrangePositions, arrangeSimple, layeringOf, GAP_F_DC_HORIZONTAL, GAP_F_DC_VERTICAL, type ArrangeLayout } from "./business/groupArrange";
import { downstreamOptionsOf } from "./business/downstreamOptions";
import { recomputeNode } from "./business/flow/engine";
import { makeConnection } from "./business/relations";
import {
    applyLabelCommand,
    isLabelableNode,
    labelsOfNode,
    type CanvasNodeLabel,
    type CanvasNodeLabelCatalog,
    type LabelCommand,
} from "./business/nodeLabels";
import { NodeLabelPanel } from "./nodes/NodeLabelPanel";

/**
 * 记忆化的卡片。
 *
 * 比较器：**除函数外的 props 全等就跳过渲染**（函数是内联闭包，每次渲染都新，比较无意义）。
 * 效果：拖动提交时只重渲染"坐标真正变化"的那一张卡，而不是全部卡片。
 * 依据：长帧归因里松手一帧 276ms 全花在"所有卡片重渲染"上。
 */
/** 没有标签的卡共用的空数组（引用稳定，配合 MemoNodeCard 的浅比较） */
const NO_LABELS: readonly CanvasNodeLabel[] = [];

const MemoNodeCard = memo(NodeCard, (prev: Record<string, unknown>, next: Record<string, unknown>) => {
    for (const k of Object.keys(next)) {
        if (typeof prev[k] === "function" || typeof next[k] === "function") continue;
        if (prev[k] !== next[k]) return false;
    }
    return true;
}) as unknown as typeof NodeCard;
import { BodyDocProvider } from "./nodes/BodyContext";
import { TableFullscreenPanel } from "./view/TableFullscreenPanel";
/* 历史入口的面板：列用户的历史画布（用户 2026-11-12 定稿，样式照标的 history-panel）*/
import { CanvasHistoryPanel } from "./view/CanvasHistoryPanel";
import { reparseDxfNode } from "./business/dxf/reparse";
import { migrateAllBusiness } from "./business/migrate";
import { BUSINESS_ROLE_LABEL, type BusinessRole } from "./business/types";
import { pickLinkPorts, upstreamTypeOf, upstreamPortsOf, downstreamPortsOf } from "./business/connectionSnap";
import type { StageAgentApi } from "./agent/stageApi";

/* ★ 2026-11-20：business/groupLinks.ts（折叠成员出边）已整体删除 —— 容器语义下
 *   打组/入组/出组不碰连线，折叠函数失去存在意义（一对一连线被折叠会丢路由、串数据）。
 *   归属变化的传播走 flow/canvasChange.ts 的 diffGroupMembership（见下方传播 effect）。 */
import { evaluateGroupMembers, groupBoundsOf, groupBoundsChanged, groupHitOf, wouldCycle, canDropIntoGroup, groupGridArrange, connectivityScopeOf, businessNodesOf, isGroupCollapsed, collapsedAncestorOf, isHiddenByCollapse, visibleSelectionOf, groupDisplayOf, groupCollapseGeometry, isSafeGroupBackground, GROUP_PAD, GROUP_HEAD } from "./business/groupRules";
import { canvasAutoLayout } from "./business/canvasAutoLayout";
import { fitViewportOf } from "./business/viewportFit";
/* ★ GB-16 P5 排版编排（排队 / 运行态 / 落库 / 停止放弃 / 刷新后接管）全在服务里 */
import { browserPendingStore, createLayoutService, HTTP_NESTING_TRANSPORT, type CancelMode } from "./business/layout/service";
import { runKeyOf } from "./business/layout/types";
import { MediaViewer, type ViewerItem } from "./view/MediaViewer";
import { Connections } from "./nodes/Connections";
import { type ConnectionModel } from "./nodes/demoConnections";
import { dispatchIntent } from "./interaction/intents";
import { useViewportInteraction } from "./useViewportInteraction";
import { AlignmentGuides } from "./view/AlignmentGuides";
import type { MarqueeRect } from "./marquee";
import { MENU_TOOL, QuickCreatePanel } from "./QuickCreatePanel";
import { kindOfTool, nextFreePosition, previewClassName, previewMetaOf, previewRect } from "./placement";
/* 评审报告：解析链的唯一实现在 business/reviewReport，这里只做"卡片入口"的薄接线（不重写解析）*/
import { applyReviewReport, applyReviewReportToCard, type ReportCanvasUpdate } from "./business/reviewReport";
import { PREVIEW_ICONS } from "./previewIcons";
import { createCardAt, createCardByMenu, createCardOfRegisteredType, isMenuAction } from "./creation";
import { canvasNodeRegistry } from "./canvasNodeRegistry";
import { imageOutputs } from "./connectionGeometry";
import { showsResizeHandles } from "./resize";
import { visualHeightOf } from "./nodes/visualHeight";
import { constraintsOf, frameStyle, scaleSelection, type Bounds, type ResizeItem } from "./multiResize";
import { RESIZE_CORNERS } from "./resize";
import type { NodeModel } from "./nodes/nodeModel";
import { DEMO_NODES } from "./nodes/demoNodes";
import { StageMinimap } from "./StageMinimap";
import { Toast } from "./view/Toast";
import { StageHint } from "./StageHint";
import { loadSkills, useSkillCatalog } from "./skills/skillCatalogStore";
import { resumeActiveRecognition } from "./business/resumeRecognition";
import { runFlowEngine, recomputeAll, recomputeDownstream, downstreamOf } from "./business/flow";
import { diffContent, diffGroupMembership } from "./business/flow/canvasChange";
import { imagesNeedingRecognition } from "./business/flow/queries";
import { businessRoleOfType } from "./business/businessFlow";
import { withBusiness } from "./business/types";
import { nodeHasProduced, runningConnectionIds } from "./business/connectionRun";
import { imageInputOfNode, runBatchRecognition, type CanvasOps } from "./business/recognition";

export type Viewport = { x: number; y: number; scale: number };

export type StageCard = {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
};

/** 画布状态由 EditorShell 提升后传入（Agent 面板与它共用同一份） */
export function EditorStage({
    doc,
    canvasId,
    modelNumber,
    supplier,
    canEdit,
    onSave,
    onReportCanvasUpdated,
    onOpenCanvas,
    onOpenAssetLibrary,
    onAgentApi,
    nodePicking = false,
    onNodesPicked,
}: {
    doc: CanvasDocState;
    /** 画布 id —— 识别任务的归属（连线触发识别时提交给后端） */
    canvasId: string;
    /** 画布级型号（识别任务的文档标签，可空） */
    modelNumber?: string;
    /** 画布级供应商（评审报告解析后写入） */
    supplier?: string;
    /**
     * 画布级 meta。
     * ⚠ 2026-12-09 起**规格字段（productSpec/productSize/category）不再从这里读** ——
     *   已迁到产品主图节点的 business.spec，由变换卡/BOM 卡按连线取（见 productSpecOf.ts）。
     *   这个 prop 暂时保留：EditorShell 仍在传，历史调用与其它画布级元数据还要用它。
     */
    meta?: Record<string, unknown>;
    /** 是否可写（唯一来源：EditorShell 的持久化层，判据 access !== "read"） */
    canEdit: boolean;
    /** 排一次保存（防抖 600ms，由 EditorShell 的持久化层落盘） */
    onSave: () => void;
    /**
     * 评审报告解析成功后的画布级同步（revision / 身份 / 标题）。
     * 唯一持有者是 EditorShell 的持久化层 —— Agent 窗口与卡片入口都汇到它那一份，这里只往下传。
     */
    onReportCanvasUpdated?: (u: ReportCanvasUpdate) => void;
    /**
     * 打开另一张画布（历史面板点卡片时用）。
     * 切画布涉及 id 与持久化层，属外壳职责 —— stage 只上报"用户点了哪个"，不自己换源。
     */
    onOpenCanvas?: (canvasId: string) => void;
    /** 工具条「资产库」按钮（原来是空函数）*/
    onOpenAssetLibrary?: () => void;
    /** ★ 2026-12-16 把画布操作能力交给 Agent 面板（agent/stageApi.ts；设计 v3 R1）*/
    onAgentApi?: (api: StageAgentApi) => void;
    /** ★ Agent「框选画布节点」模式（标的 Ra）：舞台十字光标；下一次点选 / 框选的结果交给 onNodesPicked 后退出 */
    nodePicking?: boolean;
    /** 框选完成（标的 mC L64491）：ids 已去掉"所在组也被选中"的成员；空数组 = 点了空白，只退出 */
    onNodesPicked?: (ids: string[]) => void;
}) {
    const stageRef = useRef<HTMLDivElement | null>(null);
    /** 历史面板（列画布）是否打开 —— 入口就是工具条那个「历史」按钮 */
    const [canvasHistoryOpen, setCanvasHistoryOpen] = useState(false);
    /**
     * 源码把拖卡入口挂在卡片 article 上（L68105 onPointerdown: (_) => Ai(_, l)），
     * 而 Ai 第一句就 stopPropagation（L64748）→ 事件不会再到 stage。
     * 复刻版让 useViewportInteraction 把它的 pointerdown 处理器写进这个 ref，
     * 卡片按下时直接调同一个处理器（同一份逻辑，不复制成第二套）。
     */
    const stagePointerDownRef = useRef<((e: PointerEvent) => void) | null>(null);
    /** 浮层状态（源码 Qn/wo/ji/Xc + 小地图折叠）：结构上独立的一层，不放在本组件里 */
    const {
        createOpen,
        setCreateOpen,
        menuPos,
        setMenuPos,
        menuArrange,
        setMenuArrange,
        pendingLink,
        setPendingLink,
        settingsCardId,
        setSettingsCardId,
        labelPanelCardId,
        setLabelPanelCardId,
        tableFullscreenId,
        openTableFullscreen,
        closeTableFullscreen,
        minimapCollapsed,
        setMinimapCollapsed,
        closeMenu,
        expandedCardId,
        openExpanded,
        closeExpanded,
    } = useOverlayState();
    /** 工具状态（源码 Oa/fd/bl/Ui/aa）：工具/空格/放置点 + changeTool 唯一入口 */
    const {
        tool,
        changeTool,
        lastNavToolRef,
        spaceHeld,
        setSpaceHeld,
        placementPoint,
        setPlacementPoint,
    } = useCanvasToolState();
    /** 画布文档（源码 C.value / Ve / Ro）：卡片、选中、llm 实测高，纯数据层 */
    const { nodes, setNodes, selection, setSelection, measured, setMeasured, removeCards, connections, setConnections, nodeLabels, setNodeLabels } = doc;
    /*
     * ★ 2026-12-14 按 id 取卡的索引（连线 painter / 几何上下文 / 拖线每帧要查很多次）。
     *   口径与原来的 nodes.find 完全一致：重复 id 时取**第一次**出现的那张。
     *   collapsedById 口径与原 collapsedGroupOf 里的 new Map(nodes…) 一致：取**最后一次**出现。
     */
    const nodeIndex = useMemo(() => {
        const m = new Map<string, NodeModel>();
        for (const n of nodes) if (!m.has(n.id)) m.set(n.id, n);
        return m;
    }, [nodes]);
    const collapsedById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
    /* 选中集的集合形态（每张卡的 selected 判定 O(1)）*/
    const selectedSet = useMemo(() => new Set(selection), [selection]);

    /* ── 「粘鼠标」新建模式（用户口径 2026-11-08 选 B：照标的，点菜单项即进入）──
     * pendingCreate：准备建什么 + 从哪条线拉过来的（null = 不在该模式）
     * cursorPoint  ：鼠标在舞台里的局部坐标（只用于画预览；落卡坐标由 onPlacementClick 直接给）
     * 这条路径与工具栏"创建类工具"**共用同一套放置通道**（onPlacementMove 上报 + onPlacementClick 落卡
     * + previewRect/defaultSize/PREVIEW_ICONS 预览），不新造第二套交互。 */
    const [pendingCreate, setPendingCreate] = useState<{ type: string; link: { cardId: string; dir: "input" | "output"; portId?: string } | null } | null>(null);
    const [cursorPoint, setCursorPoint] = useState<{ x: number; y: number } | null>(null);
    /** 手势层的回调是稳定引用，闭包里读不到最新 state，用 ref 镜像当前"要建什么" */
    const pendingCreateRef = useRef<{ type: string; link: { cardId: string; dir: "input" | "output"; portId?: string } | null } | null>(null);
    pendingCreateRef.current = pendingCreate;
    /** 环境层：stage 尺寸 + 视口（唯一真相） */
    const { size, viewport, setViewport } = useStageEnvironment(stageRef);
    /** 拖动中的吸附参考线（世界坐标；null=不显示）。源码 xs（L74252） */
    /*
     * ★ 参考线状态**不再放在这里**（原来放这里导致整棵树重渲染 → 拖动掉到 7fps）。
     *   现在由 AlignmentGuides 自己持有，这里只拿一个命令式句柄。
     */
    const guideHandleRef = useRef<import("./view/AlignmentGuides").GuideHandle | null>(null);
    /** 连线集合来自文档层 doc（源码 C.value.connections）—— 不再在视图层自持一份 */

    /**
     * 撤销 / 重做栈 —— 源码 LA L50329 / EA L50344 / Fy L50263 / TA L50287（上限 50 = 用户 D8，源码 10；拖尾 280ms）。
     * 每次 nodes / connections 变化后自动落一张快照（等价 ke() 里调 TA()）。
     */
    const historyRef = useRef<CanvasHistory | null>(null);
    if (!historyRef.current) historyRef.current = new CanvasHistory();
    /** 选中的连线（源码 na.value） */
    const [selectedConnection, setSelectedConnection] = useState<string | null>(null);
    /* ★ 2026-11-17（S6-3）：拖动中当前压着哪个组框（只为绿色高亮，不改数据）*/
    const [dropTarget, setDropTarget] = useState<string | null>(null);
    /**
     * 已折叠的 Agent 运行 id 列表 —— 源码 Wo（L40344 `const Wo = P([])`）与
     * gi(agentRunId)（L40345：已存在则移除，否则加入）。属 UI 层状态，不进文档。
     */
    const [collapsedRunIds, setCollapsedRunIds] = useState<string[]>([]);
    /**
     * Skill 目录（源码 F.value / Mu() L47652）—— 视图层订阅一次，正文只读。
     * useSkillCatalog() 让目录到达时本组件重渲染，从而把新目录传给正文。
     */
    const skillCatalog = useSkillCatalog();
    useEffect(() => {
        // 源码 jt(Yo, t => { if (t) { Mu(); Wd(); } }) L47679：画布就绪时加载一次
        void loadSkills();
    }, []);
    const toggleRunCollapsed = (agentRunId: string) =>
        setCollapsedRunIds((prev) => (prev.includes(agentRunId) ? prev.filter((x) => x !== agentRunId) : [...prev, agentRunId]));

    /** 持久化由 EditorShell 统一持有（本组件只消费 canEdit / onSave，不另建账号体系） */
    /** 轻提示（替代宿主 h.notify） */
    const [toast, setToast] = useState<string | null>(null);
    useEffect(() => {
        if (!toast) return;
        const t = window.setTimeout(() => setToast(null), 2600);
        return () => window.clearTimeout(t);
    }, [toast]);
    /** 框选结果（卡片 id 集合） */
    /** 生效工具：按住空格时等于 hand（不是另开一套逻辑） */
    const effectiveTool = spaceHeld ? ("hand" as const) : tool;
    /** 放置模式：指针在舞台内的局部坐标（null = 还没移动过） */
    /** 创建菜单是否展开（活体实测：点「创建卡片」按钮的开合状态） */
    /** 正在拖拽的框选矩形（舞台局部屏幕坐标；null = 没在框选） */
    const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
    /** 卡片集合：拖卡改 x/y（两阶段），落卡时追加（数据层单一持有） */
    /** llm 卡的实测高度（源码 Ro）：由卡片测量后上报，这里统一持有 */
    /** 按 id 取当前坐标（拖卡基准用） */
    const positions = derivePositions(nodes);
    /**
     * 一键整理的策略游标：**每点一次换一种**，五种循环
     *   directed（标的原算法）→ horizontal → vertical → grid → byCategory → 回到 directed
     * 放 ref 而不是 state：它只影响下一次点击，不需要触发重渲染。
     * ★ 2026-11-20 加 byCategory（按类别聚拢）：图片多时按材料类别竖向归拢，用户点按钮切换。
     *   按钮文案通用（"一键整理"），点到的模式由 toast 用 STRATEGY_LABEL 显示，不写死种类。
     */
    /** 拖卡起点快照（**多张卡**的起点表；源码 L64773-64786 origin 就是选中集合的起点表） */


    /** 选中卡的集合（给连线高亮用；用 memo 稳定引用）*/
    const selectedCardIdSet = useMemo(() => new Set(selection), [selection]);

    const dragBase = useRef<Record<string, { x: number; y: number }> | null>(null);

    /**
     * ★ transient 拖动（2026-11-11，照标的 jP/ig/EQ）
     *
     * 拖动期间卡片位置**只存在于 DOM transform** 里（数据不动）。
     * 连线是 canvas 画的、anchor 读 nodes 坐标 → 必须把这份"临时位移"叠上去，
     * 否则线停在旧位置（就是"线跟不上手、像断一下"）。
     * 用 ref 而不是 state：painter 在 effect 里读它，不需要走 React 数据流。
     */
    const dragTransientRef = useRef<{ ids: Set<string>; dx: number; dy: number } | null>(null);
    /**
     * 重绘句柄（标的 or / Qm 的直接调用）。
     *
     * ★ 为什么不是 React state：上一版用 setDragTick 每帧递增，
     *   等于每帧整树重渲染，比原实现还慢 —— 那是错误做法，已删除。
     *   这里存 painter 暴露的函数，拖动帧直接调它（内部自己排 rAF）。
     */
    const dragRepaintRef = useRef<(() => void) | null>(null);
    /**
     * running 连线集合的 ref。
     *
     * 为什么用 ref + 取值函数：`runningConnIds` 在本组件里声明得比 painter 更晚，
     *   直接传值会撞上"变量在声明前使用"。用取值函数后，绘制时再去读最新值。
     */
    const runningConnIdsRef = useRef<ReadonlySet<string> | null>(null);
    /** 9 张卡的真实几何（见 nodes/demoNodes.ts） */
    const [cards] = useState<StageCard[]>(DEMO_NODES);

    const box = canvasBox(size.w, size.h, window.devicePixelRatio || 1);
    /** 标的 .camera-layer 里两个 canvas 的引用（源码 ref u8 / d8，L67876/L67882） */
    const connCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const connOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const canvasStyle = {
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.cssW}px`,
        height: `${box.cssH}px`,
    };

        /**
     * 连线绘制：标的可见的线画在 canvas 上（CSS 把 SVG 的 .conn 设成 transparent!important），
     * SVG 只负责 14px 命中区。此前只做了 SVG → 线看不见。
     */
    /** 视口交互态（由 useViewportInteraction.onInteracting 写；painter 只读）—— 必须声明在 painter 之前 */
    const viewportInteractingRef = useRef(false);

    /*
     * ★ 2026-11-25 停手防闪（标的 Z5 :45947-45980 + hy/Y8 :45925-45946）。
     *
     * 现象（标的为什么要它）：`.node-visual` 是 `content-visibility:auto`，缩放比一变，
     *   浏览器按新尺寸重新栅格化时，视口内的卡可能有一帧是空白（跳过渲染）。
     * 标的做法：提交后 72ms，取视口内离中心最近的 32 张卡（选中的优先，图片卡跳过），
     *   把它们的 `.node-visual` 临时设 `content-visibility:visible; contain:layout style`，
     *   下一帧恢复原值。卡片 ≥ 80 张时不做（太多反而更慢，:46004 `ap.value.length < 80`）。
     * 这里同样只动 DOM style（与标的一样不进 React 状态），恢复时还原调用前的原值。
     */
    const settleRef = useRef<{ timer: number; raf: number; touched: Array<{ el: HTMLElement; cv: string; contain: string }> }>({
        timer: 0,
        raf: 0,
        touched: [],
    });
    const restoreSettled = () => {
        const s = settleRef.current;
        if (s.timer) window.clearTimeout(s.timer);
        if (s.raf) window.cancelAnimationFrame(s.raf);
        s.timer = 0;
        s.raf = 0;
        for (const t of s.touched) {
            t.el.style.contentVisibility = t.cv;
            t.el.style.contain = t.contain;
        }
        s.touched = [];
    };
    const settleAfterViewport = () => {
        restoreSettled();
        const stage = stageRef.current;
        if (!stage) return;
        const s = settleRef.current;
        s.timer = window.setTimeout(() => {
            s.timer = 0;
            const cards = Array.from(stage.querySelectorAll<HTMLElement>(".node[data-card-id]"));
            if (cards.length >= 80) return;
            const sr = stage.getBoundingClientRect();
            const cx = sr.left + sr.width / 2;
            const cy = sr.top + sr.height / 2;
            const ranked = cards
                .map((el) => ({ el, r: el.getBoundingClientRect() }))
                .filter(({ r }) => r.right > sr.left - 32 && r.left < sr.right + 32 && r.bottom > sr.top - 32 && r.top < sr.bottom + 32)
                .filter(({ el }) => !el.classList.contains("kind-image"))
                .sort((a, b) => {
                    const sa = a.el.classList.contains("selected") ? 0 : 1;
                    const sb = b.el.classList.contains("selected") ? 0 : 1;
                    if (sa !== sb) return sa - sb;
                    const da = Math.hypot(a.r.left + a.r.width / 2 - cx, a.r.top + a.r.height / 2 - cy);
                    const db = Math.hypot(b.r.left + b.r.width / 2 - cx, b.r.top + b.r.height / 2 - cy);
                    return da - db;
                })
                .slice(0, 32);
            for (const { el } of ranked) {
                const visual = el.querySelector<HTMLElement>(":scope > .node-visual");
                if (!visual) continue;
                s.touched.push({ el: visual, cv: visual.style.contentVisibility, contain: visual.style.contain });
                visual.style.contentVisibility = "visible";
                visual.style.contain = "layout style";
            }
            s.raf = window.requestAnimationFrame(() => {
                s.raf = 0;
                restoreSettled();
            });
        }, 72);
    };
    useEffect(() => () => restoreSettled(), []);

    const connPainter = useConnectionPainter({
        baseCanvas: connCanvasRef,
        overlayCanvas: connOverlayCanvasRef,
        box,
        margin: canvasMargin(size.w, size.h),
        viewport,
        connections,
        cardById: (cid) => toGeoCard(nodeIndex.get(cid)),
        /**
         * ★ 2026-11-21 折叠组的连线重定向（等价小云雀模块 373320）。
         *
         * 对每张卡回答：「你所在的、且已折叠的最近组是哪个？」
         *   · 不在组里           → null
         *   · 组存在但没折叠     → null（正常连到卡）
         *   · 组折叠了           → 组 id（painter 会把端点挪到组框边缘）
         *
         * ⚠ 沿 groupId 逐级上溯（组可以嵌套）：外层组折叠时，里层成员也一起算进去。
         *   与 positionedNodes 共用 groupRules.collapsedAncestorOf（唯一口径，不再各写一份）。
         *
         * ⚠ **纯只读查询**：不修改 nodes、不修改 connections。
         *   业务逻辑（数据流、派生、溯源、组角色）完全感知不到这里的存在。
         */
        collapsedGroupOf: (cid: string): string | null => {
            const byId = collapsedById; // 索引按 nodes 记忆（原来每次调用都新建 Map）
            const cur = byId.get(cid);
            return cur ? collapsedAncestorOf(cur, byId) : null;
        },
        geoCtx: {
            visualH: (gc) => {
                const n = nodeIndex.get(gc.id);
                return n ? visualHeightOf(n, measured[n.id] ?? null) : gc.h;
            },
            channelsOf: (gc) => {
                const n = nodeIndex.get(gc.id);
                if (!n) return [];
                const pp = (n.params as { protocolParams?: Record<string, unknown> } | undefined)?.protocolParams;
                const chs = pp?.tableInputChannels;
                return Array.isArray(chs) ? (chs as { id: string }[]) : [{ id: "input-1" }];
            },
            cellRectOf: () => null,
        },
        dark: document.documentElement.dataset.theme === "dark",
        selectedId: selectedConnection,
        /*
         * 选中的卡片集合 —— canvas 据此把"相关连线"画成强调色。
         * 用 useMemo 稳定引用：否则每次渲染都是新 Set，painter 的效应会白跑一遍。
         */
        selectedCardIds: selectedCardIdSet,
        /* 运行中的连线（flow 层给）；画布据此画流动虚线，替代原来的 SVG */
        runningIdsOf: () => runningConnIdsRef.current,
        /* 几何快照（标的 ku）的失效键：nodes 引用变了才重算 anchor */
        nodesKey: nodes,
        /*
         * 虚线判据里的「下游产出过没有」：判定规则在 connectionRun.nodeHasProduced（唯一 owner），
         * 这里只做一次索引、把探针给绘制层。产出后 nodes 会换新数组 → nodesKey 变 → 路径缓存重建 → 线自动转实。
         */
        producedOf: (() => {
            const byId = new Map(nodes.map((n) => [n.id, n]));
            return (id: string) => nodeHasProduced(byId.get(id));
        })(),
        /*
         * ★ 拖动会话（标的 wi）：用**取值函数**，因为 paint() 由 rAF 直接调，
         *   那时 React 还没重渲染，传值会读到旧快照。
         */
        transientOf: () => dragTransientRef.current,
        /*
         * ★ 2026-11-25 视口交互态（标的 si !== null）：滚轮缩放 / 平移进行中 → 连线降 DPR。
         *   取值函数读 ref，交互态变化不触发 React 渲染（标的 si 同样不是响应式）。
         */
        interactingOf: () => viewportInteractingRef.current,
    });
    /** 拖动时直接触发重绘（标的 `Qm(Vd)` 的直接调用；内部自己排 rAF）*/
    dragRepaintRef.current = connPainter.repaint;

    /**
     * 拖线 + 磁吸（源码 mx/Hf/Ub/vx + yx/bx/Bb，规格见 62 文档）。
     * 建线唯一入口仍是 dispatchIntent（后端提交钩子在那一层）。
     */
    const geoCtxForDrag = {
        visualH: (gc: GeoCard) => {
            const n = nodeIndex.get(gc.id);
            return n ? visualHeightOf(n, measured[n.id] ?? null) : gc.h;
        },
        channelsOf: (gc: GeoCard) => {
            const n = nodeIndex.get(gc.id);
            if (!n) return [];
            const pp = (n.params as { protocolParams?: Record<string, unknown> } | undefined)?.protocolParams;
            const chs = pp?.tableInputChannels;
            return Array.isArray(chs) ? (chs as { id: string }[]) : [{ id: "input-1" }];
        },
        cellRectOf: () => null,
    };
    /**
     * 连线变化 → 表格 inputs 派生（源码：Xi 建线成功后调 Op(u,c)，c 为 table 时走 Tf L59741）。
     *
     * ★ 2026-11-17 **触发条件扩到"组归属"**（不再只看 connections 引用）。
     *
     * 为什么必须扩（用户实测）：
     *   标的里"组 → 生成图卡"后，把一张参考图从组里移出，生成卡**立刻**不再引用它。
     *   而我们的成员进出组**不改 connections**，所以 `[connections]` 依赖根本不会触发，
     *   表格的 inputs 停在旧值 → "移出组了，下游没反应"。
     *
     * 为什么现在敢扩：`deriveTableInputs` 已经按标的 `Op` L60837/60846 加了幂等保护
     *   （逐位比较 inputs 的 nodeId 序列），没有真实变化就返回 `changed:false`，
     *   不会写回节点 → 不会触发二次重算 → 不会死循环。
     *   之前不敢扩正是因为那个函数恒返回 `changed:true`。
     *
     * 依赖用 `groupSig`（各节点的 组归属签名）而不是整个 nodes：
     *   · 位置/尺寸/内容变化都不该引起这里重跑（那是 deriver 的事）
     *   · 只有"谁在哪个组里"变了才需要重算表格输入
     */
    const groupSig = useMemo(
        () => nodes.map((n) => `${n.id}>${n.groupId ?? ""}`).join("|"),
        [nodes],
    );
    useEffect(() => {
        setNodes((prev) => {
            const ctx = { cards: prev, connections };
            // 表格配置/通道读取口径由 tableModel 单点提供（避免第二个 owner 把表格读空）
            const helpers = {
                configOf: tableConfigOf,
                channelsOf: inputChannelsOf,
                isImageCompare,
                isMosaic,
                isColorRestore,
                isGenerator,
            };
            let touched = false;
            const next = prev.map((n) => {
                if (n.kind !== "table") return n;
                const r = deriveTableInputs(n as never, ctx as never, helpers as never);
                if (!r.changed) return n;
                touched = true;
                return { ...n, inputs: r.node.inputs, params: r.node.params } as typeof n;
            });
            return touched ? next : prev;
        });
    }, [connections, groupSig]);

    /**
     * 加载后**全量重算一次**：让所有接收节点按当前来源收敛（历史中间态自愈）。
     * 只跑一次：之后由连线的 diff 驱动。
     * 安全性来自 EditorShell 用 key={canvasId} 重挂载 —— nodes 与 connections 同时就位。
     */
    const flowBootRef = useRef(false);
    useEffect(() => {
        if (flowBootRef.current) return;
        flowBootRef.current = true;
        const ops: CanvasOps = {
            getNodes: () => nodes,
            getConnections: () => connections,
            patchNodes: (fn) => setNodes((p) => fn(p)),
            patchConnections: (fn) => setConnections((p) => fn(p)),
        };
        // 传 canvasId：重算时若产生"要提取几何"的生产请求，引擎要用它去跑
        recomputeAll(ops, { canvasId, ...(modelNumber ? { modelNumber } : {}) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /**
     * ★ 2026-11-19 **刷新后接管正在跑的识别任务**（用户口径：刷新不该从头重跑）。
     *
     * 大白话：刷新后先问后端"我这个画布还有没有在做识别的任务"。
     *   · 有 → 用**原来的任务号**接上进度，不新建任务、不重跑、不重复扣费；
     *   · 没有 → 什么都不做（用户正常上传即可）；
     *   · 有但已死（后端进程重启过）→ 明确提示，不假装在跑。
     *
     * 为什么放这里：与 flowBootRef 同一个时机（加载完成、nodes/connections 就位），
     *   且只跑一次 —— 靠 EditorShell 的 key={canvasId} 重挂载保证。
     *
     * 依赖说明：nodes/connections 由 key 重挂载保证就位，故依赖数组留空。
     */
    const resumeBootRef = useRef(false);
    useEffect(() => {
        if (resumeBootRef.current) return;
        resumeBootRef.current = true;
        const ops: CanvasOps = {
            getNodes: () => nodesLiveRef.current,
            getConnections: () => connsLiveRef.current,
            patchNodes: (fn) => setNodes((p) => fn(p)),
            patchConnections: (fn) => setConnections((p) => fn(p)),
        };
        void resumeActiveRecognition({
            canvasId,
            nodes,
            connections,
            ops,
            onNotice: (n) => setToast(n.message),
            onProgress: (progress) =>
                setRecognizeUi((prev) => {
                    const next = { ...prev };
                    for (const id of progress.imageNodeIds) {
                        /* 已定局的不被批次进度覆盖（"已识别"不该被打回 x/y）*/
                        const settled = prev[id]?.status === "done" || prev[id]?.status === "failed";
                        if (settled && !progress.error) continue;
                        next[id] = {
                            status: progress.status,
                            done: progress.done,
                            total: progress.total,
                            ...(progress.error ? { error: progress.error } : {}),
                        };
                    }
                    return next;
                }),
            onImageResult: (imageNodeId, result) =>
                setRecognizeUi((prev) => ({
                    ...prev,
                    [imageNodeId]: {
                        status: result.ok ? "done" : "failed",
                        done: 1,
                        total: 1,
                        ...(result.error ? { error: result.error } : {}),
                    },
                })),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /**
     * ══════════ 识别：进度是界面内存态，结果写真身 ══════════
     *
     * 用户 2026-11-08 定稿的模型（就是后端原本的设计）：
     *   ① 前端**只发一次请求**，进度由后端 SSE 推送（不再 2 秒轮询 × 300 次）；
     *   ② 进度**不写节点、不落库** —— 它是界面瞬时状态（进度条），刷新后重新算；
     *   ③ 结果只落 business.rows（真身）；
     *   ④ 没结果的图 → 卡片上"重新识别"按钮，**用户点才跑**（不自动重试、不偷偷花钱）。
     *
     * 这样：没有僵尸状态（无状态可存）、没有双轨（只有一份内存态）、
     *       刷新不会重跑（有结果不动）、失败不会被静默（错误原文显示）。
     */
    const [recognizeUi, setRecognizeUi] = useState<
        Record<string, { status: string; done: number; total: number; error?: string }>
    >({});


    /** "别再自动发起"的节点：在跑 / 排队 / 已失败（失败等用户点重提取）*/
    const recognizeBusy = useMemo(() => {
        const out = new Set<string>();
        for (const [id, v] of Object.entries(recognizeUi)) {
            if (v.status !== "done") out.add(id);
        }
        return out;
    }, [recognizeUi]);

    /** 发起点（上传即识别、用户点重新识别 共用这一条路径）*/
    const startRecognition = useCallback(
        (imageNodeIds: string[]) => {
            const images = imageNodeIds
                .map((id) => {
                    const target = nodes.find((n) => n.id === id);
                    return target ? imageInputOfNode(target) : null;
                })
                .filter((x): x is NonNullable<typeof x> => !!x);
            if (!images.length) return;
            const ops: CanvasOps = {
                getNodes: () => nodes,
                getConnections: () => connections,
                patchNodes: (fn) => setNodes((p) => fn(p)),
                patchConnections: (fn) => setConnections((p) => fn(p)),
            };
            void runBatchRecognition({
                images,
                ops,
                canvasId,
                ...(modelNumber ? { modelNumber } : {}),
                /*
                 * ★ 2026-11-19 修「每张图都显示 12/17」：progress 是**整批**数字，
                 *   原来写给了批次里每一张，还**覆盖**了逐张已定的 done/failed，
                 *   于是刚提取完的那张又被打回 x/y。
                 * 现在：只更新还没定局的那几张；逐张状态由 onImageResult 写。
                 */
                onProgress: (progress) =>
                    setRecognizeUi((prev) => {
                        const next = { ...prev };
                        for (const id of progress.imageNodeIds) {
                            const settled = prev[id]?.status === "done" || prev[id]?.status === "failed";
                            if (settled && !progress.error) continue;
                            next[id] = {
                                status: progress.status,
                                done: progress.done,
                                total: progress.total,
                                ...(progress.error ? { error: progress.error } : {}),
                            };
                        }
                        return next;
                    }),
                onImageResult: (imageNodeId, result) =>
                    setRecognizeUi((prev) => ({
                        ...prev,
                        [imageNodeId]: {
                            status: result.ok ? "done" : "failed",
                            done: 1,
                            total: 1,
                            ...(result.error ? { error: result.error } : {}),
                        },
                    })),
            });
        },
        [nodes, connections, canvasId, modelNumber],
    );

    /** 用户点"重新识别"：清掉该节点的进度记录后立刻重跑（唯一手动入口）*/
    const reRecognize = useCallback(
        (imageNodeId: string) => {
            setRecognizeUi((prev) => {
                const next = { ...prev };
                delete next[imageNodeId];
                return next;
            });
            startRecognition([imageNodeId]);
        },
        [startRecognition],
    );

    /**
     * 产品主图卡上的「上传评审报告」入口。
     *
     * 只做三件事：给 ops、给落点、把画布级同步回调转给 EditorShell ——
     * 解析、写规格、自动连线全在 business/reviewReport 那一处，这里不重写第二份。
     *
     * ★ 2026-12-09 分流（用户定稿：谁点谁更新）：
     *   传了 `productImageId`（主图卡上传按钮）→ A + B：写进**这张**卡的 business.spec。
     *   没传（Agent 会话附件 / 老调用）        → A + C：自动确保画布有一张带规格的主图。
     *   多规格时必须走 B，否则 nodes.find 会覆盖别的规格。
     */
    const uploadReviewReport = useCallback(
        async (file: File, productImageId?: string): Promise<{ ok: boolean; message: string }> => {
            try {
                const ops = {
                    getNodes: () => nodes,
                    getConnections: () => connections,
                    patchNodes: (fn: (prev: NodeModel[]) => NodeModel[]) => setNodes((prev) => fn(prev)),
                    patchConnections: (fn: (prev: ConnectionModel[]) => ConnectionModel[]) =>
                        setConnections((prev) => fn(prev) as ConnectionModel[]),
                };
                if (productImageId) {
                    return await applyReviewReportToCard({
                        file,
                        canvasId,
                        ops,
                        productImageId,
                        onCanvasUpdated: (u) => onReportCanvasUpdated?.(u),
                    });
                }
                return await applyReviewReport({
                    file,
                    canvasId,
                    ops,
                    /* 落点规则与 Agent 建卡同源（placement.nextFreePosition 单点实现）*/
                    position: nextFreePosition(nodes),
                    onCanvasUpdated: (u) => onReportCanvasUpdated?.(u),
                });
            } catch (reason) {
                return { ok: false, message: `评审报告解析失败：${reason instanceof Error ? reason.message : String(reason)}` };
            }
        },
        [canvasId, nodes, connections, onReportCanvasUpdated],
    );

    /* 上传即识别：有附件、还没结果、且不在跑/没失败 → 自动发起（纯数据判据）*/
    useEffect(() => {
        const need = imagesNeedingRecognition(nodes, recognizeBusy);
        if (!need.length) return;
        startRecognition(need.map((item) => item.nodeId));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nodes, recognizeBusy]);

    /**
     * 正文层写操作的唯一入口：绑定 dispatchIntent（意图层）。
     * deps 在这里组装一次，Provider 与建卡路径共用（机制十三：单一口径）。
     */
    const runIntentForDoc = (intent: Parameters<typeof dispatchIntent>[1]) => {
        void dispatchIntent(
            {
                getNode: (id) => nodes.find((x) => x.id === id),
                updateNode: (id, updater) => setNodes((prev) => prev.map((x) => (x.id === id ? updater(x) : x))),
                getConnections: () => connections,
                updateConnections: (updater) => setConnections((prev) => updater(prev) as ConnectionModel[]),
            },
            intent,
        );
    };

    /**
     * ★ 2026-12-16 连线的两道判据抽成函数：**拖线与画布 Agent 共用同一份**（设计 v3 F8）。
     *   · isSingleInputOf：单值入口只能接一根线（12-09 金额翻倍修复的判据）
     *   · wouldCycleIn   ：从目标沿现有线能走回源 = 成环
     */
    const isSingleInputOf = (list: readonly NodeModel[], nodeId: string, portId: string): boolean => {
        const target = list.find((x) => x.id === nodeId);
        const def = definitionOfNode(target);
        if (!def) return false;
        const port = def.inputs?.find((p) => p.id === portId);
        if (!port) return false;
        return port.multiple !== true;
    };
    const wouldCycleIn = (list: readonly ConnectionModel[], fromId: string, toId: string): boolean => {
        const adj = new Map<string, string[]>();
        for (const c of list) {
            if (!adj.has(c.from)) adj.set(c.from, []);
            adj.get(c.from)!.push(c.to);
        }
        const seen = new Set<string>();
        const queue = [toId];
        while (queue.length) {
            const cur = queue.shift() as string;
            if (cur === fromId) return true;
            if (seen.has(cur)) continue;
            seen.add(cur);
            for (const nxt of adj.get(cur) ?? []) queue.push(nxt);
        }
        return false;
    };

    const connDrag = useConnectionDrag({
        stageEl: () => stageRef.current,
        viewport: () => viewport,
        cardById: (cid) => toGeoCard(nodeIndex.get(cid)),
        geoCtx: geoCtxForDrag,
        canEdit: () => canEdit,
        addConnection: (c) => {
            void dispatchIntent(
                {
                    getNode: () => undefined,
                    updateNode: () => {},
                    getConnections: () => connections,
                    updateConnections: (updater) => setConnections((prev) => updater(prev) as ConnectionModel[]),
                    /**
                     * ★ 2026-12-09 注入「入口基数」判据（B 方案）。
                     *
                     * 端口声明里的 `multiple` 以前没被执行，导致单值入口能接多条线
                     * （同一份行被两个上游各给一次 → 金额翻倍）。判据放在连线唯一写入口，
                     * 这里只提供"这个口是不是单值"的事实，不在本组件里再判一遍连线。
                     *
                     * 内置卡（definitionOfNode 返回 null）/ 未知端口 → 放行，不误伤。
                     */
                    isSingleInput: (nodeId, portId) => isSingleInputOf(nodes, nodeId, portId),
                },
                { type: "connection.add", connection: c },
            ).then((added) => {
                /* 被基数规则拒绝时明确告知（用户口径：不静默兜底）*/
                if (!added) setToast("这个入口只能接一个来源：请先删掉已有的那根线，再连新的");
            });
        },
        /**
         * 连线失败/被拒的反馈接到轻提示（用户 2026-11-14：**不要静默兜底**）。
         * 原来只有 console.warn —— 用户拖了半天没连上，界面一个字都不说，只能猜。
         */
        notify: (message) => setToast(message),
        /**
         * 加这条线会不会成环（审计 P2-2，用户裁定：拒绝 + 提示）。
         *
         * 判据：从**目标**出发沿现有连线（from→to 方向）能不能走回**源**。
         *   能走回去 → 这条新线会把环闭上。
         * 为什么要挡：数据流引擎是单向派生，现在只有 `engine.ts` 的
         *   `guard<64` / `round<8` 默默截断 —— 用户看到的是"算出来了但不对"，
         *   没人告诉他"因为成环了"。所以在建线那一刻就挡掉并说清。
         *
         * 注意：自动连线（relations.ts 的业务关系线）**不受影响** ——
         *   它走 patchConnections，不经过拖拽入口，保持源项目口径。
         */
        wouldCycle: (fromId, toId) => wouldCycleIn(connections, fromId, toId),
        /**
         * ★ 2026-11-17：**连线契约校验用的上游角色** —— 也是靠穿透，不是给组编角色。
         *
         * 用户口径：「组不改变任何业务逻辑和流程，只是集中连线而已」。
         * 所以：把组穿透成成员（businessNodesOf），取成员自己的角色。
         *   · 单卡 → 它自己的角色
         *   · 组   → 成员的角色（同角色强制后必然相同）
         *   · 空组 → null（组里没东西，没有业务语义可判）
         *
         * 这样"模板图片组连用料表"被拒的依据是**成员是模板图片**，
         * 而不是"组有什么特殊规则" —— 与单张模板图片走的是同一个判据。
         */
        roleOf: (cardId) => {
            const card = nodes.find((n) => n.id === cardId);
            if (!card) return null;
            const biz = businessNodesOf(card, nodes);
            if (!biz.length) return null;
            const roles = biz.map((n) => businessRoleOfType(n.nodeType)).filter(Boolean) as BusinessRole[];
            if (!roles.length) return null;
            const first = roles[0]!;
            return roles.every((r) => r === first) ? first : null;
        },
        /**
         * ★ 2026-11-20：给拖线层提供全部节点 —— 组卡要穿透成员取端口。
         * 组卡没有自己的 pluginDefinition（内置类型），不穿透就挑不出端口，
         * 用户实测「核对表打组无法实现组线连接轮廓卡片」就是这条没接上。
         */
        allNodes: () => nodes,
        onSelectCard: (cid) => setSelection([cid]),
        onSelectCardAtStart: (cid) => { if (!selection.includes(cid)) setSelection([cid]); },
        /**
         * 源码 k4（L53134）：拉线松手在空白 → 打开快速创建面板，并记住连线来源。
         * 位置口径同源码：鼠标相对舞台 +8；下一帧由 panelRef 夹进舞台（边距 10）。
         */
        onEmptyDrop: ({ dir, cardId, portId, clientX, clientY }) => {
            const rect = stageRef.current?.getBoundingClientRect();
            if (!rect) return;
            /*
             * ★ 2026-11-23 **混角色组拖线到空白 → 不弹创建面板**（用户实测反馈）。
             *
             * 用户原话：「不管连线和右键，都不应该误导用户，不应该出现下游节点，
             *   现在是有下游节点，可以正常新建，但是会提示不能连线」。
             *
             * 所以拦在**最上游**：组线本来就不成立，就不该让用户看到"可以新建下游"的面板。
             * 判据与连线/右键菜单同源（`upstreamTypeOf` 对混角色组返回 ""）。
             * 注意：只有存在成员时才提示；空组不算混角色。
             */
            const src = nodes.find((n) => n.id === cardId);
            const srcIsMixedGroup =
                !!src &&
                src.kind === "group" &&
                upstreamTypeOf(src, nodes) === "" &&
                nodes.some((n) => n.groupId === src.id && n.kind !== "group");
            if (srcIsMixedGroup) {
                setToast("这个组里混了不同类型，组线用不了；请拆组，或直接用组内单张卡连");
                return;
            }
            setPendingLink({ dir, cardId, portId });
            setMenuPos({ x: clientX - rect.left + 8, y: clientY - rect.top + 8 });
            setMenuArrange(false);
            setCreateOpen(true);
        },
    });

    /** 选中卡的几何（含视觉高），用于多选包围盒 */
    const selectedItems: ResizeItem[] = deriveSelectedItems(nodes, selection, measured);
    /** 多选包围盒（>=2 张才有） */
    const multiBounds: Bounds | null = deriveMultiBounds(selectedItems);
    /**
     * 源码 a6（L46847-46878）逐条等价：缩放开始时把「手动尺寸」写进 params.protocolParams。
     *   · Nt(t) → generationManualSize:true（+ Un(t) 有值时 generationResultManualSize:true）
     *   · !Nt(t) 且 zi(t) 是 image/video/audio → mediaManualSize + mediaUserSized
     *   · kind==="llm" → llmManualSize ；kind==="table" → tableManualSize
     * yl 集合在源码里只是 generationManualSize 的内存镜像（Mg 同清）→ 不另建状态。
     */
    const applyManual = (card: NodeModel): NodeModel => {
        const prev = (card.params?.protocolParams ?? {}) as Record<string, unknown>;
        const next = { ...prev };
        const isGen = card.kind === "generator" || String(card.appId || "").startsWith("canvas.generate.");
        const ziMedia = card.result ?? card.inputs?.[0];
        if (isGen) {
            next.generationManualSize = true;
            if (card.result) next.generationResultManualSize = true;
        }
        if (!isGen && ["image", "video", "audio"].includes(String(ziMedia?.kind || ""))) {
            next.mediaManualSize = true;
            next.mediaUserSized = true;
        }
        if (card.kind === "llm") next.llmManualSize = true;
        if (card.kind === "table") next.tableManualSize = true;
        return { ...card, params: { ...(card.params || {}), protocolParams: next } };
    };

    /**
     * 删除卡片 —— 源码 `K9(id)`（L56347，76 行）里与我们模型相关的部分：
     *   · 从 cards 移除；若删的是分组，源码会把子卡的 groupId 摘掉（我们无 groupId，等价于子卡保留）
     *   · 源码还会清连线、取消生成任务、转接点重排（rI）—— 我们没有连线/生成任务，不涉及
     *   · 同步清选中与图片设置面板
     * 唯一入口：快捷菜单「删除」与键盘 Delete 都走这里，不再各写一份
     */
    const deleteCards = (ids: string[]) => {
        /*
         * ★ 2026-11-17（P6）：删掉分组卡时，成员必须出组（清 groupId）。
         *
         * 为什么必须有这一步：原来这里直接 removeCards，组成员还留着
         *   `groupId` 指向一个**已被删除的组** → 孤儿。
         *   后果：① 下次载入时 P3 的收纳会尝试往一个不存在的组里塞人；
         *        ② 用户看到卡还在、但它已经不属于任何组，右键也没有"移出分组"可点。
         *
         * 标的没有独立的"删除分组"路径 —— 画布上的分组只有**解散**（`KA` L51420），
         * 删组卡在语义上就等于解散：成员留下、组框消失。
         * 所以这里不做"连成员一起删"，只清 groupId（与 setGroupMembers 同一口径）。
         */
        const idSet = new Set(ids);
        /* 边界 B2：被删的节点若正在排样，先把流停掉
           （不停的话：后端继续算满时长抢 CPU；前端回调还会往已删节点写状态）*/
        for (const id of ids) layoutService.cancelNode(id);
        /* 删除**只走数据层这一个入口**（useCanvasDoc.removeCards）——
           成员出组的规则住在那里，调用方不重写（否则就成了第二份删除语义）。*/
        removeCards(ids);
        // UI 收尾：如果删的正是"图片设置"展开的卡，面板一起关（源码 K9 里同类收尾）
        setSettingsCardId((prev) => (prev && idSet.has(prev) ? null : prev));
    };
    /** 多选缩放起点快照 */
    const multiBase = useRef<{ corner: string; items: ResizeItem[]; bounds: Bounds } | null>(null);

    /** 渲染与交互共用同一份节点表 */
    /*
     * ★ 2026-11-17：**渲染顺序必须排序**（照标的 L43978-43979）。
     *
     * 标的原文：
     *   [...Et.value].sort((t, e) =>
     *       +(t.kind !== "group") - +(e.kind !== "group")   // ① 组排前面
     *       || pg(t) - pg(e))                                // ② 层级浅的排前面
     *
     * 为什么必须排（用户实测"点中卡片却选中了组框"的根因）：
     *   · DOM 顺序 = 渲染顺序，**后渲染的在上层**
     *   · 组卡建组时被 push 到 nodes 数组末尾 → 它最后渲染 → **盖在成员之上**
     *   · 组框是整块矩形（`.group-node` 有 background），把成员完全遮住
     *   · 于是点击命中组框 → 选中/拖动都变成组，用户点不到里面的卡片
     *
     * 排序后：组卡先渲染（在下层）→ 成员后渲染（在上层）→ 点卡片命中卡片。
     * 这也正是标的"组框能被看见、成员能被点到"的实现方式。
     *
     * `groupDepthOf`：节点被嵌套的层数（标的 `pg` L43965-43976），
     *   沿 groupId 逐级向上数，带防环。层级浅的先渲染（外层组在下、内层在上）。
     */
    const positionedNodes = useMemo(() => {
        if (!nodes.some((n) => n.kind === "group")) return nodes; // 没有组就不排，保持原顺序
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const depthOf = (n: NodeModel): number => {
            let d = 0;
            let gid = n.groupId;
            const seen = new Set<string>();
            while (gid && !seen.has(gid)) {
                seen.add(gid);
                d += 1;
                const owner = byId.get(gid);
                gid = owner?.kind === "group" ? owner.groupId : undefined;
            }
            return d;
        };
        const depth = new Map(nodes.map((n) => [n.id, depthOf(n)]));
        /*
         * ★ 2026-11-21 **折叠的组 → 成员不渲染**（等价移植小云雀的折叠）。
         *
         * 为什么必须在这里过滤（而不是让每张卡自己判断要不要隐藏）：
         *   `positionedNodes` 是"渲染哪些卡"的**唯一入口**。
         *   如果改成在 NodeCard 里 return null，等于把同一条规则复制到每张卡，
         *   而且组内成员的渲染/测量/事件处理仍会被创建一遍（浪费），
         *   折叠的意义（省渲染、让组卡收成一条）就丢了一半。
         *
         * 为什么沿 groupId 往上走（而不是只看直接父级）：
         *   组可以嵌套（`groupKeys` 里 group 自己也有 parentId）。
         *   外层组折叠时，里层组的成员也必须一起不渲染。
         *   判定统一走 groupRules.isHiddenByCollapse（框选/吸附/选中集也用它，口径唯一）。
         *
         * 注意：**组卡本身不隐藏**。折叠的是"组里的东西"，组卡要留着显示标题条。
         */
        const visible = nodes.filter((n) => !isHiddenByCollapse(n, byId));
        if (visible.length === nodes.length) {
            /* 没有折叠组 → 走原路径（保持引用不变，避免无谓重排）*/
            return [...nodes].sort(
                (a, b) => Number(a.kind !== "group") - Number(b.kind !== "group") || (depth.get(a.id) ?? 0) - (depth.get(b.id) ?? 0),
            );
        }
        return [...visible].sort(
            (a, b) => Number(a.kind !== "group") - Number(b.kind !== "group") || (depth.get(a.id) ?? 0) - (depth.get(b.id) ?? 0),
        );
    }, [nodes]);

    /* 滚轮缩放 / 中键或手型工具平移：**唯一入口**，组件内不再有第二处处理视口 */

    /* ── 撤销 / 重做 / 复制粘贴 / 分组（源码 CC L65568 的键盘分支）──────────────── */
    /** 当前快照（源码 cf L50238） */
    const takeSnapshot = (): HistorySnapshot => ({ cards: nodes, connections, nodeLabels });
    /** 应用快照（源码 Y6 L50304 的可前端部分：cards + connections + 标签目录 + 选中集过滤） */
    const applySnapshot = (snap: HistorySnapshot) => {
        const hist = historyRef.current!;
        hist.beginApply();
        setNodes(snap.cards as NodeModel[]);
        setConnections(snap.connections as ConnectionModel[]);
        setNodeLabels(snap.nodeLabels as CanvasNodeLabelCatalog | undefined);
        /* 选中集过滤：不存在的卡 + 被快照里的折叠组藏起来的卡（撤销到折叠态时不能留着看不见的选中）*/
        setSelection((prev) => visibleSelectionOf(prev, snap.cards as NodeModel[]));
        // 下一帧解除，避免这次写入又被记进历史
        window.setTimeout(() => hist.endApply(), 0);
    };
    /** 源码 ke() 里的 TA()：内容变了就 280ms 后落快照 */
    useEffect(() => {
        const hist = historyRef.current!;
        hist.schedule({ cards: nodes, connections, nodeLabels });
    }, [nodes, connections, nodeLabels]);

    /**
     * 「DXF → 核对表」的同步由**数据流动层**负责（business/flow/：连线变化 → 接收方 derive）。
     *
     * 为什么删掉这里原来的独立 effect：
     *   它写的是 `useEffect(..., [nodes, connections])` —— **每帧维持不变式**，不管线在不在。
     *   后果（用户实测踩过）：删掉 DXF→核对表 的线，下一帧它又把行写回来 → "删了线数据还在"。
     *   现在：只在**连线变化**时由 flow 引擎跑一次（接收方自己的 derive 决定怎么解释上游数据）。
     * 语义校正（用户裁定 A）：**删线只清下游，不动上游**。
     */


    /**
     * **连线 = 提取开关**（用户裁定 2026-11-07，图片与 DXF 完全一致）。
     *
     *   连上 图片 → 核对表 → 触发识别（覆盖写：删线重连 = 重新提取，没有"重提取"按钮）
     *   删掉线            → 清空该核对表的行
     *   DXF 的行由数据流引擎派生（flow/derivers/review.ts）；「算空余」写尺寸列由动作自己提交（flow/commit.ts writeRowCellFromRoot）
     *
     * 只处理"这一次的变化"（对比前后连线找差异），不做每帧不变式
     * —— 否则用户删不掉线（源项目点过名的坑）。
     */
    /**
     * 进画布时**不再恢复任务**（也不需要）：识别状态是界面瞬时状态，不落节点、不落库。
     * 刷新后看到的是"有结果 / 没结果"两种事实：
     *   · 有结果 → 表格直接显示；
     *   · 没结果 → 卡片上给"重新识别"按钮，用户点才重跑（不自动重跑、不偷偷花钱）。
     */

    /**
     * ══════════ 用料表汇总 → 已由数据流动层负责 ══════════
     *
     * 以前这里有一段"连体同步 + 来源指纹"的 effect（靠每轮比对猜哪些行还有来源）。
     * 新架构（business/flow/）里，用料表的行 = derive(它的上游原始数据) 的纯函数结果：
     *   连上 → 行的来源出现在 sources 里 → 行出现
     *   断开 → 来源不在 sources 里 → 行自然消失
     * 人工行/导入行没有来源身份 → 结构上不可能被重算删除。
     * 所以这里不再需要任何同步代码。
     */

    /**
     * ══════════ 用料表「点行 → 高亮来源」（用户口径 2026-11-07：必须保留）══════════    /**
     * ══════════ 用料表「点行 → 高亮来源」（用户口径 2026-11-07：必须保留）══════════
     * 点用料表某行 → 按 origin 回溯到核对表那一行 → 让模板图上对应的文字框亮起来。
     * 这里只维护"当前高亮的来源行"，真正的模板图高亮由 BodyContext 传给模板图片卡消费。
     */
    /**
     * 当前高亮的**真身行 id**（一个字符串）。
     * 不再记"属于哪个核对表"：行身份本身就是数据唯一身份，
     * 谁持有这一行（图片 / 核对表 / 用料表）谁负责点亮 —— 不需要额外建立关系。
     */
    const [highlightedRid, setHighlightedRid] = useState<string | null>(null);
    /**
     * 点同一条 = 取消（再次点自己就灭）。
     *
     * ★ 2026-11-19 新增**自动把图片移到视野内**（用户口径：点了要能看到）。
     *
     * 为什么必须做：表格卡片和图片卡片常常不同屏，甚至相隔很远。
     *   用户点一行 → 放大镜确实渲染在那个图片上，但图片在视口外 →
     *   屏幕上什么都没发生，用户会以为"功能坏了"。
     *
     * 做法：找出**持有该 rid 的图片节点**，把它的中心移到舞台中心。
     *   只用既有的 viewport 状态（x/y/scale），不引入任何新机制。
     */
    /**
     * 点同一条 = 取消（再次点自己就灭）。
     *
     * ★ 2026-11-20 **去掉了自动平移画布**（用户实测反馈：点行/双击单元格会跳动，影响核对）。
     *
     * 之前这里会 setViewport 把图片卡移到舞台中心，本意是"点了要能看到放大镜"，
     * 但实际后果是：**用户正在看表格核对，画布被移走** —— 解决 A 破坏了 B。
     *
     * 为什么可以安全去掉：
     *   · 放大镜现在跟随**鼠标悬停**（用户已确认可用），不依赖画布位置；
     *   · 点行只负责"高亮这条数据"，不动视角 —— 与 Figma/PS 的"单击只选中"一致。
     * 需要看图片时，用户自己拖画布或用底部"适应画布"，都是主动操作。
     */
    /**
     * ★ 2026-11-21 高亮身份（= 核对模式的唯一真相，用户定甲）。
     *
     * 三种调用意图，必须分清（原来只有 toggle 一种，导致"关窗连带清选中"等错乱）：
     *   · 传具体 rid  → **设值**（进入/切换核对行）。与当前相同则保持，不 toggle。
     *   · 传 "" / null → **清空**（退出核对模式）。
     *   · 传相同 rid 且不是来自"用户再点同一行"时不要翻转。
     *
     * 为什么把 toggle 从函数里拿掉：
     *   原来 `prev === rid ? null : rid` —— 任何"重复上报同一行"都会变成清空：
     *     表格 effect 上报一次 + 行号 click 再报一次 = 开了又关（实测现象是"闪一下就没了"）。
     *   而"用户再点同一行要取消"这个意图，本来就发生在**表格侧**（点行号 toggle 选中），
     *   表格清空后通过 effect 上报 null 即可。画布侧只需"设值/清空"两件事。
     */
    const handleHighlightRid = useCallback((rid: string) => {
        setHighlightedRid(rid ? rid : null);
    }, []);
    /**
     * ══════════ 数据变更 → 定向传播（2026-11-11，见 docs/数据流-变更传播与动效.md）══════════
     *
     * 缺口：派生只有两个入口（载入全量 / 连线变化），**内容变化不触发** ——
     *   不断线只改上游表时，落库型派生（用料表的行、BOM 结果）不更新。
     *
     * 这里补的是唯一的一次"看见变化"：比对**内容签名**（位置/选中/运行态不算，见 canvasChange.ts），
     * 变化即防抖 200ms 后定向重算受影响的下游；同时把这些下游相关的连线并入动效集合，
     * 让用户看得见"数据在流动"（沿用项目既有的 flowing 视觉，不造新样式）。
     */
    const contentSigRef = useRef<Map<string, string>>(new Map());
    /**
     * 归属基线（id → groupId）。为什么单独一份：
     *   入组/出组只改 groupId，**内容签名不变**（canvasChange.ts 的签名不含 groupId），
     *   容器模型下连线也不变 → 两条既有触发通道都不会响。
     *   而组线代表"当前全部成员"，成员集合变了下游必须重算（用户定稿：
     *   「进去数据出现，出来数据消失」）。所以归属是第三条边，单独比对。
     */
    const groupSigRef = useRef<Map<string, string | undefined>>(new Map());
    const nodesLiveRef = useRef(nodes);
    const connsLiveRef = useRef(connections);
    useEffect(() => { nodesLiveRef.current = nodes; }, [nodes]);
    useEffect(() => { connsLiveRef.current = connections; }, [connections]);

    /**
     * ══════════ 排版：编排在 layout/service（★ GB-16 P5）══════════
     *   排队（全部排一个接一个）、按「卡 + 桶」的运行态、落库、停止 / 放弃、刷新后接管都在服务里；
     *   这里只把它接到画布：读最新的图、写节点、订阅运行态转给卡片。
     *   中间解（每秒几十条）只进运行态、不写节点（撤销快照只含 {cards,connections}）；结果写一次节点。
     *   画布切换靠 EditorShell 的 key={canvasId} 重挂载 → 服务随之重建，卸载时 dispose（不停后端，回来接管）。
     */
    const layoutService = useMemo(
        () =>
            createLayoutService({
                getNodes: () => nodesLiveRef.current,
                getConnections: () => connsLiveRef.current,
                patchNodes: (fn) => setNodes((prev) => fn(prev)),
                transport: HTTP_NESTING_TRANSPORT,
                pending: browserPendingStore(canvasId),
            }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [canvasId],
    );
    const nestingUi = useSyncExternalStore(layoutService.subscribe, layoutService.snapshot);
    useEffect(() => {
        layoutService.recover();
        return () => layoutService.dispose();
    }, [layoutService]);
    const startNesting = useCallback((nodeId: string, bucketKeys: string[]) => void layoutService.enqueue(nodeId, bucketKeys), [layoutService]);
    const stopNesting = useCallback(
        (nodeId: string, bucketKey: string, mode: CancelMode) => {
            const r = layoutService.cancel(nodeId, bucketKey, mode);
            if (!r.ok) setToast(r.reason);
        },
        [layoutService],
    );
    const toggleBestView = useCallback((nodeId: string, bucketKey: string) => layoutService.toggleFrozen(nodeId, bucketKey), [layoutService]);
    const clearNestingNotice = useCallback((nodeId: string, bucketKey: string) => layoutService.clearNotice(nodeId, bucketKey), [layoutService]);

    /** 本轮"正在传播"的连线（脉冲；约 600ms 后自动清空）*/
    const [flowPulse, setFlowPulse] = useState<ReadonlySet<string>>(() => new Set());
    const pulseTimerRef = useRef<number | null>(null);
    const propagateTimerRef = useRef<number | null>(null);

    useEffect(() => () => {
        if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
        if (propagateTimerRef.current) window.clearTimeout(propagateTimerRef.current);
    }, []);

    useEffect(() => {
        const { changed, next, first } = diffContent(contentSigRef.current, nodes);
        contentSigRef.current = next;
        /*
         * ★ 2026-11-20：归属变化与内容变化**共用这一个传播入口**
         *   （同一条"边变了→重算"的通道，不新建第二个 effect / owner）。
         *   changedGroups 已含"成员被删时它的旧组"，所以这里不再单独补组 id
         *   —— 补的就是 canvasChange.ts 顶部注释承诺、却一直没落实的那个洞。
         */
        const groupDiff = diffGroupMembership(groupSigRef.current, nodes);
        groupSigRef.current = groupDiff.next;
        const groupSeeds = first ? [] : groupDiff.changedGroups;
        if (first || (!changed.length && !groupSeeds.length)) return; // 首帧没有基线；两者都没变就什么都不做

        if (propagateTimerRef.current) window.clearTimeout(propagateTimerRef.current);
        propagateTimerRef.current = window.setTimeout(() => {
            const ops: CanvasOps = {
                getNodes: () => nodesLiveRef.current,
                getConnections: () => connsLiveRef.current,
                patchNodes: (fn) => setNodes((p) => fn(p)),
                patchConnections: (fn) => setConnections((p) => fn(p)),
            };
            /* 种子 = 内容变了的卡 + 成员集合变了的组（组本身作为产出者）*/
            const startIds = [...new Set([...changed, ...groupSeeds])];
            /* 先算受影响的边（用于动效），再重算 —— 顺序无所谓，但只算一次 */
            /* ★ 同一条隐式边（成员→组）：组的成员改了，组线的下游也必须重算 */
            const nodeByIdSnap = new Map(ops.getNodes().map((n) => [n.id, n]));
            const targets = downstreamOf(ops.getConnections(), startIds, (id) => nodeByIdSnap.get(id)?.groupId);
            const involved = new Set<string>([...startIds, ...targets]);
            const edges = ops
                .getConnections()
                .filter((c) => involved.has(c.from) && targets.has(c.to))
                .map((c) => c.id);

            recomputeDownstream(ops, startIds, { canvasId, ...(modelNumber ? { modelNumber } : {}) });

            if (edges.length) {
                setFlowPulse(new Set(edges));
                if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
                pulseTimerRef.current = window.setTimeout(() => setFlowPulse(new Set()), 600);
            }
        }, 200);
        // 只在节点数组变化时比对；canvasId/modelNumber 变了会由 key 重挂载
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nodes]);

    /**
     * 运行中的连线集合：**在这里算一次**，连线层只做渲染（规则唯一实现见 business/connectionRun.ts）。
     * 依赖 nodes —— 节点 run.status 变化时重算，其它变化复用。
     * 另外并入"传播脉冲"：数据刚流过的那几条线也要流动一下（同一套视觉）。
     */
    const runningConnIds = useMemo(() => {
        const base = runningConnectionIds(connections, nodes);
        if (!flowPulse.size) return base;
        const merged = new Set(base);
        for (const id of flowPulse) merged.add(id);
        return merged;
    }, [connections, nodes, flowPulse]);

    /* 同步给 painter（它用取值函数读），集合变了就重绘一次 */
    runningConnIdsRef.current = runningConnIds;
    useEffect(() => {
        connPainter.repaint();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [runningConnIds]);
    /**
     * ══════════ **连线 = 数据传递**（唯一入口，2026-11-07 统一）══════════
     *
     * 语义（用户裁定）：**连上 → 上游把产物投递给下游；断开 → 该来源投递过去的数据消失。**
     *   图片/DXF → 核对表 = 识别/解析；核对表 → 用料表 = 汇总；其它线 = 纯视觉（无动作）。
     *
     * 分工（"线的规则统一"的落地）：
     *   · business/flow/source.ts —— 原始数据的唯一表示与唯一取用入口
     *   · business/flow/engine.ts —— 唯一编排：diff 连线 → 各接收方 derive → 声明生产请求
     *   · 本组件只负责"连线变了就调它一次"，**不判断任何具体节点类型**
     *
     * 为什么不再写三段 effect：以前图片 / DXF / 用料表各有一段、各判一次，
     *   加一种线要改三处，漏一处就出 bug（实测漏过：删线重连会多建一张核对表）。
     */
    const prevLinesRef = useRef(connections);
    useEffect(() => {
        const prev = prevLinesRef.current;
        prevLinesRef.current = connections;
        if (prev === connections) return;
        const ops: CanvasOps = {
            getNodes: () => nodes,
            getConnections: () => connections,
            patchNodes: (fn) => setNodes((p) => fn(p)),
            patchConnections: (fn) => setConnections((p) => fn(p)),
        };
        // 唯一派发：数据流动层（它只做"取上游原始数据 → 各自 derive"，不含任何节点类型判断）
        void runFlowEngine({ ops, canvasId, ...(modelNumber ? { modelNumber } : {}), prevConnections: prev, nextConnections: connections });
        // 只在连线变化时跑；nodes 读当帧快照（canvasId 变了会由 key 重挂载）
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [connections]);

    /**
     * 旧契约迁移（只做一次收敛）。
     *
     * ⚠ 这里**刻意不做自动连线**：连线是「创建那一刻的事件」（源项目 attachment-connections
     * 与 dxf-import 都是建卡同批 connect 一次），不是「每帧维持的不变式」。
     * 之前做成每帧补线 = 用户删不掉线（删了下一帧又被补回来）—— 已按事件语义改到创建入口
     * （AgentPanel 上传 / 快速创建面板），规则本身仍在 business/relations.ts 单点定义。
     */
    useEffect(() => {
        // 迁移唯一入口：旧业务字段收口 + 轮廓单图→多帧，都在 migrateAllBusiness 里按顺序跑
        const migrated = migrateAllBusiness(nodes);
        if (migrated) setNodes(migrated);
    }, [nodes, setNodes]);

    const undo = () => {
        const hist = historyRef.current!;
        const target = hist.undo(takeSnapshot());
        if (target) applySnapshot(target);
    };
    const redo = () => {
        const hist = historyRef.current!;
        const target = hist.redo(takeSnapshot());
        if (target) applySnapshot(target);
    };

    /**
     * 复制选中卡（源码 G9 L56278 + sI L56285）：
     * 把选中卡 + 其间的连线存到内存剪贴板，同时按源码把文本写进 clipboardData 的 text/plain。
     */
    const clipboardRef = useRef<{ cards: NodeModel[]; connections: ConnectionModel[]; text: string } | null>(null);
    const copySelection = () => {
        if (!selection.length) return;
        const picked = nodes.filter((n) => selection.includes(n.id));
        const inner = connections.filter((c) => selection.includes(c.from) && selection.includes(c.to));
        const text = JSON.stringify({ kind: "canvas-cards", cards: picked, connections: inner });
        clipboardRef.current = { cards: picked, connections: inner, text };
        void navigator.clipboard?.writeText(text).catch(() => {});
    };
    /**
     * 粘贴（源码 j3/IC/mb L56032 + xC L65535）：
     * 以视口中心为基准偏移 24px 复制一份；id 与内部连线端点全部换成新 id。
     */
    const pasteClipboard = () => {
        const clip = clipboardRef.current;
        if (!clip || !clip.cards.length) return;
        const offset = 24;
        const idMap = new Map(clip.cards.map((c) => [c.id, crypto.randomUUID?.() || `c_${Date.now()}_${Math.random().toString(36).slice(2)}`]));
        const now = Date.now();
        const clones = clip.cards.map((c, i) => ({
            ...c,
            id: idMap.get(c.id)!,
            x: c.x + offset,
            y: c.y + offset,
            createdAt: now + i,
            updatedAt: now + i,
        }));
        const cloneConns = clip.connections
            .filter((cn) => idMap.has(cn.from) && idMap.has(cn.to))
            .map((cn) => ({
                ...cn,
                id: crypto.randomUUID?.() || `conn_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                from: idMap.get(cn.from)!,
                to: idMap.get(cn.to)!,
            }));
        setNodes((prev) => [...prev, ...clones]);
        if (cloneConns.length) setConnections((prev) => [...prev, ...cloneConns]);
        setSelection(clones.map((c) => c.id));
    };


    /* ── 素材查看器（源码 Ql L40843 / Nd L44044 / I8 L44020 / bf L53868 / s1 L53895）───── */
    const [viewer, setViewer] = useState<{ items: ViewerItem[]; index: number } | null>(null);
    /**
     * 源码 I8 L44020：同一张卡 / 同一分组的媒体，按 y 再 x 排序、按 nodeId 去重。
     * 源码 a1 L53853 打开时把 Hh 设为卡 id，I8 再按它取列表 → 这里等价合并成一次计算。
     */
    const viewerItemsFor = (cardId: string): ViewerItem[] => {
        const target = nodes.find((n) => n.id === cardId);
        if (!target) return [];
        const scope =
            target.kind === "group"
                ? nodes.filter((n) => n.groupId === target.id)
                : target.groupId
                  ? nodes.filter((n) => n.groupId === target.groupId)
                  : [target];
        const sorted = [...scope].sort((a, b) => a.y - b.y || a.x - b.x);
        const seen = new Set<string>();
        const out: ViewerItem[] = [];
        for (const card of sorted) {
            const media = Un(card as never) as { nodeId?: string; url?: string; kind?: string } | null;
            if (!media?.nodeId || seen.has(media.nodeId)) continue;
            if (media.kind !== "image" && media.kind !== "video") continue;
            seen.add(media.nodeId);
            out.push({
                nodeId: media.nodeId,
                url: media.url || "",
                kind: media.kind,
                title: card.title || (media.kind === "video" ? "视频预览" : "图片预览"),
            });
        }
        return out;
    };
    /** 源码 yf L53764：双击 → 表格走全屏，图片/视频走查看器 */
    /**
     * 双击卡片的分派（2026-11-07 改）：
     *   · 核对表：**不再弹全屏**（用户口径：双击要留给"格内编辑"）。
     *     当前若还没放大到可编辑（< EDITABLE_SCALE_THRESHOLD）→ 把画布**聚焦放大**
     *     到这张卡，卡片当场变成可编辑；已可编辑 → 什么都不做，双击交给格子。
     *     全屏另有显式入口（核对表卡头的「放大」按钮）。
     *   · 其他表格（多维表格）：保持原行为 —— 双击进全屏（它没有格内编辑内核）。
     *   · 图片/视频：预览器。
     */
    const openCardByDoubleClick = (cardId: string) => {
        const card = nodes.find((n) => n.id === cardId);
        if (!card) return;
        if (card.kind === "table") {
            if (card.nodeType === "infinite-canvas.review") {
                /*
                 * ★ 2026-11-20 补上注释里承诺、但代码缺失的判断（用户实测：双击单元格画布跳动）。
                 *
                 * 上面注释写的是「还没放大到可编辑 → 聚焦放大；已可编辑 → 什么都不做」。
                 * 但代码原本**无条件** zoomToCard，于是：能双击到单元格（说明已可编辑），
                 * 画布仍被拉到 0.85 并居中 —— 跳动。
                 *
                 * 实测证据（浏览器探针捕捉）：双击时 world scale 从 0.46649 补间到 0.85，
                 *   viewport-layer 同步从 translate(-2049,768) 变到 translate(-4262,1094)。
                 *
                 * 判定复用全局唯一判据 isEditable（editability.ts），不在此另写 0.72。
                 */
                if (!isEditable({ scale: viewport.scale, editingCardId: null, passive: true })) {
                    zoomToCard(cardId);
                }
                return;
            }
            openTableFullscreen(cardId);
            return;
        }
        const items = viewerItemsFor(cardId);
        if (!items.length) return;
        setViewer({ items, index: 0 });
    };

    /**
     * 聚焦放大到一张卡（核对表卡内编辑的入口）：
     * 以卡为中心、缩放到 **0.85**，这样双击后当场就能在卡片里点格子改数据，不需要绕道全屏。
     *
     * ★ 2026-11-20：可编辑阈值降到 0.52 后，这里**仍放大到 0.85**（不是"刚好过门槛"）——
     *   双击进编辑是主动动作，85% 让格子/文字清晰好点，体验比卡在 52% 边缘好。
     *   Math.max(0.85, 阈值+0.13) 保证：无论阈值怎么调，双击后至少 85%。
     */
    const zoomToCard = (cardId: string) => {
        const el = stageRef.current;
        const card = nodes.find((n) => n.id === cardId);
        if (!el || !card) return;
        const scale = Math.max(0.85, EDITABLE_SCALE_THRESHOLD + 0.13);
        setViewport({
            scale,
            x: el.clientWidth / 2 - (card.x + card.w / 2) * scale,
            y: el.clientHeight / 2 - (card.y + card.h / 2) * scale,
        });
    };

    /**
     * 源码 o4 L51375：Cmd/Ctrl+G 把选中卡包进一个新分组。
     *   建卡走 Bn 工厂（= 本文件 createCardAt），再按 `zy` L50980 的边距规则定尺寸：
     *     x = 子卡 min(x) - 18；y = 子卡 min(y) - 52 - 18；
     *     w = max(280, 跨度 + 18*2)；h = max(180, 跨度 + 52 + 18*2)
     *   ⚠ 不能手搓 group 卡：NodeCard 需要 classes/ports，手搓会崩（已实测过一次）。
     *
     * ★ 2026-11-17 加两道校验（用户口径：分组只给业务节点配 + 同角色才能成组）：
     *   ① 非业务节点（图片/文本/便签…）**排除**，其余照常建组并 toast 报出排除数
     *      —— 不静默吞卡，也不因为混了一张图就拦路；
     *   ② 剩下的**混了不同角色就拒绝**，并列出混了哪几类。
     *      为什么必须拒：组的下游 = 成员角色的下游（查 BUSINESS_FLOW）。混角色时
     *      下游是交集，常常为空 → 组连不出去，而界面上一句提示都没有。
     *   规则全在 business/groupRules.evaluateGroupMembers（纯函数、已断言），这里只消费。
     *
     * ⚠ 这里算 bottom 用的是 `n.h`，而标的用视觉高度 `rn(M)`（折叠态/媒体比例会变）。
     *   统一走 groupBoundsOf 属于 S4-b（组框自适应），不在本步范围。
     */
    /**
     * ★ 2026-12-16 R2：打组改成**按 id**的纯操作（返回结果，不直接弹提示），
     *   键盘/菜单的 groupSelection 用当前选中调用它并负责提示；画布 Agent 用 id 调用它。
     *   逻辑一行未改，只是把 selection / setToast 换成参数 / 返回值。
     */
    const groupCards = (ids: readonly string[], title?: string): { ok: boolean; message: string; groupId?: string; notice?: string } => {
        /*
         * ★ 2026-11-23 **组卡也能被打进新组**（嵌套，用户定稿）。
         *
         * 原来这行是 `&& n.kind !== "group"` —— 组卡被静默剔除，用户选了组却进不去。
         * 现在照标的 `canvas_group_nodes`（L43768-43800）的做法：
         *   组卡和业务卡一样参与打组，只是它的 groupId 指向新组 → 变成子组。
         *   **组成员、组线、成员线全部原封不动** —— 我们不动 connections 一个字。
         *
         * 便签/图片仍被 evaluateGroupMembers 排除（用户选的 A 方案：只有业务卡）。
         */
        const idSet0 = new Set(ids);
        const rawSelected = nodes.filter((n) => idSet0.has(n.id));
        if (!rawSelected.length) return { ok: false, message: "没有可以打组的卡片" };
        /*
         * ★ 2026-11-23 **选中归一**（不是校验）。
         *
         * 为什么必须有这一步（用户实测「提示只能把同层级卡片放入新组」）：
         *   框选是**纯几何求交**（marquee.intersectCards，不认识"组"），
         *   所以框住一个组时，**组卡和组内成员必然一起被选中** —— 这是必然，不是用户犯错。
         *   直接拿这个未归一的选中集去建组，就会遇到"组卡在顶层、成员在组里"两个层级。
         *
         * 归一口径（与拖拽 expandGroups 同源思路、与标的 canvas_group_nodes 的意图一致）：
         *   **选中集里只要出现了某个组卡，就把它在该集合里的所有后代删掉** ——
         *   只保留最外层。因为"把组和它的成员一起放进新组"没有意义：
         *   成员本来就在组里，跟着组走就够了。
         *
         * 举例：框选 {核对表组, 组内核对表A, 组内核对表B, 顶层轮廓}
         *   → 归一后 {核对表组, 顶层轮廓}  ← 这才是用户想表达的
         *
         * 保留同层级校验作为**最后一道防线**（归一后仍有多个层级 = 真脏数据，
         *   比如同一张卡被两个组引用），那时的提示才是准确的。
         */
        const selectedSet = new Set(rawSelected.map((n) => n.id));
        const byIdAll = new Map(nodes.map((n) => [n.id, n] as const));
        /** 某节点的任意祖先是否也在选中集里（是 → 它不是最外层，应被删掉）*/
        const hasSelectedAncestor = (n: NodeModel): boolean => {
            let cur = n.groupId;
            const seen = new Set<string>();
            while (cur && !seen.has(cur)) {
                if (selectedSet.has(cur)) return true;
                seen.add(cur);
                cur = byIdAll.get(cur)?.groupId;
            }
            return false;
        };
        const selected = rawSelected.filter((n) => !hasSelectedAncestor(n));
        if (!selected.length) return { ok: false, message: "没有可以打组的卡片" };

        /*
         * 归一后仍跨层级 → 拒绝（照标的 L43776 同层级校验，唯一一道）。
         * ★ 2026-11-24：原来这里连写了两个一模一样的 `levels.size > 1`，第二个永远走不到，删掉。
         *   文案也改准：折叠组的隐藏成员已不会被框进来（isHiddenByCollapse），
         *   剩下能走到这里的是用户 Shift 混选了组内和组外的卡，不是"数据异常"。
         */
        const levels = new Set(selected.map((n) => n.groupId || ""));
        if (levels.size > 1) {
            return { ok: false, message: "只能把同一层级的卡片放进新组（不能把组里的卡和外面的卡混着选）；请分开打组" };
        }
        /* ★ 必须传全量 nodes：组卡"掀到底"要靠它找组内成员（成员不在选中集里）*/
        const verdict = evaluateGroupMembers(selected, nodes);
        if (!verdict.ok) {
            return { ok: false, message: verdict.message };
        }
        const picked = verdict.included;
        const notice = verdict.excluded.length
            ? `已排除 ${verdict.excluded.length} 张非业务卡（分组只收业务节点：核对表/用料表/轮廓/排版…）`
            : undefined;
        /* 新组的父组 = 成员的共同父组（标的 `if (ct) xt.groupId = ct`，L43791-43794）*/
        const parentGroupId = picked[0]?.groupId || undefined;
        /*
         * ★ 2026-11-17：组框尺寸改走 groupBoundsOf（标的 zy L50980-50996 的公式）。
         *   原来这里用 `n.h` 算底边，而标的用视觉高度 `rn(M)` ——
         *   卡片折叠态/媒体比例下 h 与实际显示高不同，于是组框会**框不住底部内容**。
         *   公式与常量收在 business/groupRules（唯一实现），这里只传 measured 视觉高度。
         */
        const bounds = groupBoundsOf(picked, (n) => visualHeightOf(n, measured[n.id] ?? null));
        if (!bounds) return { ok: false, message: "无法计算组框" };
        const { x, y, w, h } = bounds;
        // createCardAt 会把卡居中到落点 → 反推落点让左上角落在 (x, y)
        const created = createCardAt("group", x + w / 2, y + h / 2);
        if (!created) return { ok: false, message: "分组卡创建失败" };
        /* 标题带上成员类型：一组都是同角色（上面已校验），所以这个名字永远准确 */
        const group: NodeModel = {
            ...created,
            title: (title && title.trim()) || `${BUSINESS_ROLE_LABEL[verdict.role as BusinessRole] ?? "分组"}`,
            /* ★ 2026-11-23 嵌套：新组挂到成员的共同父组下（空则顶层）*/
            groupId: parentGroupId,
            w,
            h,
            x,
            y,
        };
        const childIds = new Set(picked.map((n) => n.id));
        /*
         * ★ 2026-11-20（用户定稿）：**打组不碰任何连线**。
         *
         * 语义原话：「打组，出组，入组，组内成员原有连线不动，一旦他们进去组内就属于组了，
         *   组与其他节点的连线按逻辑就应该遵循我们数据流动与连线规则，
         *   进去数据出现，出来数据消失，断开连线数据消失」
         *
         * 旧做法（absorbMemberOutEdges 折叠）为什么错：它把「图1→表1、图2→表2、图3→表3」
         * 压成「组→表1、组→表2、组→表3」，而组线代表**全部成员** → 每张表都收到三张图，
         * 数据全乱；且 fromPort 被清空、按目标去重，**路由信息丢失**。
         * 一对一连线被强行折叠 = 动了原连线 = 动了数据（用户明确禁止）。
         *
         * 新模型：组 = **纯容器**。
         *   · 成员原有连线原样保留（图1→表1 还是图1→表1）
         *   · 想"整组喂一个下游"：用户手动从组卡拉一条组线（portsForCard 组卡输出口），
         *     那条组线 = 当前全部成员（groupProducer），进组数据出现、出组数据消失
         *   · "成员变化 → 组线下游重算"走传播层的归属边（见下方 diffContent 的 effect），
         *     不靠动连线顺带触发
         */
        setNodes((prev) => [...prev.map((n) => (childIds.has(n.id) ? { ...n, groupId: group.id, updatedAt: Date.now() } : n)), group]);
        setSelection([group.id]);
        return { ok: true, message: `已把 ${picked.length} 张卡放进「${group.title}」`, groupId: group.id, ...(notice ? { notice } : {}) };
    };
    /** 键盘 / 菜单入口（行为与改动前一致：结果用轻提示说出来）*/
    const groupSelection = () => {
        const r = groupCards(selection);
        if (!r.ok) {
            if (r.message !== "没有可以打组的卡片") setToast(r.message);
            return;
        }
        if (r.notice) setToast(r.notice);
    };
    /**
     * 解散选中分组 —— 源码 `KA` L51420-51448 六步逐条对应：
     *   ① 记下每个组的成员（标的 `_a(u).map(y => y.nodeId)`）
     *   ② 记下组的**出线**指向哪些下游卡（`connections.filter(y => y.from === u.id).map(...)`）
     *   ③ 成员出组（`delete y.groupId`）
     *   ④ 删掉与组相关的所有线
     *   ⑤ ★**把组的每条出线还原成「每个成员 → 该下游」**（标的 `H1(y, c)` L61004）
     *   ⑥ 删组卡、选中集换成解放出来的成员
     *
     * ★ 2026-11-17 补上第⑤步。原来这里只有 ③④⑥ —— 把组的线**直接删掉**，
     *   于是"三张核对表打组 → 连到用料表"解散后，下游用料表**失去全部输入**，
     *   用户看到的是"卡片还在、数据没了"。而折叠语义（S2）承诺的就是：
     *   1 条组线 ≡ N 条直连线，所以解散必须还原成那 N 条，数据流才不断。
     *
     * 端口不自己猜：走 `pickLinkPorts`（连线端口的唯一实现，connectionSnap.ts:102），
     *   目标口用 `{ toPort: 组那条线的 toPort }` 作 hint —— 用户当初把组接到哪个口，
     *   还原后每张成员就该接同一个口。挑不出合法端口时**明确 toast 报出来**，
     *   不静默丢线（本项目最忌讳"连了线、没报错、数据却没动"）。
     */
    /** ★ 2026-12-16 R2：解散按 id（逻辑未改）；ungroupSelection 用当前选中调用它 */
    const ungroupCards = (groupIds: readonly string[]): { ok: boolean; message: string; freed: string[] } => {
        const want = new Set(groupIds);
        const groups = nodes.filter((n) => want.has(n.id) && n.kind === "group");
        if (!groups.length) return { ok: false, message: "指定的节点里没有分组", freed: [] };
        const ids = new Set(groups.map((g) => g.id));
        const freed = nodes.filter((n) => n.groupId && ids.has(n.groupId)).map((n) => n.id);

        /*
         * ★ 2026-11-20（用户定稿）：**解散 = 删组卡 + 成员出组，连线一条都不动**。
         *
         * 语义：「组内成员原有连线不动」—— 成员本来就各自连着下游（打组时没被折叠走），
         *   解散后那些线照旧有效，不需要"展开成 N 条"（那是旧折叠语义的逆操作，已随
         *   business/groupLinks.ts 一起删除）。
         *   若用户手动画过组线（组 → 下游），组卡被删 → 通用删卡逻辑清掉那条组线
         *   → 下游按"断开连线数据消失"收敛（useCanvasDoc.removeCards）。
         *
         * 成员出组这件事本身会走传播层的归属边（diffGroupMembership），
         *   所以组线消失后，成员自己的线仍会正常驱动下游重算。
         */
        /*
         * ★ 2026-11-21 成员归到【组的父组】，不是清空（标的 L43820 / 祖先同）。
         *
         * 标的 canvas_ungroup_nodes：
         *   for (const fe of le) { fe.groupId = O.groupId; ... }   ← 归到 O 的父组
         * 原来这里写 `groupId: undefined`，后果是：**嵌套组解散后层级直接丢失**
         *   （子组成员全部掉到顶层，而不是升到父组）。
         *
         * 多选解散时父组可能也在被解散集合里 → 沿 groupId 一路上溯，
         *   找到第一个**没被解散**的祖先（这才等价于标的逐个解散的最终结果）。
         */
        const parentOf = new Map(groups.map((g) => [g.id, g.groupId]));
        const resolveSurvivingParent = (gid: string | undefined): string | undefined => {
            let cur = gid;
            const seen = new Set<string>();
            while (cur && ids.has(cur) && !seen.has(cur)) {
                seen.add(cur);
                cur = parentOf.get(cur);
            }
            return cur;
        };
        setNodes((prev) =>
            prev
                .filter((n) => !ids.has(n.id))
                .map((n) => {
                    if (!n.groupId || !ids.has(n.groupId)) return n;
                    return { ...n, groupId: resolveSurvivingParent(n.groupId), updatedAt: Date.now() };
                }),
        );
        setSelection(freed);
        return { ok: true, message: `已解散 ${groups.length} 个分组，${freed.length} 张卡移出`, freed };
    };
    const ungroupSelection = () => {
        ungroupCards(selection);
    };

    /**
     * ★ 2026-11-17（S6-2）：松手提交「拖入 / 拖出分组」。
     *
     * 照标的 `s0` L65047-65080 四条行为，逐条对应：
     *   ① 命中组框 → 入组（L65064 `g.groupId = k.id`）
     *   ② **没命中 → 出组**（L65066 `delete g.groupId`）
     *      —— 这是用户批准保留的标的行为（我上一轮建议过"拖出不算出组"，那是错的，已撤回）
     *   ③ 拖的是组卡本身时不动它的成员（L65058 的两个排除条件）
     *   ④ 涉及的组（**旧组和新组都要**）重算组框，并沿 groupId 递归到祖先组（`Kg` L51062-51072）
     *
     * 再加一条我们自己的规则（用户批准「冲突1 甲」）：
     *   ⑤ 入组前校验同角色；不合格**拒绝并 toast**，不静默不进。
     *
     * ★ 为什么先算再写而不是 `setNodes(prev => …)`：
     *   拒绝提示要在写入之后立刻发，而 React 的 updater 在渲染期才执行 ——
     *   在 updater 里给变量赋值再读，读到的永远是初始值（而且 StrictMode 下 updater 跑两遍）。
     *   这里拖动中组框位置本身没变（除非拖的是组卡，那条走 ③ 排除），
     *   所以用当前 `nodes` + `items`（最终坐标）先算出全部变化，再一次性写入，语义与标的等价。
     */
    const commitGroupMembership = (items: readonly { id: string; x: number; y: number }[]) => {
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const visualH = (n: NodeModel) => visualHeightOf(n, measured[n.id] ?? null);
        const groupRects = nodes
            .filter((n) => n.kind === "group")
            .map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: visualH(n) }));
        if (!groupRects.length) return; // 画布上没有组 → 这件事根本不发生，不空跑一遍 map

        let denied: string | null = null;
        const touchedGroups = new Set<string>();
        const updates = new Map<string, Partial<NodeModel>>();

        /* 本次拖动集合里有哪些**组卡**（标的 `s = new Set(Ve.value.filter(kind === "group"))`）*/
        const draggingGroupIds = new Set(
            items
                .map((it) => byId.get(it.id))
                .filter((n): n is NodeModel => !!n && n.kind === "group")
                .map((n) => n.id),
        );

        for (const it of items) {
            const node = byId.get(it.id);
            if (!node || node.kind === "group") continue; // ③ 组卡自己：不动成员
            /*
             * ★ 2026-11-21 **标的的两道跳过**（app-deobfuscated.js L65058，逐条对应）：
             *
             *   标的原文：
             *     if (!g
             *         || (g.groupId && s.has(g.groupId))                          // ①
             *         || (g.groupId && Ve.value.some(M => M !== g.id && Cw(g, M))) // ②
             *     ) continue;
             *
             *  ① 它的**父组也在被拖集合里** → 跳过。
             *     场景：拖整组时 members 也进了 items（expandGroups 展开），
             *     若不跳过就会对每个成员重算归属 【这就是「把其他成员一下子拖进去」的根因之一】。
             *     开源祖先 canvas.js L15314 有原话注释：
             *       「拖动 group/promptGroup 自身时不重新评估（成员跟着一起走，包含关系不变）」
             *
             *  ② 会形成**循环嵌套** → 跳过（它任一祖先正在被拖）。
             *     标的用 Cw(g, M) 判断，这里用等价纯函数 wouldCycle。
             */
            if (node.groupId && draggingGroupIds.has(node.groupId)) continue;
            if (
                node.groupId &&
                items.some(
                    (m) => m.id !== node.id && wouldCycle(node.groupId, m.id, (id) => byId.get(id)),
                )
            ) {
                continue;
            }
            const hit = groupHitOf(
                { id: node.id, x: it.x, y: it.y, w: node.w, h: visualH(node) },
                groupRects,
                (id) => byId.get(id),
            );
            const before = node.groupId;
            if (!hit) {
                /* ② 没命中任何组框 → 出组（原来在组里的才要动）*/
                if (!before) continue;
                updates.set(node.id, { groupId: undefined });
                touchedGroups.add(before); // ④ 旧组要重算
                continue;
            }
            if (before === hit.id) {
                /*
                 * ★ 2026-11-22 关键修复：**组内移动也必须重算组框**。
                 *
                 * 原来这里直接 `continue`，于是「成员在组内被拖走」时归属没变、
                 *   updates 为空 → 下面 `if (!updates.size) return` 提前返回 → 组框一次都不重算。
                 *   用户实测：成员被拖走 527px，组框留在原地（w/h 还是上次整理时的值，x 完全不跟）。
                 *
                 * 标的松手时是**无条件**重算的（L65069-65081）：
                 *   if (y) o.add(y);  if (g.groupId) o.add(g.groupId);   ← 不看归属变没变
                 *   for (const c of o) Kg(u, c);
                 */
                touchedGroups.add(before);
                continue;
            }
            /* ⑤ 同角色校验（口径①）：组里已有成员时以它们为准，空组接受任何业务卡 */
            /*
             * ★ 2026-11-23 用户定稿：**取消同角色限制**。
             *   异类卡可以自由进组（组 = 纯整理容器），所以这里只拦"非业务节点"。
             *   混角色组的代价是**组线用不了**，那件事由 connectionSnap 的三个投影
             *   入口把关（不是在这里拦入组）。
             */
            const deny = canDropIntoGroup([businessRoleOfType(node.nodeType)]);
            if (deny) {
                denied = deny;
                continue; // 拒绝：位置照提交，但不进组（用户看得见卡停在原地附近，同时拿到原因）
            }
            updates.set(node.id, { groupId: hit.id });
            if (before) touchedGroups.add(before);
            touchedGroups.add(hit.id);
        }

        /* 归属没变也要重算组框（组内移动），所以 touchedGroups 非空就不能提前返回 */
        if (!updates.size && !touchedGroups.size && !denied) return;
        /*
         * ★ 2026-11-20（用户定稿）：**入组 / 出组都不碰任何连线**。
         *
         * 语义：「组内成员原有连线不动…进去数据出现，出来数据消失」—— 组是纯容器。
         *   成员进组后它连的下游线原样保留（图1→表1 还是图1→表1）；若存在组线
         *   （组→轮廓），"成员集合变了 → 组线下游重算"由传播层的**归属边**触发
         *   （见 diffContent 那个 effect 的 groupSeeds），不靠折叠/展开连线顺带做。
         *
         * 旧做法（进组 absorbMemberOutEdges 收走成员出边）为什么删：收走 = 动了原连线
         *   = 动了数据路由；一对一连线被并成组线会让每张下游表收到全部成员 → 串数据。
         */
        setNodes((prev) => {
            const next = prev.map((n) => {
                const u = updates.get(n.id);
                return u ? { ...n, ...u, updatedAt: Date.now() } : n;
            });
            /* ④ 重算被涉及的组框，并沿 groupId 递归到祖先（标的 Kg L51062-51072 带防环）
               ⚠ 必须**产生新对象**：标的 L41659 用 `Object.assign(be, ht)` 是因为它的数据是可变对象
                 （Vue reactive 能感知属性赋值）；我们照抄那一句会**静默失效** ——
                 map 里没变的元素还是 prev 的同一引用，React/NodeCard 判定"props 没变"就不重渲染，
                 现象正是"卡片进组了、组框却不包围"（用户 2026-11-17 实测）。 */
            const byIdNext = new Map(next.map((n) => [n.id, n]));
            const queue = [...touchedGroups];
            const seen = new Set<string>();
            const boundsPatch = new Map<string, Partial<NodeModel>>();
            while (queue.length) {
                const gid = queue.shift() as string;
                if (seen.has(gid)) continue;
                seen.add(gid);
                const g = byIdNext.get(gid);
                if (!g || g.kind !== "group") continue;
                const kids = next.filter((c) => c.groupId === gid);
                const b = groupBoundsOf(kids, visualH);
                if (b && groupBoundsChanged({ x: g.x, y: g.y, w: g.w, h: g.h }, b)) {
                    boundsPatch.set(gid, { ...b, updatedAt: Date.now() });
                }
                /* 组卡自己也有父组 → 父组同样要跟着长大（嵌套将来的路，现在就走通）*/
                if (g.groupId) queue.push(g.groupId);
            }
            if (!boundsPatch.size) return next;
            return next.map((n) => {
                const p = boundsPatch.get(n.id);
                return p ? { ...n, ...p } : n;
            });
        });
        if (denied) setToast(denied);
        /*
         * ★ 2026-11-17（用户口径）：**成员进出组 = 数据源变了，下游必须当场重算**。
         *
         * 用户原话：「从组里面移除一张卡片，对应该卡片数据即时消失；
         *            从外面塞进一张卡片，对应数据立马出现。两种方式都要实现，
         *            无需重新连线，即时反馈」。
         *
         * 为什么必须在这里显式触发（而不是靠 useEffect 依赖）：
         *   成员进出组**不改 connections**，所以那个 `useEffect([connections])` 根本不会跑；
         *   而我们的大架构是「数据现算、不存 inputs」，没有标的那种"同步维护 inputs"的机制
         *   会自动把变化推下去。所以只能由**这个动作本身**去叫下游重算 ——
         *   这也正是标的 `Op`/`Io` 的做法（事件驱动，不是 diff）。
         *
         * 为什么参数是「组 id」而不是成员 id：
         *   `downstreamOf` 认 `groupId` 这条隐式边（成员→组），所以传组 id 能直接
         *   沿组线找到下游；而 `groupProducer` 会按**当前**成员现算，
         *   所以移出/塞进的结果立刻生效。
         *
         * 只在真的发生了归属变化时才跑（touchedGroups 非空），没变化就什么都不做。
         */
        if (touchedGroups.size) {
            /*
             * ⚠ 时序坑（我第一版就踩了）：`nodesLiveRef` 是在 `useEffect` 里更新的，
             *   而 `setNodes` 是异步的 —— 此刻 ref 里还是**成员进出组之前**的旧快照。
             *   用它去重算，等于"拿旧成员表算新结果"，下游会算出旧值。
             *
             * 所以这里用**本次已算好的新节点表**（`prev` 应用 `updates` 之后的结果）
             * 作为计算快照：先算出 nextNodes，再让 ops 读它。
             */
            const nextNodes = nodes.map((n) => {
                const u = updates.get(n.id);
                return u ? { ...n, ...u, updatedAt: Date.now() } : n;
            });
            const ops: CanvasOps = {
                getNodes: () => nextNodes,
                getConnections: () => connections,
                patchNodes: (fn) => setNodes((p) => fn(p)),
                patchConnections: (fn) => setConnections((p) => fn(p)),
            };
            /* 用组 id 作起点：组线的下游 + 组内成员的直连下游都会被覆盖 */
            recomputeDownstream(ops, [...touchedGroups], {
                canvasId,
                ...(modelNumber ? { modelNumber } : {}),
            });
        }
        onSave();
    };

    /**
     * ★ 2026-11-17 **新建下游卡并自动连线**（照标的 `_4` L53589-53609）。
     *
     * 标的做法：
     *   · 位置 L53598-53601：`x = o.x + o.w + 56 + defaultW/2`、`y = o.y + 120`
     *     （落在源卡右侧、垂直略下移）
     *   · `Qg(type, pos, connectFromId)` 建卡并自动连线；连不上时明确提示
     *     （L53607 `已添加「X」，当前节点的输出类型不兼容，未自动连线`）
     *
     * 我们这边：
     *   · 落点用「源卡右边界 + 56」作**左上角**（不居中再反推，少一次换算）
     *   · 端口走 `pickLinkPorts`（连线端口的唯一实现），挑不出就不连线并提示
     *   · 建卡走 `createCardOfRegisteredType`（业务节点唯一建卡入口）
     */
    /**
     * ★ 2026-12-16 R1：「建卡（可选接在某张卡后面）」的**纯操作版**，新建下游菜单与画布 Agent 共用。
     *   逻辑与原 createAndConnectDownstream 逐行一致，只把 选中源 / 提示 / 关菜单 换成 参数 / 返回值。
     */
    const createCardCore = (
        type: string,
        label: string,
        opts: { fromNodeId?: string | null; x?: number; y?: number; title?: string; autoPlace?: boolean } = {},
    ): { ok: boolean; message: string; nodeId?: string; connected: boolean } => {
        const src = opts.fromNodeId ? nodes.find((n) => n.id === opts.fromNodeId) ?? null : null;
        if (opts.fromNodeId && !src) return { ok: false, message: `上游节点不存在：${opts.fromNodeId}`, connected: false };
        const created = createCardOfRegisteredType(type, 0, 0);
        if (!created) return { ok: false, message: `「${label}」未注册，无法创建`, connected: false };
        /*
         * ★ 2026-11-18 修「线连上了但数据没过去」。
         *
         * 根因：建卡时**没有写入 `params.business.role`**。
         *   `businessOf(node)` 把"没有 role"当成"不是业务数据"（有意的守卫），
         *   → 新卡没有 role → 下游 deriver 读不到它 → 数据永远不过去。
         *   放置通道那条路径（onPlacementClick L2183-2184）**建卡同批写 role**，
         *   这里当时漏了。规则来源仍是 businessFlow 的映射表（不在这里判断类型）。
         */
        const role = businessRoleOfType(type);
        const withRole = role ? withBusiness(created, { role }) : created;
        const titled = opts.title && opts.title.trim() ? { ...withRole, title: opts.title.trim().slice(0, 120) } : withRole;
        const placed =
            Number.isFinite(opts.x) && Number.isFinite(opts.y)
                ? { ...titled, x: Number(opts.x), y: Number(opts.y) }
                : src
                  ? { ...titled, x: src.x + src.w + 56, y: src.y + 120 }
                  : opts.autoPlace
                    ? { ...titled, ...nextFreePosition(nodes) }
                    : titled; /* 菜单入口无源时保持原行为 */
        let conn: ConnectionModel | null = null;
        if (src) {
            /*
             * ★ 2026-11-18 修「组卡连下游连不上」—— 根因两条，都不是"端口挑错了"：
             *
             * ① **组没有业务角色** → `pickLinkPorts` 第一句 `role = businessRoleOfType(upstreamType)`
             *    拿到 null，`allowed()` 恒 false，所有端口对都不合法 → 返回 null → 不建线。
             * ② **组没有自己的输出口**（`ports.ts:46` 写的是 `{ inputs: [], outputs: [] }`）
             *    → 即使角色对，`upstreamOutputs` 是空数组，找端口那层循环根本跑不起来。
             *
             * 修法（都按"组=成员"的既有语义，不新增规则）：
             *   · 角色/端口清单**穿透到成员**：用 `businessNodesOf`（与创建菜单、
             *     groupProducer 同一条穿透），组在契约上就是"它的成员"。
             *   · `fromPort` 用空串：组卡实际渲染的出口只有一个 `generic-out`，
             *     而**真实画布数据里组出发的线 `fromPort` 就是 ""**
             *     （查过 costpro_v2：`group→table fromPort="" toPort=""`），照现状对齐。
             *     `from` 仍是组卡 id —— 线从组卡出发，这正是"组代表成员输出"。
             *
             * `toPort` 用挑出来的真实端口（如核对表的 `rows`），线才能挂到目标卡口上。
             */
            /**
             * ★ 2026-11-20：端口清单改走**唯一入口**（与拖线同一份实现）。
             *
             * 原来这里自己算了一遍「组 → 成员 → effType → memberDef」，
             * 而拖线那处没算 —— 同一件事两处各写一次，漏一处就是
             * 「右键能连、拖线连不上」（用户实测的正是拖线这条路）。
             * 现在两边都调 upstreamPortsOf / downstreamPortsOf：
             *   · 组 → 穿透到成员端口（按 id 去重）
             *   · 单卡 → 自己的端口
             * 角色仍用 businessNodesOf 穿透（组=成员，语义不变）。
             */
            const isGroup = src.kind === "group";
            /*
             * ★ 2026-11-23 混角色组不能当上游（组线不可用）。
             *
             * 这里原来用 `businessNodesOf(src, nodes)[0]` 取第一个成员的类型 ——
             * 混角色时等于**随机挑一个**，会连到错误的类。
             * 与拖线路径（useConnectionDrag）用同一判据：成员角色必须唯一。
             *
             * 只影响"要不要自动连线"：**卡片照建**（用户点的是新建下游，不该因为
             * 组内混类就连卡都不给建），只是不连线并说明原因。
             */
            const srcMembers = isGroup ? businessNodesOf(src, nodes) : [];
            const srcRoles = srcMembers.map((m) => businessRoleOfType(m.nodeType)).filter(Boolean);
            const mixedGroup =
                isGroup && srcMembers.length > 0 &&
                (srcRoles.length !== srcMembers.length || new Set(srcRoles).size > 1);
            const effType = mixedGroup ? "" : String(srcMembers[0]?.nodeType ?? src.nodeType ?? "");
            const chosen = mixedGroup
                ? null
                : pickLinkPorts(
                      effType,
                      type,
                      upstreamPortsOf(src, nodes),
                      downstreamPortsOf(placed),
                      {},
                  );
            /*
             * ★ `fromPort: isGroup ? "" : chosen.fromPort` —— 组线不挂具体出端口，
             *   因为组没有自己的端口（端口属于成员）。这是既有口径，不改。
             */
            if (chosen) {
                conn = makeConnection({
                    from: src.id,
                    to: placed.id,
                    fromPort: isGroup ? "" : chosen.fromPort,
                    toPort: chosen.toPort,
                });
            }
        }
        setNodes((prev) => [...prev, placed]);
        if (conn) setConnections((prev) => [...prev, conn]);
        /*
         * ★ 2026-11-18 新卡要**立刻按当前来源算一次**（否则线有了、卡里是空的）。
         *
         * 为什么必须显式调：`recomputeDownstream` 把 seeds 排除在结果外，
         *   靠 nodes 变化那条 effect 只会重算"新卡的下游"，**新卡自己不算**，
         *   于是刚建的核对表停在初始状态（用户实测「线能连，数据没过去」）。
         * `recomputeNode` 就是"按当前来源算一个节点"的既有入口（卡片上的
         *   「重新提取」也走它），这里复用，不另写一遍 derive。
         *
         * 快照必须含**刚建的卡和刚建的线**：setState 是异步的，此刻 ref 里还没有它们。
         */
        if (conn) {
            const nextNodes = [...nodes, placed];
            const nextConns = [...connections, conn];
            const ops: CanvasOps = {
                getNodes: () => nextNodes,
                getConnections: () => nextConns,
                patchNodes: (fn) => setNodes((p) => fn(p)),
                patchConnections: (fn) => setConnections((p) => fn(p)),
            };
            recomputeNode(ops, placed.id, { canvasId, ...(modelNumber ? { modelNumber } : {}) });
        }
        setSelection([placed.id]);
        return {
            ok: true,
            nodeId: placed.id,
            connected: !!conn,
            message: src ? (conn ? `已添加并连接「${label}」` : `已添加「${label}」，但端口不兼容，未自动连线`) : `已添加「${label}」`,
        };
    };
    const createAndConnectDownstream = (type: string, label: string) => {
        const r = createCardCore(type, label, { fromNodeId: selection.length === 1 ? selection[0] : null });
        closeMenu();
        if (!r.ok || selection.length === 1) setToast(r.message);
    };

    /**
     *
     * ★ 2026-11-17 从 StageMinimap 的 onOrganize 回调里**抽出来**，因为现在有两个入口：
     *   ① 小地图/工具条的「整理」（作用域 = 当前选中，没选就整理全画布）
     *   ② 分组卡右键菜单的「一键整理分组内容」（L68460）—— 这个按钮之前**没有 handler**，
     *      点了什么都不发生（本项目明令禁止"界面有按钮、没报错、数据没动"）。
     *   两个入口共用这一个函数：算法、策略游标、存档、提示全在一处，不写第二套。
     *
     * 一键整理（源码 Qh L41552-41660）。
     *
     * 作用域不需要自己过滤组成员：organize.js 已移植标的的**归并规则**
     *   （L27 = 标的 L41570 `be.groupId || be.id`：选中的卡若属于某组，用组 id 代表它；
     *    L99 = 标的 L41642 整理后按成员包围盒重算组框，含 ±1px 防抖）。
     *   所以传组卡 id 进去，它就是"整理这个组的内部并重算它的框"。
     *
     * @param scopeIds 作用域（不传 = 当前选中；空数组 = 全画布）
     */
    /**
     * 把视口适配到一批卡片（小云雀 `eH` / `camera.fitView` 的等价实现）。
     *
     * 源码依据（`_xiaoyunque/all/302758.a7a34d6c3d.js` @11359363，整理入口）：
     *   r.commands.autoLayoutNodes({ strategy: t }).status !== "aborted"
     *     && (t === "directed-cluster" || t === "horizontal-directed-cluster" || t === "vertical-directed-cluster")
     *     && e.camera?.fitView({ nodeIds: 所有顶层节点, padding: 0.18, duration: 220, maxZoom: a.k9 })
     *
     * 常量（模块 732795）：k9 = i(1) = 1.4，而 `l(e) = round(e / 1.4 * 100)+"%"` → 1.4 是 UI 的 100%。
     * 我们 scale 1 = 100%，所以 maxZoom 1.4 → **maxScale 1.0**（单位换算，见 viewportFit 头注释）。
     *
     * ⚠ 关于 `duration: 220`：我们的视口是 `useState<Viewport>`，没有过渡层；
     *   硬做 rAF 插值会和用户拖拽/缩放抢同一个 state（动画把用户的输入覆盖回去）。
     *   所以这里**跳变**（duration 视为 0），效果是"一次性拉正"而不是平滑推进。
     *   放大本身仍然发生 —— 它来自 scale 从当前值变成"内容刚好占 73.5%"那个值。
     */
    const fitViewToCards = (ids: readonly string[], opts?: { padding?: number; maxScale?: number }) => {
        const el = stageRef.current;
        if (!el || !ids.length) return;
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const rects = ids
            .map((id) => byId.get(id))
            .filter((n): n is NodeModel => !!n)
            .map((n) => ({ x: n.x, y: n.y, w: n.w, h: visualHeightOf(n, measured[n.id] ?? null) }));
        const target = fitViewportOf({
            width: el.clientWidth,
            height: el.clientHeight,
            rects,
            padding: opts?.padding ?? 0.18,
            maxScale: opts?.maxScale ?? 1.0,
        });
        if (!target) return;
        setViewport(target);
    };

    /**
     * 画布级一键整理 —— **小云雀 autoLayoutNodes 的等价实现**（唯一模式）。
     *
     * ★ 2026-11-22 用户决定：
     *   「画布级一键整理，不要那么多模式了，直接对标小云雀算法，一个就好」
     *   所以这里删掉了原来的 5 连拍（directed/horizontal/vertical/grid/byCategory），
     *   固定调用 business/canvasAutoLayout.ts 里那一套（= 小云雀默认的左右导图分层）。
     *
     * ★ 这一版同时修掉了「组框与成员错位」的**根因**：
     *   小云雀是 `parentId` 树，子节点坐标**相对父节点**，所以挪动组卡时成员天然跟着走；
     *   我们是 `groupId` 扁平标签，成员坐标是**绝对值**。
     *   所以这里必须显式做两件事：
     *     ① 顶层节点（含组卡）按布局结果移动
     *     ② 组内成员按「所属组的位移量」整体平移（沿 groupId 上溯累加，支持嵌套组）
     *   这样组与成员的**相对关系不变** → 组框不需要重算，也不会分离。
     *
     * 旧实现为什么错：它只移动组卡（organizeCanvas 的作用域是"没有 groupId 的卡"），
     *   成员一个不动 → 每点一次整理，组框就与成员分开一格。
     */
    const runOrganize = (scopeIds?: string[], opts?: { silent?: boolean }): { ok: boolean; message: string; moved: number } => {
        const say = (m: string) => { if (!opts?.silent) setToast(m); };
        const scope = scopeIds !== undefined
            ? scopeIds
            : (connectivityScopeOf(selection, connections, nodes) ?? undefined);

        /* 投影：只要几何 + 身份（视觉高与组框计算保持同一口径）*/
        const layoutNodes = nodes.map((n) => ({
            id: n.id,
            x: n.x,
            y: n.y,
            w: n.w,
            h: visualHeightOf(n, measured[n.id] ?? null),
            groupId: n.groupId,
        }));

        const positions = canvasAutoLayout(
            layoutNodes,
            connections.map((c) => ({ from: c.from, to: c.to })),
            scope,
            undefined,
            "horizontal",
        );
        if (!positions || !positions.size) {
            say("没有需要整理的节点。");
            return { ok: false, message: "没有需要整理的节点。", moved: 0 };
        }

        setNodes((prev) => {
            const byId = new Map(prev.map((n) => [n.id, n]));
            /* ① 组卡的位移量（布局结果 vs 当前位置）*/
            const groupDelta = new Map<string, { dx: number; dy: number }>();
            for (const [id, p] of positions) {
                const n = byId.get(id);
                if (n && n.kind === "group") groupDelta.set(id, { dx: p.x - n.x, dy: p.y - n.y });
            }
            return prev.map((n) => {
                /* ② 顶层节点：直接落位 */
                const p = positions.get(n.id);
                if (p) return { ...n, x: p.x, y: p.y, updatedAt: Date.now() };
                /* ③ 成员：按所属组位移平移（沿 groupId 上溯累加，含嵌套组）*/
                if (!n.groupId) return n;
                let gid: string | undefined = n.groupId;
                let dx = 0;
                let dy = 0;
                const seen = new Set<string>();
                while (gid && !seen.has(gid)) {
                    seen.add(gid);
                    const d = groupDelta.get(gid);
                    if (d) {
                        dx += d.dx;
                        dy += d.dy;
                    }
                    gid = byId.get(gid)?.groupId;
                }
                return dx || dy ? { ...n, x: n.x + dx, y: n.y + dy, updatedAt: Date.now() } : n;
            });
        });
        say(`已整理 ${positions.size} 个节点`);
        /*
         * ★ 整理后视口适配（小云雀紧接着 fitView）。目标 = 所有**顶层**节点，
         *   不是本次整理的作用域 —— 源码里就是 `filter(parentId === null)` 全集。
         */
        fitViewToCards(nodes.filter((n) => !n.groupId).map((n) => n.id));
        onSave();
        return { ok: true, message: `已整理 ${positions.size} 个节点`, moved: positions.size };
    };

    /**
     * ★ 2026-11-17（P4）：组卡「一键整理分组内容」—— 照标的 `FA` L50934-50969。
     *
     * ⚠ **不能**复用上面的 `runOrganize`（我先前的错）：
     *   画布整理 `Qh` 的作用域是 `cards.filter(be => !be.groupId && …)`（L41608），
     *   组内成员因为带 groupId 被**整体排除** → 接过去就是"点了提示成功、其实什么都没排"。
     *   标的给组单开了 `FA`：自适应**网格**，完全不看连线（组里的卡之间本来就没线）。
     *
     * 排布公式全在 business/groupRules.groupGridArrange（P1 已改为走 groupOrderOf），
     * 这里只做文档写入 + 提示（文案也照标的 L50940 / L50968）。
     */
    const arrangeGroupContents = (groupId: string) => {
        const group = nodes.find((n) => n.id === groupId && n.kind === "group");
        if (!group) return;
        /*
         * ★ 2026-11-21 规则（不是 UI 补丁）：折叠态排列**在算法入口返回**。
         *
         * 小云雀其实照排不误 —— ip() 只查 children 数组、不看 collapsed，
         *   它"看着没反应"是折叠卡 CSS 固定 320×180 把数据变化盖住了。
         *   靠渲染巧合来"看不见"很脆：哪天折叠卡改成按内容自适应，尺寸就会突然跳。
         * 用户口径「应该算法在这种情况下就是没有反应」
         *   → 判据放这里，成为排列的**唯一前置条件**，UI 层不再各自加 disabled。
         */
        if (isGroupCollapsed(group)) return;
        const members = nodes.filter((n) => n.groupId === groupId && n.kind !== "group");
        if (!members.length) {
            setToast("分组内没有需要整理的节点"); // 标的 L50940
            return;
        }
        const visualH = (n: NodeModel) => visualHeightOf(n, measured[n.id] ?? null);
        /*
         * ★ 2026-11-22 **排版基准 = 成员自己的包围盒**，不是组框的旧 x/y。
         *
         * 原来用 `groupGridArrange({ x: group.x, y: group.y })` —— 成员被排到组框内部，
         *   于是「组框 x 脏了」这件事**永远修不回来**（整理只管 w/h）。
         *   用户实测：组框 x 比成员左边界右了 269px（历史漂移累积），点整理不动。
         *
         * 改成先按成员实际位置算正确框 base，再以 base 为基准排：
         *   成员落位 = base.x + PAD = (minX - PAD) + PAD = minX  → 成员几乎不动
         *   重算 groupBoundsOf → x = minX - PAD = base.x        → 组框被拉正
         * 实测 4 人组：x 从 -6491 修到 -6760（= minX-18），再排漂移 0。
         */
        const base = groupBoundsOf(members, visualH);
        if (!base) return;
        const grid = groupGridArrange(
            { x: base.x, y: base.y },
            members.map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: visualH(n) })),
        );
        if (!grid) return;
        const posById = new Map(grid.positions.map((p) => [p.id, p]));
        setNodes((prev) => {
            const moved = prev.map((n) => {
                const p = posById.get(n.id);
                return p ? { ...n, x: p.x, y: p.y, updatedAt: Date.now() } : n;
            });
            /*
             * ★ 收尾写**完整框**（x/y/w/h），不是只写 w/h。
             *
             * 标的 FA（L50963-50964）只写 w/h，是因为它同时把成员排到 `t.x + 18` ——
             *   成员绝对位置被强制覆盖，组框 x 自然还对得上。
             * 但我们的组框 x 可能是历史脏值（拖拽/旧版本漂移），只写 w/h 就永远固化它。
             * 用 groupBoundsOf 反推：成员已排在 base.x + 18 → 反推 x = base.x，
             *   既有标的的落位语义，又能自愈脏框。
             */
            const g = moved.find((n) => n.id === groupId);
            if (!g) return moved;
            const kids = moved.filter((c) => c.groupId === groupId);
            const b = groupBoundsOf(kids, visualH);
            if (!b) return moved;
            return moved.map((n) => (n.id === groupId ? { ...n, ...b, updatedAt: Date.now() } : n));
        });
        setToast(`已整理分组内 ${members.length} 个节点`); // 标的 L50968
        onSave();
    };

    /**
     * ★ 2026-11-21 **按指定布局排列组内成员**（等价小云雀 arrangeNodes 的 5 种策略）。
     *
     * 与 arrangeGroupContents 的区别：
     *   · arrangeGroupContents = 右键「整理」（标的 FA 的网格树形排布）
     *   · 本函数 = 工具条「排列」下拉里选的具体布局（标的 arrangeNodes）
     *   小云雀也是两条路径，不能合并。
     *
     * ⚠ 排完必须重算组框（groupBoundsOf），否则就是「成员动了组框不动」那个 bug 的翻版。
     */
    /**
     * ★ 2026-11-21 **整理下拉：按选定布局排列组内成员**
     *
     * ══════════ 逐条对齐小云雀 arrangeNodes（模块 405226）══════════
     * 源码结构：
     *   arrangeNodes(ids, layout, options) {
     *     const scope = h(nodes, ids);          // 解析作用域
     *     if (!scope) return;                    // ★ 静默返回，不提示
     *     if (导图族) {
     *       const hasInnerEdge = 成员之间有连线?
     *       positions = hasInnerEdge
     *         ? H(nodes, edges, ids, {strategy})  // ★ 真图分层
     *         : f(nodes, ids, 轴相反, F()的gap)   // ★ 轴相反 + qy 偏移
     *     } else {
     *       f(nodes, ids, layout, options);       // 简单行列/宫格
     *     }
     *     Q(nodes, scope.parentId);               // 重算组框
     *   }
     *
     * ══════════ 我上一版的三处不对齐（已修）══════════
     *   ① 加了「至少两个节点」toast —— 源码静默 return，不提示
     *   ② 导图分层用 y 坐标聚类 —— 源码用**真实连线**做拓扑分层
     *   ③ 组内无连线时没走「轴相反 + qy(40) 偏移」这条退化路径
     */
    const arrangeGroupContentsByLayout = (groupId: string, layout: ArrangeLayout) => {
        if (!canEdit) return;
        const group = nodes.find((n) => n.id === groupId && n.kind === "group");
        if (!group) return;                                  // 等价 `if (!scope) return`
        /*
         * ★ 2026-11-21 规则（不是 UI 补丁）：折叠态排列**在算法入口返回**。
         *
         * 小云雀其实照排不误 —— ip() 只查 children 数组、不看 collapsed，
         *   它"看着没反应"是折叠卡 CSS 固定 320×180 把数据变化盖住了。
         *   靠渲染巧合来"看不见"很脆：哪天折叠卡改成按内容自适应，尺寸就会突然跳。
         * 用户口径「应该算法在这种情况下就是没有反应」
         *   → 判据放这里，成为排列的**唯一前置条件**，UI 层不再各自加 disabled。
         */
        if (isGroupCollapsed(group)) return;
        const members = nodes.filter((n) => n.groupId === groupId && n.kind !== "group");
        /* 等价 h() 的 `return r.length >= 2 ? {...} : void 0`：不足 2 个静默返回 */
        if (members.length < 2) return;

        const visualH = (n: NodeModel) => visualHeightOf(n, measured[n.id] ?? null);
        /* ★ 同上：排版基准用【成员算出的框】，不用组框旧值（脏框一次即修）*/
        const base = groupBoundsOf(members, visualH);
        if (!base) return;
        const rects = members.map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: visualH(n) }));
        const memberIds = new Set(members.map((n) => n.id));

        /* ★ 组内成员之间的连线（等价源码的 `Object.values(edges).some(...)` 判定）*/
        const innerEdges = connections.filter(
            (c) => memberIds.has(c.from) && memberIds.has(c.to) && c.from !== c.to,
        );

        let positions: { id: string; x: number; y: number }[];
        if (layout === "horizontal-directed-cluster" || layout === "vertical-directed-cluster") {
            const horizontal = layout === "horizontal-directed-cluster";
            if (innerEdges.length > 0) {
                /* ① 有连线 → 真图分层（拓扑 + 最长路径），等价 H() */
                positions = arrangePositions(rects, layout, { levels: layeringOf(members.map((m) => m.id), innerEdges) });
            } else {
                /*
                 * ② 无连线 → 源码退化到 f()，但**轴相反**：
                 *     horizontal-directed-cluster → f(..., "vertical")
                 *     vertical-directed-cluster   → f(..., "horizontal")
                 *   然后用 F() 的 gap，最后各 + qy(40) 偏移。
                 */
                const opposite = horizontal ? "vertical" : "horizontal";
                const dcGap = horizontal ? GAP_F_DC_HORIZONTAL : GAP_F_DC_VERTICAL;
                const flat = arrangeSimple(rects, opposite, {
                    horizontalGap: dcGap.horizontalGap,
                    verticalGap: dcGap.verticalGap,
                });
                /*
                 * ★ 2026-11-22 修「按连线分层排列后组框与成员错位」。
                 *
                 * 原来这里用 GROUP_PAD_LIKE（= 40，照标的 `Z.qy`）当偏移量。
                 *   但组框重算走 `groupBoundsOf`，口径是 **PAD=18 / HEAD=52**。
                 *   两者不匹配 → 每排一次，成员相对组框的左上留白就从 (18,70) 变成 (40,40)，
                 *   于是组框**右移 22px、上移 30px**，反复点一直漂（用户截图即此现象）。
                 *
                 * 为什么用 (18, 70) 而不是标的的 40：
                 *   标的自己也不一致 —— `FA`（一键整理）落位是 `t.y + 52 + 18` = **70**，
                 *   而 `arrangeNodes` 无连线分支用 **40**。
                 *   用户实测「整理不错位、排列错位」，正是这个不一致。
                 *   更关键：我们组卡有 52px 标题栏，成员从 40 起会**压住标题栏**。
                 *   所以统一到 (PAD, HEAD+PAD) = (18, 70)：与整理一致、与组框公式自洽、不压标题栏。
                 *
                 * 坐标系差异仍然保留说明：源码子节点是相对坐标，直接加 qy 即可；
                 *   我们是绝对坐标，必须再加 group.x / group.y，否则整组被拉到原点附近。
                 */
                const minX = Math.min(...flat.map((p) => p.x));
                const minY = Math.min(...flat.map((p) => p.y));
                positions = flat.map((p) => ({
                    id: p.id,
                    x: base.x + (p.x - minX) + GROUP_PAD,
                    y: base.y + (p.y - minY) + GROUP_HEAD + GROUP_PAD,
                }));
            }
        } else {
            /* ③ 水平/垂直/宫格 → 直接 f()，等价源码 `f(s, o.ids, r, i)` */
            positions = arrangeSimple(rects, layout);
        }

        if (!positions.length) return;
        const posById = new Map(positions.map((p) => [p.id, p]));

        setNodes((prev) => {
            const moved = prev.map((n) => {
                const p = posById.get(n.id);
                return p ? { ...n, x: p.x, y: p.y, updatedAt: Date.now() } : n;
            });
            /* ★ 等价 Q(nodes, parentId)：排完必须重算组框 */
            const g = moved.find((n) => n.id === groupId);
            if (!g) return moved;
            const kids = moved.filter((n) => n.groupId === groupId);
            const b = groupBoundsOf(kids, visualH);
            if (!b || !groupBoundsChanged({ x: g.x, y: g.y, w: g.w, h: g.h }, b)) return moved;
            return moved.map((n) => (n.id === groupId ? { ...n, ...b, updatedAt: Date.now() } : n));
        });
        onSave();
    };

    /**
     * ★ 2026-11-21 **折叠 / 展开组**（等价移植小云雀 `setGroupCollapsed`，模块 405226）。
     *
     * ══════════ 小云雀的做法 ══════════
     *   setGroupCollapsed(nodeId, collapsed) 走 transact：
     *     ① 改组节点本身（$E）
     *     ② data.collapsed 同步到资产
     *     ③ **data.expandedSize 记住折叠前尺寸**（C7），展开时恢复
     *
     * ══════════ 我们的等价实现 ══════════
     *   几何算法全在 groupRules.groupCollapseGeometry（纯函数，可断言）；
     *   这里只做两件事：读当前状态、把结果写回节点。**不在这里算几何**。
     *
     * 为什么展开优先用 expandedSize 而不是"按成员重算"：
     *   成员可能被移动过，重算会让组变大变小（用户会发现"展开后组尺寸变了"）。
     *   小云雀专门存 expandedSize 就是为这个。照搬。
     *
     * 界面反馈：折叠后成员不渲染（见 positionedNodes / groupRules.isHiddenByCollapse），
     *   展开后会看到成员回到原位 —— 因为它们从没被移动过，只是不渲染。
     */
    const toggleGroupCollapsed = (groupId: string) => {
        if (!canEdit) return;
        const group = nodes.find((n) => n.id === groupId && n.kind === "group");
        if (!group) return;
        const display = groupDisplayOf(group);
        const nextCollapsed = !(display.collapsed === true);
        const visualH = (n: NodeModel) => visualHeightOf(n, measured[n.id] ?? null);
        /* 展开但没记 expandedSize 时的兜底：按成员重算（老数据/异常才走这里）*/
        const kids = nodes.filter((n) => n.groupId === groupId);
        const fallback = groupBoundsOf(kids, visualH) ?? undefined;
        const next = groupCollapseGeometry({
            current: { x: group.x, y: group.y, w: group.w, h: group.h },
            display,
            nextCollapsed,
            fallbackExpanded: fallback,
        });
        /* 组卡写回（唯一一处）：几何 + params.business.group */
        const applyTo = (n: NodeModel): NodeModel => {
            if (n.id !== groupId) return n;
            const params = { ...(n.params ?? {}) } as Record<string, unknown>;
            const business = { ...((params.business as Record<string, unknown>) ?? {}) };
            business.group = next.display;
            params.business = business;
            return { ...n, ...next.bounds, params, updatedAt: Date.now() };
        };
        setNodes((prev) => prev.map(applyTo));
        /*
         * ★ 2026-11-24 折叠后把被藏起来的成员从选中里去掉（同一个 applyTo 算出折叠后的节点）。
         *   不去掉 → 选中集里留着看不见的卡：Delete 会删掉它们、拖动会带走它们、打组报跨层。
         *   展开不会藏卡，跳过。
         */
        if (nextCollapsed) {
            const after = nodes.map(applyTo);
            setSelection((prev) => visibleSelectionOf(prev, after));
        }
        setToast(nextCollapsed ? "已折叠分组" : "已展开分组");
        onSave();
    };

    /**
     * ★ 2026-11-21 **组背景色**（用户要求：与便签共用同一张色板）。
     *
     * 色板唯一来源 = CardQuickMenu.STICKY_COLORS（id + background + foreground）。
     * 这里只写 `params.business.group.background = colorId`，
     * 具体色值由渲染层用同一张表查（不在数据里存 RGB —— 存 id 才能跟随主题/色板更新）。
     *
     * 传空字符串 = 恢复默认（不设背景）。
     */
    const setGroupBackground = (groupId: string, color: string) => {
        if (!canEdit) return;
        /*
         * ★ 2026-11-21 语义修正：参数从「色板 id」改为「CSS 色值」。
         *
         * 为什么改：小云雀把色值直接写进 `node.style.background`（模块 509171 的 PN），
         *   色板项没有 `color` 的 default 表示"清除"。照此对齐后，
         *   数据里存的是**可直接渲染的色值**，渲染层不必再反查色板
         *   （反查只用于弹窗高亮，见 groupBackgroundOptionOf）。
         *
         * 安全：走 isSafeGroupBackground 校验，拒绝 url()/var()/image-set() 注入
         *   （等价小云雀 HB 的做法）。非法值视为"清除"，不写入。
         */
        const next = isSafeGroupBackground(color) ? color.trim() : "";
        setNodes((prev) =>
            prev.map((n) => {
                if (n.id !== groupId || n.kind !== "group") return n;
                const params = { ...(n.params ?? {}) } as Record<string, unknown>;
                const business = { ...((params.business as Record<string, unknown>) ?? {}) };
                const display = { ...groupDisplayOf(n) };
                if (next) display.background = next;
                else delete display.background;
                business.group = display;
                params.business = business;
                return { ...n, params, updatedAt: Date.now() };
            }),
        );
        onSave();
    };

    /**
     * 标签的**唯一写入口**（与 setGroupBackground 同一模式）：
     *   只读拦截 → business/nodeLabels.applyLabelCommand（纯函数）→ 写回目录与节点 → 存盘。
     * 返回 null = 成功；否则返回给面板显示的错误文案（文案来自规则层）。
     */
    const runLabelCommand = (cmd: LabelCommand): string | null => {
        if (!canEdit) return "只读";
        let next: { catalog: CanvasNodeLabelCatalog | undefined; nodes: NodeModel[] };
        try {
            next = applyLabelCommand({ catalog: nodeLabels, nodes }, cmd);
        } catch (err) {
            return err instanceof Error ? err.message : String(err);
        }
        setNodeLabels(next.catalog);
        if (next.nodes !== nodes) setNodes(next.nodes);
        onSave();
        return null;
    };
    /**
     * 每张卡的已解析标签（外框/面板用）。没标签的卡共用同一个空数组，
     * MemoNodeCard 的浅比较才不会因为"新数组"把所有卡都重渲染。
     */
    const labelsById = useMemo(() => {
        const map = new Map<string, CanvasNodeLabel[]>();
        for (const n of nodes) {
            if (!n.labelRefs) continue;
            const list = labelsOfNode(nodeLabels, n.labelRefs);
            if (list.length) map.set(n.id, list);
        }
        return map;
    }, [nodes, nodeLabels]);

    /*
     * ★ 2026-12-14 视口裁剪（对照 DXOS：只挂视口 + 余量内的卡，其它卡只活在模型里）。
     *
     * 边界：裁剪只影响"渲染哪些卡的 DOM"。框选 / 吸附（visibleCards）、小地图、连线、组框、
     *   整理、撤销重做、复制粘贴、搜索定位 —— 全部继续读 positionedNodes / nodes（模型几何）。
     * 钉住（无论在不在视口内都挂载）：选中的卡、选中组的全部后代（拖组时成员要跟着走）、
     *   所有组卡（组框覆盖面大，数量少）、设置/标签面板/展开/全屏表格/拖放目标/磁吸目标、
     *   键盘焦点所在的卡；以及需要重新测量高度的 LLM 卡（见 CardCullingStore.measureKeys）。
     */
    const cullingStore = useMemo(() => new CardCullingStore(), []);
    useEffect(() => () => cullingStore.cancelFrames(), [cullingStore]);
    const [focusedCardId, setFocusedCardId] = useState<string | null>(null);
    useEffect(() => {
        const el = stageRef.current;
        if (!el) return;
        const cardOf = (t: EventTarget | null) =>
            t instanceof Element ? t.closest(".node[data-card-id]")?.getAttribute("data-card-id") ?? null : null;
        const onIn = (e: FocusEvent) => setFocusedCardId(cardOf(e.target));
        const onOut = (e: FocusEvent) => setFocusedCardId(cardOf(e.relatedTarget));
        el.addEventListener("focusin", onIn);
        el.addEventListener("focusout", onOut);
        return () => {
            el.removeEventListener("focusin", onIn);
            el.removeEventListener("focusout", onOut);
        };
    }, []);
    const cullItems = useMemo<CullItem[]>(
        () =>
            positionedNodes.map((n) => ({
                id: n.id,
                x: n.x,
                y: n.y,
                w: n.w,
                h: visualHeightOf(n, measured[n.id] ?? null),
                cost: n.kind === "sticky" || n.kind === "prompt" || n.kind === "junction" ? 1 : 4,
            })),
        [positionedNodes, measured],
    );
    const cullPinned = useMemo(() => {
        const pin = new Set<string>(selection);
        for (const id of [settingsCardId, labelPanelCardId, expandedCardId, tableFullscreenId, dropTarget, connDrag.linkTarget.cardId, connDrag.drag?.fromId, connDrag.reverse?.toId, focusedCardId]) {
            if (id) pin.add(id);
        }
        const selectedGroups = new Set(selection);
        const byId = new Map<string, NodeModel>();
        for (const n of nodes) if (!byId.has(n.id)) byId.set(n.id, n);
        for (const n of nodes) {
            if (n.kind === "group") pin.add(n.id);
            if (!selectedGroups.size) continue;
            /* 沿 groupId 上溯（防环）：任一祖先被选中 → 拖动时会跟着走 → 钉住 */
            let gid = n.groupId;
            const seen = new Set<string>();
            while (gid && !seen.has(gid)) {
                if (selectedGroups.has(gid)) {
                    pin.add(n.id);
                    break;
                }
                seen.add(gid);
                gid = byId.get(gid)?.groupId;
            }
        }
        return pin;
    }, [nodes, selection, settingsCardId, labelPanelCardId, expandedCardId, tableFullscreenId, dropTarget, connDrag.linkTarget.cardId, connDrag.drag?.fromId, connDrag.reverse?.toId, focusedCardId]);
    /* LLM 测量钥匙：节点本身 + 连线集合 + 上游闭包（经连线逆向传递）里每个节点的引用 */
    const llmMeasureKeys = useMemo(() => {
        const keys = new Map<string, readonly unknown[]>();
        const llms = nodes.filter((n) => n.kind === "llm" && ((n.params as { protocolParams?: { llmManualSize?: unknown } } | undefined)?.protocolParams?.llmManualSize !== true));
        if (!llms.length) return keys;
        const byId = new Map<string, NodeModel>();
        for (const n of nodes) if (!byId.has(n.id)) byId.set(n.id, n);
        const incoming = new Map<string, string[]>();
        for (const c of connections) {
            const list = incoming.get(c.to);
            if (list) list.push(c.from);
            else incoming.set(c.to, [c.from]);
        }
        for (const n of llms) {
            const key: unknown[] = [n, connections];
            const seen = new Set<string>([n.id]);
            const stack = [...(incoming.get(n.id) ?? [])];
            while (stack.length) {
                const id = stack.pop()!;
                if (seen.has(id)) continue;
                seen.add(id);
                key.push(byId.get(id));
                for (const up of incoming.get(id) ?? []) stack.push(up);
            }
            keys.set(n.id, key);
        }
        return keys;
    }, [nodes, connections]);
    /*
     * 远景 LOD（已提交视口的缩放比，带滞回）：未钉住的卡只渲染 NodeLod 占位。
     *   仍是真实的 article[data-card-id] —— 点选 / 拖动 / 框选 / 双击 行为不变，只是不画端口和正文。
     *   ref 只记"上一次的判定"，同一输入多次求值结果相同（StrictMode 安全）。
     */
    const overviewRef = useRef(false);
    const overview = useMemo(() => {
        const o = nextOverview(overviewRef.current, viewport.scale, countNearby(cullItems, viewport, size));
        overviewRef.current = o;
        return o;
    }, [viewport, size, cullItems]);
    useLayoutEffect(() => {
        cullingStore.setOverview(overview);
        cullingStore.setSize(size);
        cullingStore.setViewport(viewport);
        cullingStore.setItems(cullItems);
        cullingStore.setPinned(cullPinned);
        cullingStore.setMeasureKeys(llmMeasureKeys);
    }, [cullingStore, overview, size, viewport, cullItems, cullPinned, llmMeasureKeys]);

    /*
     * ★ 2026-12-14 连线命中层 / 小地图的**引用稳定**入参（增量更新）。
     *   之前每次舞台渲染（框选每帧、选中变化…）都传新数组/新函数 → 两者每帧全量重渲染。
     *   现在入参只在真正的数据变化时换引用；回调走 latest ref（行为与原箭头函数一致）。
     */
    const geoCards = useMemo(() => nodes.map(toGeoCard), [nodes]);
    const connVisualH = useCallback(
        (c: GeoCard) => {
            const n = nodeIndex.get(c.id);
            return n ? visualHeightOf(n, measured[n.id] ?? null) : c.h;
        },
        [nodeIndex, measured],
    );
    const connDraftFwd = useMemo(
        () => (connDrag.drag ? { from: connDrag.drag.fromId, fromPort: connDrag.drag.fromPort, x: connDrag.drag.x, y: connDrag.drag.y } : null),
        [connDrag.drag],
    );
    const connDraftRev = useMemo(
        () => (connDrag.reverse ? { to: connDrag.reverse.toId, toPort: connDrag.reverse.toPort, x: connDrag.reverse.x, y: connDrag.reverse.y } : null),
        [connDrag.reverse],
    );
    /* 命中层的连线裁剪：≥ CONN_CULL_MIN 条才裁（与停手防闪的 80 张卡同一口径），世界坐标 = 视口 + 余量 */
    const connCullRect = useMemo(() => {
        if (connections.length < CONN_CULL_MIN || size.w <= 0 || size.h <= 0) return null;
        return inflateRect(visibleWorldRect(viewport, size), MARGIN_PX / (viewport.scale || 1));
    }, [connections.length, viewport, size]);
    const connHandlers = useRef({ select: (_id: string) => {}, remove: (_id: string) => {} });
    connHandlers.current = {
        select: (id) => setSelectedConnection(id),
        remove: (id) => {
            // 源码 Vb(id)：按 id 移除；写入统一走意图层（后端提交钩子在此）
            void dispatchIntent(
                {
                    getNode: () => undefined,
                    updateNode: () => {},
                    getConnections: () => connections,
                    updateConnections: (updater) => setConnections((prev) => updater(prev) as ConnectionModel[]),
                },
                { type: "connection.remove", id },
            );
            setSelectedConnection((cur) => (cur === id ? null : cur));
        },
    };
    const onConnSelect = useCallback((id: string) => connHandlers.current.select(id), []);
    const onConnDelete = useCallback((id: string) => connHandlers.current.remove(id), []);
    const minimapNodes = useMemo(() => positionedNodes.map(toMinimapNode), [positionedNodes]);
    const minimapHandlers = useRef({ toggle: () => {}, organize: () => {}, panTo: (_x: number, _y: number) => {} });
    minimapHandlers.current = {
        toggle: () => setMinimapCollapsed((v) => !v),
        organize: () => runOrganize(),
        panTo: (worldX, worldY) => {
            // 源码 d6：viewport.x = stageW/2 - worldX*scale
            setViewport((v) => ({ ...v, x: size.w / 2 - worldX * v.scale, y: size.h / 2 - worldY * v.scale }));
        },
    };
    const onMinimapToggle = useCallback(() => minimapHandlers.current.toggle(), []);
    const onMinimapOrganize = useCallback(() => minimapHandlers.current.organize(), []);
    const onMinimapPanTo = useCallback((x: number, y: number) => minimapHandlers.current.panTo(x, y), []);

    /**
     * 框选结果交给 Agent（标的 mC）：只交最外层 —— 组被选中时去掉它的成员（与打组"选中归一"同一口径）。
     *   交完由宿主关掉框选模式（onNodesPicked 里 setNodePicking(false)）。
     */
    const reportPicked = (ids: readonly string[]) => {
        const set = new Set(ids);
        const byId = new Map(nodes.map((n) => [n.id, n] as const));
        const outer = ids.filter((id) => {
            let g = byId.get(id)?.groupId;
            const seen = new Set<string>();
            while (g && !seen.has(g)) {
                if (set.has(g)) return false;
                seen.add(g);
                g = byId.get(g)?.groupId;
            }
            return true;
        });
        onNodesPicked?.(outer);
    };
    useViewportInteraction(stageRef, viewport, setViewport, tool, {
        /*
         * ★ 2026-11-25 交互态 → 连线 DPR（标的 Qm :45772）。
         *   开始：置标志并立刻以 DPR 1 重画一次（之后整个交互期间画布只被 camera-layer 拉伸，不再重画）；
         *   结束：只清标志 —— 紧随其后的视口提交会触发 painter 的 layoutEffect，满 DPR 重画一次。
         *   结束时再顺手做停手防闪（标的 Z5 :45947）。
         */
        /* 交互中的临时视口 → 裁剪提前挂上即将进入视口的卡（越出覆盖区才重算）*/
        onTransientViewport: (vp) => cullingStore.setViewport(vp, true),
        onInteracting: (active) => {
            viewportInteractingRef.current = active;
            if (active) connPainter.repaint();
            else settleAfterViewport();
        },
        // 吸附必须用**实时**节点坐标（原来用静态 DEMO_NODES，拖过之后吸附基准就错了）
        // 投影唯一实现见 cardProjections.toSnapCard
        cards: () => nodes.map(toSnapCard),
        /* 画面上看得见的卡 = 渲染入口 positionedNodes（框选 / 吸附只认这些，见 groupRules.isHiddenByCollapse）*/
        visibleCards: () => positionedNodes.map(toSnapCard),
        selection: () => selection,
        onMarquee: setMarquee,
        /**
         * ★ 2026-11-21 点画布空白 = 退出核对模式（用户定：取消路径 C）。
         *
         * 为什么挂在这里：`onSelection` 是画布"空白单击清选中"的**唯一入口**
         *   （useViewportInteraction 的抓手态单击、以及拖框空白处都会走到它）。
         * 在这里顺带清高亮身份，用户"点空白 → 放大窗消失/框消失"符合直觉；
         * 不这么做就会留下"卡片没选中了、但放大窗还挂着"的错位状态。
         */
        onSelection: (ids) => {
            setSelection(ids);
            if (nodePicking) reportPicked(ids);
            /* 选中被清空 → 同时退出核对模式（清高亮 = 门关闭）*/
            if (ids.length === 0) setHighlightedRid(null);
            /* 选中被清空 → 同时关标签面板 */
            if (ids.length === 0) setLabelPanelCardId(null);
        },
        onSelect: (ids) => {
            setSelection(ids);
            if (nodePicking) reportPicked(ids);
        },
        onDragStart: (ids) => {
            dragBase.current = Object.fromEntries(
                ids.map((id) => [id, positions[id] ?? { x: 0, y: 0 }]),
            );
        },
        /**
         * 源码 mb(t, 0, 0)（L64941）：Alt 拖动时在原地克隆一份，之后再拖的是副本。
         * 简化等价：给选中卡换新 id 追加一份（位置不变），并把拖拽目标切到副本。
         */
        onDuplicateOnDrag: () => {
            const picked = nodes.filter((n) => selection.includes(n.id));
            if (!picked.length) return;
            const idMap = new Map(picked.map((c) => [c.id, crypto.randomUUID?.() || `c_${Date.now()}_${Math.random().toString(36).slice(2)}`]));
            const now = Date.now();
            const clones = picked.map((c, i) => ({ ...c, id: idMap.get(c.id)!, createdAt: now + i, updatedAt: now + i }));
            setNodes((prev) => [...prev, ...clones]);
            setSelection(clones.map((c) => c.id));
        },
        /**
         * 拖动移动。
         *
         * ★ 2026-11-11：拖动过程中**不再走这里**（那时只改 DOM transform，见 transientDrag.ts）。
         *   松手时调用一次，带 items（最终坐标）→ 一次性写进数据。
         *   没有 items 的旧调用仍按 dx/dy 平移（保留兼容）。
         */
        onDragMove: (ids, dx, dy, items) => {
            if (items && items.length) {
                /* ★ 2026-11-17（S6-2）：同一批最终坐标先提交分组归属，再写位置 —— 见 commitGroupMembership */
                commitGroupMembership(items);
                const byId = new Map(items.map((it) => [it.id, it]));
                setNodes((prev) =>
                    prev.map((n) => {
                        const it = byId.get(n.id);
                        return it ? { ...n, x: it.x, y: it.y } : n;
                    }),
                );
                return;
            }
            const baseMap = dragBase.current;
            if (!baseMap) return;
            setNodes((prev) =>
                prev.map((n) => {
                    if (!ids.includes(n.id)) return n;
                    const base = baseMap[n.id];
                    return base ? { ...n, x: base.x + dx, y: base.y + dy } : n;
                }),
            );
        },
        /**
         * 拖动中的临时位移 → **只驱动连线重绘**，不动数据。
         *
         * 为什么需要它：卡片位置靠 DOM transform 变了，但连线是 canvas 画的、
         *   读的是 nodes 里的坐标 → 不更新就会"线停在原地"。
         *   这里把位移记下来，让连线的 anchor 计算加上它，实现"线和卡一起动"。
         */
        onDragTransient: (ids, dx, dy) => {
            /*
             * 照标的 s0 L64971-64985：
             *   ① 记位移（对应 jP 里 wi.dx/dy 的更新）
             *   ② 直接请求重绘（对应 Qm(Vd)），不经过 React
             */
            dragTransientRef.current = { ids: new Set(ids), dx, dy };
            dragRepaintRef.current?.();
            /*
             * ★ 2026-11-17（S6-3）：拖动中算"现在压着哪个组框"，用于绿色高亮。
             *   照标的 L64986-64990 —— `if (Cn.value !== k) Cn.value = k`：**只在变化时写**，
             *   否则每帧 setState 会把整棵卡片树重渲染（拖动就卡了）。
             *   这里只是视觉；真正入组以松手时的 commitGroupMembership 为准
             *   （标的也是拖动用 HE、提交用 vC，两边同一判据但各算一次）。
             */
            const byId = new Map(nodes.map((n) => [n.id, n]));
            const groupRects = nodes
                .filter((n) => n.kind === "group")
                .map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: visualHeightOf(n, measured[n.id] ?? null) }));
            let hit: string | null = null;
            if (groupRects.length) {
                /* 标的用单值 Cn（一次只高亮一个组）；多选时以第一张非组卡为准 */
                const card = ids.map((id) => byId.get(id)).find((n) => n && n.kind !== "group");
                if (card) {
                    const g = groupHitOf(
                        { id: card.id, x: card.x + dx, y: card.y + dy, w: card.w, h: visualHeightOf(card, measured[card.id] ?? null) },
                        groupRects,
                        (id) => byId.get(id),
                    );
                    hit = g?.id ?? null;
                }
            }
            setDropTarget((prev) => (prev === hit ? prev : hit));
        },
        /* 命令式更新参考线：只重渲染那两个 div，不重渲染卡片树 */
        onGuides: (g) => guideHandleRef.current?.set(g),
        // 源码 Ai: `if (!je.value) return`，而 je = (access !== "read") —— 是**权限**不是缩放门槛。
        // 复刻暂无只读态，故恒可拖；将来接权限时改这一处。
        canDragCard: () => true,
        onPlacementMove: (p) => {
            setPlacementPoint(p);
            // 粘鼠标模式（菜单项 Shift 点击进入）：预览跟着鼠标走
            if (pendingCreateRef.current) setCursorPoint(p);
        },
        onPlacementLeave: () => setPlacementPoint(null),
        onSpaceHeld: setSpaceHeld,
        onEscape: () => {
            // 源码 fC Esc 分支：有放置态 → xi()（把工具恢复成上次导航工具 fd）+ 清 Ui/aa
            // 有创建菜单 → vr()（关闭面板）
            changeTool(lastNavToolRef.current);
            setPlacementPoint(null);
            // 菜单选中业务节点进入的"粘鼠标"也属于放置态，Esc 一并退出
            // （不清的话：预览一直跟手，下一次点画布会误落一张卡）
            pendingCreateRef.current = null;
            setPendingCreate(null);
            setCursorPoint(null);
            closeMenu();
            setLabelPanelCardId(null);
        },
        /**
         * 源码 yC L65207（全览 fit view）：
         *   有卡 → 取所有卡包围盒，四周留 80px，scale = min(舞台宽/内容宽, 舞台高/内容高)，
         *          视口居中到内容中心；无卡 → UE L65190 回到 { x:0, y:0, scale:1 }
         */
        onFitView: () => {
            const el = stageRef.current;
            if (!el) return;
            if (!nodes.length) {
                setViewport({ x: 0, y: 0, scale: 1 });
                return;
            }
            const left = Math.min(...nodes.map((n) => n.x));
            const top = Math.min(...nodes.map((n) => n.y));
            const right = Math.max(...nodes.map((n) => n.x + n.w));
            const bottom = Math.max(...nodes.map((n) => n.y + n.h));
            const padding = 80; // 源码 L65229 `const c = 80`
            const contentW = right - left + padding * 2;
            const contentH = bottom - top + padding * 2;
            const scale = Math.min(el.clientWidth / contentW, el.clientHeight / contentH);
            setViewport({
                scale,
                x: el.clientWidth / 2 - (left + (right - left) / 2) * scale,
                y: el.clientHeight / 2 - (top + (bottom - top) / 2) * scale,
            });
        },
        onUndo: undo,
        onRedo: redo,
        onCopy: copySelection,
        onPaste: pasteClipboard,
        onGroup: groupSelection,
        onUngroup: ungroupSelection,
        onDeleteSelection: () => {
            // 源码 L65635：Delete/Backspace 且有选中 → onDelete（走同一个 deleteCards）
            deleteCards(selection);
        },
        /** 把 stage 的 pointerdown 处理器回传给视图层，供卡片 article 复用（源码 Ai L68105） */
        exposePointerDown: (fn: (e: PointerEvent) => void) => {
            stagePointerDownRef.current = fn;
        },
        getNode: (id, manual) => {
            const n = nodes.find((x) => x.id === id);
            return n
                ? {
                      kind: n.kind,
                      nodeType: n.nodeType,
                      mediaSize: n.mediaSize,
                      x: n.x,
                      y: n.y,
                      w: n.w,
                      h: n.h,
                      // 缩放起点用**视觉高度**（源码 h: rn(e)）
                      // manual=true 时必须返回 t.h：源码 f_ 的顺序是 cs() → a6() → 记起点，
                      //   但这里 a6 走 onResizeBegin→setNodes（异步），取几何那一刻 protocolParams
                      //   还没写进 n → 用 manual 形参显式补偿。
                      //   ⚠ 65 文档曾把它列作「冗余包装待删」，是错的（已更正）。
                      visualH: manual ? n.h : visualHeightOf(n, measured[n.id] ?? null),
                  }
                : null;
        },
        onMultiResizeStart: (corner) => {
            if (!multiBounds) return;
            // 源码 p_：先对每张选中卡 a6()（切成手动尺寸），再记起点
            setNodes((prev) => prev.map((n) => (selection.includes(n.id) ? applyManual(n) : n)));
            multiBase.current = { corner, items: selectedItems, bounds: multiBounds };
        },
        onMultiResize: (corner, dx, dy) => {
            const base = multiBase.current;
            if (!base) return;
            const next = scaleSelection(base.items, base.bounds, corner, dx, dy, (id) => {
                const n = nodes.find((x) => x.id === id);
                return constraintsOf(n ?? { kind: "asset" });
            });
            setNodes((prev) =>
                prev.map((n) => {
                    const found = next.find((v) => v.id === n.id);
                    return found ? { ...n, x: found.x, y: found.y, w: found.w, h: found.h, visualH: found.h } : n;
                }),
            );
        },
        onMultiResizeEnd: () => {
            multiBase.current = null;
            /*
             * ★ 2026-11-17 补：框选整体缩放结束后重算父组框 —— 标的 `s6()` L46963-46967
             *   正是这一步（遍历 ki.parentGroupIds 对每个组调 zy）。
             *   原来这里只清基准，于是"框选一组卡整体放大后，组框还停在旧尺寸"。
             *   注意标的只在这三个时机重算（建组 / 整理 / 整体缩放结束），
             *   **拖动单张子卡不重算** —— 本实现照此，不自作主张加第四个时机。
             */
            setNodes((prev) => {
                const byId = new Map(prev.map((n) => [n.id, n]));
                const parentIds = new Set(
                    selection.map((id) => byId.get(id)?.groupId).filter((g): g is string => !!g),
                );
                if (!parentIds.size) return prev;
                return prev.map((n) => {
                    if (!parentIds.has(n.id) || n.kind !== "group") return n;
                    const kids = prev.filter((c) => c.groupId === n.id);
                    const b = groupBoundsOf(kids, (c) => visualHeightOf(c, measured[c.id] ?? null));
                    if (!b) return n;
                    return { ...n, ...b, updatedAt: Date.now() };
                });
            });
        },
        onResizeBegin: (id) => {
            // 源码 a6：按 kind 置手动尺寸标志（与多选缩放同一函数）
            setNodes((prev) => prev.map((n) => (n.id === id ? applyManual(n) : n)));
        },
        onResize: (id, patch) => {
            setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch, visualH: patch.h } : n)));
        },
        onResizeEnd: () => {
            // 第二阶段：提交（撤销栈待做）
        },
        /**
         * 面板动作的落点 —— 源码 o1()（L53580）逐字：
         *   if (!wo.value || !Uo.value) return Qo();
         *   return ri(rect.left + wo.x, rect.top + wo.y);
         * Qo()（L50489）= 视口中心的世界坐标：((stageW/2 - vp.x)/scale, (stageH/2 - vp.y)/scale)
         * 之前要求 menuPos 必存在，从工具栏打开面板（menuPos=null）时直接 return → 卡片根本建不出来。
         */
        onPlacementClick: (p) => {
            // 舞台局部屏幕坐标 → 世界坐标（源码 ri()：先减平移再除缩放）
            const worldX = (p.x - viewport.x) / viewport.scale;
            const worldY = (p.y - viewport.y) / viewport.scale;

            /**
             * 「菜单选中业务节点 → 粘鼠标落卡」（用户口径 2026-11-08 选 B：照标的）。
             * 标的怎么做：菜单/工具栏选中后预览跟手（L64908-64914），点画布才落卡。
             * 走的是**同一条放置通道**（onPlacementClick），不是另起一套；
             * 落卡同批把拉线来源连上（与工具栏创建、会话上传同一规则）。
             */
            const pending = pendingCreateRef.current;
            if (pending) {
                const raw = createCardOfRegisteredType(pending.type, worldX, worldY);
                /**
                 * ★ 业务节点的 role 在**建卡这一刻**写入（2026-11-08 修的根因）。
                 *
                 * `businessOf()` 把"没有 role"当成"不是业务数据"（有意的守卫），
                 * 而轮廓卡没有"上传/解析"这类顺手写 role 的时机 → 从来没有 role →
                 * 它存进去的来源/几何/状态**任何读取方都读不到**（卡片永远"未接底图"、
                 * 提取器 0ms 返回 no-source）。所以 role 必须跟建卡同批写入。
                 * 映射表的唯一实现见 business/businessFlow.ts（不在这里判断类型）。
                 */
                const role = businessRoleOfType(pending.type);
                const created = raw && role ? withBusiness(raw, { role }) : raw;
                pendingCreateRef.current = null;
                setPendingCreate(null);
                setCursorPoint(null);
                setPlacementPoint(null);
                if (!created) return;
                setNodes((prev) => (prev.some((n) => n.id === created.id) ? prev : [...prev, created]));
                const link = pending.link;
                if (link?.cardId) {
                    /*
                     * ★2026-11-14 修「右键新建下游节点吸附不到正确端口」。
                     *   原来这里写的是 def?.inputs[0]?.id（硬抓第 0 个入口），
                     *   既不看类型兼容、也不看端口契约 accepts、更不看用户从哪个口拉出来 ——
                     *   于是从 DXF 建「排版」时，几何被塞进 inputs[0]=「排样数据」口，
                     *   排版于是缺几何。现在与拖线走**同一个** pickLinkPorts（唯一实现）。
                     */
                    const def = canvasNodeRegistry.get(pending.type);
                    const srcNode = nodes.find((n) => n.id === link.cardId);
                    /*
                     * ★ 2026-11-23 **混角色组不能建组线**（用户实测漏网：异类组仍能连下游、无报错）。
                     *
                     * 这块代码原来有两处没走投影入口：
                     *   ① `String(srcNode?.nodeType ?? "")` 直读原始类型 —— 组卡是 "builtin.group"，
                     *      不是成员类型；
                     *   ② `srcDef = registry.get("builtin.group")` → undefined → outputs 为空。
                     *   于是 `picked` 为 null，但**下面照样构造了 conn**（端口填空串），
                     *   结果就是"线连上了、没报错、组线其实没意义"。
                     *
                     * 现在与拖线路径（useConnectionDrag）同口径：只用三个投影入口，
                     * 混角色组一律不建线，并明确告知原因。
                     * **卡片照建** —— 用户点的是"新建下游"，不该连卡都不给建。
                     */
                    const srcUpType = upstreamTypeOf(srcNode, nodes);
                    const srcPorts = upstreamPortsOf(srcNode, nodes);
                    const srcIsMixedGroup =
                        srcNode?.kind === "group" &&
                        srcUpType === "" &&
                        nodes.some((n) => n.groupId === srcNode.id && n.kind !== "group");
                    if (srcIsMixedGroup) {
                        setToast("这个组里混了不同类型，组线用不了；请拆组，或直接用组内单张卡连");
                        setSelection([created.id]);
                        return;
                    }
                    const picked =
                        link.dir === "output"
                            ? pickLinkPorts(
                                  srcUpType,
                                  pending.type,
                                  srcPorts,
                                  def?.inputs ?? [],
                                  { fromPort: link.portId },
                              )
                            : pickLinkPorts(
                                  pending.type,
                                  srcUpType,
                                  def?.outputs ?? [],
                                  srcPorts,
                                  { toPort: link.portId },
                              );
                    /*
                     * ★ `picked === null` 就**不建线**（含"组线"这种挑不出端口的场景）。
                     *   原来无条件构造 conn 是"静默降级"：端口填空串，线画得出来但数据不流。
                     *   这正是用户报的"能连、无报错"。
                     */
                    if (!picked) {
                        setToast(`已添加「${pending.type}」，但没有合法端口，未自动连线`);
                        setSelection([created.id]);
                        return;
                    }
                    const conn: ConnectionModel =
                        link.dir === "output"
                            ? { id: crypto.randomUUID?.() || `conn_${Date.now()}`, from: link.cardId, fromPort: link.portId ?? "", to: created.id, toPort: picked.toPort, kind: "flow" }
                            : { id: crypto.randomUUID?.() || `conn_${Date.now()}`, from: created.id, fromPort: picked.fromPort, to: link.cardId, toPort: link.portId ?? "", kind: "flow" };
                    setConnections((cur) => (cur.some((c) => c.from === conn.from && c.to === conn.to) ? cur : [...cur, conn]));
                }
                setSelection([created.id]);
                return;
            }

            const created = createCardAt(tool, worldX, worldY);
            if (!created) return;
            setNodes((prev) => [...prev, created]);
            // 源码各创建函数末尾调用 `xi()`（canvas 组件内定义：`Oa.value = fd.value`）
            //   → 落卡后**工具恢复成上次导航工具**（select/hand），所以预览不会粘在鼠标上；
            //   之前只清了预览点、没恢复工具，鼠标一动就又贴回来。
            changeTool(lastNavToolRef.current);
            // 同时清 Ui/aa（源码各创建函数：`Ui.value = null; aa.value = null`）
            setPlacementPoint(null);
            // 源码创建后 `Ve.value = [card.id]`：新卡自动选中
            setSelection([created.id]);
        },
        /**
         * 菜单选中业务节点时也处于"放置模式"（闸口在 useViewportInteraction，
         * 它只认工具栏工具；这里声明"我也在放置"，让移动上报与点击落卡放行）。
         */
        placementActive: () => pendingCreateRef.current !== null,
        onDragEnd: () => {
            // 第二阶段：提交。位置已在 state 里，这里只清掉拖拽基准
            dragBase.current = null;
            /* ★ 松手清高亮（标的 L65019/L65120 `Cn.value = null`）*/
            setDropTarget(null);
            /*
             * ★ 清 transient 位移（2026-11-11）
             *   松手后数据里的坐标已经更新 → 若不清，painter 会把位移**再加一遍**，
             *   线就会偏移一个拖动距离。
             *   顺序由 useViewportInteraction 保证：先 onDragMove(items) 提交数据 → 再 onDragEnd。
             */
            dragTransientRef.current = null;
        },
    });

    /* 网格步长：--canvas-grid-step = round(16*dpr)/dpr（L47062-47065） */
    const dpr = Math.max(0.75, Math.min(4, window.devicePixelRatio || 1));
    const gridVars = { "--canvas-grid-step": `${Math.round(16 * dpr) / dpr}px` };


    /* ══════ ★ 2026-12-16 画布 Agent 能力上报（设计 v3 R1）══════
     *
     * 每个方法都只调本组件里**已有的唯一实现**（groupCards / ungroupCards / deleteCards / runOrganize /
     *   createCardCore / commitGroupMembership / isSingleInputOf / wouldCycleIn / pickLinkPorts），不新写规则。
     * 用 ref 持有最新闭包：Agent 一轮跨多次渲染，必须调到"当前这一帧"的实现（读的是最新 nodes/connections）。
     */
    const agentApiImplRef = useRef<StageAgentApi | null>(null);
    agentApiImplRef.current = {
        createCard: ({ nodeType, title, x, y, fromNodeId }) => {
            const label = BUSINESS_ROLE_LABEL[businessRoleOfType(nodeType) as BusinessRole] ?? nodeType;
            const r = createCardCore(nodeType, label, { fromNodeId: fromNodeId ?? null, x, y, title, autoPlace: true });
            return { ok: r.ok, message: r.message, ...(r.nodeId ? { nodeId: r.nodeId, nodeIds: [r.nodeId] } : {}) };
        },
        deleteCards: (ids) => {
            const exist = ids.filter((id) => nodes.some((n) => n.id === id));
            if (!exist.length) return { ok: false, message: "要删除的节点都不存在" };
            deleteCards(exist);
            return { ok: true, message: `已删除 ${exist.length} 个节点，并清理相关连线`, nodeIds: exist };
        },
        connect: async ({ from, to, toPort, fromPort }) => {
            const a = nodes.find((n) => n.id === from);
            const b = nodes.find((n) => n.id === to);
            if (!a || !b) return { ok: false, message: `节点不存在：${!a ? from : to}` };
            if (from === to) return { ok: false, message: "不能把节点连到自己" };
            if (wouldCycleIn(connections, from, to)) return { ok: false, message: "这条线会形成环（下游又回到上游），已拒绝" };
            const isGroup = a.kind === "group";
            const chosen = pickLinkPorts(
                upstreamTypeOf(a, nodes),
                String(b.nodeType ?? ""),
                upstreamPortsOf(a, nodes),
                downstreamPortsOf(b),
                { ...(fromPort ? { fromPort } : {}), ...(toPort ? { toPort } : {}) },
            );
            if (!chosen) return { ok: false, message: `「${a.title || a.id}」不能连到「${b.title || b.id}」：没有合法的端口（业务连线规则不允许）` };
            const dup = connections.some((c) => c.from === from && c.to === to && (c.toPort ?? "") === chosen.toPort);
            if (dup) return { ok: true, message: "这条线已经存在", nodeIds: [from, to] };
            const conn = makeConnection({ from, to, fromPort: isGroup ? "" : chosen.fromPort, toPort: chosen.toPort });
            const added = await dispatchIntent(
                {
                    getNode: () => undefined,
                    updateNode: () => {},
                    getConnections: () => connections,
                    updateConnections: (updater) => setConnections((prev) => updater(prev) as ConnectionModel[]),
                    isSingleInput: (nodeId, portId) => isSingleInputOf(nodes, nodeId, portId),
                },
                { type: "connection.add", connection: conn },
            );
            if (!added) return { ok: false, message: "这个入口只能接一个来源：请先断开已有的那根线，再连新的" };
            return { ok: true, message: `已连接「${a.title || a.id}」→「${b.title || b.id}」（${chosen.toPort}）`, nodeIds: [from, to] };
        },
        disconnect: ({ from, to, toPort }) => {
            const hit = connections.filter((c) => c.from === from && c.to === to && (!toPort || (c.toPort ?? "") === toPort));
            if (!hit.length) return { ok: false, message: "这两张卡之间没有连线" };
            const ids = new Set(hit.map((c) => c.id));
            setConnections((prev) => prev.filter((c) => !ids.has(c.id)));
            return { ok: true, message: `已断开 ${hit.length} 条连线（下游会按"断线数据消失"重算）`, nodeIds: [from, to] };
        },
        group: (ids, title) => groupCards(ids, title),
        ungroup: (groupIds) => ungroupCards(groupIds),
        move: (id, x, y) => {
            const n = nodes.find((m) => m.id === id);
            if (!n) return { ok: false, message: `节点不存在：${id}` };
            if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, message: "移动坐标必须是有效数字" };
            const item = { id, x: Math.round(x), y: Math.round(y) };
            /* 与拖拽松手同一路径（onDragMove 带 items 分支）：先归属/组框，再写位置 */
            commitGroupMembership([item]);
            setNodes((prev) => prev.map((m) => (m.id === id ? { ...m, x: item.x, y: item.y, updatedAt: Date.now() } : m)));
            return { ok: true, message: `已移动「${n.title || id}」到 (${item.x}, ${item.y})`, nodeIds: [id] };
        },
        resize: (id, w, h) => {
            const n = nodes.find((m) => m.id === id);
            if (!n) return { ok: false, message: `节点不存在：${id}` };
            if (!Number.isFinite(w) || !Number.isFinite(h)) return { ok: false, message: "尺寸必须是有效数字" };
            const W = Math.max(120, Math.min(2400, Math.round(w)));
            const H = Math.max(80, Math.min(2400, Math.round(h)));
            setNodes((prev) => prev.map((m) => (m.id === id ? { ...m, w: W, h: H, updatedAt: Date.now() } : m)));
            /* 组内卡：位置不变也走一次组框收敛（标的 L43756 Kg）*/
            if (n.groupId) commitGroupMembership([{ id, x: n.x, y: n.y }]);
            return { ok: true, message: `已把「${n.title || id}」调整为 ${W}×${H}`, nodeIds: [id] };
        },
        rename: (id, title) => {
            const n = nodes.find((m) => m.id === id);
            if (!n) return { ok: false, message: `节点不存在：${id}` };
            const t = String(title ?? "").trim().slice(0, 120);
            if (!t) return { ok: false, message: "新名称不能为空" };
            setNodes((prev) => prev.map((m) => (m.id === id ? { ...m, title: t, updatedAt: Date.now() } : m)));
            return { ok: true, message: `已将「${n.title || "未命名节点"}」重命名为「${t}」`, nodeIds: [id] };
        },
        arrange: (ids) => {
            const r = runOrganize(ids && ids.length ? [...ids] : [], { silent: true });
            return { ok: r.ok, message: r.message };
        },
        startNesting: (nodeId, bucketKeys) => {
            if (!nodes.some((n) => n.id === nodeId)) return { ok: false, message: `节点不存在：${nodeId}`, added: 0, skipped: 0 };
            const r = layoutService.enqueue(nodeId, bucketKeys);
            return {
                ok: r.added > 0,
                added: r.added,
                skipped: r.skipped,
                message: r.added
                    ? `已把 ${r.added} 个桶放进排版队列${r.skipped ? `（${r.skipped} 个已在排或排队，跳过）` : ""}；排版在后台进行，结果出来后会写回排版卡`
                    : "这些桶都已经在排或在排队",
                nodeIds: [nodeId],
            };
        },
        stopNesting: (nodeId, bucketKey, mode) => {
            const r = layoutService.cancel(nodeId, bucketKey, mode);
            return r.ok ? { ok: true, message: mode === "keepBest" ? "已停止，并采纳截至目前的最优可行解" : "已放弃本次排版（旧结果保留）", nodeIds: [nodeId] } : { ok: false, message: r.reason };
        },
        nestingStatus: (nodeId, bucketKey) => {
            const st = layoutService.snapshot()[runKeyOf(nodeId, bucketKey)];
            if (!st) return null;
            const detail = st.status === "running" ? st.phase : st.status === "error" ? st.message : undefined;
            return { status: st.status, ...(detail ? { detail } : {}) };
        },
        historySuspend: () => historyRef.current?.suspend(takeSnapshot()),
        historyResume: () => historyRef.current?.resume(),
    };
    /* 对外只给一个**稳定**的转发对象（引用不变 → 面板不会因为每帧新对象而重跑）*/
    const agentApiStable = useMemo<StageAgentApi>(
        () => ({
            createCard: (i) => agentApiImplRef.current!.createCard(i),
            deleteCards: (i) => agentApiImplRef.current!.deleteCards(i),
            connect: (i) => agentApiImplRef.current!.connect(i),
            disconnect: (i) => agentApiImplRef.current!.disconnect(i),
            group: (i, t) => agentApiImplRef.current!.group(i, t),
            ungroup: (i) => agentApiImplRef.current!.ungroup(i),
            move: (i, x, y) => agentApiImplRef.current!.move(i, x, y),
            resize: (i, w, h) => agentApiImplRef.current!.resize(i, w, h),
            rename: (i, t) => agentApiImplRef.current!.rename(i, t),
            arrange: (i) => agentApiImplRef.current!.arrange(i),
            startNesting: (i, k) => agentApiImplRef.current!.startNesting(i, k),
            stopNesting: (i, k, m) => agentApiImplRef.current!.stopNesting(i, k, m),
            nestingStatus: (i, k) => agentApiImplRef.current!.nestingStatus(i, k),
            historySuspend: () => agentApiImplRef.current!.historySuspend(),
            historyResume: () => agentApiImplRef.current!.historyResume(),
        }),
        [],
    );
    useEffect(() => {
        onAgentApi?.(agentApiStable);
    }, [onAgentApi, agentApiStable]);
    /* 进入框选模式（标的 onPickCanvasNodes L64460）：切到选择工具、清空选中 */
    useEffect(() => {
        if (!nodePicking) return;
        changeTool("select");
        setSelection([]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nodePicking]);

    return (
        <div
            ref={stageRef}
            className={["stage", `tool-${effectiveTool}`, spaceHeld ? "space-pan" : "", expandedCardId ? "composer-expanded" : "", nodePicking ? "agent-node-picking" : "", overview ? "canvas-far-overview" : ""].join(" ")}
            /*
             * ★ 2026-11-16（用户实测截图证实）：标的在**画布空白处右键**会弹出
             *   创建菜单（添加卡片 / 生成节点 / 创作工具），同时底部工具条的「+」变蓝进入选中态。
             *
             * 我们原来只有三个入口：拖线到空白（onEmptyDrop）、卡片右键（onCardContextMenu）、
             *   「+」按钮（onCreate）—— 空白右键落到了浏览器原生菜单
             *   （eventBoundary.ts 的 CONTEXT_OWNERS 是空数组，没人拦）。
             *
             * 这里接入**同一个 createOpen 通道**：不新增面板、不新增状态、不新增样式。
             *   · menuArrange=false：空白处不是"选中整理"语境
             *   · pendingLink=null  ：没有上游节点 → 菜单不过滤（列出全部卡片类型）
             * 卡片自己的右键已 stopPropagation（NodeCard.tsx:248），不会冒泡到这里，
             *   所以"卡片右键=整理菜单 / 空白右键=创建菜单"两种语境互不打架。
             */
            onContextMenu={(e) => {
                e.preventDefault();
                const rect = stageRef.current?.getBoundingClientRect();
                if (!rect) return;
                setMenuArrange(false);
                setPendingLink(null);
                setMenuPos({ x: e.clientX - rect.left + 8, y: e.clientY - rect.top + 8 });
                setCreateOpen(true);
            }}
            style={cssVars(gridVars)}
            {...V}
        >
            <div className="camera-viewport" {...V}>
                {/* 吸附参考线：世界坐标 → 屏幕坐标（源码 L74252） */}
                <AlignmentGuides handleRef={guideHandleRef} scale={viewport.scale} viewportX={viewport.x} viewportY={viewport.y} />
                <div className="camera-layer" {...V}>
                    {/* 第一块：静态连线；第二块：移动/高亮叠层（活体两块同尺寸同偏移） */}
                    <canvas
                        ref={connCanvasRef}
                        className="connection-canvas"
                        aria-hidden="true"
                        style={canvasStyle}
                        width={box.bufW}
                        height={box.bufH}
                        {...V}
                    />
                    <canvas
                        ref={connOverlayCanvasRef}
                        className="connection-canvas connection-overlay-canvas"
                        aria-hidden="true"
                        style={canvasStyle}
                        width={box.bufW}
                        height={box.bufH}
                        {...V}
                    />
                    {/* 平移只作用在 .viewport-layer（实测 transform: translate(x,y)） */}
                    <div
                        className="viewport-layer"
                        style={{ transform: `translate(${viewport.x}px, ${viewport.y}px)` }}
                        {...V}
                    >
                        {/* 缩放与 fixed-UI 补偿变量挂在 .world 上（实测 + L46015 公式） */}
                        <div
                            className="world"
                            style={{
                                transform: `scale(${viewport.scale})`,
                                ...cssVars(worldUiVars(viewport.scale) as unknown as Record<string, string>),
                            }}
                            {...V}
                        >
                            {/* 连线命中层：真实连线画在 canvas 上，这一层只放透明命中路径 */}
                                        <Connections
                    cards={geoCards as never}
                    visualH={connVisualH}
                    editable={canEdit}
                    items={connections}
                    selectedId={selectedConnection}
                    /**
                     * 正在跑的连线（业务规则唯一实现在 business/connectionRun.ts）：
                     * 任一端节点 run.status ∈ pending/running → 这条线画流动虚线（标的同款）。
                     */
                    runningIds={runningConnIds}
                    selectedIds={selectedSet}
                    draft={connDraftFwd}
                    reverseDraft={connDraftRev}
                    cullRect={connCullRect}
                    onSelect={onConnSelect}
                    onDelete={onConnDelete}
                />
                            <BodyDocProvider
                nodes={nodes}
                scale={viewport.scale}
                /* 传 effectiveTool（= spaceHeld ? "hand" : tool）：
                   空格按住时钢笔自动让位给抓手，与源码绘制态
                   `if (window._spaceKeyPressed) return;`（L99993）同语义。 */
                tool={effectiveTool}
                changeTool={(t) => changeTool(t)}
                canEdit={canEdit}
                editable={(id) => isEditable({ scale: viewport.scale, editingCardId: tableFullscreenId, passive: true }) && Boolean(id)}
                /* ★ 2026-11-25 editable 结论只随「是否过缩放门槛 + 全屏卡」变化 → 正文只在它变时重渲染 */
                editableEpoch={`${isEditable({ scale: viewport.scale, editingCardId: tableFullscreenId, passive: true })}|${tableFullscreenId ?? ""}`}
                openTableFullscreen={openTableFullscreen}
                onHighlightRid={handleHighlightRid}
                highlightedRid={highlightedRid}
                onUpdateNode={(id, updater) => setNodes((prev) => prev.map((n) => (n.id === id ? updater(n) : n)))}
                    onPatchNodes={(fn) => setNodes((prev) => fn(prev))}
                    recognizeState={recognizeUi}
                    onReRecognize={reRecognize}
                    onUploadReviewReport={uploadReviewReport}
                    nestingUi={nestingUi}
                    onStartNesting={startNesting}
                    onStopNesting={stopNesting}
                    onToggleBestView={toggleBestView}
                    onClearNestingNotice={clearNestingNotice}
                    /** 选中态唯一来源：正文里那些「跟着选中出现」的浮层只读它 */
                    selectedIds={selection}
                /** 放大态单例（源码 Yo）：正文只读，写只能走 open/close */
                expandedCardId={expandedCardId}
                openExpanded={openExpanded}
                closeExpanded={closeExpanded}
                /**
                 * 画布身份 → 正文。
                 * ★ 2026-12-09 收窄：只留**型号 + 供应商**（画布级真实身份，型号不变）。
                 *   规格/尺寸/类别已迁到产品主图节点的 business.spec ——
                 *   由变换卡 / BOM 卡从 `product` 入口按**连线**取（见 productSpecOf.ts），
                 *   不再经 props 全局透传（那样一个画布只能有一份规格，多规格必串）。
                 */
                canvasIdentity={{
                    modelNumber: modelNumber ?? "",
                    supplier: supplier ?? "",
                }}
                connections={() => connections}
                runIntent={runIntentForDoc}
                /** 源码 cs(id, additive) L64435：正文点上游文本卡按钮 → 选中它 */
                selectCard={(cid, additive) =>
                    setSelection((prev) =>
                        additive ? (prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]) : [cid],
                    )
                }
                /** 源码 i_ L46444 → Ro（L40343）：正文实测高写进测量表（同值早退，防自激重渲染） */
                onLlmMeasure={(cid, h) => setMeasured((prev) => (prev[cid] === h ? prev : { ...prev, [cid]: h }))}
                /** 源码 kr 的 table 分支用 Hn(t).rows → 注入 tableConfigOf 唯一口径 */
                tableRowsOf={(c) => tableConfigOf(c as never).rows}
                collapsedRuns={() => collapsedRunIds}
                toggleRunDetails={toggleRunCollapsed}                /** Skill 目录三态 + 重载（源码 F.value / De.value / gt.value / Mu()） */
                skills={() => skillCatalog.items}
                skillsLoading={() => skillCatalog.loading}
                skillsError={() => skillCatalog.error || null}
                reloadSkills={() => skillCatalog.reload()}
                copyText={(t) => {
                    void navigator.clipboard?.writeText(t);
                }}
            >
            <CulledCards
                store={cullingStore}
                nodes={positionedNodes}
                renderCard={(n) => (
                                <MemoNodeCard
                                    key={n.id}
                                    node={n}
                                    selected={selectedSet.has(n.id)}
                                    lod={overview && !cullPinned.has(n.id)}
                                    /* ★ 2026-12-14 只有选中的卡才需要选中数量 / 缩放把手（未选中卡的把手本就隐藏且不可点：
                                       .node.selected .node-resize 才可见）→ 选中变化不再牵动所有卡重渲染 */
                                    showResize={selectedSet.has(n.id) && showsResizeHandles(selection.length, n.kind)}
                                    measuredH={measured[n.id] ?? null}
                                    selectionCount={selectedSet.has(n.id) ? selection.length : 0}
                                    settingsOpen={settingsCardId === n.id}
                                    onToggleSettings={() =>
                                        setSettingsCardId((prev) => (prev === n.id ? null : n.id))
                                    }
                                    onDelete={() => deleteCards([n.id])}
                                    onPortPointerDown={(info, e) => {
                                        if (info.dir === "out") connDrag.startFromOutput(info.cardId, info.portId, e);
                                        else connDrag.startFromInput(info.cardId, info.portId, e);
                                    }}
                                    linkTargetCard={connDrag.linkTarget.cardId === n.id}
                                    linkTargetPort={connDrag.linkTarget.cardId === n.id ? connDrag.linkTarget.portId : null}
                                    onExpand={n.kind === "table" ? () => openTableFullscreen(n.id) : undefined}
                                    onReParse={
                                        // 业务线：DXF 卡顶部「重新解析」（用原文件重跑解析）
                                        n.nodeType === "infinite-canvas.dxf"
                                            ? () => void reparseDxfNode(n, setNodes)
                                            : undefined
                                    }
                                    /*
                                     * ★ 2026-11-17（S5）：一键整理分组内容（标的 L68460）。
                                     *   之前这个按钮有 UI 没 handler，点了什么都不发生。
                                     *   作用域只传这张组卡 id：organize.js 已移植标的的归并规则
                                     *   （L27=标的 L41570 用 groupId 代表成员、L99=L41642 整理后重算组框），
                                     *   所以传组 id 进去就是"整理这个组的内部并重算它的框"，
                                     *   不需要在这里再写一套组内布局。
                                     */
                                    onArrange={n.kind === "group" ? () => arrangeGroupContents(n.id) : undefined}
                                    /* ★ 2026-11-21 折叠/展开（小云雀 group-collapse/expand）*/
                                    onToggleCollapse={n.kind === "group" ? () => toggleGroupCollapsed(n.id) : undefined}
                                    /* ★ 2026-11-21 背景色：色板与便签共用 STICKY_COLORS，在面板里选 */
                                    onPickGroupBackground={n.kind === "group" ? (colorId: string) => setGroupBackground(n.id, colorId) : undefined}
                /* ★ 2026-11-21 整理下拉：按选定布局排列（不等价于右键「整理」的网格树形）*/
                onArrangeByLayout={n.kind === "group" ? (layout) => arrangeGroupContentsByLayout(n.id, layout) : undefined}
                /* ★ 2026-11-21 解组：散开容器、成员保留 */
                onUngroup={n.kind === "group" ? () => { setSelection([n.id]); ungroupSelection(); } : undefined}
                                    /*
                                     * ★ 2026-11-17 便签换色（标的 `o9` L54211）。
                                     * 判据照标的：文档可写 + 是便签 + 颜色确实变了。
                                     * 写回 params.stickyColor —— 便签背景由 tb/n9 读这个字段。
                                     */
                                    onPickStickyColor={(colorId: string) => {
                                        if (!canEdit) return;
                                        setNodes((prev) =>
                                            prev.map((x) =>
                                                x.id === n.id && x.kind === "sticky"
                                                    ? {
                                                          ...x,
                                                          params: { ...(x.params ?? {}), stickyColor: colorId },
                                                          updatedAt: Date.now(),
                                                      }
                                                    : x,
                                            ),
                                        );
                                    }}
                    /* ★ 2026-11-17（S6-3）：拖动中有卡片压着这个组框 → 绿色高亮（标的 .drop-target）*/
                    dropTarget={dropTarget === n.id}
                                    /* 标签：外框（主标签色）+ 右上角图标 + 面板（写入只走 runLabelCommand）*/
                                    labels={labelsById.get(n.id) ?? NO_LABELS}
                                    labelAction={canEdit && isLabelableNode(n)}
                                    labelPanelOpen={labelPanelCardId === n.id}
                                    onToggleLabelPanel={() => setLabelPanelCardId((p) => (p === n.id ? null : n.id))}
                                    labelPanel={
                                        labelPanelCardId === n.id ? (
                                            <NodeLabelPanel
                                                nodeId={n.id}
                                                catalog={nodeLabels}
                                                nodes={nodes}
                                                onCommand={runLabelCommand}
                                                onClose={() => setLabelPanelCardId(null)}
                                            />
                                        ) : undefined
                                    }
                                    onOpenCard={() => openCardByDoubleClick(n.id)}
                                    onCardPointerDown={(e) => {
                                        /*
                                         * ★ 2026-11-19 卡片内可交互元素（玻璃文字框/放大镜的框）
                                         *   必须能自己拖动，不能被卡片拖动抢走。
                                         *
                                         * 为什么 stopPropagation 不管用：这里是把原生事件**直接函数调用**
                                         *   转发给画布的 onPointerDown，不经过 React 事件冒泡，
                                         *   所以子元素 stopPropagation 完全挡不住。
                                         * 做法：子元素标记 data-no-card-drag，这里显式放过。
                                         */
                                        const target = e.target as Element | null;
                                        if (target?.closest?.("[data-no-card-drag]")) return;
                                        stagePointerDownRef.current?.(e.nativeEvent);
                                    }}
                                    onCardContextMenu={(e) => {
                                        // 源码 _T（L53249）：未选中则先选中该卡；关其它面板；
                                        // 源码 _T（L53249）：未选中则先选中该卡；关其它面板；
                                        // ★ 2026-11-17 改成"选中节点菜单"（标的 ji L74347）：
                                        setSettingsCardId(null);
                                        setLabelPanelCardId(null);
                                        const rect = stageRef.current?.getBoundingClientRect();
                                        if (!rect) return;
                                        setMenuPos({ x: e.clientX - rect.left + 8, y: e.clientY - rect.top + 8 });
                                        setMenuArrange(true);
                                        setCreateOpen(false);
                                    }}
                                />
                )}
            />
            </BodyDocProvider>
                {/* 多选整体缩放外框（源码 L67989-68039）：>=2 张被选中且不在编辑态 */}
                {multiBounds && !createOpen ? (
                    <div className="multi-selection-frame" style={frameStyle(multiBounds)} {...V}>
                        {RESIZE_CORNERS.map((corner) => (
                            <button
                                key={corner}
                                type="button"
                                className={`multi-selection-resize resize-${corner}`}
                                title="拖动整体缩放所选节点"
                                aria-label={`从 ${corner} 方向整体缩放所选节点`}
                                {...V}
                            />
                        ))}
                    </div>
                ) : null}
                        </div>
                    </div>
                </div>
            </div>

            {/* 框选矩形：与活体同结构（L74266 `<div class="selection-box" style="left/top/width/height">`） */}
            {marquee ? (
                <div
                    className="selection-box"
                    style={{
                        left: `${marquee.x}px`,
                        top: `${marquee.y}px`,
                        width: `${marquee.w}px`,
                        height: `${marquee.h}px`,
                    }}
                    {...V}
                />
            ) : null}

            <CanvasTools
                tool={effectiveTool}
                onToolChange={(t: Parameters<typeof changeTool>[0]) => {
                    changeTool(t);
                    // 源码 L53115：切工具时清 Ui/aa（预览消失）
                    setPlacementPoint(null);
                }}
                createOpen={createOpen}
                onCreate={() => (createOpen ? closeMenu() : setCreateOpen(true))}
                onHistory={() => setCanvasHistoryOpen((v) => !v)}
                onAssetLibrary={() => onOpenAssetLibrary?.()}
            />

            {/* 放置预览：结构与几何均照抄活体（控件类名实测 + 源码 OP 公式） */}
            {(() => {
                /**
                 * 两种入口共用同一套预览（不新造第二份）：
                 *   · 工具栏创建类工具 → kind = kindOfTool(tool)，跟 placementPoint；
                 *   · 菜单选中业务节点（粘鼠标）→ 用**节点定义自身**的 title/defaultSize，跟 cursorPoint。
                 * 业务节点为什么不套 kind 表：标的那张表只描述标的的 kind（核对表 kind=table
                 * 会被念成"多维表格"）；定义是唯一真相，见 placement.previewMetaOf。
                 */
                const pendingDef = pendingCreate ? canvasNodeRegistry.get(pendingCreate.type) : null;
                const kind = pendingCreate ? (pendingDef?.kind ?? null) : kindOfTool(tool);
                const point = pendingCreate ? cursorPoint : placementPoint;
                if (!kind || !point || spaceHeld) return null;
                const { label, size } = previewMetaOf(pendingDef, kind);
                const rect = previewRect(point, size, viewport.scale);
                return (
                    <div
                        className={previewClassName(kind)}
                        style={{
                            left: `${rect.left}px`,
                            top: `${rect.top}px`,
                            width: `${rect.width}px`,
                            height: `${rect.height}px`,
                        }}
                        {...V}
                    >
                        {PREVIEW_ICONS[kind as keyof typeof PREVIEW_ICONS] ? (
                            <span
                                dangerouslySetInnerHTML={{ __html: PREVIEW_ICONS[kind as keyof typeof PREVIEW_ICONS] }}
                                {...V}
                            />
                        ) : null}
                        <small {...V}>{label}</small>
                    </div>
                );
            })()}

            {/* 遮罩：源码 L74319 —— `Qn||Vi||jn||Xo` 时渲染 `.canvas-panel-backdrop`，
                pointerdown → vr()（关闭所有面板，含创建菜单）；不在遮罩上做框选/放置 */}
            {createOpen ? (
                <div
                    className="canvas-panel-backdrop"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        closeMenu();
                    }}
                    {...V}
                />
            ) : null}

            {/*
             * ★ 2026-11-17 **选中节点右键菜单**（标的 `ji` 那一支，L74347-74460）。
             *
             * 与「创建菜单」是两个不同语境，用 `menuArrange`（= 标的 ji）区分：
             *   · 卡片右键 → menuArrange=true  → 这里：分组 / 整理连接节点 / 连接{下游}
             *   · 空白右键 → menuArrange=false → 下面那个创建菜单
             *
             * 菜单内容随选中节点变化：下游项由 downstreamOptionsOf 按该节点的
             * 下游规则派生（规则只在 businessFlow.allowedDownstreamOf 一处）。
             */}
            
            {menuArrange && menuPos ? (
                <SelectionMenu
                    count={selection.length}
                    /*
                     * 分组可用性 —— **照标的 `a4`（L51419）原文**：
                     *   const a4 = Le(() => je.value && Et.value.some(t =>
                     *       Ve.value.includes(t.id) && t.kind !== "group"));
                     * 即：文档可写 + 选中的卡里**有任意一张不是组**（单张也行，不要求同类）。
                     *
                     * 原来我们写的是 `>=2 张 && evaluateGroupMembers().ok`（要求同类），
                     * 比标的窄得多 —— 用户实测「很多节点都用不了分组」就是这条卡出来的。
                     *
                     * 点下去仍走 groupSelection（业务口径：同角色才能成组）。
                     * 若被业务规则拒绝，会 toast 说明原因，不是静默无反应。
                     */
                    canGroup={canEdit && nodes.some((n) => selection.includes(n.id) && n.kind !== "group")}
                    /*
                     * 下游选项：**组对业务透明**（用成员的规则，不是"组自己的规则"）。
                     * 与创建面板同一条穿透（businessNodesOf）：组 → 成员，
                     * 否则右键组卡会得到空菜单，而用户期望看到"连接 核对表 / 轮廓"。
                     */
                    downstream={
                        selection.length === 1
                            ? (() => {
                                  const sel = nodes.find((n) => n.id === selection[0]);
                                  if (!sel) return [];
                                  /*
                                   * ★ 2026-11-23 **混角色组不给任何下游候选**（用户实测反馈）。
                                   *
                                   * 原来这里是 `businessNodesOf(sel, nodes)[0]?.nodeType` ——
                                   * 混角色时等于**随机挑第一张成员卡**，于是菜单照常列出下游，
                                   * 用户点进去新建了节点，才被告知"不能连线" = 误导。
                                   *
                                   * 现在与连线判据同源：组是否有单一角色，只看投影层
                                   * `upstreamTypeOf`（它已经对混角色返回 ""）。
                                   *   → 混角色组：菜单里一个下游项都没有（用户看不到可点的东西）
                                   *   → 单角色组 / 单卡：照旧
                                   */
                                  const upType = upstreamTypeOf(sel, nodes);
                                  return upType ? downstreamOptionsOf(upType) : [];
                              })()
                            : []
                    }
                    pos={menuPos}
                    onGroup={() => {
                        closeMenu();
                        groupSelection();
                    }}
                    onOrganize={() => {
                        closeMenu();
                        runOrganize(selection.length ? selection.slice() : undefined);
                    }}
                    onConnectDownstream={(type) => {
                        const sel = nodes.find((n) => n.id === selection[0]);
                        /* 与菜单候选同源：混角色组 upType 为空 → 标签兜底（其实菜单里不会有可点的项）*/
                        const upType = sel ? upstreamTypeOf(sel, nodes) : "";
                        const label =
                            downstreamOptionsOf(upType).find((o) => o.type === type)?.label ?? "下游节点";
                        createAndConnectDownstream(type, label);
                    }}
                />
            ) : null}
            {/* 创建菜单：结构/文案/图标均照抄活体（35-创建菜单.html） */}
            {createOpen ? (
                <QuickCreatePanel
                    contextual={!!menuPos}
                    arrange={menuArrange}
                    resourceContext={menuArrange && selection.length > 0}
                    pos={menuPos}
                    /**
                     * 上游节点类型（从哪张卡拉线出来的）。
                     *   · 从节点拉线到空白 → pendingLink.cardId 有值 → 菜单只列规则允许的下游；
                     *   · 从空白处双击/右键新建 → 无上游 → 不过滤。
                     * 规则表见 business/businessFlow.ts（BUSINESS_FLOW），菜单不自己判断。
                     */
                    /*
                     * ★ 2026-11-17：**组对业务透明** —— 菜单要看到成员，不是看到"组"。
                     *
                     * 用户口径：「该节点原来是什么样的打组后就是什么样，打组不改变任何业务逻辑」。
                     * 所以这里穿透：上游是组 → 用它的**成员类型**去查下游规则。
                     * 于是"模板图片组"的右键候选 = "模板图片"的候选（核对表 / 轮廓），
                     * 用料表不会出现 —— 与单卡完全一致。
                     *
                     * 空组 → 传 null → 不过滤。等用户往里放卡后再有候选，
                     * 而不是当场判定"组没有下游"这种给容器编语义的错误。
                     */
                    upstreamType={(() => {
                        const src = nodes.find((n) => n.id === pendingLink?.cardId);
                        if (!src) return null;
                        /*
                         * ★ 2026-11-23 **混角色组不给上游类型**（用户实测：仍能新建下游、才提示不能连）。
                         *
                         * 原来用 `businessNodesOf(src, nodes)[0]?.nodeType` —— 混角色时随机挑一张，
                         * 于是创建面板照常列出下游类型，用户建完才被告知连不上 = 误导。
                         *
                         * 现在与其它三处同一判据：`upstreamTypeOf`（混角色 → ""）。
                         * 返回 null = 面板不过滤（列出全部卡片类型）—— 但混角色组的情况
                         * 不该走"不过滤"，它会让人以为可以连。所以这里返回一个**哨兵值**：
                         * 见下面 upstreamIsMixedGroup。
                         */
                        return upstreamTypeOf(src, nodes) || null;
                    })()}
                    /*
                     * ★ 混角色组：整个创建面板的"连接下游"语境都不成立 → 直接不给出下游候选。
                     *   由 pendingLink 的上游是不是混角色组决定（与菜单/拖线/建下游同源）。
                     */
                    upstreamIsMixedGroup={(() => {
                        const src = nodes.find((n) => n.id === pendingLink?.cardId);
                        return !!src && src.kind === "group" && upstreamTypeOf(src, nodes) === "" &&
                            nodes.some((n) => n.groupId === src.id && n.kind !== "group");
                    })()}
                    panelRef={(el) => {
                        // 源码 _T 里的 Qt 回调：把面板夹进舞台，保留 10px 边距
                        if (!el || !menuPos) return;
                        const maxX = Math.max(10, size.w - el.offsetWidth - 10);
                        const maxY = Math.max(10, size.h - el.offsetHeight - 10);
                        const nx = Math.max(10, Math.min(menuPos.x, maxX));
                        const ny = Math.max(10, Math.min(menuPos.y, maxY));
                        if (nx !== menuPos.x || ny !== menuPos.y) setMenuPos({ x: nx, y: ny });
                    }}
                    onPick={(pick) => {
                        // 面板落点 → 世界坐标（源码 o1()：有落点用落点，否则回落视口中心 Qo()）
                        const menuWorld = menuPos
                            ? {
                                  x: (menuPos.x - viewport.x) / viewport.scale,
                                  y: (menuPos.y - viewport.y) / viewport.scale,
                              }
                            : {
                                  x: (size.w / 2 - viewport.x) / viewport.scale,
                                  y: (size.h / 2 - viewport.y) / viewport.scale,
                              };

                        // ══════════ 业务节点（本项目新增）：按 nodeType 建卡 ══════════
                        // 走统一建卡入口 createCardOfRegisteredType（内置/插件都收，内部仍是 tkCard 一个工厂）
                        if (pick.kind === "type") {
                            /**
                             * **点菜单项 = 进入"粘鼠标"放置模式**（用户口径 2026-11-08 选 B，照标的）。
                             *
                             * 标的怎么做（app-deobfuscated.js 亲读）：
                             *   L64908-64914  pointermove 时：`if (oo.value && !bl.value) { as ? gx() : hx() }`
                             *                 —— 只要"选了工具且没按空格"，鼠标一动就更新放置点（Ui/aa）
                             *   L74274        预览条件：`oo.value && Ui.value && !bl.value`
                             *   L61527        `Ui.value = ri(t,e)` 屏幕坐标 → 世界坐标
                             * 也就是：**菜单/工具栏选中之后，预览自动跟着鼠标，点画布才落卡**。
                             * 没有"点了就立刻建卡"这条路径 —— 之前我加的 Shift 分支是多余的，已移除。
                             */
                            const link = pendingLink;
                            closeMenu();
                            // 记住"要建什么 + 从哪拉来的线"，等用户在画布上点下位置再建
                            // （预览与落卡都走既有放置通道：placementActive 放行 → onPlacementMove 上报 → onPlacementClick 落卡）
                            setPendingCreate({ type: pick.type, link });
                            return;
                        }

                        /** 以下为标的原有条目（非本项目的业务节点）：按菜单文字走 */
                        // ══════════ 标的原有条目：按菜单文字走 ══════════
                        const label = pick.label;
                        // 源码面板按钮两类 onClick：
                        //   · (l)=>Ki(tool) → 切放置工具（MENU_TOOL）
                        //   · h4 / Jg() / y4() → **不切工具，直接在鼠标处建卡**（MENU_ACTION）
                        // 之前把动作型记成 tool-select 空操作，导致修复色调/MJ/导演台点不出来。
                        if (isMenuAction(label)) {
                            closeMenu();
                            const worldX = menuWorld.x;
                            const worldY = menuWorld.y;
                            const created = createCardByMenu(label, worldX, worldY);
                            if (!created) return;
                            // 源码 h4：
                            //   const t = Ve.value.map(find).filter(s => Ir(s).length > 0).slice(0, 2)
                            //   t.forEach(s => Xi(s.id, o.id, "images"))
                            // ⚠ 不能在 setNodes 的 updater 里做副作用（StrictMode 下 updater 执行两次）
                            //   → 源卡与连线都在 updater 外算好，两个 setter 各自幂等。
                            const srcs =
                                label === "修复色调节点"
                                    ? selection
                                          .map((cid) => nodes.find((x) => x.id === cid))
                                          .filter((x) => !!x && imageOutputs(x as never).length > 0)
                                          .slice(0, 2)
                                    : [];
                            setNodes((prev) => (prev.some((x) => x.id === created.id) ? prev : [...prev, created]));
                            if (srcs.length) {
                                setConnections((cur) => [
                                    ...cur,
                                    ...srcs
                                        .filter((sc) => !cur.some((c) => c.from === sc!.id && c.to === created.id && (c.toPort || "") === "images"))
                                        .map((sc) => ({
                                            id: crypto.randomUUID?.() || `conn_${Date.now()}`,
                                            from: sc!.id,
                                            to: created.id,
                                            toPort: "images",
                                            kind: "ref",
                                        })) as ConnectionModel[],
                                ]);
                            }
                            // 源码 Ve.value = [o.id]；h4 还做 Qn.value=false; wo.value=null（关面板）
                            setSelection([created.id]);
                            return;
                        }
                        const next = MENU_TOOL[label];
                        if (next) changeTool(next as typeof tool);
                        closeMenu();
                    }}
                />
            ) : null}

                            {/* 历史面板（列用户的历史画布）：样式照标的 .history-panel，数据 = listProjects() */}
            {canvasHistoryOpen ? (
                <CanvasHistoryPanel
                    currentCanvasId={canvasId}
                    onOpen={(id) => {
                        setCanvasHistoryOpen(false);
                        onOpenCanvas?.(id);
                    }}
                    onClose={() => setCanvasHistoryOpen(false)}
                />
            ) : null}

            {/* 素材查看器：源码 .history-viewer L75666（双击图卡打开、←/→ 切换、点背景/Esc 关闭） */}
                {viewer ? (
                    <MediaViewer
                        items={viewer.items}
                        index={viewer.index}
                        onClose={() => setViewer(null)}
                        onIndexChange={(next) => setViewer((cur) => (cur ? { ...cur, index: next } : cur))}
                    />
                ) : null}
                <Toast message={toast} />

            <StageMinimap
                collapsed={minimapCollapsed}
                onToggle={onMinimapToggle}
                /* ★ 2026-11-17：整理逻辑已抽成 runOrganize（分组卡也用它），这里只传当前作用域 */
                onOrganize={onMinimapOrganize}
                stageW={size.w}
                stageH={size.h}
                viewport={viewport}
                nodes={minimapNodes}
                selectedIds={selection}
                // 源码：整理按钮 disabled = !je（权限）；.on 与文案看 Ve.length（选中数）
                canEdit={canEdit}
                selectionCount={selection.length}
                onPanTo={onMinimapPanTo}
            />

            {cards.length === 0 ? <StageHint /> : null}
            {tableFullscreenId ? (
                <BodyDocProvider
                    nodes={nodes}
                    scale={viewport.scale}
                    /* 同上：用具名解析后的工具（空格→hand 时钢笔让位）*/
                    tool={effectiveTool}
                    changeTool={(t) => changeTool(t)}
                    editable={() => true}
                    canEdit={true}
                connections={() => connections}
                runIntent={runIntentForDoc}
                    openTableFullscreen={openTableFullscreen}
                    onHighlightRid={handleHighlightRid}
                    highlightedRid={highlightedRid}
                    onUpdateNode={(id, updater) => setNodes((prev) => prev.map((n) => (n.id === id ? updater(n) : n)))}
                    onPatchNodes={(fn) => setNodes((prev) => fn(prev))}
                    recognizeState={recognizeUi}
                    onReRecognize={reRecognize}
                >
                    {(() => {
                        const fsNode = nodes.find((n) => n.id === tableFullscreenId);
                        return fsNode ? <TableFullscreenPanel node={fsNode} onClose={closeTableFullscreen} /> : null;
                    })()}
                </BodyDocProvider>
            ) : null}
        </div>
    );
}
