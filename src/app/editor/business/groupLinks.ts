/**
 * groupLinks.ts —— **分组的连线维护**（唯一实现，纯函数）
 *
 * ══════════ 用户语义（2026-11-17 定稿）══════════
 *   「组只是把同一个业务卡集中到一起，然后可以集中连线…
 *     组就相当于一个容器」
 *
 * 落实成数据：
 *   · 组线 = 从**组卡**出发的一条普通连线（`from` 是组 id）
 *   · 组线代表「组内每个成员 → 该下游」的全部数据流
 *   · **不靠读取端穿透**：组的产出由 `producers.ts` 的 `groupProducer` 提供，
 *     读取端对组与对核对表一视同仁
 *
 * 于是本文件负责的是**连线数据本身要正确**：
 *
 *   建组     成员→D, 成员→D, 成员→D   ⟹  组→D          （折叠）
 *   入组     组→D + 新成员→D           ⟹  组→D          （并入）
 *   出组     组→D, 成员在组内           ⟹  组→D + 成员→D  （拆出）
 *   解散     组→D                      ⟹  成员→D × N     （展开）
 *   删组     组→D                      ⟹  （无）          （清空）
 *
 * 为什么不做成"读取时穿透"（上一版做法，已废弃）：
 *   那样同一张图会有两套可达性语义 —— 读数据时组展开成 N 个源，
 *   而找下游/判环/整理作用域只沿 connections 看见 1 条边。
 *   结果就是"删掉组内卡片，下游数据不变"这类现象反复出现（用户实测）。
 *   现在连线数据永远是对的，所有图算法都不必知道"组"这个东西。
 *
 * 纪律：
 *   · 只改连线，不碰节点、不碰业务数据
 *   · 输出**新的连线数组**（不改入参），调用方一次 setConnections 写入
 *   · 同一对 (from,to) 不产生重复线；端口沿用原线/成员真实输出口
 */

import type { ConnectionModel } from "../nodes/demoConnections";

type Endpoint = { id: string; groupId?: string; kind?: string };

/** 成员 → 它所属的组 id（不在组里返回 undefined）*/
function groupOf(cardId: string, cards: readonly Endpoint[]): string | undefined {
    return cards.find((c) => c.id === cardId)?.groupId;
}

