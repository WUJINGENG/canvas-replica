/**
 * flow/index.ts —— 数据流动层的**唯一入口**（接线点）。
 *
 * 为什么要有它：
 *   · 派生实现与生产执行器是"自注册"的，必须有人 import 才会注册；
 *   · 调用方（EditorStage / 卡片按钮）只 import 这一个文件，
 *     不需要知道有几个 deriver、几个 runner。
 *
 * 加新节点时只在这里加一行 import（注册自动完成），引擎与规则都不用改。
 */
import "./derivers/review";
import "./derivers/sheet";
import "./derivers/contour";
/*
 * 排版 / BOM：上游断开 → 清空自己的结果（用户 2026-11-11 口径：
 * 「统一两个节点都一样，删除，如果需要用户再连」）。
 * 以前它们没有 deriver，引擎不认识它们是"收数据的节点" →
 * 剪掉线以后结果还留着，卡片照样显示旧数字。
 */
import "./derivers/layout";
import "./derivers/bom";
import "./runners/recognize";
import "./runners/contours";

export {
    runFlowEngine,
    recomputeNode,
    recomputeAll,
    /* 定向传播（内容变化 → 只重算受影响的下游）：见 docs/数据流-变更传播与动效.md */
    recomputeDownstream,
    downstreamOf,
    type CanvasOps,
    type FlowEngineContext,
} from "./engine";
export { contentSignatureOf, diffContent, type ContentDiff } from "./canvasChange";
export { collectInboundSources, nodeTypeOf, sourcesKeyOf, sameSourceSet, type FlowSource } from "./source";
export { SOURCE_PRODUCERS, isSourceNode } from "./producers";
export { hasDeriver, type FlowTask, type DeriveResult } from "./derive";
export { commitTableRows, resolveTrueOwner, splitIdentity } from "./commit";
