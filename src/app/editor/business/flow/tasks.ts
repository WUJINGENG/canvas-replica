/**
 * flow/tasks.ts —— 「生产请求」的执行器注册表。
 *
 * 为什么要有这一层：
 *   derive 是纯函数，算不出"调后端识别""解码图片提轮廓"这种异步副作用。
 *   所以 derive 只**声明**要做的事（FlowTask），由本层按 kind 找到执行器去干。
 *   这样：引擎不需要认识任何节点类型，执行器也只管自己那一件事。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { CanvasOps } from "./engine";

/** 执行一个生产请求所需的上下文 */
export type TaskRunContext = {
    ops: CanvasOps;
    canvasId: string;
    modelNumber?: string;
    /** 写回某节点的统一口（引擎提供，避免执行器自己拼 patchNodes）*/
    updateNode: (nodeId: string, updater: (node: NodeModel) => NodeModel) => void;
};

/** 一个生产请求的执行器（异步；失败由执行器自己记录到节点 run 上）*/
export type TaskRunner = (task: unknown, ctx: TaskRunContext) => Promise<void>;

const RUNNERS = new Map<string, TaskRunner>();

/** 注册执行器（业务模块 import 时自注册）*/
export function registerTaskRunner(kind: string, runner: TaskRunner): void {
    RUNNERS.set(kind, runner);
}

/** 按 kind 取执行器；没有就跳过（不猜、不兜底）*/
export function taskRunnerOf(kind: string): TaskRunner | null {
    return RUNNERS.get(kind) ?? null;
}
