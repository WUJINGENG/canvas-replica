/**
 * llm / Agent 卡正文 —— 源码 L68962–69691 **整块读完**（730 行）后的等价实现。
 *
 * 【判据唯一 owner】全部走 llmState.ts（Yi/li/Pa/As/Ib/jI/xb/M1/BL/Cb/OI/lc/Ef/br），
 *   本文件不重复判；旧版用 node.flags.agentMode（快照静态标记）是第二口径 ——
 *   真实文档三张 llm 卡都没有 flags、只有 protocolParams（60-文档已核对），已废。
 *
 * 【结构顺序（源码逐段行号）】
 *   header.node-ui-head        L68977  图标 Ju + b「Agent|LLM[ · Skill名]」+ small「自动执行|多模态分析」
 *   ir(l) 为真 → 编辑态整块   L68985（llm 卡 ir 恒真：L46182 `Nt(t)||kind==="llm"`）
 *     .llm-execution-switch    L68988  执行模式 LLM模式/Agent（HI L58518：同时重置输出模式与 Skill）
 *     .llm-engine-row          L69022  平台 RL L58503 / 模型 vModel / 非 Agent 才有输出模式 S1 L58711
 *     .llm-agent-settings      L69107  仅 Agent：图像模型 xb/DL L58548 + 并发数 Ib/HL L58538
 *     .llm-inputs              L69148  ir 恒真：上游文本 VI=Efl L60562（button 跳选中 cs L64435）
 *                                      + l.inputs 缩略（image→img Go L46521 / video→组件 jl / 其余图标）
 *                                      + 「移除」Dp、「上传」Lf L59992
 *     .llm-chat-history        L69215  仅 !Agent && chat：高 jI(140..520 默认220)、UL 拖高 L58691、复制 FL L58718
 *     .llm-prompt-shell        L69270  is-chat；D0 富文本：placeholder 三态、locked-node-ids=br、Enter 发送
 *     .llm-capability-row      L69331  Skill 开关 OL L58607 + 分类 jL L58636 + Skill 选择 VL L58650
 *     .llm-skill-description   L69391(告警+重新加载 Mu) / L69403(「Agent|文本 Skill · 描述」)
 *     aside.llm-skill-run-inline L69408 仅 textResult.agentRunId：div.llm-skill-run-body（源码内是 ND 组件）
 *     .llm-output-row          L69442  非 chat：输出模式(非 Agent) + 状态 small(Iie/xie) + 运行详情(L69482)
 *                                      + 失败「开始新一轮」(WL L58807) + llm-run-button（文案 BL 9 分支，qL L58790）
 *
 * 【源码结构事实（本轮新证据，修正旧注释）】
 *   · .llm-node 的 CSS：规则1 `height:100%` → 规则3 `height:auto`（后者覆盖）→ **内容撑高不被钳**；
 *     只有 `.node.kind-llm.manual-size .llm-node` 才 `height:100%;overflow:hidden`（manual-size = llmManualSize）。
 *     所以 i_(L46444) 的 ResizeObserver 量到的 offsetHeight 就是内容自然高，写进 Ro → rn 用它。
 *     （旧注释「Ro 未生效，疑未注册 ref」是错的，已推翻）
 *   · `ir(l)` 对 llm 恒真 → 源码 else 分支 div.llm-overview-summary（L69684）对 llm 卡**永不渲染** → 不实现。
 *   · 聊天模式按钮图标源码是 ee(Ju)（=HEAD 同款），不是另一个图标 → 照抄。
 *
 * 【后端接缝（未注入 = 走源码自身空值分支）】
 *   llmEngines(NI/RI) · imageEngins · skills(_s/sc/OI) · skillsLoading(De) · skillsError(gt)
 *   runLlm(qL/rc) · openAssetPicker(Lf) · unbindInput(Dp) · selectCard(cs) · copyText(FL) · inputNameOf(L1)
 *
 * 【未定位（不假装，正文里都有对应注释）】
 *   $1(l) 聊天消息 computed 定义未读到 → 读 data.chatMessages
 *   Bc/Fc/zc/Vc（@ mention 面板数据源）未定位 → 该弹层暂不渲染
 *   ND（.llm-skill-run-body 里的运行详情组件）内部未读 → 空 body + 注释
 *   jl（passive-video-thumbnail）→ 退化为视频图标 span
 *   Hp（提示词写入的输入清理）未全读 → 只写 prompt
 */
