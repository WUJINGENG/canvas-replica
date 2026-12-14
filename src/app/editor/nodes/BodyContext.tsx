/**
 * 正文上下文（BodyContext）—— 解决"正文要读文档"的结构缺口。
 *
 * 源码正文里有些内容依赖文档（例：分组头的 `${子卡数} 张 · ${ux(l)}`，L68958），
 * 但正文组件本身拿不到文档。正确做法是由视图层**只读注入**，而不是让每个正文
 * 各自去 import 文档状态（那会造出多个 owner）。
 *
 * 只提供只读查询：
 *   · childrenOf(groupId)  → 该分组的子卡
 *   · nodeById(id)         → 按 id 取卡
 */
import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";
import type { NodeModel } from "./nodeModel";
/* 工具清单的唯一真相（见 state/useCanvasToolState）；此处只取类型，不反向定义 */
import type { ToolId } from "../state/useCanvasToolState";
import type { Intent } from "../interaction/intents";
import type { SkillCatalogItem } from "../../../shared/skillCatalog";
import type { NestingUiMap } from "../business/layout/types";
import type { CancelMode } from "../business/layout/service";

/**
 * 画布级身份（导出 BOM 抬头字段的唯一来源）。
 * 数据链：评审报告上传 → 后端解析写入 canvas.meta / model_number
 *        → 前端 session → EditorShell.identity → EditorStage → 这里 → 卡片。
 * 只挑导出需要的 5 项，不把整个 meta 透传下去（避免卡片依赖后端内部结构）。
 */
export type CanvasIdentity = {
    /** 型号 ← canvas.model_number */
    modelNumber: string;
    /** 供应商 ← canvas.supplier */
    supplier: string;
    /**
     * ★ 2026-12-09 三个规格字段**已迁到产品主图节点的 business.spec**，
     *   由变换卡 / BOM 卡从 `product` 入口按连线取（见 business/productSpecOf.ts）。
     *   这里保留为**可选**只为兼容仍有读取的历史代码；
     *   新代码不许再从这里取规格，EditorStage 也不再传它们（传了也没人该读）。
     */
    /** @deprecated 迁到 productImage.business.spec.productSpec */
    productSpec?: string;
    /** @deprecated 迁到 productImage.business.spec.productSize */
    productSize?: string;
    /** @deprecated 迁到 productImage.business.spec.category */
    category?: string;
};

