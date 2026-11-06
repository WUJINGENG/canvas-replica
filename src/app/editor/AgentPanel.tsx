/**
 * 画布 Agent 面板 —— **只做外壳**（本轮范围：结构 + 样式 + 展开/收起，不接后端）。
 *
 * 【源码依据】反编译 app-deobfuscated.js（UTF-8 按 \n 切分）
 *   `ZV = Do({ __name: "CanvasAgentPanel" })`  **L11024–L12562**
 *   组件挂载          L76025：`Yo.value && C.value && !bi.value ? … <YV … onClose>`
 *   根元素            L11853 + L10728：`aside class="canvas-agent-panel" aria-label="画布 Agent"`
 *   header            L11858–L11898：`.agent-header` > `.agent-thread-switcher` >
 *                                  `button.agent-thread-current[.on]`（b 标题 + i 箭头）
 *                                  + `button.agent-thread-new`（span 加号）
 *   消息区空态        L11976–L11995：`.agent-messages` > `section.agent-welcome`
 *                                  （span 图标、h2、p、`.agent-suggestions` 三个按钮，文案原文照抄）
 *   输入区            L12424–L12517：`.agent-composer`（L10829）
 *                                  > D0 编辑器（class `agent-prompt-editor`，placeholder 原文）
 *                                  > footer：框选节点 / 添加文件 / 调用素材库 / Skill("/") / spacer / 发送
 *   顶栏让位          L67533：`.top-actions` 加 `agent-shifted`（CSS：right:432px）
 *   图标              L10118–L10128 → 已抽成 nodes/agentIcons.ts
 *
 * 【为什么只做外壳】完整面板 1540 行里含对话流、SSE、素材选择、Skill 选择、确认卡，
 *   全部依赖标的 Agent 网关后端（复刻版无后端）。外壳部分只用到结构与样式，可独立成立。
 *
 * 【本轮未做 / 未定位】
 *   · `Vt()`（对话标题取值，L11881）：未定位 → 标题先用固定「新的对话」
 *   · 消息流 / 历史 / Skill 菜单 / 附件 / 发送：未做（需后端）
 *   · `.agent-mode-row` / `.agent-interaction-mode`（工作模式切换）：未做（内容未读）
 *   · 面板 CSS 全部挂在 `[data-v-925294b3]` 上 → 本文件每个元素都带该属性
 */
import { useState } from "react";
import { PromptRichEditor } from "./nodes/prompt/PromptRichEditor";
import { ASSETS, CHEVRON, CLOSE, FILE, PICK_NODES, PLUS, SEND, WELCOME } from "./nodes/agentIcons";

/** 面板内所有元素都要带标的面板的 scopeId（CSS 规则全部形如 `.agent-xxx[data-v-925294b3]`） */
const S = { "data-v-925294b3": "" } as const;

export function AgentPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
    const [draft, setDraft] = useState("");
    if (!open) return null;
    return (
        <aside className="canvas-agent-panel" aria-label="画布 Agent" {...S}>
            <header className="agent-header" {...S} onPointerDown={(e) => e.stopPropagation()}>
                <div className="agent-thread-switcher" {...S}>
                    <button type="button" className="agent-thread-current" title="新的对话" {...S}>
                        <b {...S}>新的对话</b>
                        <i dangerouslySetInnerHTML={{ __html: CHEVRON }} {...S} />
                    </button>
                    <button type="button" className="agent-thread-new" title="新建对话" {...S}>
                        <span dangerouslySetInnerHTML={{ __html: PLUS }} {...S} />
                    </button>
                </div>
            </header>

            <div className="agent-messages" {...S}>
                <section className="agent-welcome" {...S}>
                    <span dangerouslySetInnerHTML={{ __html: WELCOME }} {...S} />
                    <h2 {...S}>直接告诉我想在画布上完成什么</h2>
                    <p {...S}>可以拖入图片、视频或音频，使用 @ 引用素材库，使用 / 指定功能 Skill。</p>
                    <div className="agent-suggestions" {...S}>
                        <button type="button" onClick={() => setDraft("根据我上传的产品图片，生成 5 张卖点图")} {...S}>
                            生成产品卖点图
                        </button>
                        <button type="button" onClick={() => setDraft("分析这些人物图片，生成三个人一起跳舞的视频")} {...S}>
                            制作人物舞蹈视频
                        </button>
                        <button type="button" onClick={() => setDraft("整理当前画布，并把素材按工作流分组")} {...S}>
                            整理当前画布
                        </button>
                    </div>
                </section>
            </div>

            <div className="agent-composer" {...S}>
                <PromptRichEditor
                    scope="agent-composer"
                    className="agent-prompt-editor"
                    text={draft}
                    placeholder="描述要执行的任务，输入 / 调用 Skill…"
                    onChange={setDraft}
                />
                <footer {...S}>
                    <button type="button" title="框选画布节点" {...S}>
                        <span dangerouslySetInnerHTML={{ __html: PICK_NODES }} {...S} />
                    </button>
                    <button type="button" title="添加文件" {...S}>
                        <span dangerouslySetInnerHTML={{ __html: FILE }} {...S} />
                    </button>
                    <button type="button" title="调用素材库" {...S}>
                        <span dangerouslySetInnerHTML={{ __html: ASSETS }} {...S} />
                    </button>
                    <button type="button" className="slash-token" title="调用 Skill" {...S}>
                        <span {...S}>/</span>
                    </button>
                    <i className="agent-toolbar-spacer" {...S} />
                    <button type="button" className="agent-send" title="发送" disabled={!draft.trim()} {...S}>
                        <span dangerouslySetInnerHTML={{ __html: SEND }} {...S} />
                    </button>
                </footer>
            </div>

            {/*
              关闭按钮：源码里关闭由父层 onClose 把 Yo.value 置 false（L76041），
              面板自身没有关闭按钮 —— 这里的按钮是**复刻版自有**，用于鼠标上能收起。
            */}
            <button
                type="button"
                aria-label="关闭 Agent 面板"
                onClick={onClose}
                {...S}
                style={{ position: "absolute", top: 10, right: 8, width: 28, height: 28, border: 0, background: "transparent", color: "var(--ink-faint)", cursor: "pointer" }}
                dangerouslySetInnerHTML={{ __html: CLOSE }}
            />
        </aside>
    );
}