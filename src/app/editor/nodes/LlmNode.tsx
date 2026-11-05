/**
 * LLM 卡正文 —— `div.llm-node`，三种状态变体。
 *
 * 【证据】活体 `25-llm卡正文.html`（完整 outerHTML）与 `33-llm三卡状态.json`（三张卡对比）：
 *
 * 固定结构：
 *   header.node-ui-head > span.node-ui-icon(svg) + b「LLM」+ small「多模态分析」
 *   .llm-execution-switch.llm-mode-switch[aria-label="执行模式"]
 *      button.on > em「LLM模式」 / button > em「Agent」
 *   .llm-engine-row
 *      label > span「平台」+ select > option「未配置」
 *      label > span「模型」+ select > option「未配置」
 *      .llm-mode-switch[aria-label="LLM 模式"] > 生成/聊天（两个带 svg 的按钮）
 *   .llm-prompt-shell > .llm-prompt-editor.prompt-rich-editor[data-prompt-editor="composer:<id>"]
 *   .llm-capability-row > button.llm-skill-toggle > span「Skill」+ i > em
 *
 * 变体（全部实测）：
 *   ① 执行模式 Agent → 多出 `.llm-agent-settings`（图像模型 select + 并发数 input），
 *      且输出行变成 `small[role=status]「最多并发 5 项 · 自动完成」` + 按钮「开始执行」
 *   ② 输入模式 text → 输入区是 `button.llm-text-input > span(svg) + em(文本)`；
 *      media → `div.llm-input-thumb > img + i「1」+ button「×」`
 *   ③ 输出模式（LLM 模式）→ `.llm-mode-switch`（文本 / 列表）+ 按钮「生成」
 *
 * 【数据驱动】提示词、文本输入文案、Agent 状态文本全部来自 `node.data`（快照提取）。
 */
import { V } from "@/shared/scopes";
import { LLM_ICONS } from "./llmIcons";
import type { NodeModel } from "./nodeModel";