import { useEffect, useRef, useState } from "react";
import { V } from "@/shared/scopes";
import { LLM_ICONS } from "./llmIcons";
import { LLM_EXTRA_ICONS } from "./llmExtraIcons";
import { APP_ICONS } from "@/shared/icons";
import { PromptRichEditor } from "./prompt/PromptRichEditor";
import { hasReference, referenceToken, type MentionTrigger } from "./prompt/promptReferences";
import { useBodyDoc } from "./BodyContext";
import {
    isAgentMode,
    llmOutputMode,
    llmControlsDisabled,
    llmSkillEnabled,
    llmConcurrency,
    llmChatHeight,
    llmAgentImageTarget,
    llmSkillId,
    llmRunLabel,
    llmSkillCategory,
    llmCategorySkills,
    llmSelectedSkill,
    skillCategories,
    skillKey,
    skillLibrary,
    upstreamTexts,
    type SkillItem,
} from "./llmState";
import { br, Go, kr } from "../connectionGeometry";
import type { NodeModel } from "./nodeModel";

/** 源码 L1(t) L60345 的兜底名（资产/卡标题查询属后端 → 未注入时用 kind 默认，字符串为源码原文） */
function inputName(item: { name?: string; kind?: string }, doc: ReturnType<typeof useBodyDoc>): string {
    if (doc.inputNameOf) return doc.inputNameOf(item as never);
    return item.name || (item.kind === "image" ? "图片素材" : item.kind === "video" ? "视频素材" : item.kind === "audio" ? "音频素材" : "文件素材");
}

