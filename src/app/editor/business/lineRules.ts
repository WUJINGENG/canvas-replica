/**
 * lineRules.ts —— 「一条线该做什么」的**唯一真相表**（纯数据 + 纯函数，不碰 React）。
 *
 * 为什么要有它（2026-11-07 用户裁定：线的规则要统一）：
 *   此前"连线=提取开关"这套语义散在三处各判一次：
 *     · lineTrigger.ts —— 硬编码 图片→核对表 / DXF→核对表
 *     · sync.ts        —— 又一套 DXF→核对表（独立 effect）
 *     · relations.ts   —— 自动连线规则
 *   同一个"连线事件"被三处各判一次，加一种线就要改三处，忘一处就漏。
 *
 * 统一后的语义（用户口径，一句话）：
 *   **线就是数据传递：连上 → 上游把产物投递给下游；断开 → 该来源投递过去的数据消失。**
 *   所以规则表只需要描述：这条线叫什么语义、连上做什么、断开做什么、断开时要不要终止上游生产。
 *
 * ★ 这张表是**唯一**回答"这条线有没有业务含义"的地方。
 *   执行体（lineEngine.ts）只负责 diff 连线 + 按表派发，**不认识任何具体节点类型**。
 *   以后加新节点/新语义 → 只在这里加一行。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "./plugin";

/** 一条连线的业务语义（= 规则表里的一行） */
export type LineRule = {
    /** 规则标识（日志/断言用） */
    id: string;
    /** 上游节点类型 */
    from: string;
    /** 下游节点类型 */
    to: string;
    /**
     * 连上时：上游把产物投递给下游。
     * @returns 需要调用方执行的动作描述（由调用方决定怎么落地，规则本身不碰 React/网络）
     */
    onConnect: (ctx: LineContext) => LineAction | null;
    /**
     * 断开时：清掉"这条线投递过去的数据"。
     * 用户口径：线断数据消失（不是恢复到某个快照，而是该来源贡献的数据整体移除）。
     */
    onDisconnect: (ctx: LineContext) => LineAction | null;
};

/** 规则回调拿到的上下文（只读 + 动作能力，不含 React 状态） */
export type LineContext = {
    /** 上游节点（数据生产者） */
    fromNode: NodeModel;
    /** 下游节点（数据接收方） */
    toNode: NodeModel;
    /** 这条线本身 */
    connection: ConnectionModel;
};

/**
 * 规则能要求执行的动作（**只有这几种**，新增动作类型要改这里 + 执行体，
 * 这样"动作种类"也是受控的，不会有人偷偷加一条隐式路径）。
 */
export type LineAction =
    /** 生产并投递：上游产物 → 下游（识别 / 解析 / 汇总 都由执行方按 fromNode 类型决定） */
    | { kind: "produce"; fromNodeId: string; toNodeId: string }
    /** 清空下游表里"这个来源"贡献的数据 */
    | { kind: "clearSource"; toNodeId: string; fromNodeId: string }
    /** 终止上游那次生产（删线 → 这张图不用提取了） */
    | { kind: "cancelProduction"; fromNodeId: string }
    /**
     * 提取轮廓（连上轮廓节点的线）。
     *
     * 为什么单列一个动作，而不是复用 produce 让执行体去判断"下游是不是轮廓"：
     *   那样就把"这条线做什么"的知识从规则表**漏到执行体**里去了（第二个 owner）。
     *   规则表说 produce，执行体就只该知道"投递产物"；投递成什么样是规则的事。
     */
    | { kind: "extractContours"; fromNodeId: string; toNodeId: string }
    /** 清空轮廓几何（断开"底图"那条线；几何来自图，图线没了几何就没了） */
    | { kind: "clearContours"; toNodeId: string }
    /**
     * 只清"行绑定"，**保留几何**。
     *
     * 为什么必须与 clearContours 分开（这是"线断数据消失"的精确化，不是多加一档）：
     *   轮廓节点合法地有两条入线，各自投递不同的东西：
     *     · 模板图片 → 轮廓：投递的是**底图**，轮廓几何由它算出来
     *     · 核对表   → 轮廓：投递的是**行**，用来给轮廓绑身份（partRowId）
     *   所以删掉核对表那条线，消失的应该是"绑定"，几何仍然是从图上提的、不该跟着没；
     *   反之删掉底图那条线，几何没了，绑定自然也无从依附（由 clearContours 一并清）。
     *   合成一个动作就会二选一：要么删表线误删几何，要么删图线留下无主绑定。
     */
    | { kind: "clearBindings"; toNodeId: string };