export type BodyDoc = {
    /**
     * 只读：当前连线集合（源码 br L60450 需要 C.value.connections 判断输入项是否仍由上游提供）
     */
    connections: () => { from: string; to: string; toPort?: string; kind?: string }[];
    nodeById: (id: string) => NodeModel | undefined;
    childrenOf: (groupId: string) => NodeModel[];
    /**
     * 只读：全画布节点。
     * 用途：核对表编辑内核的「候选词」要从**所有核对表**的行学词频
     * （源项目 use-vocab-store 的口径：学习源只认画布上各核对表节点的 reviewRows，
     *   别处再存一份就重复计数）。仍属只读注入，不破坏「正文不各自持有文档」。
     */
    allNodes: () => NodeModel[];
    /**
     * 当前视图缩放（源码 x1 依赖项之一；判据本身见 state/editability）。
     *
     * ★ 2026-11-25：这是**读取时取最新值**的 getter，但缩放变化**不会**让正文重渲染
     *   （否则每次缩放都会重渲染全部正文）。事件处理里读它没问题；
     *   **渲染里要随缩放更新**的（如 DropPanel 的 zoom）改用 `useViewScale()`。
     */
    scale: number;
    /**
     * 当前工具（select / hand / pen / …）。
     *
     * 【为什么正文需要它】钢笔（2026-11-13）要"选中轮廓卡 + 切到钢笔才进绘制态"，
     *   而节点正文拿不到工具状态 —— 原先只有 scale/selectedIds 这类画布级只读值。
     *   工具就是同一类状态，所以加在这条唯一通道上，
     *   而不是给轮廓卡单独开一个 context（那样会出现第二个画布状态 owner）。
     *
     * 【归属】只读注入：真相仍在 state/useCanvasToolState（ToolId），这里只是转发。
     */
    tool: string;
    /** 该卡当前是否可编辑（唯一来源 state/editability.isEditable；只管**表格格内编辑**） */
    editable: (nodeId: string) => boolean;
    /**
     * ★ 2026-11-17 **文档级可写**（标的 `je`，L40370 `C.value?.access !== "read"`）。
     *
     * 与 `editable(nodeId)` 是**两个不同概念**，不要混：
     *   · `editable(id)` = 表格**格内编辑**（标的 `x1(l)` L58285：全屏编辑该卡 或 scale>=阈值）
     *   · `canEdit`      = 文档可写（权限）。
     *
     * ★ 2026-11-20 分工定稿（用户实测"按钮也要放大到一定比例才能点"查出）：
     *   **按钮 / 上传 / 参数 / 核算 / 重传 等所有操作类禁用，一律用 canEdit，不看缩放。**
     *   标的这些按钮的 disabled 是 `!je.value`（权限）+ busy/running —— 例如表格卡里的
     *   加行按钮（L69888）、图片卡空态上传按钮（L70277，连 disabled 都没有）。
     *   缩放门（x1）在标的里**只出现在表格正文**（L69834/69911/70157/70209），
     *   我们曾把它误挂到 19 处按钮上 = 复刻时把三个判据压成了一个，已按此分工纠正。
     * 混用的后果（用户实测"便签连文字都输入不了"）：视图缩到阈值以下时，
     *   便签会被判成只读 —— 而标的的便签只要文档不是只读就随时能输入。
     */
    canEdit: boolean;
    /**
     * 切换画布工具（唯一入口仍是 state/useCanvasToolState.changeTool，这里只转发）。
     *
     * 【为什么需要】钢笔全屏绘制面板（PenDrawOverlay）的"完成"按钮要退出绘制态。
     *   绘制态由"工具=pen"决定，所以关闭面板必须把工具切回 select。
     *   没有这个入口就会出现死路：面板关掉后工具仍是 pen，
     *   再点一次钢笔按钮不会触发任何变化 → 再也打不开面板。
     */
    changeTool: (tool: ToolId) => void;
    /** 打开全屏表格（唯一入口，面板状态由 overlay 层持有） */
    openTableFullscreen: (nodeId: string) => void;
    /**
     * 点用料表某行 → 让它对应的核对表那行 + 模板图上的文字框亮起来。
     * 用户口径 2026-11-07：这个交互必须保留（用料对照复核全靠它）。
     * 卡正文只上报"哪张核对表哪一行"，高亮状态与模板图回溯由画布层负责。
     */
    /** 点行 → 记录"真身行 id"（数据唯一身份；谁持有这一行谁负责点亮）*/
    highlightRid?: (rid: string) => void;
    /**
     * 识别进度（**界面内存态**，按节点 id 查）。
     * 卡片用它显示"提取中 / 失败原因"；刷新后自然为空（不存在僵尸状态）。
     */
    recognizeState?: Record<string, { status: string; done: number; total: number; error?: string }>;
    /** 让某张图重新识别（用户点"重新识别"按钮 → 走这里，唯一起点）*/
    reRecognize?: (imageNodeId: string) => void;
    /**
     * 上传评审报告（.xlsx）→ 解析出型号/供应商/规格/尺寸/类别 + **产品主图**。
     *
     * 为什么是回调而不是卡片自己做完：解析要写**画布级**数据（revision、身份、标题），
     * 那是 EditorShell 持久化层的东西；正文只负责"选一个文件"。
     * 实现处 = EditorStage.uploadReviewReport（薄接线，内部调 business/reviewReport 唯一实现）。
     *
     * ★ 2026-12-09 第二个参数 `productImageId`：**谁点谁更新**。
     *   不传 = 老行为（Agent 口径，自动找/建主图）。
     *   传了 = 写进这张指定主图卡（多规格时必须传，否则会覆盖别的规格）。
     */
    uploadReviewReport?: (
        file: File,
        productImageId?: string,
    ) => Promise<{ ok: boolean; message: string }>;
    /**
     * 排样运行态（**界面内存态**，★ GB-16 P5 按「卡 + 桶」查：键 = layout/types.runKeyOf）。
     *
     * 持有者是 layout/service（排队 / 落库 / 停止 / 刷新后接管），EditorStage 订阅后转到这里。
     * 不进撤销栈、不进节点文档：中间解每秒几十条，写进去会把撤销栈打满。
     */
    nestingUi?: NestingUiMap;
    /** 把这些桶排进队（单桶「开始排版」/「全部排」同一个入口；一个接一个跑）*/
    onStartNesting?: (nodeId: string, bucketKeys: string[]) => void;
    /** 停止（sparrow：采纳当前最优解）/ 放弃（NestFab 或任意：结果作废）/ 排队中的出队 */
    onStopNesting?: (nodeId: string, bucketKey: string, mode: CancelMode) => void;
    /** 关掉某个桶的失败原因 / 提示 */
    onClearNestingNotice?: (nodeId: string, bucketKey: string) => void;
    /**
     * 当前**被选中的节点 id 列表**（唯一 owner = EditorStage.selection）。
     * 用途：排版图区这类"跟着选中出现/消失"的浮层，正文只读它判断自己是否 active。
     * ⚠ 必须是响应式传入（不能用 getter），否则选中变化不会重渲染 → 面板永远不出现。
     */
    selectedIds?: string[];
    /** 当前「卡片下方面板被放大」的那张卡的 id（源码 Yo 单例）；null = 没有 */
    expandedCardId?: string | null;
    /** 进入放大态（唯一写入口，等价标的 J8）*/
    openExpanded?: (nodeId: string) => void;
    /** 退出放大态（唯一写入口，等价标的 qr()）*/
    closeExpanded?: () => void;
    /** 画布级身份（导出 BOM 抬头用；只读）*/
    canvasIdentity?: CanvasIdentity;
    /** 「最佳效果」⇄「实时」只切显示（照源项目 App.tsx:1287；不落库、不停求解）*/
    onToggleBestView?: (nodeId: string, bucketKey: string) => void;
    /** 当前高亮的来源行（用料表点行后置上）；模板图片卡据此把对应文字框画出来 */
    /** 当前被点中的真身行 id（一个字符串；不再需要"属于哪个节点"）*/
    highlightedRid?: string | null;
    /** 唯一写入口：正文改数据（行/单元格等）都走它，避免正文各自持有文档 */
    updateNode: (id: string, updater: (node: NodeModel) => NodeModel) => void;
    /**
     * 批量替换节点（**一次 setNodes**）。
     *
     * 为什么需要它：表格编辑提交时可能同时改"本节点 + 上游真身"（方案 C），
     * 逐个 updateNode 会写多次、渲染多次，还可能留下中间不一致态。
     * 一次 patchNodes 把整批结果落下去，是唯一正确的写入方式。
     */
    patchNodes?: (fn: (prev: NodeModel[]) => NodeModel[]) => void;
    /**
     * 写意图的唯一入口（源码正文里的 Xg/QA/Hp 等写入函数都落到 protocolParams/params）。
     * 由视图层绑定 dispatchIntent，正文不自持写逻辑（机制十三：单一口径）。
     */
    runIntent: (intent: Intent) => void;
    /** 源码 cs(id, additive) L64435：卡片选中（.llm-text-input 点击 = 跳到上游文本卡） */
    selectCard?: (cardId: string, additive?: boolean) => void;
    /**
     * 后端接缝（平台层注入；未注入 = 无后端）：
     *   · midjourneyEngines ← 源码 x.midjourneyEngines（宿主引擎列表，L71564）
     *   · runMidjourney     ← 源码 runMidjourney(l, action?, index?, extra?)（L71709 等）
     *   · openAssetPicker   ← 源码 Lf(t, scope)（L59992，打开资产选择面板）
     */
    midjourneyEngines?: () => { providerId: string; providerName: string; model: string; modelName?: string }[];
    runMidjourney?: (cardId: string, action?: string, index?: number, extra?: Record<string, unknown>) => void;
    openAssetPicker?: (cardId: string, scope: string) => void;
    /**
     * 源码 up(nodeId)（Go L46521 的回落）：把资产 nodeId 拼成可访问 url。
     * 属后端协议 → 未注入时正文直接用 item.url。
     */
    resolveAssetUrl?: (nodeId: string) => string;
    /**
     * 源码 Dp(t, nodeId)（MJ 参考图删除按钮 L71644）：解绑某上游输入。
     * 涉及连线与通道解绑，属文档级写 → 由视图层绑定，正文不自己改。
     */
    unbindInput?: (cardId: string, nodeId: string) => void;
    /**
     * llm 引擎列表（源码 x.llmEngines / NI() L58491 按 providerId 去重 / RI(l) L58500 按 engine 过滤）。
     * 未注入 = 空数组 → 走源码自身的「未配置」分支（L69035 / L69052）。
     */
    llmEngines?: () => { providerId: string; providerName: string; model: string; modelName?: string }[];
    /** Agent 图像模型候选（源码 ee(x).imageEngines，L69124） */
    imageEngines?: () => { providerId: string; providerName: string; model: string }[];
    /** 运行/发送（源码 qL L58790 分派到 rc L59116 / zL / GL —— 都是后端任务协议） */
    runLlm?: (cardId: string) => void;
    /**
     * Skill **原始目录**（= 源码 F.value；L47664 加载时只按 enabled 过滤）。
     * 注意：不在这里做 kind/builtin 过滤 —— 那是正文判据 _s() L58555 的职责（源码就是分层这样做的）。
     */
    skills?: () => SkillCatalogItem[];
    /** Skill 加载态（源码 De.value 加载中 / gt.value 失败原因） */
    skillsLoading?: () => boolean;
    skillsError?: () => string | null;
    /** 重新加载 Skill（源码 Mu()，L69400） */
    reloadSkills?: () => Promise<void> | void;
    /** 复制文本（源码 FL L58718：navigator.clipboard + execCommand 兜底 + notify） */
    copyText?: (text: string) => void;
    /** 输入项自然名（源码 L1(t) L60345：优先 item.name，再查资产/卡标题，最后按 kind 给「图片素材」等） */
    inputNameOf?: (item: { nodeId?: string; name?: string; kind?: string }) => string;
    /** 上游文本（源码 Ef/VI L60562 需要 kr(g) —— 未注入时正文按 prompt/data.prompt 取） */
    /**
     * 表格行（源码 kr 的 table 分支 L60523 用 Hn(t).rows）——
     * 唯一口径由视图层注入（tableModel.tableConfigOf），正文不自己再读一份。
     */
    tableRowsOf?: (card: NodeModel) => string[][];
    /** 折叠某次 Agent 运行（源码 gi(agentRunId) L40345 切 Wo.value 列表 + 按钮「运行详情」L69490） */
    toggleRunDetails?: (agentRunId: string) => void;
    /** 已折叠的运行 id 列表（源码 Wo.value L40344，类型 P([]) → string[]） */
    collapsedRuns?: () => string[];
    /**
     * 源码 i_(cardId, el) L46444 的等价：llm 卡正文把自身 offsetHeight 报给测量表（Ro L40343）。
     * 测量表由视图层持有（EditorStage 的 measured/setMeasured）→ 正文不自己存一份。
     */
    onLlmMeasure?: (cardId: string, h: number) => void;
  };