/** 组 → 成员 id 列表 */
function membersOf(groupId: string, cards: readonly Endpoint[]): string[] {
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

/** 建一条线（id 生成走与 makeConnection 同一规则；这里不 import 以免循环依赖）*/
function line(from: string, to: string, fromPort: string, toPort: string, kind: "ref" | "flow" = "ref"): ConnectionModel {
    return {
        id: `grp-${from}-${to}-${toPort || ""}`,
        from,
        to,
        fromPort,
        toPort,
        kind,
    };
}

/**
 * ① 建组：把 N 个成员到**组外下游**的连线折叠成「组 → 该下游」。
 *
 * @param memberIds 新组的成员
 * @param groupId   新组 id
 * @returns 新的连线数组
 *
 * 细节：
 *   · 只有当**至少 2 个成员**连到同一下游时才折叠（1 个成员没必要绕一层，
 *     而且折叠后用户看不出区别，反而多一个中间节点）
 *   · 折叠掉的原线被删除（它们的数据由组线代表）
 *   · 同一下游的 toPort 取第一条线的（组线的目标口 = 用户原来接的那个口）
 */
export function foldOnGroup(
    connections: readonly ConnectionModel[],
    memberIds: readonly string[],
    groupId: string,
): ConnectionModel[] {
    const memberSet = new Set(memberIds);
    /* 成员到组外的线（组内的线不动）*/
    const outbound = connections.filter((c) => memberSet.has(c.from));
    const byTarget = new Map<string, ConnectionModel[]>();
    for (const c of outbound) {
        const list = byTarget.get(c.to) ?? [];
        list.push(c);
        byTarget.set(c.to, list);
    }
    const removed = new Set<string>();
    const added: ConnectionModel[] = [];
    for (const [target, lines] of byTarget) {
        /* 目标也在组内 → 这是组内互连，保持原样（不折叠）*/
        if (memberSet.has(target)) continue;
        if (lines.length < 2) continue; // 只有一条：没必要折叠
        for (const c of lines) removed.add(c.id);
        const first = lines[0]!;
        added.push(line(groupId, target, "", String(first.toPort ?? ""), first.kind));
    }
    return dedupe([...connections.filter((c) => !removed.has(c.id)), ...added]);
}

/**
 * ② 入组：新成员原有的出线，若该下游已有组线 → 删成员线（并入组线）；否则转成组线。
 *
 * 若组线尚不存在、而成员只有它自己连那个下游 → 也转成组线，
 * 这样"组负责它所有成员对该下游的连接"这条不变式始终成立。
 */
export function absorbIntoGroup(
    connections: readonly ConnectionModel[],
    memberIds: readonly string[],
    groupId: string,
): ConnectionModel[] {
    const memberSet = new Set(memberIds);
    const groupLineTargets = new Set(
        connections.filter((c) => c.from === groupId).map((c) => c.to),
    );
    const removed = new Set<string>();
    const added: ConnectionModel[] = [];
    for (const c of connections) {
        if (!memberSet.has(c.from)) continue;
        /* 成员已有一条到某下游的线 → 统一由组线代表 */
        removed.add(c.id);
        if (!groupLineTargets.has(c.to)) {
            groupLineTargets.add(c.to);
            added.push(line(groupId, c.to, "", String(c.toPort ?? ""), c.kind));
        }
    }
    return dedupe([...connections.filter((c) => !removed.has(c.id)), ...added]);
}

/**
 * ③ 出组：把该成员从组线里拆出来 —— 给它补回自己的线，组线保留（代表剩下的人）。
 *
 * ⚠ 若组里只剩它一个，则由 `foldToSolo` 把组线还给成员（见下）。
 */
export function splitOutOfGroup(
    connections: readonly ConnectionModel[],
    memberId: string,
    groupId: string,
    remainingMemberIds: readonly string[],
): ConnectionModel[] {
    const groupLines = connections.filter((c) => c.from === groupId);
    if (!groupLines.length) return connections.slice();
    /* 组里还有别人 → 组线留着，给这个成员补回自己的线 */
    if (remainingMemberIds.length > 0) {
        const added = groupLines.map((c) => line(memberId, c.to, "", String(c.toPort ?? ""), c.kind));
        return dedupe([...connections, ...added]);
    }
    /* 组里只剩它自己 → 组线变回它自己的线 */
    const kept = connections.filter((c) => c.from !== groupId);
    const added = groupLines.map((c) => line(memberId, c.to, "", String(c.toPort ?? ""), c.kind));
    return dedupe([...kept, ...added]);
}

/**
 * ④ 解散：组线展开成「每个成员 → 该下游」（与 `foldOnGroup` 互为逆运算）。
 */
export function unfoldOnUngroup(
    connections: readonly ConnectionModel[],
    memberIds: readonly string[],
    groupId: string,
): ConnectionModel[] {
    const groupLines = connections.filter((c) => c.from === groupId);
    const kept = connections.filter((c) => c.from !== groupId && c.to !== groupId);
    if (!groupLines.length) return kept;
    const added: ConnectionModel[] = [];
    for (const c of groupLines) {
        for (const mid of memberIds) {
            added.push(line(mid, c.to, "", String(c.toPort ?? ""), c.kind));
        }
    }
    return dedupe([...kept, ...added]);
}

/**
 * ⑤ 删组：组线直接清空（**不还原成 N 条** —— 用户口径：组没了，数据也就没了）。
 *
 * 与 ④ 的区别就是这个：解散是"拆开继续用"，删组是"不要了"。
 */
export function dropOnGroupDelete(
    connections: readonly ConnectionModel[],
    groupId: string,
): ConnectionModel[] {
    return connections.filter((c) => c.from !== groupId && c.to !== groupId);
}

/**
 * ⑥ 删成员：组线不动（它代表剩下的成员）。
 *
 * 单独成函数是**故意的**：删成员不改连线这件事必须写出来，
 * 否则以后有人以为"删了成员得补点什么"。下游数据会自己少一份，
 * 因为 `groupProducer` 按当前成员实时产出。
 */
export function keepOnMemberDelete(
    connections: readonly ConnectionModel[],
): ConnectionModel[] {
    return connections.slice();
}

/** 供断言与调试：某个 id 是不是组（只有带成员关系的卡才算）*/
export function isGroupCard(card: Endpoint, cards: readonly Endpoint[]): boolean {
    if (card.kind === "group") return true;
    return membersOf(card.id, cards).length > 0;
}

export { groupOf, membersOf };
