/**
 * llm / Agent 卡判据 —— **唯一 owner**（源码 L584xx–587xx 一批判据函数的等价移植）。
 *
 * 为什么单独成文件：这些判据在源码里被正文、快捷菜单、类名链多处共用。
 * 之前我们同时用了 `node.flags.agentMode`（快照实测的静态标记）和
 * `protocolParams.llmMode`（真实数据字段）两套口径 —— 真实文档里三张 llm 卡
 * **都没有 flags**，只有 protocolParams（60-画布文档-真实数据.json 已核对）。
 * 本文件统一按源码：只读 `params.protocolParams`，flags 不再是判据来源。
 *
 * 【源码对应】
 *   Yi  L58508  执行模式：llmMode 有值则 ==? "agent"；否则 ![list,chat].includes(li(l)) 才为 agent
 *   li  L58662  输出模式：llmOutputMode == "list" / "chat"，否则 "text"
 *   Pa  L58770  禁用：textResult.agentRunId && agentStatus ∈ {running, waiting_user} || run.status=="running"
 *   As  L58580  Skill 开：llmSkillEnabled===true || llmExecutionMode==="skill"
 *   Ib  L58531  并发数：llmAgentConcurrency ?? 5，clamp 1..10 取整
 *   jI  L58684  聊天区高：llmChatHeight clamp 140..520，默认 220
 *   xb  L58545  Agent 图像模型：String(llmAgentImageTarget || "")
 *   M1  L58583  已选 Skill id：llmSkillId 是字符串才用
 *   BL  L58740  运行按钮文案（9 个分支，全部原文照抄）
 *   Ef  L60562  上游文本输入（VI/$1 的数据源之一）
 */
import type { NodeModel } from "./nodeModel";
import type { SkillCatalogItem } from "../../../shared/skillCatalog";

type PP = Record<string, unknown>;

/** 取 params.protocolParams（源码 l.params.protocolParams?.X） */
export function llmParams(node: NodeModel): PP {
    return ((node.params as { protocolParams?: PP } | undefined)?.protocolParams || {}) as PP;
}

/** 源码 li(l) L58662：输出模式 list / chat / text */
export function llmOutputMode(node: NodeModel): "list" | "chat" | "text" {
    const v = llmParams(node).llmOutputMode;
    if (v === "list") return "list";
    if (v === "chat") return "chat";
    return "text";
}

/** 源码 Yi(l) L58508：是否 Agent 模式 */
export function isAgentMode(node: NodeModel): boolean {
    const v = llmParams(node).llmMode;
    if (v) return v === "agent";
    // 未显式设置时：输出模式不是 list/chat → 视为 agent（源码原文）
    return !["list", "chat"].includes(llmOutputMode(node));
}

/** 源码 Pa(l) L58770：控件禁用（执行中 / 等待用户确认） */
export function llmControlsDisabled(node: NodeModel): boolean {
    const tr = node.textResult;
    if (tr?.agentRunId && ["running", "waiting_user"].includes(String(tr.agentStatus || ""))) return true;
    return node.run?.status === "running";
}

/** 源码 As(l) L58580：Skill 开关 */
export function llmSkillEnabled(node: NodeModel): boolean {
    const p = llmParams(node);
    return p.llmSkillEnabled === true || p.llmExecutionMode === "skill";
}

/** 源码 Ib(l) L58531：Agent 并发数（默认 5，1..10） */
export function llmConcurrency(node: NodeModel): number {
    const e = Number(llmParams(node).llmAgentConcurrency ?? 5);
    if (Number.isFinite(e)) return Math.max(1, Math.min(10, Math.floor(e)));
    return 5;
}

/** 源码 jI(l) L58684：聊天区高度（默认 220，140..520） */
export function llmChatHeight(node: NodeModel): number {
    const e = Number(llmParams(node).llmChatHeight);
    if (Number.isFinite(e)) return Math.max(140, Math.min(520, e));
    return 220;
}

/** 源码 xb(l) L58545：Agent 图像模型选择值 */
export function llmAgentImageTarget(node: NodeModel): string {
    return String(llmParams(node).llmAgentImageTarget || "");
}

/** 源码 M1(l) L58583：已选 Skill id */
export function llmSkillId(node: NodeModel): string {
    const v = llmParams(node).llmSkillId;
    return typeof v === "string" ? v : "";
}

/** 源码 rn(l) L46262-46267 的 llm 分支判据字段 */
export function llmManualSize(node: NodeModel): boolean {
    return llmParams(node).llmManualSize === true;
}

/** Skill 条目类型：直接复用服务端响应的原始形状（不要在这里「归一化」成 category 字段） */
export type SkillItem = SkillCatalogItem;

/**
 * 源码 _s() L58555 —— 可用于本卡的 Skill 表（**唯一过滤口径**）：
 *   F.value.filter(e => e.enabled !== false && e.builtin !== true && (e.kind === "text" || e.kind === "procedure"))
 * 入参是「原始目录」（= F.value，已在加载时按 enabled 过滤过一次，这里再按源码判一次，与源码一致）。
 */
