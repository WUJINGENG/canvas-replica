/**
 * connectionSnap.ts —— 拖线到**卡片任意位置**时，自动吸附到契约允许的那个入口端口。
 *
 * ══════════ 为什么（用户 2026-11-11）══════════
 *   「节点连线的时候，我希望下游可以根据上游节点类型自动吸附，不要让我去对准。」
 *   现状（useConnectionDrag.ts:149-161 的 magnetHit）只在端口**48px 内**才命中，
 *   卡片有 2~3 个入口时必须精确对准某个小圆点 —— 手感差。
 *
 * ══════════ 怎么做（不新造规则）══════════
 *   候选口来自**已声明的端口契约**（BusinessNodeSpec.ports.inputs[].accepts），
 *   用上游角色筛选出"这个上游能进哪些口"：
 *     · 唯一候选 → 直接吸附（这是最常见情形，也正是用户要的）
 *     · 多个候选 → 取离指针最近的那个（仍在卡片内，用户还能靠位置表达意图）
 *     · 0 个候选 → 不吸附（让原有的 48px 端口磁吸兜底，或落到空白处开菜单）
 *
 *   角色从哪来：BUSINESS_ROLE_OF_TYPE（既有唯一映射，不另抄）。
 *
 * ══════════ 与既有磁吸的关系（不是替换）══════════
 *   优先级：精确端口命中（48px）> 卡片内自动吸附 > 空白落点。
 *   精确命中仍然赢 —— 用户明确对准某个口时不该被"智能"改掉。
 */
import type { BusinessRole } from "./types";
import { BUSINESS_ROLE_OF_TYPE, businessRoleOfType } from "./businessFlow";
import { BUSINESS_NODE_SPECS } from "./nodes";

/** 某个 nodeType 的入口契约：[portId, 允许的角色列表] */
type InputContract = Map<string, readonly BusinessRole[]>;

let CONTRACT_CACHE: Map<string, InputContract> | null = null;

/** 从业务节点声明表里取"入口契约"（唯一真相：BusinessNodeSpec.ports.inputs）*/
function contractOfType(nodeType: string): InputContract {
    if (!CONTRACT_CACHE) {
        CONTRACT_CACHE = new Map();
        for (const spec of BUSINESS_NODE_SPECS) {
            const ins = spec.ports?.inputs;
            if (!ins) continue;
            const m: InputContract = new Map();
            for (const [portId, decl] of Object.entries(ins)) m.set(portId, decl.accepts);
            CONTRACT_CACHE.set(spec.definition.type, m);
        }
    }
    return CONTRACT_CACHE.get(nodeType) ?? new Map();
}

/**
 * 这个**上游节点**能接进目标节点的哪些入口端口（按契约）。
 *
 * @param upstreamType 上游 nodeType（如 infinite-canvas.review）
 * @param targetType   目标 nodeType（如 infinite-canvas.nesting）
 * @param availablePorts 目标卡**实际渲染出来的**入口端口（从 DOM 扫到的，带位置）
 * @returns 候选端口 id 列表（顺序同 availablePorts）
 */
export function snapCandidates(
    upstreamType: string,
    targetType: string,
    availablePorts: readonly string[],
): string[] {
    const role = businessRoleOfType(upstreamType);
    const contract = contractOfType(targetType);
    if (!contract.size) return [];

    /* 没有业务角色（老数据/内置类型）→ 不参与契约吸附，交给原有磁吸 */
    if (!role) return [];

    const ok: string[] = [];
    for (const portId of availablePorts) {
        const accepts = contract.get(portId);
        if (!accepts) continue;
        if (accepts.includes(role)) ok.push(portId);
    }
    return ok;
}

/**
 * 在同一条连线可能命中的多个目标端口里，选一个。
 *
 * @param candidates 契约允许的端口 id
 * @param distanceOf 给一个端口 id，返回它到指针的屏幕距离
 * @returns 选中的端口 id；没有候选 → null
 */
export function pickSnapPort(
    candidates: readonly string[],
    distanceOf: (portId: string) => number,
): string | null {
    if (!candidates.length) return null;
    if (candidates.length === 1) return candidates[0] ?? null;
    /* 多个都可能：取离指针最近的（仍由用户的位置表达意图，不替他决定语义）*/
    let best = candidates[0]!;
    let bestD = distanceOf(best);
    for (const id of candidates.slice(1)) {
        const d = distanceOf(id);
        if (d < bestD) { best = id; bestD = d; }
    }
    return best;
}

/** 上游节点的业务角色（供调试/断言）*/
export function roleOfType(nodeType: string): BusinessRole | null {
    return businessRoleOfType(nodeType) ?? Object.entries(BUSINESS_ROLE_OF_TYPE).find(([t]) => t === nodeType)?.[1] ?? null;
}

/** 目标节点有没有声明过入口契约（= 值不值得做吸附）*/
export function hasPortContract(nodeType: string): boolean {
    return contractOfType(nodeType).size > 0;
}
