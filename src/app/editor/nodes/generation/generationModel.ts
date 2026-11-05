/**
 * 生成卡状态模型（源码分支依据）：
 *   error   ← generation-preview-error(role=alert) L18311 / gen-err L38307
 *   running ← generation-running-overlay + data-generation-started-at L37097
 *   result  ← generation-result → generation-output-images → outputs L18751
 *   pending ← 其余
 */
import type { NodeModel } from "../nodeModel";

export type GenerationPhase = "pending" | "running" | "result" | "error" | "idle";

export function phaseOf(node: NodeModel): GenerationPhase {
    if (node.data?.generationError) return "error";
    if (node.run?.status === "running") return "running";
    if ((node.data?.generationOutputs ?? []).length > 0) return "result";
    // 源码 generation-pending 仅对应 run.status === "pending"；默认是就绪态（idle）
    if (node.run?.status === "pending") return "pending";
    return "idle";
}

export function outputsOf(node: NodeModel): { url?: string; kind?: string; name?: string }[] {
    return node.data?.generationOutputs ?? [];
}

export function errorOf(node: NodeModel): string {
    return node.data?.generationError ?? "";
}

export function startedAtOf(node: NodeModel): number | null {
    return typeof node.data?.generationStartedAt === "number" ? node.data.generationStartedAt : null;
}