/* ────────────────────────────────────────────────────────────────
 * 规则表
 * ──────────────────────────────────────────────────────────────── */

export const LINE_RULES: readonly LineRule[] = [
    {
        id: "image-to-review",
        from: BUSINESS_NODE_TYPES.templateImage,
        to: BUSINESS_NODE_TYPES.review,
        /** 连上：识别这张图，结果写进这张表 */
        onConnect: (ctx) => ({ kind: "produce", fromNodeId: ctx.fromNode.id, toNodeId: ctx.toNode.id }),
        /** 断开：这张图贡献的行消失 + 终止它的识别（用户口径：没线就是这张图不用提取） */
        onDisconnect: (ctx) => ({ kind: "clearSource", toNodeId: ctx.toNode.id, fromNodeId: ctx.fromNode.id }),
    },
    {
        id: "dxf-to-review",
        from: BUSINESS_NODE_TYPES.dxf,
        to: BUSINESS_NODE_TYPES.review,
        onConnect: (ctx) => ({ kind: "produce", fromNodeId: ctx.fromNode.id, toNodeId: ctx.toNode.id }),
        onDisconnect: (ctx) => ({ kind: "clearSource", toNodeId: ctx.toNode.id, fromNodeId: ctx.fromNode.id }),
    },
    {
        id: "review-to-sheet",
        from: BUSINESS_NODE_TYPES.review,
        to: BUSINESS_NODE_TYPES.sheet,
        /** 连上：把这张核对表的行汇总进用料表 */
        onConnect: (ctx) => ({ kind: "produce", fromNodeId: ctx.fromNode.id, toNodeId: ctx.toNode.id }),
        /** 断开：这张核对表贡献的行从用料表消失 */
        onDisconnect: (ctx) => ({ kind: "clearSource", toNodeId: ctx.toNode.id, fromNodeId: ctx.fromNode.id }),
    },
    /* ── 轮廓节点（自动提取）────────────────────────────────────
     * 上游只允许 **模板图片** 与 **核对表** 两条线：
     *   · 模板图片 → 轮廓：底图直连（用户手工连线，不经核对表）
     *   · 核对表   → 轮廓：主路径，底图由核对表再往上穿透找到
     * ★ 有意**没有 DXF → 轮廓** 这一行（用户 2026-11-08 裁定）：
     *   DXF 的裁片几何本身就是轮廓，不需要再提一次；DXF 后面直连排版。
     *   源项目 L58 允许 Dxf→Contour，但它的 upstream-source 对 DXF 返回 null
     *   （拿不到底图）—— 也就是说源项目那条线本来就是个空门，我们不再留。
     */
    {
        id: "template-to-contour",
        from: BUSINESS_NODE_TYPES.templateImage,
        to: BUSINESS_NODE_TYPES.contour,
        /** 连上：按这条线解析底图 → 提轮廓 */
        onConnect: (ctx) => ({ kind: "extractContours", fromNodeId: ctx.fromNode.id, toNodeId: ctx.toNode.id }),
        /** 断开：底图没了 → 几何清空 */
        onDisconnect: (ctx) => ({ kind: "clearContours", toNodeId: ctx.toNode.id }),
    },
    {
        id: "review-to-contour",
        from: BUSINESS_NODE_TYPES.review,
        to: BUSINESS_NODE_TYPES.contour,
        /** 连上：底图由核对表穿透找到；有行就顺带绑一次 */
        onConnect: (ctx) => ({ kind: "extractContours", fromNodeId: ctx.fromNode.id, toNodeId: ctx.toNode.id }),
        /** 断开：这条线投递的是"行"，所以只清绑定，**保留几何** */
        onDisconnect: (ctx) => ({ kind: "clearBindings", toNodeId: ctx.toNode.id }),
    },
];

