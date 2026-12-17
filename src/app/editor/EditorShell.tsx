/**
 * 编辑器外壳 —— `.canvas-app > .editor`（活体实测 1689.5×926 @0,0）。
 *
 * 【证据】
 *   活体 DOM：`.editor` 只带 `data-v-11564ed9`，子节点顺序为
 *     `div.topbar` → `div.top-actions` → `div.stage.tool-select`
 *   反编译代码：`.topbar` L67496、`.top-actions` L67526、`.stage` L67832-67866
 *   （三者是同一组件 render 返回数组里的兄弟节点）
 *
 * 【2026-11-07 职责变更：画布持久化的唯一 owner 挪到这里】
 *   之前 `EditorStage` 自己 `useCanvasPersistence("p1", null)` —— id 写死、标题写死空、
 *   没有 revision，导致"存了刷新就没"。现在：
 *     · 画布身份（id/title/revision/access）由上层 CanvasAppRoot 加载后传进来；
 *     · 文档状态（nodes/connections）与持久化都收敛在本组件；
 *     · EditorStage 只消费 `canEdit` 与 `onSave`，不再自己建账号体系。
 *   切换画布靠 `<EditorShell key={canvasId}>` 重挂载（state 天然重置，无"旧画布闪现"）。
 */
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { V } from "@/shared/scopes";
import type { CanvasAccess, CanvasMeta } from "../platform/backend";
import type { CanvasGraph } from "./state/canvasDocContract";
import { EditorTopBar } from "./EditorTopBar";
import { EditorTopActions } from "./EditorTopActions";
import { EditorStage } from "./EditorStage";
import { AgentPanel } from "./AgentPanel";
import { ErrorBoundary } from "./view/ErrorBoundary";
import type { StageAgentApi } from "./agent/stageApi";
import { startMcpBridge, stopMcpBridge } from "./agent/mcp/bridge";
import { useCanvasDoc } from "./state/useCanvasDoc";
import { useCanvasPersistence } from "./state/useCanvasPersistence";
import type { ReportCanvasUpdate } from "./business/reviewReport";
import { registerAllKinds } from "./kinds";
import { bootstrapBusinessNodes } from "./business/bootstrap";
import { repairBusinessNodeTypes } from "./business/repair";


// 注册全部节点类型（执行一次；Map 赋值幂等）
registerAllKinds();
// 注册业务节点（一份声明 → 定义 / kind 能力 / 正文三处；幂等）
bootstrapBusinessNodes();

export type EditorShellProps = {
    /** 画布 id（真实后端 id；持久化与撤销都按它） */
    canvasId: string;
    /** 画布标题（标的 `C.value?.title`） */
    title: string;
    /** 乐观锁版本（加载时拿到；保存成功后由持久化层更新） */
    revision: number;
    /** 权限（read 只读） */
    access: CanvasAccess;
    /** 画布级身份（保存时一并写回后端） */
    modelNumber?: string;
    supplier?: string;
    meta?: CanvasMeta;
    /** 加载好的画布图（节点/连线/视口）—— undefined 表示无画布上下文（演示兜底） */
    initialGraph?: CanvasGraph;
    /** 外观当前态（唯一来源仍是 CanvasAppRoot，这里只透传） */
    appearanceMode: "light" | "dark";
    /** 外观两态切换（浅色 ↔ 深色） */
    onAppearanceToggle: () => void;
    agentOpen: boolean;
    onAgentToggle: () => void;
    /** 返回首页（标的 `Ny` L48560–L48590：关 Agent、清临时态、`Z.value = "gallery"`） */
    onBack: () => void;
    /**
     * 打开另一张画布（历史面板点卡片时用）。
     *
     * ★ 2026-11-12 补：上一版 EditorStage 里加了 onOpenCanvas 口子，但**这里漏传**，
     *   于是历史面板点卡片是死代码（点了没反应）。切画布本就属于外壳（它有 loadCanvas
     *   与持久化同步），所以由外壳提供这个回调。
     */
    onOpenCanvas?: (canvasId: string) => void;
    /**
     * 打开资产库（画布工具条那个「资产库」按钮）。
     * 用户口径：它和侧栏「资产库」是同一个入口，所以交给根组件统一切视图。
     */
    onOpenAssetLibrary?: () => void;
};

