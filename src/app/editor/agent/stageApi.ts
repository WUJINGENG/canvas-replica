/**
 * agent/stageApi.ts —— EditorStage 交给画布 Agent 的能力（设计 v3 R1）
 *
 * 为什么要有它：删卡 / 打组 / 解组 / 整理 / 连线 / 移动 / 建下游 这些能力的**唯一实现**都在
 *   EditorStage 组件里（带停排样、组框收敛、端口契约、单值口、成环判断、新卡立即重算 等规则）。
 *   Agent 面板是 EditorStage 的兄弟，拿不到这些闭包 → 由 EditorStage 通过 onAgentApi 上报一份。
 *   Agent 工具**只调这里**，不自己重写任何一条规则（本项目最忌第二份真相）。
 *
 * 所有方法：按 id 操作、返回 { ok, message }、不弹提示（提示由调用方决定）。
 */
export type StageOpResult = { ok: boolean; message: string; nodeIds?: string[] };

export type StageAgentApi = {
    /** 建一张业务卡；from 给了就按「新建下游」同一条链连线并立即重算（createAndConnectDownstream 同口径）*/
    createCard: (input: { nodeType: string; title?: string; x?: number; y?: number; fromNodeId?: string }) => StageOpResult & { nodeId?: string };
    /** 删卡（停排样 + 成员出组 + 线随删 —— deleteCards）*/
    deleteCards: (ids: readonly string[]) => StageOpResult;
    /** 连线：端口契约（pickLinkPorts）+ 单值口 + 成环 + 重复幂等 */
    connect: (input: { from: string; to: string; toPort?: string; fromPort?: string }) => Promise<StageOpResult>;
    /** 断线（from→to，可指定 toPort）*/
    disconnect: (input: { from: string; to: string; toPort?: string }) => StageOpResult;
    /** 打组（groupCards）*/
    group: (ids: readonly string[], title?: string) => StageOpResult & { groupId?: string };
    /** 解组（ungroupCards）*/
    ungroup: (groupIds: readonly string[]) => StageOpResult;
    /** 移动（与拖拽松手同一路径：先提交分组归属与组框，再写位置）*/
    move: (id: string, x: number, y: number) => StageOpResult;
    /** 改尺寸（夹在 120..2400 × 80..2400，与标的一致；组内卡重算组框）*/
    resize: (id: string, w: number, h: number) => StageOpResult;
    /** 改名（写后回读校验）*/
    rename: (id: string, title: string) => StageOpResult;
    /** 整理（runOrganize；不传 = 全画布）*/
    arrange: (ids?: readonly string[]) => StageOpResult;
    /** ★ P3 排版：进服务队列（与卡片「开始排版」同一入口 layoutService.enqueue）；立即返回，不等结果 */
    startNesting: (nodeId: string, bucketKeys: readonly string[]) => StageOpResult & { added: number; skipped: number };
    /** ★ P3 停止 / 放弃（layoutService.cancel；sparrow keepBest 采纳最优解，NestFab 只能 discard）*/
    stopNesting: (nodeId: string, bucketKey: string, mode: "keepBest" | "discard") => StageOpResult;
    /** ★ P3 某桶运行态（queued / running / error / …；空 = 没在跑）*/
    nestingStatus: (nodeId: string, bucketKey: string) => { status: string; detail?: string } | null;
    /** 撤销合并：一轮 Agent = 一次撤销（canvasHistory.suspend/resume）*/
    historySuspend: () => void;
    historyResume: () => void;
};