/**
 * 查一条连线的规则。查不到 = 这条线**没有业务语义**（纯视觉连线，不触发任何动作）。
 * ★ 这是唯一判定点：执行体、卡片、面板都调它，不许各自写 if。
 */
export function ruleOf(connection: ConnectionModel, nodesById: Map<string, NodeModel>): { rule: LineRule; fromNode: NodeModel; toNode: NodeModel } | null {
    const fromNode = nodesById.get(connection.from);
    const toNode = nodesById.get(connection.to);
    if (!fromNode || !toNode) return null;
    const rule = LINE_RULES.find((r) => r.from === fromNode.nodeType && r.to === toNode.nodeType);
    return rule ? { rule, fromNode, toNode } : null;
}

/** 连线是否有业务语义（有规则 = 数据线；无规则 = 纯视觉线） */
export function isDataLine(connection: ConnectionModel, nodesById: Map<string, NodeModel>): boolean {
    return ruleOf(connection, nodesById) !== null;
}

/**
 * 连线的身份 = **起止节点 + 两端端口**。
 *
 * ★ 2026-11-08 修：原来只算 `from->to`，忽略端口。
 *   轮廓节点有两个输入口（image 底图 / rows 核对行），
 *   当用户把同一对节点之间的线从 image 口改拖到 rows 口（或反之）时，
 *   from->to 完全一样 → diff 判定"没变化" → **既不触发提取也不触发清空**，
 *   现象就是"线明明连着（或重连了），卡片里却什么都不发生"。
 *   端口是数据语义的一部分（契约层铁律：谁是底图由端口 id + 类型决定），
 *   所以它必须进身份，否则两条语义不同的线会被当成同一条。
 */
const keyOf = (c: { from: string; to: string; fromPort?: string; toPort?: string }) =>
    `${c.from}:${c.fromPort || ""}->${c.to}:${c.toPort || ""}`;

/**
 * 对比前后两份连线，算出**这次要执行的动作**。
 *
 * 为什么是"对比差异"而不是"每帧维持不变式"：
 *   每帧补线/清表会让用户删不掉线（源项目点过名的坑）。连线是**事件**，只处理这一次的变化。
 *
 * 顺序保证：先处理**断开**（清数据 + 终止生产），再处理**连接**（生产并投递）。
 *   这样"删掉旧线又连新线"时不会出现旧数据残留。
 */
export function diffLineActions(
    prev: readonly ConnectionModel[],
    next: readonly ConnectionModel[],
    nodes: readonly NodeModel[],
): LineAction[] {
    const nodesById = new Map(nodes.map((n) => [n.id, n]));
    const prevKeys = new Set(prev.map(keyOf));
    const nextKeys = new Set(next.map(keyOf));
    const actions: LineAction[] = [];

    // ① 先断开
    for (const conn of prev) {
        if (nextKeys.has(keyOf(conn))) continue;
        const hit = ruleOf(conn, nodesById);
        if (!hit) continue;
        const ctx: LineContext = { fromNode: hit.fromNode, toNode: hit.toNode, connection: conn };
        const clear = hit.rule.onDisconnect(ctx);
        if (clear) actions.push(clear);
        // 删线也终止上游生产（"这张图我不需要了"）—— 只对"生产型上游"有意义，由执行方判断
        actions.push({ kind: "cancelProduction", fromNodeId: hit.fromNode.id });
    }

    // ② 再连接
    for (const conn of next) {
        if (prevKeys.has(keyOf(conn))) continue;
        const hit = ruleOf(conn, nodesById);
        if (!hit) continue;
        const ctx: LineContext = { fromNode: hit.fromNode, toNode: hit.toNode, connection: conn };
        const action = hit.rule.onConnect(ctx);
        if (action) actions.push(action);
    }

    return actions;
}