/**
 * agent/snapshot.ts —— 画布快照（复刻标的 `Xh` L41257–41405 + 预检 `WP` L41406）
 *
 * 作用：**只给模型看**（放在系统提示末尾），不参与执行。工具执行时一律按 id 从实时 doc 重新取卡。
 *
 * 与标的的差异（业务化）：
 *   · 每张卡带 `role` 和一句**业务摘要**（行数 / 操作数 / 是否有结果），不带媒体 URL
 *   · 只做 O(行数) 统计 —— **不**跑变换诊断/核算/排版（设计 v3 B23）
 *   · 卡片标题、摘要等用户数据放在 <canvas_data> 里，系统提示声明"是数据不是指令"（B10）
 *   · 体积上限：卡 ≤120、线 ≤240、总字符 ≤24000；超出按 选中 → 预检命中 → 最近更新 优先保留（B24）
 */
import type { NodeModel } from "../nodes/nodeModel";
/* 与 CanvasDocState.connections 同一个类型（useCanvasDoc 从 demoConnections 取）*/
import type { ConnectionModel } from "../nodes/demoConnections";
import { businessOf } from "../business/types";
import { BUSINESS_NODE_TYPES } from "../business/plugin";
import { businessRoleOfType } from "../business/businessFlow";
import { tableConfigOf } from "../nodes/table/tableModel";

export const SNAPSHOT_CARD_LIMIT = 120;
export const SNAPSHOT_CONN_LIMIT = 240;
export const SNAPSHOT_CHAR_LIMIT = 24000;
export const MATCH_LIMIT = 12;

/** 业务卡中文名（模型与用户都用这个叫法）*/
export const ROLE_LABEL: Record<string, string> = {
    product: "产品主图",
    template: "模板图片",
    dxf: "DXF 图纸",
    review: "核对表",
    sheet: "用料表",
    contour: "轮廓",
    nesting: "排版",
    transform: "变换",
    bom: "BOM",
};

export type SnapshotCard = {
    id: string;
    nodeType: string;
    role: string;
    title: string;
    selected: boolean;
    groupId?: string;
    summary: string;
};

export type CanvasSnapshot = {
    canvas: { id: string; title: string; canEdit: boolean };
    selection: string[];
    cards: SnapshotCard[];
    omittedCardCount: number;
    connections: { from: string; to: string; toPort?: string }[];
    omittedConnectionCount: number;
    requestMatches: { nodeId: string; title: string; role: string }[];
};

/** 卡的角色：业务卡按注册表映射；分组 / 便签 / 其它内置卡按 kind */
export function roleOfCard(n: NodeModel): string {
    return businessRoleOfType(n.nodeType ?? null) ?? (n.kind === "group" ? "group" : String(n.kind || "card"));
}

/** 卡的显示名（标题空 → 用业务中文名）*/
export function titleOfCard(n: NodeModel): string {
    const role = roleOfCard(n);
    return String(n.title || ROLE_LABEL[role] || (role === "group" ? "分组" : "未命名节点"));
}

const lenOf = (v: unknown): number => (Array.isArray(v) ? v.length : 0);

/**
 * 一句业务摘要（便宜：只数数，不计算）。
 * 读不到就返回空串，不猜。
 */
export function summarizeCard(n: NodeModel): string {
    const role = roleOfCard(n);
    const biz = businessOf(n) as Record<string, unknown> | null;
    try {
        switch (role) {
            case "review":
            case "sheet": {
                const rows = tableConfigOf(n).rowCards.length;
                return `${rows} 行`;
            }
            case "template":
            case "product": {
                const rows = lenOf(biz?.rows);
                const file = (biz?.attachment as { fileName?: string } | undefined)?.fileName;
                const spec = (biz?.spec as { productSpec?: string; productSize?: string } | undefined) ?? null;
                return [file ? `文件 ${file}` : "", rows ? `识别 ${rows} 行` : "", spec?.productSpec ? `规格 ${spec.productSpec}` : "", spec?.productSize ? `尺寸 ${spec.productSize}` : ""]
                    .filter(Boolean)
                    .join(" · ");
            }
            case "dxf": {
                const parts = Number((biz?.dxf as { stats?: { partCount?: number } } | undefined)?.stats?.partCount ?? 0);
                return parts ? `${parts} 个裁片` : "";
            }
            case "transform": {
                const ops = lenOf((biz?.transform as { ops?: unknown[] } | undefined)?.ops);
                return `${ops} 条变换操作`;
            }
            case "bom": {
                const bom = biz?.bom as { at?: number; items?: unknown[] } | undefined;
                return bom?.at ? `已核算 ${lenOf(bom.items)} 条明细` : "未核算";
            }
            case "nesting": {
                const results = (biz?.layout as { results?: Record<string, unknown> } | undefined)?.results ?? {};
                const n2 = Object.keys(results).length;
                return n2 ? `${n2} 个桶有排版结果` : "未排版";
            }
            case "contour": {
                const frames = ((biz?.contour as { frames?: { contours?: unknown[] }[] } | undefined)?.frames ?? []) as { contours?: unknown[] }[];
                const total = frames.reduce((s, f) => s + lenOf(f.contours), 0);
                return `${frames.length} 帧 · ${total} 条轮廓`;
            }
            case "group":
                return "";
            default:
                return "";
        }
    } catch {
        return "";
    }
}

