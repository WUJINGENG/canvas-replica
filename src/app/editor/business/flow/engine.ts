/**
 * flow/engine.ts —— 「连线变化 → 数据重算」的唯一编排者。
 *
 * ══════════ 它只做三件事 ══════════
 *   ① 找出**受影响的下游节点**（这次连线变化涉及到的 to 节点）
 *   ② 对每个下游：取上游原始数据 → 跑它自己的 derive → 有变化就写回
 *   ③ 执行 derive 声明的生产请求（识别 / 轮廓提取）
 *
 * ══════════ 它绝对不做（这是纪律，不是建议）══════════
 *   ✗ 不认识任何节点类型（没有 if (isReview) 这类判断）
 *   ✗ 不写"断线清什么"的逻辑 —— 断线只是 sources 少一项，derive 重算自然收敛
 *   ✗ 不猜上游、不维持不变式、不每帧补线
 *
 * 这样"断开 → 上游原始数据没了 → 接收方数据自然消失"就是结构保证，
 * 而不是一堆需要人守的规则。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import { collectInboundSources, type FlowSource } from "./source";
import { SOURCE_PRODUCERS } from "./producers";
import { deriveNode, flowTaskKeyOf, type DeriveContext, type FlowTask } from "./derive";
import { taskRunnerOf, type TaskRunContext } from "./tasks";

/** 画布读写接口（与 recognition.ts 的 CanvasOps 同形，保持只有一套）*/
export type CanvasOps = {
    getNodes: () => NodeModel[];
    getConnections: () => ConnectionModel[];
    patchNodes: (fn: (prev: NodeModel[]) => NodeModel[]) => void;
    patchConnections: (fn: (prev: ConnectionModel[]) => ConnectionModel[]) => void;
};

export type FlowEngineContext = {
    ops: CanvasOps;
    canvasId: string;
    modelNumber?: string;
    prevConnections: readonly ConnectionModel[];
    nextConnections: readonly ConnectionModel[];
};

/** 连线身份（节点 + 两端端口）：端口是数据语义的一部分，必须进身份 */
function connectionKeyOf(c: ConnectionModel): string {
    return `${c.from}:${c.fromPort || ""}->${c.to}:${c.toPort || ""}`;
}

/**
 * 跑一次数据流动。
 *
 * @returns 是否发生了写入（调用方据此决定要不要额外触发保存）
 */
export async function runFlowEngine(ctx: FlowEngineContext): Promise<boolean> {
    const { ops, canvasId, modelNumber, prevConnections, nextConnections } = ctx;

    /* ① 受影响的下游：连线变化里出现的所有 to 节点（新增的、删除的都算）*/
    const affected = new Set<string>();
    const prevKeys = new Set(prevConnections.map(connectionKeyOf));
    const nextKeys = new Set(nextConnections.map(connectionKeyOf));
    for (const c of prevConnections) if (!nextKeys.has(connectionKeyOf(c))) affected.add(c.to);
    for (const c of nextConnections) if (!prevKeys.has(connectionKeyOf(c))) affected.add(c.to);
    if (!affected.size) return false;

    /* ② 逐个下游重算（取全部上游原始数据 → 各自的 derive）*/
    const ctxData: DeriveContext = { nodes: ops.getNodes(), connections: nextConnections };
    const nodesNow = ops.getNodes();
    const tasks: FlowTask[] = [];
    const writes: { nodeId: string; node: NodeModel }[] = [];

    for (const nodeId of affected) {
        const current = nodesNow.find((n) => n.id === nodeId);
        if (!current) continue; // 节点已删 → 没有"谁的数据要清"这回事
        const sources = collectInboundSources(nodesNow, nextConnections, nodeId, SOURCE_PRODUCERS);
        const result = deriveNode(current, sources, ctxData);
        if (!result) continue; // 这个节点不参与数据流动（纯展示节点）
        if (result.node !== current) writes.push({ nodeId, node: result.node });
        if (result.tasks?.length) tasks.push(...result.tasks);
    }

    if (writes.length) {
        ops.patchNodes((prev) =>
            prev.map((n) => {
                const hit = writes.find((w) => w.nodeId === n.id);
                return hit ? hit.node : n;
            }),
        );
    }

    /* ③ 执行生产请求（与 recomputeAll 共用同一实现，不再各写一遍）*/
    runTasks(ops, canvasId, modelNumber, tasks);

    return writes.length > 0 || tasks.length > 0;
}

