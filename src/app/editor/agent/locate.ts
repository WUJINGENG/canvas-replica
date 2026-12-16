/**
 * agent/locate.ts —— 按参数定位一张卡（复刻可读源码 canvasAgentNodeTools.ts 的 resolveCanvasAgentNode，
 * 标的执行器每个工具开头的 ip(args) L43248）。
 *
 * 规则（与标的一致）：
 *   ① 有 nodeId → 只认它；不存在就报错（不退化去按标题猜）
 *   ② 否则按 currentTitle / role / selected 组合过滤
 *   ③ 恰好 1 个 → 返回；0 个 → 报错并附可选范围；>1 个 → 抛 CanvasNodeAmbiguityError（面板出候选）
 *
 * **永远在实时 nodes 上找**（调用方传 doc.nodes 的当前值），不读快照。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { CanvasNodeAmbiguityError, type AgentCandidate } from "./types";
import { roleOfCard, summarizeCard, titleOfCard } from "./snapshot";

export type NodeSelector = {
    nodeId?: unknown;
    currentTitle?: unknown;
    role?: unknown;
    selected?: unknown;
};

export const CANDIDATE_LIMIT = 12;

export function candidateOf(n: NodeModel): AgentCandidate {
    const summary = summarizeCard(n);
    return { nodeId: n.id, title: titleOfCard(n), kind: roleOfCard(n), ...(summary ? { summary } : {}) };
}

/** 选中器里有没有任何条件（全空 = 调用方没说要找谁）*/
export function hasSelector(s: NodeSelector): boolean {
    return !!(String(s.nodeId ?? "").trim() || String(s.currentTitle ?? "").trim() || String(s.role ?? "").trim() || s.selected === true);
}

export function resolveNode(nodes: readonly NodeModel[], selection: readonly string[], s: NodeSelector): NodeModel {
    const id = String(s.nodeId ?? "").trim();
    if (id) {
        const hit = nodes.find((n) => n.id === id);
        if (!hit) throw new Error(`画布上没有 nodeId=${id} 的节点（可能已被删除）。请先用 canvas_find_nodes 重新查找。`);
        return hit;
    }
    if (!hasSelector(s)) throw new Error("没有给出要操作的节点：请提供 nodeId，或 currentTitle / role / selected。");

    const title = String(s.currentTitle ?? "").trim();
    const role = String(s.role ?? "").trim();
    const sel = new Set(selection);
    let pool = nodes.slice();
    if (s.selected === true) pool = pool.filter((n) => sel.has(n.id));
    if (role) pool = pool.filter((n) => roleOfCard(n) === role);
    if (title) {
        const exact = pool.filter((n) => titleOfCard(n) === title);
        pool = exact.length ? exact : pool.filter((n) => titleOfCard(n).includes(title));
    }
    if (pool.length === 1) return pool[0];
    if (!pool.length) {
        const what = [title && `标题含「${title}」`, role && `类型为 ${role}`, s.selected === true && "当前选中"].filter(Boolean).join("、");
        throw new Error(`没有找到${what}的节点。`);
    }
    throw new CanvasNodeAmbiguityError(pool.slice(0, CANDIDATE_LIMIT).map(candidateOf));
}

/** 搜索（canvas_find_nodes）：标题 / 文件名 / 角色中文名 包含关键词 */
export function findNodes(nodes: readonly NodeModel[], query: string, role?: string, limit = CANDIDATE_LIMIT): AgentCandidate[] {
    const q = query.trim();
    const r = (role ?? "").trim();
    const out: AgentCandidate[] = [];
    for (const n of nodes) {
        if (r && roleOfCard(n) !== r) continue;
        if (q) {
            const hay = [titleOfCard(n), String((n.params as { business?: { attachment?: { fileName?: string } } } | undefined)?.business?.attachment?.fileName ?? ""), summarizeCard(n)].join(" ");
            if (!hay.includes(q)) continue;
        }
        out.push(candidateOf(n));
        if (out.length >= limit) break;
    }
    return out;
}
