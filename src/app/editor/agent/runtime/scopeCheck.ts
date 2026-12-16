/**
 * agent/runtime/scopeCheck.ts — dev check for data-v-925294b3 on agent panel
 */
export const AGENT_PANEL_SCOPE = "925294b3";
export const AGENT_PANEL_SCOPE_ATTR = "data-v-" + AGENT_PANEL_SCOPE;

export function assertAgentPanelScope(root: Element | null | undefined): string[] {
    if (!root) return [];
    const issues: string[] = [];
    if (!root.hasAttribute(AGENT_PANEL_SCOPE_ATTR)) {
        issues.push("根节点缺少 " + AGENT_PANEL_SCOPE_ATTR);
    }
    root.querySelectorAll("[class*='agent-']").forEach((el) => {
        if (!el.hasAttribute(AGENT_PANEL_SCOPE_ATTR)) {
            const cls = typeof (el as HTMLElement).className === "string" ? (el as HTMLElement).className : "";
            issues.push("漏挂 scope: " + el.tagName.toLowerCase() + "." + cls.split(/\s+/).slice(0, 2).join("."));
        }
    });
    return issues;
}

export function warnAgentPanelScope(root: Element | null | undefined): void {
    try {
        const dev = typeof import.meta !== "undefined" && !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV;
        if (!dev) return;
        const issues = assertAgentPanelScope(root);
        if (issues.length) console.warn("[canvas-agent] scoped CSS 自检未通过：", issues.slice(0, 12));
    } catch {
        /* ignore */
    }
}
