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
import { BUSINESS_ROLE_OF_TYPE, businessRoleOfType, GROUP_NODE_TYPE } from "./businessFlow";
import { BUSINESS_NODE_SPECS } from "./nodes";
import { businessRoleOfNode, leafBusinessNodesOf } from "./groupRules";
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
    /*
     * ★ 2026-11-20 兜底：如果上游类型还是组（`builtin.group`），这里直接返回 null，
     *   而不是静默走完再报"没有合法端口"。
     *
     * 为什么要显式挡：组的类型必须由调用方先穿透（upstreamTypeOf）。
     *   静默的后果是浏览器实测那样 —— 角色对、端口清单对，但类型是 group，
     *   最终报一句"没有合法端口"，看不出真正原因。现在给出可定位的明确信号。
     *   （正常情况下调用方已经穿透，走不到这里；这是最后一道防线。）
     */
    if (upstreamType === GROUP_NODE_TYPE) return null;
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

/* ══════════════════════════════════════════════════════════════════
 * ★ 2026-11-20 **端口清单的唯一解析入口**（组穿透在这里做，一处生效）
 *
 * ══════════ 问题（用户实测：核对表打组连不上轮廓）══════════
 *   「组」是纯容器（用户口径：组不改变任何业务逻辑和流程，只是集中连线而已）。
 *   所以任何业务问题都要**穿透到成员**去答 —— 这一点原先在四处各写一份：
 *     ① roleOf（角色校验）      ✅ 有穿透
 *     ② 右键「连接到」          ✅ 有穿透
 *     ③ 数据流 producers        ✅ 有穿透
 *     ④ 拖线挑端口              ❌ **没穿透** ← 用户报的就是这条
 *   而 ④ 没穿透的直接原因是：组卡是内置类型，**没有 pluginDefinition**
 *   → 调用方 `if (fromDef && toDef)` 判空直接跳过 → toPort 恒为空
 *   → 轮廓卡收不到数据（线画得出来，但没挂到对的口上）。
 *
 * ══════════ 修法（删层，不是加层）══════════
 *   把「节点 → 它作为上游的端口清单」收敛成**这一个函数**：
 *     · 单卡 → 自己的 pluginDefinition.outputs / 注册表定义
 *     · 组卡 → **穿透到成员**，按端口 id 去重后返回
 *   三条路径（拖线 / 右键建下游 / 吸附）以后都调它，不再各自解释"组是什么"。
 *   新增下游节点类型时，不用再为组单独想一遍。
 *
 * ══════════ 为什么必须按 id 去重 ══════════
 *   三张核对表各有一份相同的 outputs（实测：`[{id:"rows"}]`）。
 *   直接拼接会得到 3 个同 id 的 `rows` 口 → pickLinkPorts 里 `find` 命中第一个，
 *   看似能用，但端口清单与 UI 画的**一个**组出口对不上，是隐患。
 *   去重后：组永远只有成员类型的那一组口（1 个 rows），与"组代表成员输出"一致。
 *
 * ══════════ 稳定性（用户问「是否漂移」，这里给保证）══════════
 *   · 成员角色唯一性由**建组/入组强制**保证（groupRules.evaluateGroupMembers
 *     拒绝混角色、commitGroupMembership 的 canDropIntoGroup 拦入组）
 *     → 组内成员类型必然一致 → 端口清单必然一致 → **不存在"多个答案"**
 *   · 空组 → 空清单（无业务语义，连不出线，符合预期）
 *   · 成员进出组 → 每次现算，不缓存 → 不会出现"组还指着旧成员"
 * ══════════════════════════════════════════════════════════════════ */

/**
 * 组内成员的**共同业务角色**（`null` = 混了不同类型 / 空组 / 含非业务卡）。
 *
 * ★ 2026-11-23 新增 —— 这是「组线能不能用」的**唯一判据**。
 *
 * 为什么必须是它（不能各自判）：
 *   组的三个投影（类型 / 端口清单 / 角色）都必须对同一件事给出**同一个答案**。
 *   分散判 = 三个地方各写一遍"组里是不是同一类"，迟早有一个漏（本文件 L266-278 记过这次事故）。
 *
 * 返回成员的**第一个**（代表节点）：角色唯一时，成员类型必然相同，取哪个都一样。
 * 调用方只需要 `!== null` 来判断"这个组能不能当上游"。
 */