export function EditorShell({
    canvasId,
    title,
    revision,
    access,
    modelNumber,
    supplier,
    meta,
    initialGraph,
    agentOpen,
    onAgentToggle,
    onBack,
    onOpenCanvas,
    onOpenAssetLibrary,
    appearanceMode,
    onAppearanceToggle,
}: EditorShellProps) {
    /**
     * 画布文档状态在这里持有 —— Agent 面板与 EditorStage 是兄弟节点，
     * 提升到共同父级后两边共享同一份（Agent 才能往画布加节点）。
     *
     * ★ 2026-11-11 载入即自愈：旧版 normalizeNode 会把业务类型重推导成 builtin.table，
     *   坏值被存进了画布（症状：用料表显示成「多维表格」、多出「输入 1」列）。
     *   这里在进状态前修一次（只动"有业务角色且类型是 builtin.table"的节点，
     *   规则见 business/repair.ts）。不改数据内容，只改卡类型。
     */
    const repairedGraph = useMemo(() => {
        if (!initialGraph) return initialGraph;
        const cards = repairBusinessNodeTypes(initialGraph.cards);
        return cards === initialGraph.cards ? initialGraph : { ...initialGraph, cards };
    }, [initialGraph]);

    const doc = useCanvasDoc(repairedGraph);

    /** 当前图的快照（防抖保存时读它；用 ref 避免把频繁变化的数组塞进依赖） */
    const graphRef = useRef<CanvasGraph>({ cards: doc.nodes, connections: doc.connections, viewport: initialGraph?.viewport });
    graphicRefSync(graphRef, doc.nodes, doc.connections, initialGraph?.viewport, doc.nodeLabels);

    /**
     * 画布级身份的可变视图（2026-11-07）：props 是只读的，而**上传评审报告**会让后端
     * 把型号/供应商/meta/revision 一起改掉 → 本地必须能跟着变，否则：
     *   · 顶栏标题还显示旧型号；② 持久化层拿着旧 revision，下一次自动保存必 409。
     * 只在报告上传时变，其它路径仍以 props 为准（EditorShell 按 canvasId 重挂载，不会串画布）。
     */
    const [identity, setIdentity] = useState({ title, modelNumber, supplier, meta });
    /** ★ 2026-12-16 EditorStage 上报的画布操作能力，转交 Agent 面板（agent/stageApi.ts）*/
    const [stageApi, setStageApi] = useState<StageAgentApi | null>(null);

    /** ★ Agent 框选画布节点（标的 Ra / Ec）：模式开关 + 交给面板的批次（revision 自增）*/
    const [nodePicking, setNodePicking] = useState(false);
    const [pickBatch, setPickBatch] = useState<{ revision: number; ids: string[] } | null>(null);
    const handleNodesPicked = useCallback((ids: string[]) => {
        setNodePicking(false);
        if (ids.length) setPickBatch((prev) => ({ revision: (prev?.revision ?? 0) + 1, ids }));
    }, []);
    /* 面板关了 → 框选模式一起退出 */
    useEffect(() => {
        if (!agentOpen) setNodePicking(false);
    }, [agentOpen]);

    const persistence = useCanvasPersistence({
        canvasId,
        title: identity.title,
        revision,
        access,
        doc: graphRef.current,
        modelNumber: identity.modelNumber,
        supplier: identity.supplier,
        meta: identity.meta,
    });

    // MCP：仅注册当前打开画布；ctx 用 ref，避免节点变更导致反复 register。
    // 必须放在 persistence 声明之后（读 persistence.canEdit；之前放在上面是 TDZ 运行时错误）
    const mcpDocRef = useRef(doc);
    const mcpStageRef = useRef(stageApi);
    const mcpCanEditRef = useRef(persistence.canEdit);
    const mcpIdentityRef = useRef(identity);
    const mcpReportRef = useRef<(u: import("./business/reviewReport").ReportCanvasUpdate) => void>(() => {});
    mcpDocRef.current = doc;
    mcpStageRef.current = stageApi;
    mcpCanEditRef.current = persistence.canEdit;
    mcpIdentityRef.current = identity;
    useEffect(() => {
        if (!stageApi) {
            stopMcpBridge();
            return;
        }
        void startMcpBridge({
            canvasId,
            canEdit: persistence.canEdit,
            getCtx: () => ({
                getNodes: () => mcpDocRef.current.nodes,
                getConnections: () => mcpDocRef.current.connections,
                getSelection: () => mcpDocRef.current.selection,
                canEdit: mcpCanEditRef.current,
                stage: mcpStageRef.current,
                patchNodes: (fn) => mcpDocRef.current.setNodes((prev) => fn(prev)),
                patchConnections: (fn) => mcpDocRef.current.setConnections((prev) => fn(prev)),
                canvasId,
                modelNumber: mcpIdentityRef.current.modelNumber || "",
                onReportCanvasUpdated: (u) => mcpReportRef.current(u),
            }),
            historySuspend: () => mcpStageRef.current?.historySuspend(),
            historyResume: () => mcpStageRef.current?.historyResume(),
        });
        return () => stopMcpBridge();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅在舞台就绪 / 画布切换 / 权限变化时重绑
    }, [stageApi, canvasId, persistence.canEdit]);

    /** 编辑即排一次保存（源码 600ms 防抖；持久化层负责去重与乐观锁） */
    /**
     * 只依赖 persistence.requestSave 这个**稳定函数**（不是整个 persistence 对象）：
     * 依赖整个对象时，saving 一变就会生成新函数 → 保存 effect 每轮都触发 → 无限保存。
     */
    const persistenceRequestSave = persistence.requestSave;
    const requestSave = useCallback(() => persistenceRequestSave(graphRef.current), [persistenceRequestSave]);

    /** 评审报告上传成功：对齐后端 revision + 更新画布级身份（标题跟型号走，源口径） */
    const handleReportCanvasUpdated = useCallback(
        (u: ReportCanvasUpdate) => {
            persistence.syncRevision(u.revision);
            setIdentity((prev) => ({
                title: u.titleFromModel || prev.title,
                modelNumber: u.modelNumber || prev.modelNumber,
                supplier: u.supplier || prev.supplier,
                meta: u.meta as CanvasMeta,
            }));
        },
        [persistence],
    );
    mcpReportRef.current = handleReportCanvasUpdated;

    /**
     * 首次渲染跳过自动保存：刚加载进来的内容原样存回没有意义，
     * 还会白白吃掉一个 revision。
     */
    const firstRender = useRef(true);
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        if (access === "read") return;
        requestSave();
    }, [doc.nodes, doc.connections, doc.nodeLabels, access, requestSave]);

    /** 返回首页前立刻落盘（不等防抖，避免最后 600ms 的改动丢失） */
    const handleBack = useCallback(() => {
        void persistence.flushSave().finally(onBack);
    }, [persistence, onBack]);

    return (
        <div className="editor" {...V}>
            <EditorTopBar title={identity.title} readOnly={access === "read"} onBack={handleBack} />
            <EditorTopActions
                agentOpen={agentOpen}
                onAgentToggle={onAgentToggle}
                appearanceMode={appearanceMode}
                onAppearanceToggle={onAppearanceToggle}
            />
            <EditorStage
                    doc={doc}
                    canvasId={canvasId}
                    modelNumber={identity.modelNumber}
                    supplier={identity.supplier}
                    meta={identity.meta as Record<string, unknown> | undefined}
                    canEdit={persistence.canEdit}
                    onSave={requestSave}
                    onReportCanvasUpdated={handleReportCanvasUpdated}
                    onOpenCanvas={onOpenCanvas}
                    onOpenAssetLibrary={onOpenAssetLibrary}
                    onAgentApi={setStageApi}
                    nodePicking={nodePicking}
                    onNodesPicked={handleNodesPicked}
                />
            {/*
              Agent 面板（外壳）—— 源码 L76025 的挂载条件 `Yo.value && C.value && !bi.value`；
              复刻版无"画布文档存在"判据（C.value 常真），只按 agentOpen 渲染。
              `.editor` 是 flex row（CSS：flex-direction:row）→ 面板作为 stage 的兄弟节点占 420px。
            */}
            <ErrorBoundary label="画布助手">
            <AgentPanel
                    open={agentOpen}
                    onClose={onAgentToggle}
                    doc={doc}
                    canvasId={canvasId}
                    canvasTitle={identity.title}
                    /* 只读画布不给任何写工具（画布 Agent 设计 B1）*/
                    canEdit={persistence.canEdit}
                    onReportCanvasUpdated={handleReportCanvasUpdated}
                    stageApi={stageApi}
                    nodePicking={nodePicking}
                    onPickCanvasNodes={() => setNodePicking((v) => !v)}
                    nodeSelectionBatch={pickBatch}
                />
            </ErrorBoundary>
        </div>
    );
}

/**
 * 把最新 nodes/connections/标签目录 同步进 graphRef（渲染期赋值，无副作用）。
 * 单独抽出来只为让"图从哪来"这件事只有一处写法。
 * 标签目录为空时不带键（老画布存回去不多出 nodeLabels）。
 */
function graphicRefSync(
    ref: { current: CanvasGraph },
    nodes: CanvasGraph["cards"],
    connections: CanvasGraph["connections"],
    viewport: CanvasGraph["viewport"],
    nodeLabels: CanvasGraph["nodeLabels"],
): void {
    ref.current = nodeLabels ? { cards: nodes, connections, viewport, nodeLabels } : { cards: nodes, connections, viewport };
}