export function skillLibrary(catalog: SkillCatalogItem[]): SkillCatalogItem[] {
    return catalog.filter((e) => e.enabled !== false && e.builtin !== true && (e.kind === "text" || e.kind === "procedure"));
}

/**
 * 源码 yr(t) L58558 —— 分类键：
 *   group ? `group:${group.id}` : source.metadata.packId || (builtin ? "__builtin__" : "__custom__")
 */
export function skillKey(skill: SkillCatalogItem): string {
    if (skill.group) return `group:${skill.group.id}`;
    return skill.source?.metadata?.packId || (skill.builtin ? "__builtin__" : "__custom__");
}

/** 源码 DI(t) L58564 —— 分类显示名：group.name || packName || (builtin ? "官方 Skill" : "自定义 Skill") */
export function skillCategoryName(skill: SkillCatalogItem): string {
    return skill.group?.name || skill.source?.metadata?.packName || (skill.builtin ? "官方 Skill" : "自定义 Skill");
}

/** 源码 sc() L58567 —— 分类列表（按 skillKey 去重，源顺序保留 + __builtin__ 排序） */
export function skillCategories(catalog: SkillCatalogItem[]): { id: string; name: string }[] {
    const out: { id: string; name: string }[] = [];
    for (const skill of skillLibrary(catalog)) {
        const key = skillKey(skill);
        if (!out.some((c) => c.id === key)) out.push({ id: key, name: skillCategoryName(skill) });
    }
    // 源码：return e.sort((o, s) => +(o.id === "__builtin__") - +(s.id === "__builtin__"))
    return out.sort((a, b) => Number(a.id === "__builtin__") - Number(b.id === "__builtin__"));
}

/**
 * 源码 Cb(t) L58592 —— 当前分类：
 *   已选 Skill 存在 → 它的分类；否则用存的 llmSkillCategory（必须还在列表里）；否则第一个。
 */
export function llmSkillCategory(node: NodeModel, catalog: SkillCatalogItem[]): string {
    const chosen = typeof llmParams(node).llmSkillCategory === "string" ? String(llmParams(node).llmSkillCategory) : "";
    const selected = skillLibrary(catalog).find((s) => s.id === llmSkillId(node));
    if (selected) return skillKey(selected);
    if (skillCategories(catalog).some((c) => c.id === chosen)) return chosen;
    return skillCategories(catalog)[0]?.id || "";
}

/** 源码 OI(t) L58603 —— 当前分类下的 Skill 列表 */
export function llmCategorySkills(node: NodeModel, catalog: SkillCatalogItem[]): SkillCatalogItem[] {
    const category = llmSkillCategory(node, catalog);
    return skillLibrary(catalog).filter((s) => skillKey(s) === category);
}

/** 源码 lc(t) L58589 —— 选中的 Skill：`llmSkillEnabled && _s().find(id === skillId) || null` */
export function llmSelectedSkill(node: NodeModel, catalog: SkillCatalogItem[]): SkillCatalogItem | null {
    if (!llmSkillEnabled(node)) return null;
    return skillLibrary(catalog).find((s) => s.id === llmSkillId(node)) || null;
}

/** 源码 Ef(l) L60562（VI(l) 的实现）：上游卡片的文本，按 id 去重。
 *  ⚠ 源码 Ef 里 group 用 wr(M) 展开、table 用 Hn(t) 取行 —— 两者都走注入的唯一口径；
 *    textOf 由调用方给（内部就是共享 owner 的 kr L60523）。
 */
export function upstreamTexts(
    node: NodeModel,
    doc: {
        connections: () => { from: string; to: string }[];
        nodeById: (id: string) => NodeModel | undefined;
        textOf: (n: NodeModel) => string;
    },
): { id: string; title: string; text: string }[] {
    const out: { id: string; title: string; text: string }[] = [];
    for (const conn of doc.connections()) {
        if (conn.to !== node.id) continue;
        const src = doc.nodeById(conn.from);
        if (!src) continue;
        const text = doc.textOf(src);
        if (!text) continue;
        out.push({ id: src.id, title: src.title || (src.kind === 'prompt' ? '文本节点' : '文本输出'), text });
    }
    return out.filter((s, u) => out.findIndex((c) => c.id === s.id) === u);
}

/**
 * 源码 BL(l) L58740 完整 9 分支 —— 运行按钮文案（逐字照抄）。
 */
export function llmRunLabel(node: NodeModel): string {
    const st = node.textResult?.agentStatus;
    if (st === "waiting_user") return "回复并继续";
    if (st === "failed") return "查看失败原因";
    if (st === "completed" || st === "cancelled") return "开始新一轮";
    if (st === "running") return "停止 · Agent 执行中";
    if (node.run?.status !== "running") {
        if (isAgentMode(node)) return "开始执行";
        if (llmSkillEnabled(node)) return "开始运行";
        return "生成";
    }
    if (llmParams(node).llmRunStage === "planning") return "停止 · 规划中";
    if (llmParams(node).llmRunStage === "repairing") return "停止 · 校验中";
    return "停止 · 生成中";
}