function groupRoleOfMembersOf(
    groupId: string,
    all: readonly { id: string; groupId?: string; kind?: string; nodeType?: string }[],
): { nodeType?: string } | null {
    /*
     * ★ 2026-11-23 **掀到底**判角色（嵌套组专用）。
     *
     * 原来直接遍历「直接子卡」取角色 —— 嵌套后子卡可能是**组卡**，
     *   它的 nodeType 是 builtin.group（不是业务类型），于是：
     *     情况 A：[子组(2张核对表), 1张核对表] → 实际全是核对表，却有组线被禁 ✗
     *     情况 B：[子组(2张核对表), 1张轮廓] → 实际混了，判断恰好正确 ✅
     *   A 是误判。正确做法是掀到底、只看叶子业务卡。
     *
     * 复用 `businessRoleOfNode`（groupRules 里的唯一实现），不在这里再写一遍递归。
     */
    const group = all.find((n) => n.id === groupId);
    if (!group) return null;
    const role = businessRoleOfNode(group, all);
    if (!role) return null;
    /* 返回代表节点（叶子第一张），供 upstreamTypeOf 取 nodeType */
    const leaves = leafBusinessNodesOf(group, all);
    return leaves[0] ?? null;
}

/**
 * 解析「这个节点作为上游，业务上是什么类型」—— **唯一实现**（组穿透）。
 *
 * ══════════ 为什么必须有它（2026-11-20 实测定案）══════════
 *   `pickLinkPorts` 内部第一句就是 `businessRoleOfType(upstreamType)`，
 *   而组卡的 nodeType 是 **`"builtin.group"`** → 查表得 `null` → `allowed()` 恒 false
 *   → 所有端口对都不合法 → 返回 null → 用户看到「没有合法端口」。
 *
 *   我第一版只把「端口清单」穿透了，**类型没穿透** —— 于是：
 *     ✅ 角色校验 acceptsRole = true（那处用 roleOf 穿透了）
 *     ✅ 上游端口清单 = [{id:"rows"}]（upstreamPortsOf 穿透了）
 *     ❌ pickLinkPorts("builtin.group", ...) → null（类型没穿透）
 *   浏览器实测日志就是这么暴露的：三样里两样对、一样错，照样连不上。
 *
 *   教训：**角色、类型、端口清单是同一件事（组=成员）的三个投影，
 *   必须从同一个穿透入口出来**，否则漏一个就前功尽弃。
 *
 * @param node 上游节点（可以是组）
 * @param all  画布全部节点（组需要它找成员）
 * @returns 业务类型（组 → 第一个成员的 nodeType；单卡 → 自己）；解析不出返回空串
 */
export function upstreamTypeOf(
    node: { id: string; kind?: string; nodeType?: string } | null | undefined,
    all: readonly { id: string; groupId?: string; kind?: string; nodeType?: string }[] = [],
): string {
    if (!node) return "";
    if (node.kind !== "group") return String(node.nodeType ?? "");
    /*
     * ★ 2026-11-23：组内混了不同类型 → **返回空串**（= 这个组不能当上游用）。
     *
     * 为什么要在这里挡（而不是在 UI 里加 if）：
     *   组 = 成员，这个"穿透"只有本文件一处。角色 / 类型 / 端口清单是同一件事的
     *   三个投影（见上方 L266-278 的教训）—— 只要有一个投影给出错答案，
     *   连线就会静默挂错口。所以必须**三个投影一起**对混角色返回空。
     *
     * 旧行为（错的）：`all.find(m => m.groupId === node.id)` 取第一个成员的类型，
     *   混角色时等于**随机挑一个**，静默且不可定位。
     */
    const groupRole = groupRoleOfMembersOf(node.id, all);
    if (!groupRole) return "";
    return String(groupRole.nodeType ?? "");
}

