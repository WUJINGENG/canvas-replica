/**
 * connectionRun.ts —— 「这条连线现在是不是在跑」的**唯一判定**（纯函数，不碰 React）。
 *
 * 来源：标的 `app-deobfuscated.js` L45637 / L45641 / L45660-45666（逐行读全）：
 *   · 标的是**连线级别**的运行态（`connectionRunning`），不是节点级别；
 *   · 运行中：`setLineDash([8, 7])` + `lineDashOffset = -(k / 21.7 % 30)` → **虚线流动**；
 *   · flow 线但还没结果：[6, 5] 静态虚线；其余实线。
 *   目的（用户 2026-11-07）：图片提取期间，用户要看得见"这条线正在干活"。
 *
 * ★ 我们把判据落到我们自己的数据上：
 *   连线**任一端节点** `run.status ∈ {pending, running}` → 这条线在跑。
 *   为什么不用标的那个 `kind==='flow' && !generatedResult`：
 *   我们的业务连线是 `kind: "ref"`（业务同步线），flow 是普通连接；
 *   「提取中」这件事的信号只有 `run.status` 一个（识别任务写在核对表的 run 上）。
 *
 * ★ 为什么单独一个文件：判定规则如果写在连线组件里，节点卡、面板、未来任何地方
 *   要判断同一条线都会各写一遍 —— 那就是第二 owner。规则只在这里算一次。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";

/** 连线视觉状态：只在跑 / 静止 */
export type ConnectionRunState = "flowing" | "idle";

/** 节点是否"正在进行一次性作业"（识别 / 解析 / 生成）—— 与 business/run.ts 的 isNodeBusy 同口径 */
function isNodeRunning(node: NodeModel | undefined): boolean {
    const status = String(node?.run?.status || "");
    return status === "pending" || status === "running" || status === "queued";
}

/**
 * 一条连线的运行态。
 * @param connection 连线
 * @param nodesById  节点索引（调用方建一次 Map 复用，不要每条线都 find）
 */
export function connectionRunStateOf(connection: ConnectionModel, nodesById: Map<string, NodeModel>): ConnectionRunState {
    if (isNodeRunning(nodesById.get(connection.from))) return "flowing";
    if (isNodeRunning(nodesById.get(connection.to))) return "flowing";
    return "idle";
}

/**
 * 这个节点**已经产出过结果**了吗？—— 标的 `generatedResult || llmOutput` 在我方数据上的对应物。
 *
 * 标的原文（L45641）：`kind==='flow' && !generatedResult && !llmOutput` → 画静态虚线；
 *   产出过之后同一条线转成实线。这就是用户说的「完成后变实」。
 * 我方没有那两个字段名（推：按字段语义映射）——
 *   generatedResult → `node.result`（生成卡结果）/ `node.generationOutputs`（生成卡输出列表）
 *   llmOutput       → `node.textResult`（llm 运行结果）/ `node.chatMessages` 里的 assistant 正文
 * 四个都只是「有没有产出」的证据，任一为真就算已产出。
 */
export function nodeHasProduced(node: NodeModel | undefined): boolean {
    if (!node) return false;
    /* 顶层：生成卡结果 / llm 运行结果（这两条是 NodeModel 的直接字段）*/
    if (node.result?.url) return true;
    if (node.textResult) return true;
    /* 卡片 data：生成卡输出列表 / 会话消息（NodeData 里的字段，不在 NodeModel 顶层）*/
    const d = node.data;
    if (Array.isArray(d?.generationOutputs) && d.generationOutputs.length > 0) return true;
    if (Array.isArray(d?.chatMessages) && d.chatMessages.some((m) => m.role === "assistant")) return true;
    return false;
}

/**
 * flow 线该不该画虚线（标的同一判据，**唯一实现**）。
 * @param nodesById 调用方建一次的索引，别每条线各 find 一次
 */
export function flowLineShouldBeDashed(conn: ConnectionModel, nodesById: Map<string, NodeModel>): boolean {
    return conn.kind === "flow" && !nodeHasProduced(nodesById.get(conn.to));
}

/**
 * 一次算出"所有正在跑的连线 id"（给连线层用）。
 *
 * 为什么要一个 Set：连线层每帧都在重渲染，若每条线内部各判一次、
 * 或在上层每次 map 里 find 节点，都是 O(连线数 × 节点数)；算一次 Set 是 O(连线数) + O(节点数)。
 */
export function runningConnectionIds(connections: readonly ConnectionModel[], nodes: readonly NodeModel[]): Set<string> {
    const nodesById = new Map(nodes.map((n) => [n.id, n]));
    const ids = new Set<string>();
    for (const conn of connections) {
        if (connectionRunStateOf(conn, nodesById) === "flowing") ids.add(conn.id);
    }
    return ids;
}