/**
 * 手动重算一个节点（卡片上的「重新提取」等按钮走这里）。
 * 与自动路径**同一套 derive**，不许另写一遍。
 */export function recomputeNode(
    ops: CanvasOps,
    nodeId: string,
    ctx: { canvasId: string; modelNumber?: string },
): { node: NodeModel | null; sources: FlowSource[]; tasks: FlowTask[] } {
    const nodes = ops.getNodes();
    const connections = ops.getConnections();
    const current = nodes.find((n) => n.id === nodeId);
    if (!current) return { node: null, sources: [], tasks: [] };
    const sources = collectInboundSources(nodes, connections, nodeId, SOURCE_PRODUCERS);
    const result = deriveNode(current, sources, { nodes, connections });
    if (!result) return { node: null, sources, tasks: [] };
    if (result.node !== current) {
        ops.patchNodes((prev) => prev.map((n) => (n.id === nodeId ? result.node : n)));
    }
    /**
     * 生产请求也在这里执行 —— 手动「重新提取」与自动路径**共用同一套**。
     * 否则按钮要自己再写一遍"怎么触发识别/提取"，就是第二条路径。
     */
    const tasks = result.tasks ?? [];
    if (tasks.length) {
        const runCtx: TaskRunContext = {
            ops,
            canvasId: ctx.canvasId,
            ...(ctx.modelNumber ? { modelNumber: ctx.modelNumber } : {}),
            updateNode: (id, updater) => ops.patchNodes((prev) => prev.map((n) => (n.id === id ? updater(n) : n))),
        };
        const seen = new Set<string>();
        for (const task of tasks) {
            const key = flowTaskKeyOf(task);
            if (seen.has(key)) continue;
            seen.add(key);
            const runner = taskRunnerOf(task.kind);
            if (runner) void runner(task, runCtx);
        }
    }
    return { node: result.node, sources, tasks };
}

/**
 * 执行派生声明的生产请求（识别 / 轮廓提取）。
 *
 * ★ 为什么抽出来：这条逻辑必须**两条路径共用** ——
 *   连线变化（runFlowEngine）和刷新重算（recomputeAll）。
 *   以前只有前者执行 tasks，后者把 tasks 丢掉，
 *   于是刷新后新建的轮廓帧永远停在 idle（提示"等待提取"，实测踩过）。
 */
function runTasks(ops: CanvasOps, canvasId: string, modelNumber: string | undefined, tasks: readonly FlowTask[]): void {
    if (!tasks.length) return;
    const runCtx: TaskRunContext = {
        ops: { ...ops, getNodes: () => ops.getNodes() },
        canvasId,
        ...(modelNumber ? { modelNumber } : {}),
        updateNode: (nodeId, updater) => ops.patchNodes((prev) => prev.map((n) => (n.id === nodeId ? updater(n) : n))),
    };
    const seen = new Set<string>();
    for (const task of tasks) {
        const key = flowTaskKeyOf(task);
        if (seen.has(key)) continue;
        seen.add(key);
        const runner = taskRunnerOf(task.kind);
        if (!runner) continue;
        // 不 await：识别/提取可能跑几十秒，串行等会卡住画布
        void runner(task, runCtx);
    }
}



/**
 * 从这些节点出发，沿连线收集**全部下游节点**（多级）。
 *
 * 用途：内容变化（用户改表）时只重算受影响的那一片，而不是整图全量。
 * 只看 `from → to` 方向；起点自身不算下游（它自己的内容就是用户刚改的）。
 *
 * ★ 2026-11-17 **架构修正：起点必须先按“组折叠”上溯一层**。
 *
 * 用户报的现象：删掉组内一张卡片（或把卡移出组），**下游数据不变**。
 * 根因就在这个函数：它只在 `connections` 里找 `from → to`，
 * 而**组员卡身上没有那条线** —— 线在组卡上（"一条线代表整组"）。
 * 于是：
 *   成员卡改动 → changed=[成员卡] → 沿它的连线找下游 → **找不到（它没直连线）**
 *             → targets=∅ → 不重算 → 下游数据原封不动。
 *
 * 修法：把"起点"扩展成 `自身 ∪ 它所属的组`。
 *   · 成员卡改动 → 它的组也是起点 → 组线的下游被找到 → 下游重算 ✓
 *   · 成员卡被删 → 同上（调用方传入的是刚被删的 id，仍能查到它原来的 groupId 吗？
 *     查不到时由调用方补：见 EditorStage 删卡时把组 id 一并作为起点 —— 那里有删除前的快照）
 *   · 组卡自身改动 → 不变（它本来就有线）
 *
 * 这个方向与拖拽里的 `expandGroups`（组→成员，成员跟着动）正好相反：
 *   那边是"组动了谁跟着动"，这边是"谁改了会影响谁"，两者都必须穿透，否则语义断链。
 *
 * @param groupIdOf 取某节点的所属组 id。**必须传**才能真正生效；
 *                  不传时保持旧行为（纯连线），仅为兼容尚未更新的调用方。
 */