/** 端口清单里的一个端口（只取连线需要的字段） */
export type UpstreamPort = { id: string; title?: string; type?: string; multiple?: boolean };

/**
 * 解析「这个节点作为上游，有哪些输出端口可用」—— **唯一实现**。
 *
 * @param node  上游节点（可以是组）
 * @param all   画布全部节点（组要靠它找成员；不传则组按空处理）
 * @returns 端口清单（组已穿透 + 按 id 去重）；无端口返回空数组
 */
export function upstreamPortsOf(
    node: { id: string; kind?: string; nodeType?: string; pluginDefinition?: unknown } | null | undefined,
    all: readonly { id: string; groupId?: string; kind?: string; pluginDefinition?: unknown; nodeType?: string }[] = [],
): UpstreamPort[] {
    if (!node) return [];

    /* ★ 2026-11-23 组 → 先判"是不是单角色"，不是就一律无端口（组线不可用）*/
    if (node.kind === "group") {
        if (!groupRoleOfMembersOf(node.id, all)) return [];
        /*
         * ★ 2026-11-23 **掀到底**取端口（嵌套组）。
         *
         * 原来只看直接子卡：嵌套后子卡是组卡，`ownPortsOf(组卡)` 拿不到端口
         *   （组卡没有 pluginDefinition）→ 端口清单为空 → 组线连不上。
         * 掀到底后，无论嵌套几层，拿到的都是叶子业务卡的端口。
         *
         * 去重仍按 port.id：三张核对表各有一份相同的 outputs（实测 [{id:"rows"}]），
         *   不去重会得到 3 个同 id 的 rows 口，与 UI 画的**一个**组出口对不上。
         */
        const members = leafBusinessNodesOf(node, all);
        const merged: UpstreamPort[] = [];
        const seen = new Set<string>();
        for (const m of members) {
            for (const port of ownPortsOf(m)) {
                if (seen.has(port.id)) continue;
                seen.add(port.id);
                merged.push(port);
            }
        }
        return merged;
    }

    return ownPortsOf(node);
}

/** 单个节点自己的输出端口（内部用；不对外，避免绕过组穿透）*/
function ownPortsOf(node: { nodeType?: string; pluginDefinition?: unknown }): UpstreamPort[] {
    /* 业务卡：端口声明在 pluginDefinition.outputs（注册表定义快照）*/
    const def = node.pluginDefinition as { outputs?: UpstreamPort[] } | null | undefined;
    if (def?.outputs) return def.outputs.map((o) => ({ ...o }));

    /* 兜底：按 nodeType 从注册表定义取（组/内置类型走不到这里，但老数据可能没有快照）*/
    const t = String(node.nodeType ?? "");
    if (!t) return [];
    const spec = BUSINESS_NODE_SPECS.find((s) => s.definition.type === t);
    return (spec?.definition.outputs ?? []).map((o) => ({ ...o }));
}

/**
 * 解析「这个节点作为下游，有哪些输入端口可用」—— 同样组穿透。
 *
 * 组按用户口径（甲）**没有输入口**：组是"把成员捆起来统一往外送"，
 * 不是能进能出的容器。所以这里对组返回空 —— 这是**明确设计**，不是漏了。
 */
export function downstreamPortsOf(
    node: { id: string; kind?: string; nodeType?: string; pluginDefinition?: unknown } | null | undefined,
): UpstreamPort[] {
    if (!node) return [];
    if (node.kind === "group") return []; // 组无输入（用户口径甲）
    const def = node.pluginDefinition as { inputs?: UpstreamPort[] } | null | undefined;
    if (def?.inputs) return def.inputs.map((o) => ({ ...o }));
    const t = String(node.nodeType ?? "");
    if (!t) return [];
    const spec = BUSINESS_NODE_SPECS.find((s) => s.definition.type === t);
    return (spec?.definition.inputs ?? []).map((o) => ({ ...o }));
}
