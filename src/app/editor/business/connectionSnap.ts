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
import { portCompatibility } from "../portCompatibility";
/** 数据形态的唯一真相定义（flow/source.ts:50）—— 这里只引用，不另列一份 */
import type { SourceKind } from "./flow/source";

/** 某个 nodeType 的入口契约：[portId, 允许的角色列表] */
type InputContract = Map<string, readonly BusinessRole[]>;

let CONTRACT_CACHE: Map<string, InputContract> | null = null;

/**
 * 读某个 nodeType 的入口契约（唯一真相：BusinessNodeSpec.ports.inputs）。
 *
 * ★2026-11-14：从内部函数改为**导出**。因为"挑端口"这件事现在有**三处**要做：
 *   ① 吸附候选（本文件的 snapCandidates）
 *   ② 拖线落点（useConnectionDrag 的自动换口）
 *   ③ 右键新建下游建线（EditorStage 的落卡逻辑）
 *   实测原状：① 用契约，② 只看类型兼容，③ **直接抓 inputs[0]** ——
 *   同一件事三处各自解释，③ 就是"新建下游节点吸附不到正确端口"的根因
 *   （从 DXF 建排版时，几何被塞进「排样数据」口，排版于是缺几何）。
 *   现在统一走下面的 pickLinkPorts，契约只有一处被读。
 */
export function contractOfType(nodeType: string): InputContract {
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
 * 数据形态契约（2026-11-14 路线图第 3 步）：入口要哪种形态 / 出口产哪种形态。
 * 与 accepts 同一份真相（BusinessNodeSpec.ports），同一处缓存，不另建第二份。
 */
type KindContract = Map<string, readonly SourceKind[]>;

let KIND_CACHE: Map<string, { in: KindContract; out: KindContract }> | null = null;

function kindContracts(): Map<string, { in: KindContract; out: KindContract }> {
    if (!KIND_CACHE) {
        KIND_CACHE = new Map();
        for (const spec of BUSINESS_NODE_SPECS) {
            const ins: KindContract = new Map();
            const outs: KindContract = new Map();
            for (const [portId, decl] of Object.entries(spec.ports?.inputs ?? {})) {
                if (decl.sourceKinds) ins.set(portId, decl.sourceKinds);
            }
            for (const [portId, decl] of Object.entries(spec.ports?.outputs ?? {})) {
                outs.set(portId, decl.sourceKinds);
            }
            KIND_CACHE.set(spec.definition.type, { in: ins, out: outs });
        }
    }
    return KIND_CACHE;
}

/**
 * 一条连线该落在**哪一对端口**上（唯一实现，三处共用）。
 *
 * 【判据 = 三道门都要过】
 *   ① 类型兼容：`portCompatibility`（画布既有规则，比 type/multiple）
 *   ② 契约允许：目标口的 `accepts` 必须包含**上游节点的角色**
 *      —— 原来这条只在吸附候选里生效，拖线落点与新建下游都不看它，
 *     于是"accepts 说这个口不收 DXF"根本拦不住数据进去。
 *   ③ 形态对得上：双方都声明了 `sourceKinds` 时必须有交集
 *      （2026-11-14 第 3 步补。没它的话 DXF 的 `rows(table)` 会因为
 *       `table→json` 兼容而被连到排版的「零件几何」口 —— 类型通、形态不通，白连。）
 *      **未声明的节点退回原行为**，不因为没写声明就挡掉正常连线。
 *
 * 【hint 的语义】用户在拖线时指定的口优先；指定了但不合法就换一对，
 *   换不出来就返回 null（调用方必须**明确告知用户**，不许静默塞进第 0 个口）。
 */
export function pickLinkPorts(
    upstreamType: string,
    targetType: string,
    upstreamOutputs: readonly { id: string; type?: string; multiple?: boolean }[],
    targetInputs: readonly { id: string; type?: string; multiple?: boolean }[],
    hint?: { fromPort?: string; toPort?: string },
): { fromPort: string; toPort: string } | null {
    const role = businessRoleOfType(upstreamType);
    const contract = contractOfType(targetType);
    const kinds = kindContracts();
    const outKinds = kinds.get(upstreamType)?.out ?? new Map<string, readonly SourceKind[]>();
    const inKinds = kinds.get(targetType)?.in ?? new Map<string, readonly SourceKind[]>();
    /** 目标口是否收这个上游：accepts 没声明 = 不收（显式优于默认，见 BusinessPortSemantics）*/
    const allowed = (portId: string) => {
        const accepts = contract.get(portId);
        return !!accepts && !!role && (accepts as readonly string[]).includes(role);
    };
    /** 形态交集：任一方没声明就放行（退回原行为），都声明了必须对得上 */
    const kindsMatch = (fromPortId: string, toPortId: string) => {
        const o = outKinds.get(fromPortId);
        const i = inKinds.get(toPortId);
        if (!o || !i) return true;
        return o.some((k) => i.includes(k));
    };
    const ok = (o: { id: string; type?: string; multiple?: boolean }, i: { id: string; type?: string; multiple?: boolean }) =>
        portCompatibility(o as never, i as never).ok && allowed(i.id) && kindsMatch(o.id, i.id);

    const wantFrom = hint?.fromPort ? upstreamOutputs.find((o) => o.id === hint.fromPort) : undefined;
    const wantTo = hint?.toPort ? targetInputs.find((i) => i.id === hint.toPort) : undefined;

    /* ① 双方都指定且合法 → 尊重用户 */
    if (wantFrom && wantTo && ok(wantFrom, wantTo)) return { fromPort: wantFrom.id, toPort: wantTo.id };
    /* ② 指定了源口：换一个能收它的目标口 */
    if (wantFrom) {
        const pick = targetInputs.find((i) => ok(wantFrom, i));
        if (pick) return { fromPort: wantFrom.id, toPort: pick.id };
    }
    /* ③ 指定了目标口：换一个能喂它的源口 */
    if (wantTo) {
        const pick = upstreamOutputs.find((o) => ok(o, wantTo));
        if (pick) return { fromPort: pick.id, toPort: wantTo.id };
    }
    /* ④ 都没指定：找第一对合法的 */
    for (const o of upstreamOutputs) {
        for (const i of targetInputs) {
            if (ok(o, i)) return { fromPort: o.id, toPort: i.id };
        }
    }
    return null;
}



/**
 * 这个**上游节点**能接进目标节点的哪些入口端口（按契约）。
 *
 * @param upstreamType 上游 nodeType（如 infinite-canvas.review）
 * @param targetType   目标 nodeType（如 infinite-canvas.nesting）
 * @param availablePorts 目标卡**实际渲染出来的**入口端口（从 DOM 扫到的，带位置）
 * @param membersOf    组卡时提供：返回其成员（组角色继承成员，见 upstreamRoleOf）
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

    /* 没有业务角色（老数据/内置类型/空组）→ 不参与契约吸附，交给原有磁吸 */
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
