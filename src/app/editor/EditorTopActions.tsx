/**
 * 右上动作条 —— `.top-actions`。
 *
 * 【证据】反编译代码 L67526-67831，五个按钮按顺序：
 *   button.cloud-sync-action[.on] title="检测并同步云画布"  span[q(A0)] + b "云同步"
 *   button[.on]                   title="扩展中心"           span[q(p2)] + b "扩展"
 *   button[.on]                   title="连接 Codex"         span[q($v)] + b "Codex"
 *   button.share-action            title="分享"              span[q(share)] + b "分享"
 *   button.agent-action[.on]      title="打开/收起 Agent"    span[q($v)] + b "Agent"
 * （share 的图标变量在应用版里未进入图标表，改从活体 DOM 原文取，见 shared/icons.ts）
 *
 * 【实测数值】快照：.top-actions 376×34 @1301.5,12；云同步 76×34，其余 68×34；
 *   按钮内 span 17×17；b 文字高 15（font 相关全部由 CSS 决定）
 */
import { APP_ICONS } from "@/shared/icons";
import { V } from "@/shared/scopes";

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

type Props = {
    agentOpen: boolean;
    onAgentToggle: () => void;
};

export function EditorTopActions({ agentOpen, onAgentToggle }: Props) {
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
            <button type="button" className="cloud-sync-action" title="检测并同步云画布" {...V}>
                <span dangerouslySetInnerHTML={{ __html: APP_ICONS.CLOUD_SYNC }} {...V} />
                <b {...V}>云同步</b>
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