export function LlmNode({ node }: { node: NodeModel }) {
    const doc = useBodyDoc();
    const selfRef = useRef<HTMLDivElement | null>(null);

    /* ── 判据（llmState 唯一 owner）── */
    const agent = isAgentMode(node);
    const outputMode = llmOutputMode(node);
    const disabled = llmControlsDisabled(node);
    const skillOn = llmSkillEnabled(node);
    const concurrency = llmConcurrency(node);
    const chatHeight = llmChatHeight(node);
    const prompt = String((node.params as { prompt?: string } | undefined)?.prompt ?? "");
    const engine = String((node.params as { engine?: string } | undefined)?.engine ?? "");
    const model = String((node.params as { model?: string } | undefined)?.model ?? "");
    const runStatus = node.run?.status ?? "idle";
    const tr = node.textResult;

    /* ── 引擎与 Skill 数据（后端接缝；未注入 = 空表 → 渲染源码自身的「未配置」分支）── */
    const allEngines = doc.llmEngines ? doc.llmEngines() : [];
    const platforms = (() => {
        const seen = new Set<string>();
        return allEngines.filter((e) => (seen.has(e.providerId) ? false : (seen.add(e.providerId), true))); // NI() L58491
    })();
    const models = allEngines.filter((e) => e.providerId === engine); // RI(l) L58500
    const imageModels = doc.imageEngines ? doc.imageEngines() : []; // ee(x).imageEngines L69124
    /** 原始目录（= 源码 F.value，加载时只按 enabled 过滤过；判据在下面各 _s() 里再判一次） */
    const catalog: SkillItem[] = doc.skills ? doc.skills() : [];
    const usableSkills = skillLibrary(catalog); // _s() L58555
    const cats = skillCategories(catalog); // sc() L58567
    const catSkills = llmCategorySkills(node, catalog); // OI() L58603
    const selectedSkill = llmSelectedSkill(node, catalog); // lc() L58589
    const skillsLoading = doc.skillsLoading ? doc.skillsLoading() : false; // De.value
    const skillsError = doc.skillsError ? doc.skillsError() : null; // gt.value
    const upstreamText = upstreamTexts(node, {
        connections: doc.connections,
        nodeById: doc.nodeById,
        // 源码 Ef(l) L60562 内部对每张上游卡调 kr(g) L60523（prompt/llm/table/junction 各有取法）。
        // 表格行文本走 tableRows（注入 tableModel.tableConfigOf 这个唯一口径），不自己再读一份。
        textOf: (n) =>
            kr(n as never, {
                connections: doc.connections,
                nodeById: (id) => doc.nodeById(id) as never,
                // NodeModel → GeoCard 的形参收窄（正文层只关心 kind/params/textResult/inputs）
                tableRows: doc.tableRowsOf as never,
            }),
    }); // VI(l) = Ef(l) L60562
    const collapsedRuns = doc.collapsedRuns ? doc.collapsedRuns() : []; // Wo.value L40344

    /* @ 提及弹窗（源码 eo L40712 / Jn L40664；at = 打 @ 打开 Lb L59971；add = 点上传打开 Lf L59992） */
    const [mention, setMention] = useState<(MentionTrigger & { trigger: "at" | "add" }) | null>(null);
    const [mentionTab, setMentionTab] = useState<"inputs" | "assets" | "prompts">("inputs");

    /* ── 源码 i_(l.id, el) L46444：把 .llm-node 的 offsetHeight 报给测量表（Ro）── */
    useEffect(() => {
        const el = selfRef.current;
        if (!el) return;
        el.dataset.llmNodeId = node.id; // 源码同名字段（ResizeObserver 回读用）
        const report = () => {
            const h = Math.ceil(el.offsetHeight);
            if (h) doc.onLlmMeasure?.(node.id, h);
        };
        report();
        const ro = new ResizeObserver(report);
        ro.observe(el);
        return () => ro.disconnect();
    }, [node.id, doc]);

    /* ── 写入（全部走 runIntent → dispatchIntent 单入口）── */
    const write = (patch: Record<string, unknown>, extra?: { clearTextResult?: boolean; resetRun?: boolean }) =>
        doc.runIntent({ type: "node.setProtocolParams", id: node.id, params: patch, ...extra });

    /** HI(l, mode) L58518：切执行模式时同时重置输出模式与 Skill（原文四键） */
    const setMode = (mode: "llm" | "agent") => {
        if (runStatus === "running") return; // 源码：if (t.run.status !== "running")
        write({ llmMode: mode, llmOutputMode: "text", llmSkillEnabled: false, llmExecutionMode: undefined });
    };
    /** S1(l, mode) L58711：输出模式 */
    const setOutputMode = (m: "text" | "list" | "chat") => write({ llmOutputMode: m });
    /** RL(l, engine) L58503：换平台同时取该引擎 model；model 为空串（源码 ?.model || ""） */
    const setEngine = (providerId: string) => {
        const pick = allEngines.find((s) => s.providerId === providerId);
        doc.runIntent({ type: "node.setParam", id: node.id, key: "engine", value: providerId });
        doc.runIntent({ type: "node.setParam", id: node.id, key: "model", value: pick?.model || "" });
    };
    /** OL(t, enabled) L58607：开 Skill —— 先写四键 + 清 run；启用且按 id 找不到时，加载目录后补选第一个分类的第一个 Skill */
    const toggleSkill = async () => {
        const next = !skillOn;
        const category = llmSkillCategory(node, catalog) || cats[0]?.id || "";
        const firstOfCategory = usableSkills.find((s) => skillKey(s) === category) || usableSkills[0];
        // 源码 L58610–58622：四键 + llmExecutionMode: undefined + run = { status: "idle" }
        write(
            {
                llmSkillEnabled: next,
                llmMode: agent ? "agent" : "llm",
                llmExecutionMode: undefined,
                llmSkillCategory: category || (firstOfCategory ? skillKey(firstOfCategory) : ""),
                llmSkillId: llmSkillId(node) || firstOfCategory?.id || "",
            },
            { resetRun: true },
        );
        // 源码 L58623：if (!enabled || (await Mu(), !As(t)) || _s().find(M => M.id === M1(t))) return;
        if (!next) return;
        await (doc.reloadSkills?.() ?? Promise.resolve());
        if (!skillLibrary(doc.skills ? doc.skills() : []).some((s) => s.id === llmSkillId(node))) {
            // 源码 L58626–58634：仍找不到 → 取第一个分类的第一个 Skill 再写一次
            const latest = doc.skills ? doc.skills() : [];
            const firstCategory = skillCategories(latest)[0]?.id || "";
            const picked = skillLibrary(latest).find((s) => skillKey(s) === firstCategory) || skillLibrary(latest)[0];
            write({ llmSkillCategory: picked ? skillKey(picked) : "", llmSkillId: picked?.id || "" });
        }
    };
    /** jL(t, category) L58636：换分类 → 同时把 Skill 切到该分类第一条，清 textResult + run idle */
    const setCategory = (category: string) => {
        const picked = usableSkills.find((s) => skillKey(s) === category);
        write({ llmSkillCategory: category, llmSkillId: picked?.id || "" }, { clearTextResult: true, resetRun: true });
    };
    /** VL(l, skillId) L58650 */
    const setSkill = (skillId: string) => write({ llmSkillId: skillId }, { clearTextResult: true, resetRun: true });
    /** UL({clientY}, l) L58691：拖聊天区高度（clamp 140..520；松手才 ke） */
    const startChatResize = (ev: React.PointerEvent) => {
        ev.stopPropagation();
        const startY = ev.clientY;
        const base = chatHeight;
        const move = (e: PointerEvent) => write({ llmChatHeight: Math.max(140, Math.min(520, base + e.clientY - startY)) });
        const up = () => window.removeEventListener("pointermove", move);
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up, { once: true });
    };
    /** FL(text) L58718：复制文本（后端 notify → 未注入时直接用剪贴板 + 兜底 execCommand，与源码同法） */
    const copyText = async (text: string) => {
        if (doc.copyText) return doc.copyText(text);
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                return;
            }
            throw new Error("clipboard unavailable");
        } catch {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
        }
    };

    /* 源码 D0 的 inputs=Db(l) L60383（带 L1 名）；locked-node-ids=br 锁定的引用（L69289） */
    const lockedIds = new Set(
        (node.inputs || [])
            .filter((it) => br(node as never, it as never, { connections: doc.connections, nodeById: doc.nodeById }) as never)
            .map((it) => it.nodeId),
    );

    /* 源码 Bc（L40802）：@ 弹窗「输入」tab = 本卡上游连接进来的输入（附 attachedIndex，最多 12 条） */
    const mentionQuery = (mention?.query || "").trim().toLocaleLowerCase();
    const mentionInputs = (node.inputs || [])
        .map((item, attachedIndex) => ({
            nodeId: item.nodeId as string,
            name: inputName(item as never, doc),
            kind: item.kind || "file",
            url: item.url,
            attachedIndex,
        }))
        .filter((item) => br(node as never, (node.inputs || [])[item.attachedIndex] as never, { connections: doc.connections, nodeById: doc.nodeById }) as never)
        .filter((item) => !mentionQuery || `${item.name} 上游连接`.toLocaleLowerCase().includes(mentionQuery))
        .slice(0, 12);
    /*
     * 源码 Fc（L40772 资产库）/ zc（L40825 关联组）/ Vc（L40665 提示词库）依赖三个后端接缝：
     *   资产库 os/xP（Hd L44494）、外部素材源 oa（Rd L44359）、提示词库 ns（g5 L44598）。
     * 本版未注入 → 保持空数组，弹窗渲染源码自身的空状态文案。
     */
    const mentionAssets: { nodeId: string; name: string; kind: string }[] = [];
    const mentionRelations: { id: string; name: string }[] = [];
    const mentionPrompts: { id: string; title: string; content: string }[] = [];

    /** 聊天消息：$1(l) 的 computed 定义未定位 → 读 data.chatMessages（结构字段 createdAt/role/text 为源码原文） */

    /* ── @ 提及弹窗（源码 Lb L59971 / Lf L59992 / dc L60210 / Dp L60474 / Ta+bw L64263-L64289）── */
    /** Lb(t, scope, trigger)：mention 事件 → 开/关弹窗；@ 消失即关 */
    const handleMention = (trigger: MentionTrigger | null) => {
        if (!trigger) {
            setMention((cur) => (cur && cur.trigger === "at" ? null : cur));
            return;
        }
        setMention({ ...trigger, trigger: "at" });
    };
    /** Lf(t, scope)：点「上传」用 add 模式打开（插入位置 = 正文末尾，追加而非替换） */
    const openMentionAdd = () => {
        setMentionTab("inputs");
        const atEnd = prompt.length;
        setMention((cur) => (cur && cur.trigger === "add" ? null : { start: atEnd, end: atEnd, query: "", trigger: "add" }));
    };
    /** dc(t, e) L60210：输入 tab 里选一项 → 用 @图[n] 替换掉刚打的 @查询词（trigger=at）或在末尾追加（trigger=add） */
    const insertMentionInput = (item: { nodeId: string; name: string; attachedIndex: number }) => {
        if (!mention) return;
        const index = item.attachedIndex; // 源码 L60219：已在本卡 inputs 里就取它的序号（追加分支需要 node.setInputs，本版未走）
        if (mention.trigger === "at") {
            const token = referenceToken(index + 1);
            const tail = prompt.slice(mention.end);
            const space = /^\s/.test(tail) ? "" : " "; // 源码 L60240
            doc.runIntent({ type: "node.setPrompt", id: node.id, prompt: `${prompt.slice(0, mention.start)}${token}${space}${tail}` });
        } else {
            const separator = prompt.trim() ? "\n" : "";
            doc.runIntent({ type: "node.setPrompt", id: node.id, prompt: `${prompt.trimEnd()}${separator}${referenceToken(index + 1)}` });
        }
        setMention(null);
    };
    /** Dp(t, nodeId) L60474：药丸上的 × → 移除该输入素材 */
    const removeReference = (nodeId: string) => {
        doc.runIntent({ type: "node.setInputs", id: node.id, inputs: (node.inputs || []).filter((it) => it.nodeId !== nodeId) as never });
    };
    /**
     * Hp(t, prompt) L59884：正文写入口。
     * 已实现：写正文 + 按引用关系清掉「新正文已不再引用、且不再由上游提供」的输入（n3/br）。
     * 未实现：Ru（同步下游绑定）L59894、Io（清理引用标记）L59899、qi/fi（重算生成模式）L59896 —— 依赖未读函数，登记不猜。
     */
    const handlePromptChange = (next: string) => {
        const previous = prompt;
        const total = node.inputs?.length || 0;
        const stale = new Set(
            (node.inputs || [])
                .filter((_item, index) => hasReference(previous, index + 1, total) && !hasReference(next, index + 1, total))
                .filter((item) => !br(node as never, item as never, { connections: doc.connections, nodeById: doc.nodeById }) as never)
                .map((item) => item.nodeId),
        );
        doc.runIntent({ type: "node.setPrompt", id: node.id, prompt: next });
        if (stale.size) {
            doc.runIntent({ type: "node.setInputs", id: node.id, inputs: (node.inputs || []).filter((it) => !stale.has(it.nodeId)) as never });
        }
    };

    /* 源码 bw L64275：点弹窗和输入框以外的地方就关 */
    useEffect(() => {
        if (!mention) return;
        const onPointerDown = (ev: PointerEvent) => {
            const target = ev.target as HTMLElement | null;
            if (target?.closest(".asset-mention-popover,[data-prompt-editor]")) return;
            setMention(null);
        };
        window.addEventListener("pointerdown", onPointerDown, true);
        return () => window.removeEventListener("pointerdown", onPointerDown, true);
    }, [mention]);

    const chatMessages = node.data?.chatMessages ?? [];

    return (
        <div
            ref={selfRef}
            className="llm-node"
            data-llm-node-id={node.id}
            {...V}
        >
            {/* header L68977：图标 Ju；b = Agent|LLM (+ · Skill名)；small = 自动执行|多模态分析 */}
            <header className="node-ui-head" {...V}>
                <span className="node-ui-icon" dangerouslySetInnerHTML={{ __html: LLM_ICONS.HEAD }} {...V} />
                <b {...V}>
                    {(agent ? "Agent" : "LLM") + (selectedSkill ? ` · ${selectedSkill.name}` : "")}
                </b>
                <small {...V}>{agent ? "自动执行" : "多模态分析"}</small>
            </header>

            {/* 执行模式 L68988（ir 恒真 → 编辑态整块） */}
            <div className="llm-execution-switch llm-mode-switch" aria-label="执行模式" onPointerDown={(e) => e.stopPropagation()} {...V}>
                <button type="button" className={!agent ? "on" : ""} disabled={disabled} onClick={(e) => { e.stopPropagation(); setMode("llm"); }} {...V}>
                    <em {...V}>LLM模式</em>
                </button>
                <button type="button" className={agent ? "on" : ""} disabled={disabled} onClick={(e) => { e.stopPropagation(); setMode("agent"); }} {...V}>
                    <em {...V}>Agent</em>
                </button>
            </div>

            {/* 引擎行 L69022 */}
            <div className="llm-engine-row" onPointerDown={(e) => e.stopPropagation()} {...V}>
                <label {...V}>
                    <span {...V}>平台</span>
                    <select value={engine} disabled={disabled} onChange={(e) => setEngine(e.target.value)} {...V}>
                        {platforms.length ? null : <option value="" {...V}>未配置</option>}
                        {platforms.map((e) => (
                            <option key={e.providerId} value={e.providerId} {...V}>
                                {e.providerName}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>模型</span>
                    <select
                        value={model}
                        disabled={disabled}
                        onChange={(e) => doc.runIntent({ type: "node.setParam", id: node.id, key: "model", value: e.target.value })}
                        {...V}
                    >
                        {models.length ? null : <option value="" {...V}>未配置</option>}
                        {models.map((m) => (
                            <option key={`${m.providerId}:${m.model}`} value={m.model} {...V}>
                                {m.model}
                            </option>
                        ))}
                    </select>
                </label>
                {/* 输出模式开关：Agent 下不渲染（Yi(l)?g(...)，L69067） */}
                {agent ? null : (
                    <div className="llm-mode-switch" aria-label="LLM 模式" onPointerDown={(e) => e.stopPropagation()} {...V}>
                        <button type="button" className={outputMode === "text" ? "on" : ""} disabled={disabled} title="生成模式" onClick={(e) => { e.stopPropagation(); setOutputMode("text"); }} {...V}>
                            <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.MODE_GENERATE }} {...V} />
                            <em {...V}>生成</em>
                        </button>
                        {/* 源码聊天按钮图标 = ee(Ju) = 与头部同款机器人图标（L69101），照抄 */}
                        <button type="button" className={outputMode === "chat" ? "on" : ""} disabled={disabled} title="聊天模式" onClick={(e) => { e.stopPropagation(); setOutputMode("chat"); }} {...V}>
                            <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.HEAD }} {...V} />
                            <em {...V}>聊天</em>
                        </button>
                    </div>
                )}
            </div>

            {/* Agent 专属设置 L69107 */}
            {agent ? (
                <div className="llm-agent-settings" onPointerDown={(e) => e.stopPropagation()} {...V}>
                    <label {...V}>
                        <span {...V}>图像模型</span>
                        <select value={llmAgentImageTarget(node)} disabled={disabled} onChange={(e) => write({ llmAgentImageTarget: e.target.value })} {...V}>
                            <option value="" {...V}>自动选择</option>
                            {imageModels.map((m) => (
                                <option key={`${m.providerId}:${m.model}`} value={`${m.providerId}:${m.model}`} {...V}>
                                    {m.providerName} · {m.model}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label {...V}>
                        <span {...V}>并发数</span>
                        <input
                            type="number"
                            min={1}
                            max={10}
                            value={concurrency}
                            disabled={disabled}
                            onChange={(e) => write({ llmAgentConcurrency: Math.max(1, Math.min(10, Math.floor(Number(e.target.value) || 5))) })}
                            onPointerDown={(e) => e.stopPropagation()}
                            {...V}
                        />
                    </label>
                </div>
            ) : null}

            {/* 输入区 L69148（ir 恒真 → 恒渲染） */}
            <div className="llm-inputs" onPointerDown={(e) => e.stopPropagation()} {...V}>
                {upstreamText.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        className="llm-text-input"
                        title={t.text || "空文本"}
                        onClick={(e) => { e.stopPropagation(); doc.selectCard?.(t.id); }} // 源码 cs(_.id)：跳选中上游文本卡
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.OUTPUT_TEXT }} {...V} />
                        <em {...V}>{t.text || "空文本"}</em>
                    </button>
                ))}
                {(node.inputs || []).map((item, i) => (
                    <div key={item.nodeId} className="llm-input-thumb" {...V}>
                        {item.kind === "image" ? (
                            <img src={Go(item as never, doc.resolveAssetUrl)} alt="" {...V} />
                        ) : item.kind === "video" ? (
                            /* 源码 jl(passive-video-thumbnail) 组件未复刻 → 视频图标（已登记偏差） */
                            <span dangerouslySetInnerHTML={{ __html: LLM_EXTRA_ICONS.VIDEO_KIND }} {...V} />
                        ) : (
                            <span dangerouslySetInnerHTML={{ __html: item.kind === "audio" ? LLM_EXTRA_ICONS.AUDIO_KIND : LLM_EXTRA_ICONS.FILE_KIND }} {...V} />
                        )}
                        <i {...V}>{i + 1}</i>
                        <button type="button" title="移除" onClick={(e) => { e.stopPropagation(); doc.unbindInput?.(node.id, item.nodeId!); }} {...V}>
                            ×
                        </button>
                    </div>
                ))}
                <button type="button" className="llm-add-input" title="上传素材，也可以在输入框中使用 @ 调用" onClick={(e) => { e.stopPropagation(); openMentionAdd(); }} {...V}>
                    <span dangerouslySetInnerHTML={{ __html: APP_ICONS.TOOL_CREATE }} {...V} />
                    <em {...V}>上传</em>
                </button>
            </div>

            {/* 聊天区 L69215：仅 !Agent && chat */}
            {!agent && outputMode === "chat" ? (
                <div
                    className="llm-chat-history"
                    style={{ height: `${chatHeight}px` }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    {...V}
                >
                    {chatMessages.length ? null : <div className="llm-chat-empty" {...V}>开始一段对话，模型会记住本卡片中的聊天记录。</div>}
                    {chatMessages.map((m) => (
                        <div key={`${m.createdAt}:${m.role}:${m.text.slice(0, 12)}`} className={`llm-chat-message ${m.role}`} {...V}>
                            <div className="llm-chat-bubble" {...V}>
                                <span {...V}>{m.text}</span>
                                {m.role === "assistant" ? (
                                    <button
                                        type="button"
                                        title="复制文本"
                                        aria-label="复制文本"
                                        onClick={(e) => { e.stopPropagation(); void copyText(m.text); }}
                                        {...V}
                                    >
                                        <span dangerouslySetInnerHTML={{ __html: LLM_EXTRA_ICONS.COPY }} {...V} />
                                    </button>
                                ) : null}
                            </div>
                        </div>
                    ))}
                    <button type="button" className="llm-chat-resize" title="调整聊天记录高度" aria-label="调整聊天记录高度" onPointerDown={startChatResize} {...V}>
                        <span {...V} />
                    </button>
                </div>
            ) : null}

            {/* 提示词区 L69270 */}
            <div
                className={["llm-prompt-shell", outputMode === "chat" ? "is-chat" : ""].filter(Boolean).join(" ")}
                onPointerDown={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                {...V}
            >
                <PromptRichEditor
                    scope={`composer:${node.id}`}
                    className="llm-prompt-editor"
                    text={prompt}
                    inputs={(node.inputs || []).map((item) => ({
                        nodeId: item.nodeId as string,
                        name: inputName(item as never, doc),
                        kind: item.kind,
                        url: item.url,

                    }))}
                    lockedNodeIds={[...lockedIds].filter((x): x is string => !!x)}
                    // 源码 L69287 原文：readonly: Pa(l) —— 直接传判据，不取反
                    readonly={disabled}
                    placeholder={
                        outputMode === "chat"
                            ? "输入消息…"
                            : skillOn
                              ? "输入要求，输入 @ 调用素材，Skill 会按对应方法处理…"
                              : "输入分析要求，输入 @ 调用素材…"
                    }
                    onChange={handlePromptChange}
                    onMention={handleMention}
                    onRemoveReference={removeReference}
                    onKeyDown={(e) => {
                        // 源码 L69296：mo(S(…rc(l), ["exact","prevent"]), ["enter"]) → 仅聊天模式回车发送
                        if (e.key === "enter" && !e.shiftKey) {
                            if (outputMode === "chat" && runStatus !== "running") {
                                e.preventDefault();
                                doc.runLlm?.(node.id);
                            }
                        }
                    }}
                />
                {outputMode === "chat" ? (
                    <button type="button" className="llm-inline-send" title="发送" aria-label="发送" disabled={runStatus === "running"} onClick={(e) => { e.stopPropagation(); doc.runLlm?.(node.id); }} {...V}>
                        <span dangerouslySetInnerHTML={{ __html: LLM_EXTRA_ICONS.CHAT_SEND }} {...V} />
                        <em {...V}>发送</em>
                    </button>
                ) : null}
            </div>

            {/* @ 提及弹窗 L69526：asset-mention-popover + llm-asset-popover（源码不 Teleport，直接渲染在卡内） */}
            {mention ? (
                <div className="asset-mention-popover llm-asset-popover" onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()} {...V}>
                    <header {...V}>
                        <nav {...V}>
                            <button type="button" className={mentionTab === "inputs" ? "on" : ""} onClick={(e) => { e.stopPropagation(); setMentionTab("inputs"); }} {...V}>
                                输入
                            </button>
                            <button type="button" className={mentionTab === "assets" ? "on" : ""} onClick={(e) => { e.stopPropagation(); setMentionTab("assets"); }} {...V}>
                                资产
                            </button>
                            <button type="button" className={mentionTab === "prompts" ? "on" : ""} onClick={(e) => { e.stopPropagation(); setMentionTab("prompts"); }} {...V}>
                                提示词
                            </button>
                        </nav>
                        <small {...V}>{mentionTab === "inputs" ? "上游连接输入" : mentionTab === "assets" ? "图片、视频与音频" : "快速插入提示词"}</small>
                    </header>
                    {mentionTab === "inputs" ? (
                        <>
                            {mentionInputs.length ? null : <div {...V}>没有可用的上游输入</div>}
                            {mentionInputs.map((item) => (
                                <button
                                    key={item.nodeId}
                                    type="button"
                                    onPointerDown={(e) => e.preventDefault()}
                                    onClick={(e) => { e.stopPropagation(); insertMentionInput(item); }}
                                    {...V}
                                >
                                    <i {...V}>
                                        {item.kind === "image" ? <img src={Go(item as never, doc.resolveAssetUrl)} alt="" {...V} /> : <span dangerouslySetInnerHTML={{ __html: item.kind === "video" ? LLM_EXTRA_ICONS.VIDEO_KIND : LLM_EXTRA_ICONS.FILE_KIND }} {...V} />}
                                    </i>
                                    <span {...V}>
                                        <b {...V}>{item.name}</b>
                                        <small {...V}>上游连接</small>
                                    </span>
                                </button>
                            ))}
                        </>
                    ) : mentionTab === "assets" ? (
                        <>
                            {!mentionAssets.length && !mentionRelations.length ? <div {...V}>没有可用素材</div> : null}
                        </>
                    ) : (
                        <>
                            {mentionPrompts.length ? null : <div {...V}>没有匹配的提示词</div>}
                        </>
                    )}
                </div>
            ) : null}

            {/* Skill 行 L69331 */}
            <div className="llm-capability-row" onPointerDown={(e) => e.stopPropagation()} {...V}>
                <button type="button" className={["llm-skill-toggle", skillOn ? "on" : ""].filter(Boolean).join(" ")} aria-pressed={skillOn} disabled={disabled} onClick={(e) => { e.stopPropagation(); toggleSkill(); }} {...V}>
                    <span {...V}>Skill</span>
                    <i {...V}>
                        <em {...V} />
                    </i>
                </button>
                {skillOn ? (
                    <select value={llmSkillCategory(node, catalog)} aria-label="选择 Skill 分类" disabled={disabled || !cats.length} onChange={(e) => setCategory(e.target.value)} {...V}>
                        {cats.length ? null : (
                            <option value="" {...V}>
                                {skillsLoading ? "正在加载…" : skillsError ? "加载失败" : "暂无可用分类"}
                            </option>
                        )}
                        {cats.map((c) => (
                            <option key={c.id} value={c.id} {...V}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                ) : null}
                {skillOn ? (
                    <select value={selectedSkill?.id || ""} aria-label="选择 Skill" disabled={disabled || !catSkills.length} onChange={(e) => setSkill(e.target.value)} {...V}>
                        <option value="" {...V}>
                            {skillsLoading ? "正在加载…" : skillsError ? "加载失败" : usableSkills.length ? "选择功能" : "暂无可用 Skill"}
                        </option>
                        {catSkills.map((s) => (
                            <option key={s.id} value={s.id} {...V}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                ) : null}
            </div>

            {/* 无可用 Skill 告警 L69391（源码同一个 p 也带 .llm-skill-description + role=status） */}
            {outputMode !== "chat" && skillOn && !skillsLoading && (skillsError || !usableSkills.length) ? (
                <p className="llm-skill-description" role="status" {...V}>
                    {` ${skillsError ? `Skill 加载失败：${skillsError}` : "暂无可执行 Skill，请先在 Skill 应用中导入并启用完整 Skill。"} `}
                    <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); doc.reloadSkills?.(); }} {...V}>
                        重新加载
                    </button>
                </p>
            ) : null}

            {/* 所选 Skill 说明 L69403 */}
            {outputMode !== "chat" && skillOn ? (
                <p className="llm-skill-description" title={selectedSkill?.description} {...V}>
                    {`${agent ? "Agent Skill" : "文本 Skill"} · ${selectedSkill?.description || "按所选方法处理本轮要求"}`}
                </p>
            ) : null}

            {/* Agent 执行态 L69408：源码 body 里是 ND 组件（内部未读）→ 空 body，登记未定位 */}
            {tr?.agentRunId ? (
                <aside
                    className={["llm-skill-run-inline", collapsedRuns.includes(tr.agentRunId) && tr.agentStatus !== "waiting_user" ? "collapsed" : ""].filter(Boolean).join(" ")}
                    aria-label="Agent 执行状态"
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.stopPropagation()}
                    {...V}
                >
                    <div className="llm-skill-run-body" {...V} />
                </aside>
            ) : null}

            {/* 输出行 L69442（非 chat） */}
            {outputMode !== "chat" ? (
                <div className="llm-output-row" {...V}>
                    {!agent ? (
                        <div className="llm-mode-switch" onPointerDown={(e) => e.stopPropagation()} {...V}>
                            <button type="button" className={outputMode === "text" ? "on" : ""} disabled={disabled} title="文本输出" onClick={(e) => { e.stopPropagation(); setOutputMode("text"); }} {...V}>
                                <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.OUTPUT_TEXT }} {...V} />
                                <em {...V}>文本</em>
                            </button>
                            <button type="button" className={outputMode === "list" ? "on" : ""} disabled={disabled} title="列表输出" onClick={(e) => { e.stopPropagation(); setOutputMode("list"); }} {...V}>
                                <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.OUTPUT_IMAGE }} {...V} />
                                <em {...V}>列表</em>
                            </button>
                        </div>
                    ) : null}
                    {agent ? (
                        <small role="status" {...V}>
                            {tr?.agentStatus === "waiting_user" ? "请在节点内补充信息" : tr?.agentStatus === "running" ? "Agent 执行中 · 失败项自动重试" : `最多并发 ${concurrency} 项 · 自动完成`}
                        </small>
                    ) : outputMode === "list" ? (
                        <small {...V}>行数和列结构由模型判断</small>
                    ) : null}
                    {tr?.agentRunId ? (
                        <button type="button" className="llm-skill-details-toggle" aria-expanded={!collapsedRuns.includes(tr.agentRunId)} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); doc.toggleRunDetails?.(tr.agentRunId!); }} {...V}>
                            运行详情
                        </button>
                    ) : null}
                    {tr?.agentStatus === "failed" ? (
                        <button type="button" className="llm-skill-fresh-run" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); doc.runLlm?.(node.id); }} {...V}>
                            开始新一轮
                        </button>
                    ) : null}
                    <button
                        type="button"
                        className={["llm-run-button", runStatus === "running" ? "running" : ""].filter(Boolean).join(" ")}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => { e.stopPropagation(); doc.runLlm?.(node.id); }}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.MODE_GENERATE }} {...V} />
                        {llmRunLabel(node)}
                    </button>
                </div>
            ) : null}

            {/* @ mention 弹层 L69526：数据源 Bc/Fc/zc/Vc 与资产菜单态 eo 未定位 → 暂不渲染（已在文件头登记） */}        </div>
    );
}
