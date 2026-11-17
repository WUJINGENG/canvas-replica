/**
 * flow/canvasChange.ts —— 「数据变了」的**唯一判定**（纯函数，不碰 React）
 *
 * ══════════ 为什么需要它（架构缺口 G1）══════════
 *   全项目写节点的地方有 65 处（setNodes / updateNode / patchNodes），
 *   但**没有任何一处**产生"数据性变更"事件。于是引擎只能靠"连线数组引用变化"决定要不要跑，
 *   结果就是：不断线、只改上游内容时，下游落库型派生（用料表的行、BOM 结果）不更新。
 *
 *   堵法有两条：
 *     甲 让 65 处写入点各自通知 —— 那就是第 66 个"必须遵守"的约定，迟早漏（已吃过多次同类亏）；
 *     乙 在状态层**比对内容签名** —— 写入点一行不用改，架构上自动可观测。← 采用这条
 *
 * ══════════ 什么算"数据变化"（关键取舍）══════════
 *   算：节点业务内容（表格行、params、business 产物）
 *   不算：位置/尺寸/选中/运行态 —— 拖一下卡片不该触发整条链重算（否则动效会一直闪）
 *
 *   为什么不算 run：run 是**异步任务进度**，由任务自己驱动界面；
 *   把它算进签名会让"识别中"每帧都触发重算。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { tableConfigOf } from "../../nodes/table/tableModel";

/**
 * 长数组（如排样 placements 几千个点）转成"长度标记"，避免每帧 stringify 大对象。
 * 只影响签名的精度，不影响业务：几百个点全换但长度不变这种极端情况极少，
 * 且那时 positions 也不在"数据性变化"的定义里（排样结果自己会写 results）。
 */
const BIG_ARRAY = 40;

function stableReplacer(_key: string, value: unknown): unknown {
    if (Array.isArray(value) && value.length > BIG_ARRAY) {
        return `#len:${value.length}`;
    }
    return value;
}

/** 节点内容签名（同一份内容永远同一串）*/
export function contentSignatureOf(node: NodeModel): string {
    const parts: string[] = [];
    parts.push(String(node.nodeType ?? ""));
    parts.push(String(node.kind ?? ""));

    /* ① 表格行：只取 rid + 内容（顺序敏感 —— 行序本身是数据）*/
    const cards = tableConfigOf(node).rowCards;
    if (cards.length) {
        parts.push(`rows:${cards.map((c) => `${c.rid}\u0001${c.c.join("\u0002")}`).join("\u0003")}`);
    }

    /* ② params / inputs（业务数据都在这两层；位置尺寸不在这里）*/
    try {
        parts.push(`p:${JSON.stringify(node.params ?? null, stableReplacer)}`);
    } catch {
        parts.push("p:?");
    }
    try {
        parts.push(`i:${JSON.stringify(node.inputs ?? null, stableReplacer)}`);
    } catch {
        parts.push("i:?");
    }

    return parts.join("\u0004");
}

export type ContentDiff = {
    /** 内容变了的节点 id（新增节点也算）*/
    changed: string[];
    /** 本次签名表（下次比对用）*/
    next: Map<string, string>;
    /** 是否首次（首帧没有基线，不该触发传播）*/
    first: boolean;
};

/**
 * 与上一次签名表比对 → 得到"内容变了"的节点。
 *
 * @param prev 上一帧的签名表（调用方用 ref 持有；空 Map = 首帧）
 * @param nodes 当前节点
 */
export function diffContent(prev: ReadonlyMap<string, string>, nodes: readonly NodeModel[]): ContentDiff {
    const next = new Map<string, string>();
    const changed: string[] = [];
    const first = prev.size === 0;

    for (const node of nodes) {
        const sig = contentSignatureOf(node);
        next.set(node.id, sig);
        if (!first && prev.get(node.id) !== sig) changed.push(node.id);
    }
    /*
     * ★ 2026-11-17 **删掉的节点也必须进 changed**。
     *
     * 原来这里写着「被删掉的节点不需要传播（它的下游会因为来源消失自己收敛）」——
     * **那个假设是错的**：下游"自己收敛"的前提是**有人触发它重算**，
     * 而触发靠的就是 changed 里的 id 沿连线找下游。删掉的 id 不进 changed
     * → 没有任何触发 → 下游数据永远停在删除前的样子（用户实测：删了组内卡片数据不变）。
     *
     * 让被删的 id 进 changed 之后，链路才闭合：
     *   changed=[被删卡] → downstreamOf 穿透到它所属的组 → 找到组线的下游 → 重算
     *   → 下游重新 collectInboundSources 时，那份源已经不存在 → 自己收敛。
     *
     * 注意：调用方拿到的 id 已经不在 nodes 里，所以 downstreamOf 的 groupIdOf
     *       查不到它的组 —— 那条路由调用方补（把组 id 一并作为起点），见 EditorStage。
     */
    if (!first) {
        for (const id of prev.keys()) {
            if (!next.has(id)) changed.push(id);
        }
    }

    return { changed, next, first };
}