const Ctx = createContext<BodyDoc | null>(null);
/**
 * ★ 2026-12-14 轻量正文上下文：与 Ctx 同形同值，但**不随 nodes 变化换引用**。
 *   图访问器（nodeById / childrenOf / allNodes）读最新 nodes（latest ref）——
 *   只给"渲染里不读图"的正文用（便签 / 表格 / DXF / 一维木料 …），
 *   这样拖卡提交、打字等任何节点变化不再把这些正文全部重渲染。
 */
const LiteCtx = createContext<BodyDoc | null>(null);
/**
 * ★ 2026-12-14 选中集单独一条上下文：选中变化只通知真正在渲染里读选中集的正文，
 *   不再让 doc 换引用（之前点选一张卡 = 所有正文重渲染）。doc.selectedIds 仍可读（最新值 getter）。
 */
const SelectionCtx = createContext<readonly string[] | undefined>(undefined);

/**
 * ★ 2026-11-25 视图缩放单独一条上下文（上次调研的 ②）。
 *
 * 原因：BodyDoc 每次渲染都是新对象且含 scale → 每格缩放 17 个正文组件全量重渲染。
 *   标的是 Vue 细粒度响应，scale 变化只牵动真正读它的地方。
 *   这里等价拆开：缩放只通知订阅了 ViewScaleCtx 的组件（目前只有两个 DropPanel 的 zoom）。
 */
