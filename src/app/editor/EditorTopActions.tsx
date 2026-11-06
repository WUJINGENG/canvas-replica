/**
 * 右上动作条 —— `.top-actions`。
 *
 * 【证据】反编译代码 L67526-67831，原五个按钮按顺序：
 *   button.cloud-sync-action[.on] title="检测并同步云画布"  span[q(A0)] + b "云同步"
 *   button[.on]                   title="扩展中心"           span[q(p2)] + b "扩展"
 *   button[.on]                   title="连接 Codex"         span[q($v)] + b "Codex"
 *   button.share-action            title="分享"              span[q(share)] + b "分享"
 *   button.agent-action[.on]      title="打开/收起 Agent"    span[q($v)] + b "Agent"
 *
 * 【本版改动（用户要求）】
 *   1. 删除「云同步」按钮及其逻辑（以后不需要）；APP_ICONS.CLOUD_SYNC 保留在图标表里不再引用。
 *   2. 原左下角浮动的「外观」调试按钮移到这里，占据原本云同步的位置（第一位）。
 *      样式直接复用 `.top-actions button`（68×34 / radius 10 / --canvas-composer-surface），
 *      不再用任何内联硬编码样式。
 *
 * 【实测数值】快照：.top-actions 376×34 @1301.5,12；按钮内 span 17×17；b 文字高 15
 */
import { APP_ICONS } from "@/shared/icons";
import { APPEARANCE_ICONS } from "@/shared/appearanceIcons";
import { V } from "@/shared/scopes";

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/** 外观三态（与 CanvasAppRoot 的 mode 一致） */
export type AppearanceMode = "system" | "light" | "dark";

type Props = {
    agentOpen: boolean;
    onAgentToggle: () => void;
    /** 外观当前态（状态唯一来源仍是 CanvasAppRoot，这里只读+回调） */
    appearanceMode: AppearanceMode;
    /** 点击循环：系统 → 浅色 → 深色 → 系统 */
    onAppearanceCycle: () => void;
};

const APPEARANCE_LABEL: Record<AppearanceMode, string> = {
    system: "跟随系统",
    light: "浅色",
    dark: "深色",
};

const APPEARANCE_ICON: Record<AppearanceMode, string> = {
    system: APPEARANCE_ICONS.SYSTEM,
    light: APPEARANCE_ICONS.LIGHT,
    dark: APPEARANCE_ICONS.DARK,
};

export function EditorTopActions({ agentOpen, onAgentToggle, appearanceMode, onAppearanceCycle }: Props) {
    return (
        <div
            // 源码 L67530–L67535：容器类 = ["top-actions", { "agent-shifted": Yo.value && !!C.value }]
            // → Agent 面板打开时顶栏整体左移让位（CSS：.agent-shifted{right:432px}）
            className={["top-actions", agentOpen ? "agent-shifted" : ""].filter(Boolean).join(" ")}
            onPointerDown={stop}
            onDoubleClick={stop}
            onContextMenu={stop}
            {...V}
        >
            {/* 外观切换：占据原「云同步」的位置，样式走 .top-actions button */}
            <button
                type="button"
                title={`外观：${APPEARANCE_LABEL[appearanceMode]}（点击切换）`}
                onClick={onAppearanceCycle}
                {...V}
            >
                <span dangerouslySetInnerHTML={{ __html: APPEARANCE_ICON[appearanceMode] }} {...V} />
                <b {...V}>{APPEARANCE_LABEL[appearanceMode]}</b>
            </button>

            <button type="button" title="扩展中心" {...V}>
                <span dangerouslySetInnerHTML={{ __html: APP_ICONS.EXTENSION }} {...V} />
                <b {...V}>扩展</b>
            </button>
            <button type="button" title="连接 Codex" {...V}>
                <span dangerouslySetInnerHTML={{ __html: APP_ICONS.CODEX }} {...V} />
                <b {...V}>Codex</b>
            </button>
            <button type="button" className="share-action" title="分享" {...V}>
                <span dangerouslySetInnerHTML={{ __html: APP_ICONS.SHARE }} {...V} />
                <b {...V}>分享</b>
            </button>
            <button
                type="button"
                className={["agent-action", agentOpen ? "on" : ""].filter(Boolean).join(" ")}
                title={agentOpen ? "收起 Agent" : "打开 Agent"}
                onClick={onAgentToggle}
                {...V}
            >
                <span dangerouslySetInnerHTML={{ __html: APP_ICONS.AGENT }} {...V} />
                <b {...V}>Agent</b>
            </button>
        </div>
    );
}
