/**
 * agent/runtime/confirmation.ts — pick-node vs confirm-risk
 */
import { CanvasNodeAmbiguityError, type AgentCandidate, type AgentConfirmation } from "../types";

export type ConfirmationKind = "pick-node" | "confirm-risk";

export const RISK_CONFIRM_ARG = "__userConfirmed";
export const RISK_CONFIRM_TOKEN = "__confirm__";

export class CanvasRiskConfirmError extends Error {
    readonly code = "CANVAS_RISK_CONFIRM";
    constructor(readonly summary: string) {
        super(summary || "此操作需要你确认后才能执行。");
        this.name = "CanvasRiskConfirmError";
    }
}

export function requireRiskConfirm(args: Record<string, unknown>, summary: string): void {
    if (args[RISK_CONFIRM_ARG] === RISK_CONFIRM_TOKEN) return;
    throw new CanvasRiskConfirmError(summary);
}

export function stripModelConfirmFlags(args: Record<string, unknown>): void {
    delete args[RISK_CONFIRM_ARG];
    delete args.__confirm__;
    delete args.confirmed;
}

export function confirmationFromAmbiguity(
    id: string,
    toolName: string,
    args: Record<string, unknown>,
    err: CanvasNodeAmbiguityError,
): AgentConfirmation {
    return {
        id,
        kind: "pick-node",
        toolName,
        args,
        candidates: err.candidates,
        selectionArgument: err.selectionArgument || "nodeId",
    };
}

export function confirmationFromRisk(
    id: string,
    toolName: string,
    args: Record<string, unknown>,
    err: CanvasRiskConfirmError,
): AgentConfirmation {
    const tokenCandidate: AgentCandidate = {
        nodeId: RISK_CONFIRM_TOKEN,
        title: "确认执行",
        kind: "confirm",
        summary: err.message,
    };
    return {
        id,
        kind: "confirm-risk",
        toolName,
        args,
        candidates: [tokenCandidate],
        selectionArgument: RISK_CONFIRM_ARG,
        riskSummary: err.message,
    };
}

export function confirmationPromptText(c: AgentConfirmation): string {
    if (c.kind === "confirm-risk") {
        return (c.riskSummary || "此操作不可轻易撤销，需要你确认。") + "\n点击「确认执行」继续；如果直接发送新的文字要求，当前确认会自动失效。";
    }
    const lines = c.candidates.map((x, i) => {
        const bits = [x.kind, x.summary].filter(Boolean).join(" · ");
        return String(i + 1) + ". " + x.title + "（" + bits + "）";
    });
    return "我找到了 " + c.candidates.length + " 个可能的目标，还不能确定你指哪一个。请选择：\n" + lines.join("\n") + "\n点击候选项完成当前操作；如果直接发送新的文字要求，当前确认会自动失效。";
}