const ViewScaleCtx = createContext<number>(1);

/** 渲染里需要随缩放更新时用它（不要在渲染里读 doc.scale）*/
export function useViewScale(): number {
    return useContext(ViewScaleCtx);
}

/** BodyDoc 里的函数字段 ← Provider 的哪个入参（同名的直接写同名）*/
const FN_FIELDS = {
    editable: "editable",
    changeTool: "changeTool",
    openTableFullscreen: "openTableFullscreen",
    highlightRid: "onHighlightRid",
    reRecognize: "onReRecognize",
    uploadReviewReport: "onUploadReviewReport",
    onStartNesting: "onStartNesting",
    onStopNesting: "onStopNesting",
    onToggleBestView: "onToggleBestView",
    onClearNestingNotice: "onClearNestingNotice",
    openExpanded: "openExpanded",
    closeExpanded: "closeExpanded",
    updateNode: "onUpdateNode",
    patchNodes: "onPatchNodes",
    connections: "connections",
    runIntent: "runIntent",
    midjourneyEngines: "midjourneyEngines",
    runMidjourney: "runMidjourney",
    openAssetPicker: "openAssetPicker",
    resolveAssetUrl: "resolveAssetUrl",
    unbindInput: "unbindInput",
    selectCard: "selectCard",
    llmEngines: "llmEngines",
    imageEngines: "imageEngines",
    runLlm: "runLlm",
    skills: "skills",
    skillsLoading: "skillsLoading",
    skillsError: "skillsError",
    reloadSkills: "reloadSkills",
    copyText: "copyText",
    inputNameOf: "inputNameOf",
    tableRowsOf: "tableRowsOf",
    toggleRunDetails: "toggleRunDetails",
    collapsedRuns: "collapsedRuns",
    onLlmMeasure: "onLlmMeasure",
} as const;