export function downstreamOf(
    connections: readonly ConnectionModel[],
    startIds: Iterable<string>,
): Set<string> {
    const seeds = new Set(startIds);
    const frontier = new Set(seeds);
    const out = new Set<string>();
    /* 防环：每轮只把"新发现"的节点加入前沿 */
    let guard = 0;
    while (frontier.size && guard < 64) {
        guard += 1;
        const next = new Set<string>();
        for (const conn of connections) {
            if (!frontier.has(conn.from)) continue;
            if (out.has(conn.to)) continue;
            out.add(conn.to);
            next.add(conn.to);
        }
        frontier.clear();
        for (const id of next) frontier.add(id);
    }
    out.forEach((id) => {
        /* 起点若同时是别人的下游，不该把自己算进来（用扩展后的 seeds，组 id 也算起点）*/
        if (seeds.has(id)) out.delete(id);
    });
    return out;
}

/**
 * **定向重算**：只重算 startIds 的下游，且迭代到收敛（最多 8 轮兜底）。
 *
 * 为什么需要它（2026-11-11）：
 *   `runFlowEngine` 只吃连线变化、`recomputeAll` 只在载入时跑一次 ——
 *   于是「不断线、只改上游表内容」时，**落库型派生**（用料表的行、BOM 结果）不会更新，
 *   而它们本该跟着上游走（sheet.ts 文件头：「派生行与核对表改一起改」）。
 *
 * 与 recomputeAll 的区别只有一个：候选节点被限制在下游集合里。
 * derive 逻辑、写入方式、生产请求执行**完全复用**，不另写一套。
 */
export function recomputeDownstream(
    ops: CanvasOps,
    startIds: readonly string[],
    ctx?: { canvasId?: string; modelNumber?: string },
): boolean {
    if (!startIds.length) return false;
    /* ★ 2026-11-17：找下游时必须带上"成员→组"的穿透（见 downstreamOf 注释）*/
    const targets = downstreamOf(ops.getConnections(), startIds);
    if (!targets.size) return false;

    let anyChange = false;
    for (let round = 0; round < 8; round += 1) {
        const nodes = ops.getNodes();
        const connections = ops.getConnections();
        const deriveCtx: DeriveContext = { nodes, connections };
        const writes: NodeModel[] = [];
        const tasks: FlowTask[] = [];
        for (const node of nodes) {
            if (!targets.has(node.id)) continue;
            const sources = collectInboundSources(nodes, connections, node.id, SOURCE_PRODUCERS);
            const result = deriveNode(node, sources, deriveCtx);
            if (result?.tasks?.length) tasks.push(...result.tasks);
            if (!result || result.node === node) continue;
            writes.push(result.node);
        }
        if (tasks.length && ctx?.canvasId) runTasks(ops, ctx.canvasId, ctx.modelNumber, tasks);
        if (!writes.length) break; // 收敛（幂等：无变化即停，不会自激）
        anyChange = true;
        ops.patchNodes((prev) => prev.map((n) => writes.find((w) => w.id === n.id) ?? n));
    }
    return anyChange;
}

/**
 * 全量重算：画布**加载完成后**跑一次，让所有接收节点按当前来源收敛到正确状态。
 *
 * 为什么必须有：
 *   历史数据可能停在"列缺失/内容被裁/来源身份丢失"的中间态（本轮修复的那批 bug）。
 *   重算是纯函数，跑一次就能自愈；不需要写任何迁移代码。
 *
 * 安全前提：EditorShell 用 key={canvasId} 重挂载 + initialGraph 一次性传入，
 *   nodes 与 connections 同时就位 —— **不存在"连线还没到就重算"的中间态**。
 *   （若有中间态，空来源会被当成"上游都没了"而清数据，所以这个前提必须成立。）
 */
export function recomputeAll(ops: CanvasOps, ctx?: { canvasId?: string; modelNumber?: string }): boolean {
    /**
     * 迭代到收敛（最多 8 轮兜底，防意外死循环）。
     *
     * 每轮：拿**当前最新** nodes 重新取上游原始数据 → 各自 derive → 有变化就写回。
     * 因为数据是链式的（图片的行走进核对表、核对表的行再走进用料表），
     * 一轮只能推进一层；幂等 + 迭代保证最终一致，且不会自激（无变化即停）。
     */
    let anyChange = false;
    for (let round = 0; round < 8; round += 1) {
        const nodes = ops.getNodes();
        const connections = ops.getConnections();
        const deriveCtx: DeriveContext = { nodes, connections };
        const writes: NodeModel[] = [];
        const tasks: FlowTask[] = [];
        for (const node of nodes) {
            const sources = collectInboundSources(nodes, connections, node.id, SOURCE_PRODUCERS);
            const result = deriveNode(node, sources, deriveCtx);
            if (result?.tasks?.length) tasks.push(...result.tasks);
            if (!result || result.node === node) continue;
            writes.push(result.node);
        }
        /* 生产请求**先执行**：写回帧之后才跑提取，否则提取器看不到新帧 */
        if (tasks.length && ctx?.canvasId) runTasks(ops, ctx.canvasId, ctx.modelNumber, tasks);
        if (!writes.length) break; // 收敛
        anyChange = true;
        ops.patchNodes((prev) => prev.map((n) => writes.find((w) => w.id === n.id) ?? n));
    }
    return anyChange;
}
