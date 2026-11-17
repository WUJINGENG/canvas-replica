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
 * 从这些节点出发，收集**全部受影响的下游节点**（多级）。
 *
 * ══════════ 用户口径（2026-11-17 定稿）══════════
 *   「打组就相当于组连线，从组内出来就相当于断线，组删除相当于删除下游节点。」
 *
 * 这句话把组的图语义说得非常清楚 —— **`groupId` 就是一条连线**，只是没画出来：
 *
 *   打组（成员 A 进组 G）   = 建立边  A ──→ G
 *   出组（A 离开 G）        = 断开边  A ──→ G
 *   删组（G 没了）          = 该边的终点消失 → G 下游的所有边全断
 *
 * 于是图上本来就有**两种边**，本函数必须都认：
 *   · 显式边：`connections`（用户画的线；组线 `组→下游` 也是其中一条）
 *   · **隐式边：`node.groupId`（成员 → 组，由"打组"交互建立，不画线）**
 *
 * 为什么必须认隐式边（用真实调用验过，不是理论）：
 *   组 G → sheet1 有一条线，成员 A 在组里（折叠后 A 自己没有线）。
 *   A 的内容改了 → 只沿显式边找 → 结果**空集** → 下游不重算 → 数据停在旧值。
 *   而 A 的数据确实会流到 sheet1（groupProducer 产出 A 的源）—— 两者矛盾。
 *   根因就是这条隐式边没被承认。用户也明确说：「组内卡片的内容变化当然要传下去，
 *   不传才违反数据传导逻辑」。
 *
 * 与"读取端穿透"的区别（两件事，不要混）：
 *   · **读数据**：组由 `groupProducer` 正常产出，`collectInboundSources` 完全不知道有"组"
 *   · **算影响范围**：本函数要承认 `groupId` 这条边，才知道"谁改了会影响谁"
 *   本函数只做后者。
 *
 * @param groupIdOf 取某节点所属的组 id。
 *                  ⚠ 不传 = 不认隐式边（退化成纯连线图），仅为兼容尚未更新的调用方；
 *                  正式调用点必须传，否则"组内卡片改内容、下游不更新"会复现。
 */
export function downstreamOf(
    connections: readonly ConnectionModel[],
    startIds: Iterable<string>,
    groupIdOf?: (nodeId: string) => string | undefined,
): Set<string> {
    /*
     * 把两种边合成一张邻接表，再用同一套 BFS 走 ——
     * 这样"影响范围"只有一个算法，不会出现"显式边走一套、隐式边另判一次"。
     */
    const adj = new Map<string, string[]>();
    const link = (from: string, to: string) => {
        if (!from || !to || from === to) return;
        const list = adj.get(from);
        if (list) list.push(to);
        else adj.set(from, [to]);
    };
    for (const conn of connections) link(conn.from, conn.to);
    if (groupIdOf) {
        /* 隐式边：成员 → 组。注意方向与显式边一致（成员是上游，组是下游）。*/
        for (const id of new Set(startIds)) {
            const gid = groupIdOf(id);
            if (gid) link(id, gid);
        }
        /*
         * 组线本身还有一层：从组卡出发的显式边已经由上面 link(conn.from, conn.to) 建好。
         * 但**成员改动时要能走到组、再沿组线走到下游** —— 靠的就是上面这条隐式边 +
         * 显式边 `组→下游` 连起来，不需要额外的特判。
         */
    }

    const seeds = new Set(startIds);
    const out = new Set<string>();
    const queue = [...seeds];
    const seen = new Set<string>(seeds);
    let guard = 0;
    while (queue.length && guard < 4096) {
        guard += 1;
        const cur = queue.shift() as string;
        for (const next of adj.get(cur) ?? []) {
            if (seen.has(next)) continue;
            seen.add(next);
            out.add(next);
            queue.push(next);
        }
    }
    /* 起点自身不算下游（它自己的内容就是用户刚改的）*/
    for (const id of seeds) out.delete(id);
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
    /* ★ 承认 `groupId` 这条隐式边（成员→组）：成员改动要能算到组线的下游 */
    const byId = new Map(ops.getNodes().map((n) => [n.id, n]));
    const targets = downstreamOf(ops.getConnections(), startIds, (id) => byId.get(id)?.groupId);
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