/** 取值型函数（`() => 值`）：渲染里会被正文调用，所以把**返回值**纳入依赖，值变了正文才重渲染 */
const GETTER_FIELDS = ["connections", "midjourneyEngines", "llmEngines", "imageEngines", "skills", "skillsLoading", "skillsError", "collapsedRuns"] as const;

export function BodyDocProvider({
    nodes,
    scale,
    tool,
    editable,
    canEdit,
    changeTool,
    onUpdateNode,
    onPatchNodes,
    openTableFullscreen,
    onHighlightRid,
    highlightedRid,
    recognizeState,
    onReRecognize,
    onUploadReviewReport,
    nestingUi,
    onStartNesting,
    onStopNesting,
    onToggleBestView,
    onClearNestingNotice,
    selectedIds,
        expandedCardId,
        openExpanded,
        closeExpanded,
        canvasIdentity,
    connections,
    runIntent,
    midjourneyEngines,
    runMidjourney,
    openAssetPicker,
    resolveAssetUrl,
    unbindInput,
    selectCard,
    llmEngines,
    imageEngines,
    runLlm,
    skills,
    skillsLoading,
    skillsError,
    reloadSkills,
    copyText,
    inputNameOf,
    tableRowsOf,
    toggleRunDetails,
    collapsedRuns,
    onLlmMeasure,
    editableEpoch,
    children,
}: {
    nodes: NodeModel[];
    scale: number;
    /** 当前工具（ToolId 的值；真相在 state/useCanvasToolState，这里只转发）*/
    tool: string;
    editable: (nodeId: string) => boolean;
    /** 文档级可写（见 BodyDoc.canEdit 注释：与 editable 是两个概念） */
    canEdit: boolean;
    /** 切工具（转发 changeTool；钢笔面板"完成"要用它退出绘制态）*/
    changeTool: (tool: ToolId) => void;
    onUpdateNode: (id: string, updater: (node: NodeModel) => NodeModel) => void;
    onPatchNodes?: (fn: (prev: NodeModel[]) => NodeModel[]) => void;
    openTableFullscreen: (nodeId: string) => void;
    onHighlightRid?: (rid: string) => void;
    recognizeState?: Record<string, { status: string; done: number; total: number; error?: string }>;
    onReRecognize?: (imageNodeId: string) => void;
    /** 卡片上的「上传评审报告」入口走这里（见 BodyDoc.uploadReviewReport）*/
    onUploadReviewReport?: (file: File) => Promise<{ ok: boolean; message: string }>;
    nestingUi?: NestingUiMap;
    onStartNesting?: (nodeId: string, bucketKeys: string[]) => void;
    onStopNesting?: (nodeId: string, bucketKey: string, mode: CancelMode) => void;
    onClearNestingNotice?: (nodeId: string, bucketKey: string) => void;
    /** 「最佳效果」⇄「实时重排」视图切换（照源项目 App.tsx:91249 result-mode）*/
    onToggleBestView?: (nodeId: string, bucketKey: string) => void;
    selectedIds?: string[];
    /** 当前「卡片下方面板被放大」的那张卡的 id（源码 Yo 单例）；null = 没有 */
    expandedCardId?: string | null;
    /** 进入放大态（唯一写入口，等价标的 J8）*/
    openExpanded?: (nodeId: string) => void;
    /** 退出放大态（唯一写入口，等价标的 qr()）*/
    closeExpanded?: () => void;
    /** 画布级身份（导出 BOM 抬头用）*/
    canvasIdentity?: CanvasIdentity;
    highlightedRid?: string | null;
    connections: () => { from: string; to: string; toPort?: string; kind?: string }[];
    runIntent: (intent: Intent) => void;
    midjourneyEngines?: () => { providerId: string; providerName: string; model: string; modelName?: string }[];
    runMidjourney?: (cardId: string, action?: string, index?: number, extra?: Record<string, unknown>) => void;
    openAssetPicker?: (cardId: string, scope: string) => void;
    /**
     * 源码 up(nodeId)（Go L46521 的回落）：把资产 nodeId 拼成可访问 url。
     * 属后端协议 → 未注入时正文直接用 item.url。
     */
    resolveAssetUrl?: (nodeId: string) => string;
    /**
     * 源码 Dp(t, nodeId)（MJ 参考图删除按钮 L71644）：解绑某上游输入。
     * 涉及连线与通道解绑，属文档级写 → 由视图层绑定，正文不自己改。
     */
    unbindInput?: (cardId: string, nodeId: string) => void;
    selectCard?: (cardId: string, additive?: boolean) => void;
    llmEngines?: () => { providerId: string; providerName: string; model: string; modelName?: string }[];
    imageEngines?: () => { providerId: string; providerName: string; model: string }[];
    runLlm?: (cardId: string) => void;
    skills?: () => SkillCatalogItem[];
    skillsLoading?: () => boolean;
    skillsError?: () => string | null;
    reloadSkills?: () => Promise<void> | void;
    copyText?: (text: string) => void;
    inputNameOf?: (item: { nodeId?: string; name?: string; kind?: string }) => string;
    /**
     * 表格行（源码 kr 的 table 分支 L60523 用 Hn(t).rows）——
     * 唯一口径由视图层注入（tableModel.tableConfigOf），正文不自己再读一份。
     */
    tableRowsOf?: (card: NodeModel) => string[][];
    toggleRunDetails?: (agentRunId: string) => void;
    collapsedRuns?: () => string[];
    onLlmMeasure?: (cardId: string, h: number) => void;
    /**
     * ★ 2026-11-25 `editable(id)` 的结论何时会变（缩放是否过门槛 + 全屏编辑卡）。
     *   函数本身按最新入参调用、引用稳定；正文只在这个值变化时重渲染 ——
     *   缩放在门槛同一侧变化不再牵动表格正文。不传 = 视为不变（如 editable 恒为 true 的全屏面板）。
     */
    editableEpoch?: unknown;
    children: ReactNode;
}) {
    /*
     * ★ 2026-11-25 让 doc **引用稳定**（之前每次渲染都新建 → MemoNodeCard 拦不住正文重渲染）。
     *
     *   · 函数字段：调用方（EditorStage）每次渲染都传新箭头函数，但语义不变 →
     *     这里给一个**稳定包装**，调用时转发到最新入参（latest ref）。
     *     入参缺省（undefined）时字段也是 undefined —— 正文里 `doc.runLlm ? … : …` 这类存在性判断语义不变。
     *   · 值字段：真正的数据（nodes / selectedIds / nestingUi …）作为 useMemo 依赖，变了才换 doc。
     *   · 取值型函数：渲染里被调用，所以把**当前返回值**也纳入依赖（不然连线变了正文看不到）。
     *   · scale：不进依赖（缩放不牵动正文）；doc.scale 是读最新值的 getter；渲染要用 → useViewScale()。
     *   · editable：由 editableEpoch 决定何时换 doc。
     */
    const latest = useRef<Record<string, unknown>>({});
    latest.current = {
        scale, editable, changeTool, openTableFullscreen, onHighlightRid, onReRecognize, onUploadReviewReport,
        onStartNesting, onStopNesting, onToggleBestView, onClearNestingNotice, openExpanded, closeExpanded, onUpdateNode, onPatchNodes,
        connections, runIntent, midjourneyEngines, runMidjourney, openAssetPicker, resolveAssetUrl, unbindInput,
        selectCard, llmEngines, imageEngines, runLlm, skills, skillsLoading, skillsError, reloadSkills, copyText,
        inputNameOf, tableRowsOf, toggleRunDetails, collapsedRuns, onLlmMeasure,
        nodes, selectedIds,
    };

    /* 哪些函数入参存在（存在性变化才重建包装；正常情况下终生不变）*/
    const presence = (Object.values(FN_FIELDS) as string[]).map((k) => (typeof latest.current[k] === "function" ? "1" : "0")).join("");
    const fns = useMemo(() => {
        const out: Record<string, unknown> = {};
        for (const [field, prop] of Object.entries(FN_FIELDS)) {
            if (typeof latest.current[prop] !== "function") continue;
            out[field] = (...args: unknown[]) => (latest.current[prop] as (...a: unknown[]) => unknown)(...args);
        }
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [presence]);

    /* 取值型函数的当前返回值（作为依赖）*/
    const getterValues = GETTER_FIELDS.map((k) => {
        const f = latest.current[k];
        return typeof f === "function" ? (f as () => unknown)() : undefined;
    });
    /* 画布身份：调用方每次传新对象字面量 → 按字段比较
       ★ 2026-12-09：只留型号与供应商（画布级真实身份）。
         规格/尺寸/类别已迁到产品主图节点的 business.spec，
         由变换卡/BOM 卡从 product 口按连线取 —— 不再经 props 全局透传。 */
    const identityKey = canvasIdentity
        ? `${canvasIdentity.modelNumber}|${canvasIdentity.supplier}`
        : "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const identity = useMemo(() => canvasIdentity, [identityKey]);

    const doc = useMemo<BodyDoc>(() => {
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const d = {
            nodeById: (id: string) => byId.get(id),
            childrenOf: (groupId: string) => nodes.filter((n) => n.groupId === groupId),
            allNodes: () => nodes,
            tool,
            highlightedRid,
            recognizeState,
            nestingUi,
            expandedCardId,
            canvasIdentity: identity,
            canEdit,
            ...fns,
        } as Omit<BodyDoc, "scale" | "selectedIds">;
        /* scale：读最新值，不进依赖（见上）*/
        Object.defineProperty(d, "scale", { get: () => latest.current.scale as number, enumerable: true });
        /* selectedIds：读最新值，不进依赖；渲染里要用 → useSelectedIds() */
        Object.defineProperty(d, "selectedIds", { get: () => latest.current.selectedIds as string[] | undefined, enumerable: true });
        return d as BodyDoc;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nodes, tool, highlightedRid, recognizeState, nestingUi, expandedCardId, identity, canEdit, fns, editableEpoch, ...getterValues]);

    /* 轻量 doc：同上，但图访问器读最新 nodes，nodes 不进依赖（口径与 doc 完全相同：Map 取最后一次出现）*/
    const liteDoc = useMemo<BodyDoc>(() => {
        let cacheNodes: NodeModel[] | null = null;
        let cacheById = new Map<string, NodeModel>();
        const nodesNow = () => latest.current.nodes as NodeModel[];
        const byIdNow = () => {
            const ns = nodesNow();
            if (ns !== cacheNodes) {
                cacheNodes = ns;
                cacheById = new Map(ns.map((n) => [n.id, n]));
            }
            return cacheById;
        };
        const d = {
            nodeById: (id: string) => byIdNow().get(id),
            childrenOf: (groupId: string) => nodesNow().filter((n) => n.groupId === groupId),
            allNodes: () => nodesNow(),
            tool,
            highlightedRid,
            recognizeState,
            nestingUi,
            expandedCardId,
            canvasIdentity: identity,
            canEdit,
            ...fns,
        } as Omit<BodyDoc, "scale" | "selectedIds">;
        Object.defineProperty(d, "scale", { get: () => latest.current.scale as number, enumerable: true });
        Object.defineProperty(d, "selectedIds", { get: () => latest.current.selectedIds as string[] | undefined, enumerable: true });
        return d as BodyDoc;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tool, highlightedRid, recognizeState, nestingUi, expandedCardId, identity, canEdit, fns, editableEpoch, ...getterValues]);

    return (
        <ViewScaleCtx.Provider value={scale}>
            <SelectionCtx.Provider value={selectedIds}>
                <LiteCtx.Provider value={liteDoc}>
                    <Ctx.Provider value={doc}>{children}</Ctx.Provider>
                </LiteCtx.Provider>
            </SelectionCtx.Provider>
        </ViewScaleCtx.Provider>
    );
}

export function useBodyDoc(): BodyDoc {
    const v = useContext(Ctx);
    if (!v) throw new Error("正文必须放在 BodyDocProvider 内（视图层注入）");
    return v;
}

/**
 * 轻量正文上下文（见 LiteCtx）：只给**渲染里不读图**的正文用。
 * 事件/回调里调用 nodeById / allNodes / childrenOf 仍拿到最新值。
 */
export function useBodyDocLite(): BodyDoc {
    const v = useContext(LiteCtx);
    if (!v) throw new Error("正文必须放在 BodyDocProvider 内（视图层注入）");
    return v;
}

/** 渲染里需要随选中集更新时用它（不要在渲染里读 doc.selectedIds）*/
export function useSelectedIds(): readonly string[] | undefined {
    return useContext(SelectionCtx);
}
