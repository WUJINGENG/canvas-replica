/**
 * groupLinks.ts —— 组的连线维护
 *
 * ══════════ 定义（用户 2026-11-17，定死）══════════
 *   「组就是一个中间节点，只是连线交互不太一样，其他和普通节点一样。」
 *
 * 由这句定义推导，**只有一条不变式**：
 *
 *   ┌────────────────────────────────────────────────────────┐
 *   │ 组内成员不允许有出边（out-edge）。组代表成员的输出。      │
 *   └────────────────────────────────────────────────────────┘
 *
 * 这一条把"交互不一样"精确表达出来，**其他一切都不需要专门规则**：
 *
 *   · 打组 / 入组 → 成员的出边迁移到组上（本文件唯一函数做的事）
 *   · 出组        → 什么都不做。成员的出边早在入组时被收走了，
 *                   它现在就是一个"没有线的普通节点"，可以自己再拉线
 *   · 删组        → 什么都不做。组卡被删，它的线由通用删卡逻辑
 *                   （useCanvasDoc.removeCards）一并清掉
 *   · 解散        → 同上（解散也是删组卡）
 *   · 删成员      → 什么都不做。组线还在，代表剩下的成员
 *   · 删线        → 通用连线删除，本文件不参与
 *
 * 所以本文件**只导出两个函数**：
 *   absorbMemberOutEdges  唯一的不变式维护
 *   组相关的纯查询（membersOf / ownerOf）
 *
 * ⚠ 历史（为什么要写成现在这样）：
 *   我前几版在这里加过一堆"规则"——≥2 条才折叠、出组补回线、解散展开成 N 条、
 *   删组还原……每一条都是**为了让某个现象好看**，结果互相冲突，
 *   而且与"组是中间节点"的定义矛盾（普通节点删了，线就是没了，不会"还原"）。
 *   现在按定义砍到一条，其余交给已有的通用路径。
 */

import type { ConnectionModel } from "../nodes/demoConnections";

/** 只需这两个字段就能判定归属（保持泛型，不绑死 NodeModel）*/
export type GroupEndpoint = { id: string; groupId?: string; kind?: string };

/** 成员 → 它所属的组 id */
export function ownerOf(cardId: string, cards: readonly GroupEndpoint[]): string | undefined {
    return cards.find((c) => c.id === cardId)?.groupId;
}

/** 组 → 成员 id 列表 */
export function membersOf(groupId: string, cards: readonly GroupEndpoint[]): string[] {
    return cards.filter((c) => c.groupId === groupId && c.kind !== "group").map((c) => c.id);
}

/** 去掉重复的 (from,to,toPort) —— 同一对不产生两条线 */
function dedupe(list: readonly ConnectionModel[]): ConnectionModel[] {
    const seen = new Set<string>();
    const out: ConnectionModel[] = [];
    for (const c of list) {
        const key = `${c.from}|${c.to}|${c.toPort ?? ""}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(c);
    }
    return out;
}

/**
 * **唯一的不变式**：把成员的出边迁移到组上。
 *
 * 打组和入组都用它 —— 它们对连线的影响是同一件事（"这些卡从此由组代表"），
 * 所以不需要两个函数。调用方传的是"刚进组的卡"。
 *
 * 做什么：
 *   · 成员的每条出边 → 组成为上游（目标与端口不变）
 *   · 同一目标只留一条组线（组线代表整组，不会因为成员多而重复）
 *   · 成员自己那条出边删掉
 *   · 组内互连（目标也是成员）不动 —— 那不是"连下游"
 *
 * 为什么不再要求"≥2 条才折叠"（这是我之前多出来的规则）：
 *   只要成员在组里，它就**不该**有出边（只有组能连下游）。
 *   留一条成员线就是违反不变式，也就是用户截图里那些冒出来的虚线的来源。
 */
export function absorbMemberOutEdges(
    connections: readonly ConnectionModel[],
    memberIds: readonly string[],
    groupId: string,
): ConnectionModel[] {
    const memberSet = new Set(memberIds);
    /* 组已有的出边目标（避免重复建）*/
    const groupTargets = new Set(connections.filter((c) => c.from === groupId).map((c) => c.to));

    const removed = new Set<string>();
    const added: ConnectionModel[] = [];

    for (const c of connections) {
        if (!memberSet.has(c.from)) continue; // 不是成员的出边
        if (memberSet.has(c.to) || c.to === groupId) continue; // 组内互连 / 连到组本身：不动
        removed.add(c.id);
        if (groupTargets.has(c.to)) continue; // 组已经有这个目标 → 不重复建
        groupTargets.add(c.to);
        added.push({
            /* id 用确定性键：同一 (组,目标,端口) 只会有一条，重算幂等 */
            id: `grp-${groupId}-${c.to}-${c.toPort ?? ""}`,
            from: groupId,
            to: c.to,
            fromPort: "",
            toPort: String(c.toPort ?? ""),
            kind: c.kind,
        });
    }
    if (!removed.size) return connections.slice();
    return dedupe([...connections.filter((c) => !removed.has(c.id)), ...added]);
}