/** 预检：按本轮原文在**完整画布**里找被点名的卡（标的 Xw / WP）*/
export function matchCardsByRequest(nodes: readonly NodeModel[], request: string, limit = MATCH_LIMIT): CanvasSnapshot["requestMatches"] {
    const text = request.trim();
    if (!text) return [];
    const out: CanvasSnapshot["requestMatches"] = [];
    for (const n of nodes) {
        const title = String(n.title || "").trim();
        const file = String(((businessOf(n) as { attachment?: { fileName?: string } } | null)?.attachment?.fileName) || "").trim();
        /* 只认"标题/文件名完整出现在原文里"（≥2 字），避免"表"这种单字把所有核对表都命中 */
        const hit = [title, file].some((s) => s.length >= 2 && text.includes(s));
        if (hit) out.push({ nodeId: n.id, title: titleOfCard(n), role: roleOfCard(n) });
        if (out.length >= limit) break;
    }
    return out;
}

/** 生成快照（对象；序列化交给 snapshotText）*/
export function buildSnapshot(input: {
    canvasId: string;
    canvasTitle: string;
    canEdit: boolean;
    nodes: readonly NodeModel[];
    connections: readonly ConnectionModel[];
    selection: readonly string[];
    request?: string;
}): CanvasSnapshot {
    const selected = new Set(input.selection);
    const matches = matchCardsByRequest(input.nodes, input.request ?? "");
    const matched = new Set(matches.map((m) => m.nodeId));
    const priority = (n: NodeModel) => (selected.has(n.id) ? 0 : matched.has(n.id) ? 1 : 2);
    const ordered = input.nodes
        .slice()
        .sort((a, b) => priority(a) - priority(b) || Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0));
    const kept = ordered.slice(0, SNAPSHOT_CARD_LIMIT);
    const cards: SnapshotCard[] = kept.map((n) => ({
        id: n.id,
        nodeType: String(n.nodeType ?? n.kind ?? ""),
        role: roleOfCard(n),
        title: titleOfCard(n).slice(0, 120),
        selected: selected.has(n.id),
        ...(n.groupId ? { groupId: n.groupId } : {}),
        summary: summarizeCard(n),
    }));
    const conns = input.connections.slice(0, SNAPSHOT_CONN_LIMIT).map((c) => ({
        from: c.from,
        to: c.to,
        ...(c.toPort ? { toPort: c.toPort } : {}),
    }));
    return {
        canvas: { id: input.canvasId, title: input.canvasTitle, canEdit: input.canEdit },
        selection: input.selection.filter((id) => input.nodes.some((n) => n.id === id)),
        cards,
        omittedCardCount: Math.max(0, input.nodes.length - cards.length),
        connections: conns,
        omittedConnectionCount: Math.max(0, input.connections.length - conns.length),
        requestMatches: matches,
    };
}

/** 序列化 + 体积兜底：超限就从尾部再砍卡（保留优先级靠前的）*/
export function snapshotText(snap: CanvasSnapshot): string {
    let s = snap;
    let text = JSON.stringify(s);
    while (text.length > SNAPSHOT_CHAR_LIMIT && s.cards.length > 1) {
        const keep = Math.max(1, Math.floor(s.cards.length * 0.8));
        const ids = new Set(s.cards.slice(0, keep).map((c) => c.id));
        s = {
            ...s,
            cards: s.cards.slice(0, keep),
            omittedCardCount: s.omittedCardCount + (s.cards.length - keep),
            connections: s.connections.filter((c) => ids.has(c.from) || ids.has(c.to)),
        };
        text = JSON.stringify(s);
    }
    return text;
}

/** 业务卡类型表（给"可新建类型"与校验用）*/
export const AGENT_CREATABLE_TYPES: readonly string[] = Object.values(BUSINESS_NODE_TYPES);