export function LlmNode({ node }: { node: NodeModel }) {
    const id = node.id;
    const flags = node.flags;
    /** 源码 li(l)：会话模式取自 protocolParams.llmMode；"chat" 才显示内联发送（L69316） */
    const llmMode = String(((node.params as Record<string, unknown> | undefined)?.protocolParams as Record<string, unknown> | undefined)?.llmMode ?? "agent");
    const prompt = node.data?.prompt ?? "";

    return (
        <div className="llm-node" data-llm-node-id={id} {...V}>
            <header className="node-ui-head" {...V}>
                <span className="node-ui-icon" dangerouslySetInnerHTML={{ __html: LLM_ICONS.HEAD }} {...V} />
                <b {...V}>{node.data?.title ?? ""}</b>
                <small {...V}>{node.data?.subtitle ?? ""}</small>
            </header>

            <div className="llm-execution-switch llm-mode-switch" aria-label="执行模式" {...V}>
                <button type="button" className={flags?.agentMode ? "" : "on"} {...V}>
                    <em {...V}>LLM模式</em>
                </button>
                <button type="button" className={flags?.agentMode ? "on" : ""} {...V}>
                    <em {...V}>Agent</em>
                </button>
            </div>

            <div className="llm-engine-row" {...V}>
                <label {...V}>
                    <span {...V}>平台</span>
                    <select defaultValue="" {...V}>
                        <option value="" {...V}>
                            未配置
                        </option>
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>模型</span>
                    <select defaultValue="" {...V}>
                        <option value="" {...V}>
                            未配置
                        </option>
                    </select>
                </label>
                {/* Agent 模式下 engine-row 只有平台/模型两个 label，没有模式开关（活体实测） */}
                {flags?.agentMode ? null : (
                <div className="llm-mode-switch" aria-label="LLM 模式" {...V}>
                    <button type="button" className="on" title="生成模式" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.MODE_GENERATE }} {...V} />
                        <em {...V}>生成</em>
                    </button>
                    <button type="button" title="聊天模式" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.MODE_CHAT }} {...V} />
                        <em {...V}>聊天</em>
                    </button>
                </div>
                )}
            </div>

            {/* Agent 模式专属设置块（活体实测位于 engine-row 之后） */}
            {flags?.agentMode ? (
                <div className="llm-agent-settings" {...V}>
                    <label {...V}>
                        <span {...V}>图像模型</span>
                        <select defaultValue="" {...V}>
                            <option value="" {...V}>
                                自动选择
                            </option>
                        </select>
                    </label>
                    <label {...V}>
                        <span {...V}>并发数</span>
                        <input type="number" min={1} max={10} defaultValue={5} {...V} />
                    </label>
                </div>
            ) : null}

            <div className="llm-inputs" {...V}>
                {/* 输入区两种形态：文本输入按钮 / 图片缩略图 */}
                {flags?.inputMode === "text" ? (
                    <button type="button" className="llm-text-input" title={node.data?.textInputLabel} {...V}>
                        <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.TEXT_INPUT }} {...V} />
                        <em {...V}>{node.data?.textInputLabel}</em>
                    </button>
                ) : (
                    <div className="llm-input-thumb" {...V}>
                        <img src="/demo-thumb.png" alt="" {...V} />
                        <i {...V}>1</i>
                        <button type="button" title="移除" {...V}>
                            ×
                        </button>
                    </div>
                )}
                <button
                    type="button"
                    className="llm-add-input"
                    title="上传素材，也可以在输入框中使用 @ 调用"
                    {...V}
                >
                    <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.UPLOAD }} {...V} />
                    <em {...V}>上传</em>
                </button>
            </div>

            <div className={["llm-prompt-shell", llmMode === "chat" ? "is-chat" : ""].filter(Boolean).join(" ")} {...V}>
                <div
                    className="llm-prompt-editor prompt-rich-editor"
                    data-prompt-editor={`composer:${id}`}
                    contentEditable
                    suppressContentEditableWarning
                    data-placeholder="输入分析要求，输入 @ 调用素材…"
                    role="textbox"
                    aria-multiline="true"
                >
                    {prompt}
                </div>
                {/* 发送：源码 L69316 —— 仅 chat 模式；disabled 判 run.status === "running" */}
                {llmMode === "chat" ? (
                    <button
                        type="button"
                        className="llm-inline-send"
                        title="发送"
                        aria-label="发送"
                        disabled={node.run?.status === "running"}
                        onClick={(e) => e.stopPropagation()}
                        {...V}
                    />
                ) : null}
            </div>

            {/* 会话区：源码 L69217 —— 条件 !Yi(l) && li(l)==="chat" */}
            {llmMode === "chat" ? (
                <div
                    className="llm-chat-history"
                    style={node.data?.chatHeight ? { height: `${node.data.chatHeight}px` } : undefined}
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    {...V}
                >
                    {(node.data?.chatMessages ?? []).length === 0 ? (
                        <div className="llm-chat-empty" {...V}>
                            开始一段对话，模型会记住本卡片中的聊天记录。
                        </div>
                    ) : (
                        (node.data?.chatMessages ?? []).map((msg) => (
                            <div
                                key={`${msg.createdAt}:${msg.role}:${msg.text.slice(0, 12)}`}
                                className={["llm-chat-message", msg.role].join(" ")}
                                {...V}
                            >
                                <div className="llm-chat-bubble" {...V}>
                                    <span {...V}>{msg.text}</span>
                                    {msg.role === "assistant" ? (
                                        <button type="button" aria-label="复制回复" onPointerDown={(e) => e.stopPropagation()} {...V} />
                                    ) : null}
                                </div>
                            </div>
                        ))
                    )}
                    <div className="llm-chat-resize" onPointerDown={(e) => e.stopPropagation()} {...V} />
                </div>
            ) : null}

            <div className="llm-capability-row" {...V}>
                <button type="button" className="llm-skill-toggle" aria-pressed={false} {...V}>
                    <span {...V}>Skill</span>
                    <i {...V}>
                        <em {...V} />
                    </i>
                </button>
            </div>

            {/* 技能说明：源码 L69405 —— 条件 li(l)!=="chat" && As(l) */}
            {llmMode !== "chat" && node.data?.skill ? (
                <p
                    className="llm-skill-description"
                    title={node.data.skill.description}
                    {...V}
                >
                    {node.data.skill.mode === "agent" ? "Agent Skill" : "文本 Skill"}
                    {" · "}
                    {node.data.skill.description || "按所选方法处理本轮要求"}
                </p>
            ) : null}

            {/* Agent 执行态：源码 L69411 / L69485 / L69497 */}
            {node.data?.textResult?.agentRunId ? (
                <aside
                    className="llm-skill-run-inline"
                    aria-label="Agent 执行状态"
                    onPointerDown={(e) => e.stopPropagation()}
                    {...V}
                >
                    <small {...V}>
                        {node.data.textResult.agentStatus === "waiting_user"
                            ? "请在节点内补充信息"
                            : node.data.textResult.agentStatus === "running"
                              ? "Agent 执行中 · 失败项自动重试"
                              : "最多并发 5 项 · 自动完成"}
                    </small>
                    <button
                        type="button"
                        className="llm-skill-details-toggle"
                        aria-expanded={true}
                        onPointerDown={(e) => e.stopPropagation()}
                        {...V}
                    >
                        运行详情
                    </button>
                    <div className="llm-skill-run-body" {...V} />
                    {node.data.textResult.agentStatus === "failed" ? (
                        <button
                            type="button"
                            className="llm-skill-fresh-run"
                            title="重新运行"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            {...V}
                        >
                            重新运行
                        </button>
                    ) : null}
                </aside>
            ) : null}

            <div className="llm-output-row" {...V}>
                {/* 输出区两种形态：Agent=状态文本；LLM=文本/列表开关 */}
                {flags?.agentMode ? (
                    <small role="status" {...V}>
                        {node.data?.agentStatus ?? ""}
                    </small>
                ) : (
                    <div className="llm-mode-switch" {...V}>
                        <button type="button" className="on" title="文本输出" {...V}>
                            <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.OUTPUT_TEXT }} {...V} />
                            <em {...V}>文本</em>
                        </button>
                        <button type="button" title="列表输出" {...V}>
                            <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.OUTPUT_IMAGE }} {...V} />
                            <em {...V}>列表</em>
                        </button>
                    </div>
                )}
                <button type="button" className="llm-run-button" {...V}>
                    <span dangerouslySetInnerHTML={{ __html: LLM_ICONS.RUN }} {...V} />
                    {flags?.agentMode ? "开始执行" : "生成"}
                </button>
            </div>
        </div>
    );
}
